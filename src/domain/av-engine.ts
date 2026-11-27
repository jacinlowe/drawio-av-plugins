import type { GraphAdapter, GraphCellSnapshot, StorageAdapter } from '../seam/graph-adapter';
import { auditDiagramEntities } from './auditor';
import type { AvEngineContract } from './av-engine-interface';
import {
  BUILT_IN_SIGNAL_TYPES,
  DeviceCatalogService,
  sanitizeSignalTypeStyle
} from './catalog';
import { detectScheduleKind } from './legacy-migrator';
import {
  executeAutoNumberLightingIds,
  executeAutoPatchDmx,
  resolveTargetFixtures
} from './lighting-patcher';
import { type ActivePageScanResult, scanActivePage } from './location-scanner';
import {
  buildCablePullBuckets,
  findScheduleCellsOnPage,
  renderScheduleCsv,
  upsertScheduleVertexOnPage
} from './schedules';
import { AV_ATTRS } from './schema';
import {
  insertGeneratedEquipmentBlock,
  insertGeneratedFixtureSymbol,
  parsePortShorthandText,
  stripDecorativeChildrenMetadata,
  syncBlockPortsNonDestructive,
  syncCableEdgeVisuals,
  syncEntityShape
} from './shape-sync';
import type {
  AuditFinding,
  AutoIdOptions,
  AutoPatchOptions,
  CableEntity,
  CablePatchInput,
  CablePullBucket,
  CableScheduleMode,
  CustomEquipmentBuildInput,
  DeviceProfile,
  DiagramSettings,
  DmxFormat,
  DmxScheduleSort,
  EquipmentEntity,
  EquipmentPatchInput,
  LengthUnit,
  NominalVoltage,
  PortSpec,
  ScheduleKind,
  SelectionInspectorState,
  ShapeOrigin,
  SignalTypeStyle
} from './types';
import { convertLength, formatLength, parseLengthInput, stripHtmlToText } from './utils';

interface PiggybackCapableAdapter extends GraphAdapter {
  batchPiggybackTransaction?: <T>(fn: () => T) => T;
}

const VALID_VOLTAGES = new Set<NominalVoltage>([120, 208, 230, 240]);
const STOCK_LENGTHS_FT = [3, 6, 10, 15, 25, 50, 75, 100, 150, 200] as const;
const STOCK_LENGTHS_M = [0.5, 1, 2, 3, 5, 10, 15, 20, 30, 50, 100] as const;

function parseSettingsFromDiagramAttrs(attrs: Record<string, string>): DiagramSettings {
  const unit: LengthUnit = attrs[AV_ATTRS.rootUnit] === 'm' ? 'm' : 'ft';

  const rawVolt = Number(attrs[AV_ATTRS.rootVoltage] ?? 120);
  const nominalVoltage: NominalVoltage = VALID_VOLTAGES.has(rawVolt as NominalVoltage)
    ? (rawVolt as NominalVoltage)
    : 120;

  const dmxFormat: DmxFormat =
    attrs[AV_ATTRS.rootDmxFormat] === 'slash' ? 'slash' : 'dot';

  const autoUpdateSchedules =
    attrs[AV_ATTRS.rootAutoUpdate] === undefined
      ? true
      : attrs[AV_ATTRS.rootAutoUpdate] !== '0' && attrs[AV_ATTRS.rootAutoUpdate] !== 'false';

  const groupByLocation =
    attrs[AV_ATTRS.rootGroupByLocation] === '1' ||
    attrs[AV_ATTRS.rootGroupByLocation] === 'true';

  const dmxScheduleSort: DmxScheduleSort =
    attrs[AV_ATTRS.rootDmxSort] === 'fixtureId' ? 'fixtureId' : 'address';

  const cableScheduleMode: CableScheduleMode =
    attrs[AV_ATTRS.rootCableMode] === 'run' ? 'run' : 'pull';

  const customSignalTypes: Record<string, SignalTypeStyle> = {};
  const rawCustomSignals = attrs[AV_ATTRS.rootCustomSignals];
  if (rawCustomSignals) {
    try {
      const parsed: unknown = JSON.parse(rawCustomSignals);
      if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
        for (const val of Object.values(parsed as Record<string, unknown>)) {
          const clean = sanitizeSignalTypeStyle(val);
          if (clean) {
            customSignalTypes[clean.key] = clean;
          }
        }
      }
    } catch {
      // Ignore malformed custom signals JSON
    }
  }

  return {
    unit,
    nominalVoltage,
    dmxFormat,
    autoUpdateSchedules,
    groupByLocation,
    dmxScheduleSort,
    cableScheduleMode,
    customSignalTypes
  };
}

function serializeSettingsToDiagramAttrs(settings: DiagramSettings): Record<string, string> {
  return {
    [AV_ATTRS.rootUnit]: settings.unit,
    [AV_ATTRS.rootVoltage]: String(settings.nominalVoltage),
    [AV_ATTRS.rootDmxFormat]: settings.dmxFormat,
    [AV_ATTRS.rootAutoUpdate]: settings.autoUpdateSchedules ? '1' : '0',
    [AV_ATTRS.rootGroupByLocation]: settings.groupByLocation ? '1' : '0',
    [AV_ATTRS.rootDmxSort]: settings.dmxScheduleSort,
    [AV_ATTRS.rootCableMode]: settings.cableScheduleMode,
    [AV_ATTRS.rootCustomSignals]: JSON.stringify(settings.customSignalTypes)
  };
}

/**
 * Unified DrawIO AV Domain Engine implementing `AvEngineContract`.
 */
export class AvEngine implements AvEngineContract {
  private readonly graph: PiggybackCapableAdapter;
  private readonly catalogService: DeviceCatalogService;
  private readonly listeners = new Set<() => void>();
  private isRefreshingSchedules = false;

  constructor(graph: GraphAdapter, storage: StorageAdapter) {
    this.graph = graph as PiggybackCapableAdapter;
    this.catalogService = new DeviceCatalogService(storage);
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  notifyExternalGraphChange(options?: { isUndoOrRedo?: boolean }): void {
    if (this.isRefreshingSchedules) {
      return;
    }

    if (!options?.isUndoOrRedo) {
      const settings = this.getSettings();
      if (settings.autoUpdateSchedules) {
        const activeKinds = this.getActiveScheduleKindsInternal(settings);
        if (activeKinds.length > 0) {
          this.isRefreshingSchedules = true;
          try {
            const runTx =
              typeof this.graph.batchPiggybackTransaction === 'function'
                ? this.graph.batchPiggybackTransaction.bind(this.graph)
                : this.graph.batchTransaction.bind(this.graph);

            runTx(() => {
              this.refreshSchedulesForKinds(activeKinds, settings);
            });
          } finally {
            this.isRefreshingSchedules = false;
          }
        }
      }
    }

    this.emit();
  }

  getSettings(): DiagramSettings {
    return parseSettingsFromDiagramAttrs(this.graph.getDiagramAttributes());
  }

  updateSettings(patch: Partial<DiagramSettings>): DiagramSettings {
    const prev = this.getSettings();
    const nextCustomSignals: Record<string, SignalTypeStyle> = {
      ...prev.customSignalTypes
    };
    if (patch.customSignalTypes !== undefined) {
      for (const k of Object.keys(nextCustomSignals)) {
        delete nextCustomSignals[k];
      }
      for (const val of Object.values(patch.customSignalTypes)) {
        const clean = sanitizeSignalTypeStyle(val);
        if (clean) {
          nextCustomSignals[clean.key] = clean;
        }
      }
    }

    const next: DiagramSettings = {
      unit: patch.unit === 'm' || patch.unit === 'ft' ? patch.unit : prev.unit,
      nominalVoltage:
        patch.nominalVoltage !== undefined && VALID_VOLTAGES.has(patch.nominalVoltage)
          ? patch.nominalVoltage
          : prev.nominalVoltage,
      dmxFormat:
        patch.dmxFormat === 'dot' || patch.dmxFormat === 'slash'
          ? patch.dmxFormat
          : prev.dmxFormat,
      autoUpdateSchedules:
        patch.autoUpdateSchedules !== undefined
          ? Boolean(patch.autoUpdateSchedules)
          : prev.autoUpdateSchedules,
      groupByLocation:
        patch.groupByLocation !== undefined
          ? Boolean(patch.groupByLocation)
          : prev.groupByLocation,
      dmxScheduleSort:
        patch.dmxScheduleSort === 'address' || patch.dmxScheduleSort === 'fixtureId'
          ? patch.dmxScheduleSort
          : prev.dmxScheduleSort,
      cableScheduleMode:
        patch.cableScheduleMode === 'pull' || patch.cableScheduleMode === 'run'
          ? patch.cableScheduleMode
          : prev.cableScheduleMode,
      customSignalTypes: nextCustomSignals
    };

    this.graph.batchTransaction(() => {
      // Scan with previous unit before saving if unit changed so we can convert canvas cable labels
      const unitChanged = prev.unit !== next.unit;
      const dmxFormatChanged = prev.dmxFormat !== next.dmxFormat;

      let preScan: ActivePageScanResult | null = null;
      if (unitChanged || dmxFormatChanged) {
        const prevSignals = this.catalogService.getMergedSignalTypes(prev.customSignalTypes);
        preScan = scanActivePage(this.graph, this.catalogService, prev, prevSignals);
      }

      this.graph.setDiagramAttributes(serializeSettingsToDiagramAttrs(next));

      const nextSignals = this.catalogService.getMergedSignalTypes(next.customSignalTypes);
      const signalMap = new Map<string, SignalTypeStyle>(
        nextSignals.map((s) => [s.key.toUpperCase(), s])
      );

      if (unitChanged && preScan) {
        for (const cable of preScan.cables) {
          if (cable.lengthValue !== null && cable.lengthValue > 0) {
            const convertedVal = convertLength(cable.lengthValue, prev.unit, next.unit);
            const formatted = formatLength(convertedVal, next.unit);
            syncCableEdgeVisuals(
              this.graph,
              cable.cellId,
              {
                cableId: cable.cableId,
                signalType: cable.signalType,
                formattedLength: formatted,
                lengthValue: convertedVal,
                unit: next.unit
              },
              signalMap.get(cable.signalType.toUpperCase())
            );
          }
        }
        for (const eq of preScan.equipment) {
          if (eq.origin === 'block') {
            syncEntityShape(this.graph, eq, next);
          }
        }
      }

      if (dmxFormatChanged && preScan) {
        for (const eq of preScan.equipment) {
          if (eq.kind === 'fixture') {
            syncEntityShape(this.graph, eq, next);
          }
        }
      }

      const activeKinds = this.getActiveScheduleKindsInternal(next);
      if (activeKinds.length > 0) {
        this.refreshSchedulesForKinds(activeKinds, next);
      }
    });

    this.emit();
    return next;
  }

  getSelectionInspectorState(): SelectionInspectorState {
    const rawSelectedIds = this.graph.getSelectedCellIds();
    if (rawSelectedIds.length === 0) {
      return {
        mode: 'empty',
        selectedCount: 0,
        cellIds: [],
        mixedFields: []
      };
    }

    const settings = this.getSettings();
    const signalTypes = this.getSignalTypes();
    const scan = scanActivePage(this.graph, this.catalogService, settings, signalTypes);

    // Resolve internal child clicks up to their owning Equipment/Fixture cell
    const resolvedIds: string[] = [];
    const seen = new Set<string>();
    for (const rawId of rawSelectedIds) {
      const ownerId = scan.ownerEquipmentIdByChildId.get(rawId) ?? rawId;
      const cell = this.graph.getCell(ownerId);
      if (!cell) continue;
      // Ignore Schedule vertices and any internal child cells inside legacy multi-cell Schedule tables
      if (this.isScheduleOrScheduleDescendant(cell, settings.cableScheduleMode)) {
        continue;
      }
      if (!seen.has(ownerId)) {
        seen.add(ownerId);
        resolvedIds.push(ownerId);
      }
    }

    if (resolvedIds.length === 0) {
      return {
        mode: 'empty',
        selectedCount: 0,
        cellIds: [],
        mixedFields: []
      };
    }

    type BucketKind = 'equipment' | 'fixture' | 'cable' | 'unprovisioned';
    const classifications = new Set<BucketKind>();
    const eqItems: EquipmentEntity[] = [];
    const cableItems: CableEntity[] = [];

    for (const id of resolvedIds) {
      const eq = scan.equipmentById.get(id);
      if (eq) {
        classifications.add(eq.kind);
        eqItems.push(eq);
        continue;
      }
      const cable = scan.cableById.get(id);
      if (cable) {
        classifications.add('cable');
        cableItems.push(cable);
        continue;
      }
      const cell = this.graph.getCell(id);
      if (cell?.isEdge) {
        classifications.add('cable');
      } else {
        classifications.add('unprovisioned');
      }
    }

    if (classifications.size > 1) {
      return {
        mode: 'heterogeneous',
        selectedCount: resolvedIds.length,
        cellIds: resolvedIds,
        mixedFields: []
      };
    }

    const soleKind = Array.from(classifications)[0]!;

    if (soleKind === 'unprovisioned') {
      return {
        mode: 'unprovisioned',
        selectedCount: resolvedIds.length,
        cellIds: resolvedIds,
        mixedFields: []
      };
    }

    if (soleKind === 'cable') {
      const mixedFields: string[] = [];
      const first = cableItems[0];
      if (!first) {
        return {
          mode: 'cable',
          selectedCount: resolvedIds.length,
          cellIds: resolvedIds,
          mixedFields: [],
          cableValues: { cableId: '', signalType: 'OTHER', lengthInput: '' }
        };
      }

      const allSame = <T>(getter: (c: CableEntity) => T): boolean =>
        cableItems.every((c) => getter(c) === getter(first));

      const sameCableId = allSame((c) => c.cableId);
      if (!sameCableId) mixedFields.push('cableId');

      const sameSignal = allSame((c) => c.signalType);
      if (!sameSignal) mixedFields.push('signalType');

      const sameLength = allSame((c) => c.formattedLength);
      if (!sameLength) mixedFields.push('lengthInput');

      return {
        mode: 'cable',
        selectedCount: cableItems.length,
        cellIds: resolvedIds,
        mixedFields,
        cableValues: {
          cableId: sameCableId ? first.cableId : '',
          signalType: sameSignal ? first.signalType : '',
          lengthInput: sameLength ? first.formattedLength : ''
        }
      };
    }

    // 'equipment' or 'fixture'
    const mixedFields: string[] = [];
    const first = eqItems[0]!;
    const allSameEq = <T>(getter: (e: EquipmentEntity) => T): boolean =>
      eqItems.every((e) => getter(e) === getter(first));

    const checkEqField = <T>(fieldName: string, getter: (e: EquipmentEntity) => T): boolean => {
      const same = allSameEq(getter);
      if (!same) mixedFields.push(fieldName);
      return same;
    };

    const sameRole = checkEqField('role', (e) => e.role);
    const sameMake = checkEqField('make', (e) => e.make);
    const sameModel = checkEqField('model', (e) => e.model);
    const sameWatts = checkEqField('wattage', (e) => e.wattage);
    const sameWeight = checkEqField('weight', (e) => e.weight);
    const sameIp = checkEqField('ip', (e) => e.ip);
    const sameColor = checkEqField('laneColor', (e) => e.laneColor);
    const sameCaption = checkEqField('showCaption', (e) => e.showCaption);
    const sameOrigin = checkEqField('origin', (e) => e.origin);

    const originVal: ShapeOrigin | 'mixed' = sameOrigin ? first.origin : 'mixed';
    const equipmentValues: NonNullable<SelectionInspectorState['equipmentValues']> = {
      role: sameRole ? first.role : '',
      make: sameMake ? first.make : '',
      model: sameModel ? first.model : '',
      wattage: sameWatts ? String(first.wattage) : '',
      weight: sameWeight ? String(first.weight) : '',
      ip: sameIp ? first.ip : '',
      laneColor: sameColor ? first.laneColor : '#f5f5f5',
      showCaption: sameCaption ? first.showCaption : false,
      origin: originVal,
      portsIn: eqItems.length === 1 ? first.portsIn.map((p) => ({ ...p })) : [],
      portsOut: eqItems.length === 1 ? first.portsOut.map((p) => ({ ...p })) : []
    };

    if (soleKind === 'equipment') {
      return {
        mode: 'equipment',
        selectedCount: eqItems.length,
        cellIds: resolvedIds,
        mixedFields,
        equipmentValues
      };
    }

    const sameFid = checkEqField('fixtureId', (e) => e.fixtureId);
    const sameDmxMode = checkEqField('dmxMode', (e) => e.dmxMode);
    const sameFootprint = checkEqField('dmxFootprint', (e) => e.dmxFootprint);
    const sameUniverse = checkEqField('dmxUniverse', (e) => e.dmxUniverse);
    const sameChannel = checkEqField('dmxChannel', (e) => e.dmxChannel);

    return {
      mode: 'fixture',
      selectedCount: eqItems.length,
      cellIds: resolvedIds,
      mixedFields,
      equipmentValues,
      fixtureValues: {
        fixtureId: sameFid ? first.fixtureId : '',
        dmxMode: sameDmxMode ? first.dmxMode : '',
        dmxFootprint: sameFootprint ? String(first.dmxFootprint) : '',
        dmxUniverse: sameUniverse ? String(first.dmxUniverse) : '',
        dmxChannel: sameChannel ? String(first.dmxChannel) : ''
      }
    };
  }

  provisionSelection(kind: 'equipment' | 'fixture', groupFirst = false): number {
    const settings = this.getSettings();
    const selectedIds = this.graph.getSelectedCellIds();
    if (selectedIds.length === 0) return 0;

    const candidateCells = selectedIds
      .map((id) => this.graph.getCell(id))
      .filter(
        (c): c is GraphCellSnapshot =>
          c !== null &&
          c.isVertex &&
          !c.attributes[AV_ATTRS.part] &&
          !this.isScheduleOrScheduleDescendant(c, settings.cableScheduleMode)
      );

    if (candidateCells.length === 0) return 0;

    let provisionedCount = 0;

    this.graph.batchTransaction(() => {
      const usedFids =
        kind === 'fixture'
          ? new Set(
              this.getFixtures()
                .map((f) => f.fixtureId.trim().toLowerCase())
                .filter(Boolean)
            )
          : new Set<string>();

      if (groupFirst) {
        const targetId =
          candidateCells.length > 1
            ? this.graph.groupCells(candidateCells.map((c) => c.id))
            : candidateCells[0]!.id;

        stripDecorativeChildrenMetadata(this.graph, targetId);
        const targetCell = this.graph.getCell(targetId);
        if (targetCell) {
          this.provisionSingleCustomVertex(targetCell, kind, settings, usedFids);
          this.graph.setSelectedCellIds([targetId]);
          provisionedCount = 1;
        }
      } else {
        for (const cell of candidateCells) {
          if (cell.childIds.length > 0 && cell.attributes[AV_ATTRS.origin] !== 'block') {
            stripDecorativeChildrenMetadata(this.graph, cell.id);
          }
          const fresh = this.graph.getCell(cell.id);
          if (fresh) {
            this.provisionSingleCustomVertex(fresh, kind, settings, usedFids);
            provisionedCount += 1;
          }
        }
      }

      this.autoRefreshSchedulesIfEnabled(settings);
    });

    if (provisionedCount > 0) {
      this.emit();
    }
    return provisionedCount;
  }

  applyEquipmentPatch(cellIds: string[], patch: EquipmentPatchInput): void {
    if (cellIds.length === 0) return;
    const settings = this.getSettings();
    const signalTypes = this.getSignalTypes();
    const scan = scanActivePage(this.graph, this.catalogService, settings, signalTypes);

    this.graph.batchTransaction(() => {
      for (const rawId of cellIds) {
        const targetId = scan.ownerEquipmentIdByChildId.get(rawId) ?? rawId;
        const existing = scan.equipmentById.get(targetId);
        if (!existing) continue;

        const nextMake = patch.make !== undefined ? patch.make.trim() : existing.make;
        const nextModel = patch.model !== undefined ? patch.model.trim() : existing.model;
        let nextDmxMode = patch.dmxMode !== undefined ? patch.dmxMode.trim() : existing.dmxMode;
        let nextFootprint =
          patch.dmxFootprint !== undefined && Number.isFinite(patch.dmxFootprint)
            ? Math.max(1, Math.trunc(patch.dmxFootprint))
            : existing.dmxFootprint;

        // If DMX Mode changed without an explicit footprint override, look up mode footprint in Catalog
        if (patch.dmxMode !== undefined && patch.dmxFootprint === undefined && existing.kind === 'fixture') {
          const profile = this.catalogService.findProfileByModel(nextModel, nextMake);
          const matchedMode = profile?.dmxModes?.find(
            (m) => m.name.toLowerCase() === nextDmxMode.toLowerCase()
          );
          if (matchedMode) {
            nextFootprint = Math.max(1, Math.trunc(matchedMode.footprint));
            nextDmxMode = matchedMode.name;
          }
        }

        const updated: EquipmentEntity = {
          ...existing,
          role: patch.role !== undefined ? patch.role : existing.role,
          make: nextMake,
          model: nextModel,
          wattage:
            patch.wattage !== undefined && Number.isFinite(patch.wattage)
              ? Math.max(0, Math.round(patch.wattage * 100) / 100)
              : existing.wattage,
          weight:
            patch.weight !== undefined && Number.isFinite(patch.weight)
              ? Math.max(0, Math.round(patch.weight * 100) / 100)
              : existing.weight,
          ip: patch.ip !== undefined ? patch.ip.trim() : existing.ip,
          laneColor: patch.laneColor !== undefined ? patch.laneColor : existing.laneColor,
          showCaption:
            patch.showCaption !== undefined ? patch.showCaption : existing.showCaption,
          fixtureId:
            patch.fixtureId !== undefined ? patch.fixtureId.trim() : existing.fixtureId,
          dmxMode: nextDmxMode,
          dmxFootprint: existing.kind === 'fixture' ? Math.max(1, nextFootprint) : 0,
          dmxUniverse:
            patch.dmxUniverse !== undefined && Number.isFinite(patch.dmxUniverse)
              ? Math.trunc(patch.dmxUniverse)
              : existing.dmxUniverse,
          dmxChannel:
            patch.dmxChannel !== undefined && Number.isFinite(patch.dmxChannel)
              ? Math.trunc(patch.dmxChannel)
              : existing.dmxChannel
        };

        syncEntityShape(this.graph, updated, settings);
      }

      this.autoRefreshSchedulesIfEnabled(settings);
    });

    this.emit();
  }

  applyCablePatch(cellIds: string[], patch: CablePatchInput): void {
    if (cellIds.length === 0) return;
    const settings = this.getSettings();
    const signalTypes = this.getSignalTypes();
    const signalMap = new Map<string, SignalTypeStyle>(
      signalTypes.map((s) => [s.key.toUpperCase(), s])
    );
    const scan = scanActivePage(this.graph, this.catalogService, settings, signalTypes);

    this.graph.batchTransaction(() => {
      for (const cellId of cellIds) {
        const cell = this.graph.getCell(cellId);
        if (!cell || !cell.isEdge) continue;

        const currentCable = scan.cableById.get(cellId);
        const nextCableId =
          patch.cableId !== undefined
            ? patch.cableId.trim()
            : (currentCable?.cableId ?? '');

        let nextSignalType = currentCable?.signalType ?? 'OTHER';
        if (patch.signalType !== undefined) {
          const requested = patch.signalType.trim();
          const matched = signalMap.get(requested.toUpperCase());
          nextSignalType = matched ? matched.key : requested.toUpperCase() || 'OTHER';
        }

        let nextLengthValue = currentCable?.lengthValue ?? null;
        let nextFormattedLength = currentCable?.formattedLength ?? '';

        if (patch.lengthInput !== undefined) {
          const trimmedLen = patch.lengthInput.trim();
          if (trimmedLen === '') {
            nextLengthValue = null;
            nextFormattedLength = '';
          } else {
            const parsed = parseLengthInput(trimmedLen, settings.unit);
            if (parsed) {
              nextLengthValue = convertLength(parsed.value, parsed.unit, settings.unit);
              nextFormattedLength = formatLength(nextLengthValue, settings.unit);
            }
          }
        }

        const matchedStyle =
          patch.signalType !== undefined || currentCable !== undefined
            ? signalMap.get(nextSignalType.toUpperCase())
            : undefined;

        syncCableEdgeVisuals(
          this.graph,
          cellId,
          {
            cableId: nextCableId,
            signalType: nextSignalType,
            formattedLength: nextFormattedLength,
            lengthValue: nextLengthValue,
            unit: settings.unit
          },
          matchedStyle
        );
      }

      this.autoRefreshSchedulesIfEnabled(settings);
    });

    this.emit();
  }

  updateEquipmentPorts(cellId: string, portsIn: PortSpec[], portsOut: PortSpec[]): void {
    const settings = this.getSettings();
    const signalTypes = this.getSignalTypes();
    const scan = scanActivePage(this.graph, this.catalogService, settings, signalTypes);
    const targetId = scan.ownerEquipmentIdByChildId.get(cellId) ?? cellId;
    const entity = scan.equipmentById.get(targetId);
    if (!entity) return;

    this.graph.batchTransaction(() => {
      if (entity.origin === 'block') {
        syncBlockPortsNonDestructive(this.graph, targetId, portsIn, portsOut);
      } else {
        syncEntityShape(
          this.graph,
          {
            ...entity,
            portsIn: portsIn.map((p) => ({ ...p, direction: 'in' })),
            portsOut: portsOut.map((p) => ({ ...p, direction: 'out' }))
          },
          settings
        );
      }

      this.autoRefreshSchedulesIfEnabled(settings);
    });

    this.emit();
  }

  getCatalog(): DeviceProfile[] {
    return this.catalogService.getCatalog();
  }

  saveProfile(profile: Omit<DeviceProfile, 'id'> & { id?: string }): DeviceProfile {
    const saved = this.catalogService.saveProfile(profile);
    this.emit();
    return saved;
  }

  deleteProfile(profileId: string): void {
    this.catalogService.deleteProfile(profileId);
    this.emit();
  }

  resetBuiltInProfiles(): void {
    this.catalogService.resetBuiltInProfiles();
    this.emit();
  }

  exportCatalogJson(): string {
    return this.catalogService.exportCatalogJson();
  }

  importCatalogJson(jsonText: string, mode: 'merge' | 'replace' = 'merge'): { imported: number } {
    const res = this.catalogService.importCatalogJson(jsonText, mode);
    this.emit();
    return res;
  }

  placeFromProfile(profileId: string, options?: { dmxMode?: string }): string | null {
    const profile = this.catalogService.getProfileById(profileId);
    if (!profile) return null;

    const settings = this.getSettings();
    const pt = this.getStaggeredCanvasPoint();

    const portsIn: PortSpec[] = profile.portsIn.map((name, i) => ({
      id: `in-${i + 1}`,
      name,
      direction: 'in'
    }));
    const portsOut: PortSpec[] = profile.portsOut.map((name, i) => ({
      id: `out-${i + 1}`,
      name,
      direction: 'out'
    }));

    let insertedId = '';

    this.graph.batchTransaction(() => {
      if (profile.kind === 'fixture') {
        const modes = profile.dmxModes ?? [{ name: 'Standard', footprint: 1 }];
        const requestedMode = options?.dmxMode ?? profile.defaultDmxMode ?? modes[0]!.name;
        const activeMode =
          modes.find((m) => m.name.toLowerCase() === requestedMode.toLowerCase()) ?? modes[0]!;

        const existingFixtures = this.getFixtures();
        const usedFids = new Set(
          existingFixtures.map((f) => f.fixtureId.trim().toLowerCase()).filter(Boolean)
        );
        const nextFid = this.allocateNextFixtureId(usedFids);

        insertedId = insertGeneratedFixtureSymbol(
          this.graph,
          {
            x: pt.x,
            y: pt.y,
            shapeKind: profile.fixtureShape ?? 'ellipse',
            role: profile.defaultRole || profile.model,
            make: profile.make,
            model: profile.model,
            wattage: profile.wattage,
            weight: profile.weight,
            ip: '',
            fillColor: profile.color || '#dae8fc',
            strokeColor: profile.strokeColor,
            portsIn,
            portsOut,
            fixtureId: nextFid,
            dmxMode: activeMode.name,
            dmxFootprint: activeMode.footprint,
            dmxUniverse: 1,
            dmxChannel: 1
          },
          settings
        );
      } else {
        insertedId = insertGeneratedEquipmentBlock(
          this.graph,
          {
            x: pt.x,
            y: pt.y,
            role: profile.defaultRole || profile.model,
            make: profile.make,
            model: profile.model,
            wattage: profile.wattage,
            weight: profile.weight,
            ip: '',
            laneColor: profile.color || '#f5f5f5',
            portsIn,
            portsOut
          },
          settings
        );
      }

      this.graph.setSelectedCellIds([insertedId]);
      this.autoRefreshSchedulesIfEnabled(settings);
    });

    this.emit();
    return insertedId;
  }

  buildCustomEquipmentBlock(input: CustomEquipmentBuildInput): string {
    const settings = this.getSettings();
    const pt = this.getStaggeredCanvasPoint();
    const portsIn = this.parsePortShorthand(input.portsInText, 'in');
    const portsOut = this.parsePortShorthand(input.portsOutText, 'out');

    if (input.saveToCatalog && input.model.trim()) {
      this.catalogService.saveProfile({
        category: input.category ?? 'other',
        kind: 'equipment',
        make: input.make.trim(),
        model: input.model.trim(),
        defaultRole: input.role.trim() || input.model.trim(),
        wattage: Math.max(0, Number(input.wattage) || 0),
        weight: Math.max(0, Number(input.weight) || 0),
        color: input.laneColor || '#f5f5f5',
        portsIn: portsIn.map((p) => p.name),
        portsOut: portsOut.map((p) => p.name),
        builtIn: false
      });
    }

    let insertedId = '';
    this.graph.batchTransaction(() => {
      insertedId = insertGeneratedEquipmentBlock(
        this.graph,
        {
          x: pt.x,
          y: pt.y,
          role: input.role.trim() || input.model.trim() || 'Equipment',
          make: input.make.trim(),
          model: input.model.trim(),
          wattage: Math.max(0, Number(input.wattage) || 0),
          weight: Math.max(0, Number(input.weight) || 0),
          ip: input.ip?.trim() ?? '',
          laneColor: input.laneColor || '#f5f5f5',
          portsIn,
          portsOut
        },
        settings
      );

      this.graph.setSelectedCellIds([insertedId]);
      this.autoRefreshSchedulesIfEnabled(settings);
    });

    this.emit();
    return insertedId;
  }

  syncCanvasFromProfile(profileId: string): number {
    const profile = this.catalogService.getProfileById(profileId);
    if (!profile) return 0;

    const settings = this.getSettings();
    const signalTypes = this.getSignalTypes();
    const scan = scanActivePage(this.graph, this.catalogService, settings, signalTypes);

    const targetModel = profile.model.trim().toLowerCase();
    const targetMake = profile.make.trim().toLowerCase();

    const matchingEntities = scan.equipment.filter((e) => {
      if (e.model.trim().toLowerCase() !== targetModel) return false;
      if (targetMake && e.make.trim() && e.make.trim().toLowerCase() !== targetMake) {
        return false;
      }
      return true;
    });

    if (matchingEntities.length === 0) return 0;

    const reconcilePortSpecsPreservingIds = (
      existing: readonly PortSpec[],
      profileNames: readonly string[],
      direction: 'in' | 'out'
    ): PortSpec[] => {
      const usedIds = new Set<string>();
      return profileNames.map((name, idx) => {
        const bySameIndex = existing[idx];
        const bySameName = existing.find(
          (p) => p.name.toLowerCase() === name.toLowerCase() && !usedIds.has(p.id)
        );
        const chosen =
          bySameName ?? (bySameIndex && !usedIds.has(bySameIndex.id) ? bySameIndex : undefined);
        let id = chosen ? chosen.id : `${direction}-sync-${idx + 1}`;
        while (usedIds.has(id)) {
          id = `${id}-${idx + 1}`;
        }
        usedIds.add(id);
        return {
          id,
          name,
          direction
        };
      });
    };

    this.graph.batchTransaction(() => {
      for (const entity of matchingEntities) {
        const syncedPortsIn = reconcilePortSpecsPreservingIds(
          entity.portsIn,
          profile.portsIn,
          'in'
        );
        const syncedPortsOut = reconcilePortSpecsPreservingIds(
          entity.portsOut,
          profile.portsOut,
          'out'
        );

        let nextMode = entity.dmxMode;
        let nextFootprint = entity.dmxFootprint;
        if (entity.kind === 'fixture' && profile.dmxModes && profile.dmxModes.length > 0) {
          const matchedMode =
            profile.dmxModes.find(
              (m) => m.name.toLowerCase() === entity.dmxMode.toLowerCase()
            ) ??
            profile.dmxModes.find(
              (m) => m.name === profile.defaultDmxMode
            ) ??
            profile.dmxModes[0]!;
          nextMode = matchedMode.name;
          nextFootprint = matchedMode.footprint;
        }

        syncEntityShape(
          this.graph,
          {
            ...entity,
            make: profile.make,
            model: profile.model,
            wattage: profile.wattage,
            weight: profile.weight,
            laneColor: profile.color || entity.laneColor,
            portsIn: syncedPortsIn,
            portsOut: syncedPortsOut,
            dmxMode: nextMode,
            dmxFootprint: nextFootprint
          },
          settings
        );
      }

      this.autoRefreshSchedulesIfEnabled(settings);
    });

    this.emit();
    return matchingEntities.length;
  }

  parsePortShorthand(portText: string, direction: 'in' | 'out'): PortSpec[] {
    return parsePortShorthandText(portText, direction);
  }

  getEquipmentList(): EquipmentEntity[] {
    const settings = this.getSettings();
    const signalTypes = this.getSignalTypes();
    return scanActivePage(this.graph, this.catalogService, settings, signalTypes).equipment;
  }

  getFixtures(): EquipmentEntity[] {
    return this.getEquipmentList().filter((e) => e.kind === 'fixture');
  }

  getCables(): CableEntity[] {
    const settings = this.getSettings();
    const signalTypes = this.getSignalTypes();
    return scanActivePage(this.graph, this.catalogService, settings, signalTypes).cables;
  }

  getCablePullBuckets(): CablePullBucket[] {
    const settings = this.getSettings();
    const signalTypes = this.getSignalTypes();
    const scan = scanActivePage(this.graph, this.catalogService, settings, signalTypes);
    return buildCablePullBuckets(scan.cables, signalTypes);
  }

  getSignalTypes(): SignalTypeStyle[] {
    const settings = this.getSettings();
    return this.catalogService.getMergedSignalTypes(settings.customSignalTypes);
  }

  saveCustomSignalType(style: SignalTypeStyle): void {
    const clean = sanitizeSignalTypeStyle(style);
    if (!clean) {
      throw new Error('Invalid Signal Type style specification.');
    }
    const settings = this.getSettings();
    const isBuiltIn = BUILT_IN_SIGNAL_TYPES.some((b) => b.key === clean.key);
    const nextCustom: Record<string, SignalTypeStyle> = {
      ...settings.customSignalTypes,
      [clean.key]: { ...clean, builtIn: isBuiltIn }
    };

    this.graph.batchTransaction(() => {
      const updatedSettings = this.updateSettings({ customSignalTypes: nextCustom });
      const mergedSignals = this.catalogService.getMergedSignalTypes(
        updatedSettings.customSignalTypes
      );
      const updatedStyle = mergedSignals.find((s) => s.key === clean.key);
      if (updatedStyle) {
        const scan = scanActivePage(
          this.graph,
          this.catalogService,
          updatedSettings,
          mergedSignals
        );
        for (const cable of scan.cables) {
          if (cable.signalType.toUpperCase() === clean.key) {
            syncCableEdgeVisuals(
              this.graph,
              cable.cellId,
              {
                cableId: cable.cableId,
                signalType: cable.signalType,
                formattedLength: cable.formattedLength,
                lengthValue: cable.lengthValue,
                unit: updatedSettings.unit
              },
              updatedStyle
            );
          }
        }
      }
    });

    this.emit();
  }

  deleteCustomSignalType(key: string): void {
    const normKey = key.trim().toUpperCase();
    if (!normKey) return;
    const settings = this.getSettings();
    if (!(normKey in settings.customSignalTypes)) return;
    const nextCustom = { ...settings.customSignalTypes };
    delete nextCustom[normKey];
    this.updateSettings({ customSignalTypes: nextCustom });
  }

  getStockLengthPresets(): number[] {
    const settings = this.getSettings();
    return settings.unit === 'm' ? [...STOCK_LENGTHS_M] : [...STOCK_LENGTHS_FT];
  }

  applyStockLengthToSelection(lengthInDiagramUnit: number): number {
    if (!Number.isFinite(lengthInDiagramUnit) || lengthInDiagramUnit <= 0) {
      return 0;
    }
    const settings = this.getSettings();
    const edgeIds = this.graph
      .getSelectedCellIds()
      .filter((id) => this.graph.getCell(id)?.isEdge === true);

    if (edgeIds.length === 0) return 0;
    this.applyCablePatch(edgeIds, {
      lengthInput: `${lengthInDiagramUnit}${settings.unit}`
    });
    return edgeIds.length;
  }

  autoNumberSelectedCables(prefix: string, startNumber: number): number {
    const edgeIds = this.graph
      .getSelectedCellIds()
      .filter((id) => this.graph.getCell(id)?.isEdge === true);
    if (edgeIds.length === 0) return 0;

    const settings = this.getSettings();
    const signalTypes = this.getSignalTypes();
    const signalMap = new Map<string, SignalTypeStyle>(
      signalTypes.map((s) => [s.key.toUpperCase(), s])
    );
    const scan = scanActivePage(this.graph, this.catalogService, settings, signalTypes);
    const start = Number.isFinite(startNumber) ? Math.trunc(startNumber) : 1;

    this.graph.batchTransaction(() => {
      edgeIds.forEach((edgeId, idx) => {
        const currentCable = scan.cableById.get(edgeId);
        const nextSignalType = currentCable?.signalType ?? 'OTHER';
        syncCableEdgeVisuals(
          this.graph,
          edgeId,
          {
            cableId: `${prefix}${start + idx}`,
            signalType: nextSignalType,
            formattedLength: currentCable?.formattedLength ?? '',
            lengthValue: currentCable?.lengthValue ?? null,
            unit: settings.unit
          },
          currentCable ? signalMap.get(nextSignalType.toUpperCase()) : undefined
        );
      });

      this.autoRefreshSchedulesIfEnabled(settings);
    });

    this.emit();
    return edgeIds.length;
  }

  autoTagNewEdges(
    edgeIds: string[],
    signalTypeKey: string,
    defaultLengthInput?: string
  ): void {
    const validEdgeIds = edgeIds.filter((id) => this.graph.getCell(id)?.isEdge === true);
    if (validEdgeIds.length === 0) return;
    const patch: CablePatchInput = {
      signalType: signalTypeKey
    };
    if (defaultLengthInput !== undefined && defaultLengthInput.trim() !== '') {
      patch.lengthInput = defaultLengthInput;
    }
    this.applyCablePatch(validEdgeIds, patch);
  }

  selectAndHighlightCables(signalType: string, formattedLength?: string): number {
    const targetSig = signalType.trim().toUpperCase();
    const cables = this.getCables();
    const matchedIds = cables
      .filter((c) => {
        if (c.signalType.toUpperCase() !== targetSig) return false;
        if (formattedLength === undefined) return true;
        const cLen = c.formattedLength || 'Unset';
        return cLen === formattedLength;
      })
      .map((c) => c.cellId);

    this.selectAndHighlightCells(matchedIds);
    return matchedIds.length;
  }

  autoNumberLightingIds(options: AutoIdOptions): number {
    const settings = this.getSettings();
    const signalTypes = this.getSignalTypes();
    const scan = scanActivePage(this.graph, this.catalogService, settings, signalTypes);
    const selectedIds = this.graph.getSelectedCellIds();
    const allFixtures = scan.equipment.filter((e) => e.kind === 'fixture');
    const targetFixtures = resolveTargetFixtures(
      allFixtures,
      selectedIds,
      scan.ownerEquipmentIdByChildId
    );
    if (targetFixtures.length === 0) return 0;

    let count = 0;
    this.graph.batchTransaction(() => {
      count = executeAutoNumberLightingIds(
        this.graph,
        targetFixtures,
        selectedIds,
        options,
        settings
      );
      this.autoRefreshSchedulesIfEnabled(settings);
    });

    this.emit();
    return count;
  }

  autoPatchDmx(options: AutoPatchOptions): number {
    const settings = this.getSettings();
    const signalTypes = this.getSignalTypes();
    const scan = scanActivePage(this.graph, this.catalogService, settings, signalTypes);
    const selectedIds = this.graph.getSelectedCellIds();
    const allFixtures = scan.equipment.filter((e) => e.kind === 'fixture');
    const targetFixtures = resolveTargetFixtures(
      allFixtures,
      selectedIds,
      scan.ownerEquipmentIdByChildId
    );
    if (targetFixtures.length === 0) return 0;

    let count = 0;
    this.graph.batchTransaction(() => {
      count = executeAutoPatchDmx(
        this.graph,
        targetFixtures,
        selectedIds,
        options,
        settings
      );
      this.autoRefreshSchedulesIfEnabled(settings);
    });

    this.emit();
    return count;
  }

  runAudit(): AuditFinding[] {
    const settings = this.getSettings();
    const signalTypes = this.getSignalTypes();
    const scan = scanActivePage(this.graph, this.catalogService, settings, signalTypes);
    return auditDiagramEntities(scan.equipment, scan.cables, settings);
  }

  selectAndHighlightCells(cellIds: string[]): void {
    this.graph.setSelectedCellIds(cellIds);
    if (cellIds.length > 0) {
      this.graph.highlightCells(cellIds, '#ef4444');
    } else {
      this.graph.clearHighlights();
    }
    this.emit();
  }

  getActiveScheduleKinds(): ScheduleKind[] {
    return this.getActiveScheduleKindsInternal(this.getSettings());
  }

  insertOrRefreshSchedule(kind: ScheduleKind): string {
    const settings = this.getSettings();
    const signalTypes = this.getSignalTypes();
    const scan = scanActivePage(this.graph, this.catalogService, settings, signalTypes);

    const scheduleCellId = upsertScheduleVertexOnPage(
      this.graph,
      kind,
      {
        equipment: scan.equipment,
        cables: scan.cables,
        signalTypes
      },
      settings
    );

    this.emit();
    return scheduleCellId;
  }

  refreshAllActiveSchedules(): void {
    const settings = this.getSettings();
    const activeKinds = this.getActiveScheduleKindsInternal(settings);
    if (activeKinds.length === 0) return;

    this.graph.batchTransaction(() => {
      this.refreshSchedulesForKinds(activeKinds, settings);
    });
    this.emit();
  }

  exportScheduleCsv(kind: ScheduleKind): { filename: string; csv: string } {
    const settings = this.getSettings();
    const signalTypes = this.getSignalTypes();
    const scan = scanActivePage(this.graph, this.catalogService, settings, signalTypes);
    return renderScheduleCsv(
      kind,
      {
        equipment: scan.equipment,
        cables: scan.cables,
        signalTypes
      },
      settings
    );
  }

  private getActiveScheduleKindsInternal(settings: DiagramSettings): ScheduleKind[] {
    const map = findScheduleCellsOnPage(this.graph, settings);
    return Array.from(map.keys());
  }

  private refreshSchedulesForKinds(
    kinds: readonly ScheduleKind[],
    settings: DiagramSettings
  ): void {
    if (kinds.length === 0) return;
    const signalTypes = this.catalogService.getMergedSignalTypes(settings.customSignalTypes);
    const scan = scanActivePage(this.graph, this.catalogService, settings, signalTypes);

    for (const kind of kinds) {
      upsertScheduleVertexOnPage(
        this.graph,
        kind,
        {
          equipment: scan.equipment,
          cables: scan.cables,
          signalTypes
        },
        settings
      );
    }
  }

  private autoRefreshSchedulesIfEnabled(settings: DiagramSettings): void {
    if (!settings.autoUpdateSchedules) return;
    const activeKinds = this.getActiveScheduleKindsInternal(settings);
    if (activeKinds.length > 0) {
      this.refreshSchedulesForKinds(activeKinds, settings);
    }
  }

  private isScheduleOrScheduleDescendant(
    cell: GraphCellSnapshot,
    cableScheduleMode: DiagramSettings['cableScheduleMode']
  ): boolean {
    let curr: GraphCellSnapshot | null = cell;
    const visited = new Set<string>();
    while (curr && !visited.has(curr.id)) {
      visited.add(curr.id);
      if (detectScheduleKind(curr, cableScheduleMode) !== null) {
        return true;
      }
      curr = curr.parentId ? this.graph.getCell(curr.parentId) : null;
    }
    return false;
  }

  private allocateNextFixtureId(usedLowercaseFids: Set<string>): string {
    let candidate = Math.max(1, usedLowercaseFids.size + 1);
    while (usedLowercaseFids.has(String(candidate))) {
      candidate += 1;
    }
    const assigned = String(candidate);
    usedLowercaseFids.add(assigned);
    return assigned;
  }

  private provisionSingleCustomVertex(
    cell: GraphCellSnapshot,
    kind: 'equipment' | 'fixture',
    settings: DiagramSettings,
    usedLowercaseFids?: Set<string>
  ): void {
    const plainText = stripHtmlToText(cell.attributes[AV_ATTRS.label] ?? cell.valueText);
    const existingOrigin = cell.attributes[AV_ATTRS.origin];
    const origin: ShapeOrigin =
      existingOrigin === 'block' || existingOrigin === 'symbol' ? existingOrigin : 'custom';

    let resolvedFixtureId = '';
    if (kind === 'fixture') {
      const explicitFid = cell.attributes[AV_ATTRS.fixtureId]?.trim() ?? '';
      if (explicitFid) {
        resolvedFixtureId = explicitFid;
        usedLowercaseFids?.add(explicitFid.toLowerCase());
      } else if (usedLowercaseFids) {
        resolvedFixtureId = this.allocateNextFixtureId(usedLowercaseFids);
      } else {
        resolvedFixtureId = '1';
      }
    }

    const entity: EquipmentEntity = {
      cellId: cell.id,
      kind,
      origin,
      role: cell.attributes[AV_ATTRS.role] ?? (kind === 'equipment' ? plainText : ''),
      make: cell.attributes[AV_ATTRS.make] ?? '',
      model:
        cell.attributes[AV_ATTRS.model] ??
        (kind === 'fixture' ? plainText || 'Custom Fixture' : ''),
      wattage: Math.max(0, Number(cell.attributes[AV_ATTRS.wattage] ?? 0) || 0),
      weight: Math.max(0, Number(cell.attributes[AV_ATTRS.weight] ?? 0) || 0),
      ip: cell.attributes[AV_ATTRS.ip] ?? '',
      laneColor:
        cell.attributes[AV_ATTRS.laneColor] ||
        cell.styleMap['fillColor'] ||
        '#f5f5f5',
      showCaption: cell.attributes[AV_ATTRS.caption] === '1',
      portsIn: [],
      portsOut: [],
      locationPath: 'Unassigned',
      x: cell.geometry.x,
      y: cell.geometry.y,
      fixtureId: resolvedFixtureId,
      dmxMode: kind === 'fixture' ? (cell.attributes[AV_ATTRS.dmxMode] || 'Standard') : '',
      dmxFootprint:
        kind === 'fixture'
          ? Math.max(1, Math.trunc(Number(cell.attributes[AV_ATTRS.dmxFootprint] ?? 1) || 1))
          : 0,
      dmxUniverse:
        kind === 'fixture'
          ? Math.max(1, Math.trunc(Number(cell.attributes[AV_ATTRS.dmxUniverse] ?? 1) || 1))
          : 0,
      dmxChannel:
        kind === 'fixture'
          ? Math.max(1, Math.trunc(Number(cell.attributes[AV_ATTRS.dmxChannel] ?? 1) || 1))
          : 0
    };

    syncEntityShape(this.graph, entity, settings);
  }

  private getStaggeredCanvasPoint(): { x: number; y: number } {
    const base = this.graph.getViewportInsertPoint();
    const defaultParentId = this.graph.getDefaultParentId();
    const topVertices = this.graph
      .getAllPageCells()
      .filter((c) => c.isVertex && c.parentId === defaultParentId);

    let x = base.x;
    let y = base.y;
    for (let attempt = 0; attempt < 25; attempt++) {
      const collides = topVertices.some(
        (c) => Math.abs(c.geometry.x - x) < 20 && Math.abs(c.geometry.y - y) < 20
      );
      if (!collides) break;
      x += 30;
      y += 30;
    }
    return { x, y };
  }

  private emit(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        // Prevent one subscriber error from breaking other listeners
      }
    }
  }
}
