import type { GraphAdapter, GraphCellSnapshot } from '../seam/graph-adapter';
import type { DeviceCatalogService } from './catalog';
import {
  detectEquipmentOrFixtureKind,
  detectScheduleKind,
  parseStoredPortSpecs,
  resolveCableLength,
  resolveCableSignalType,
  resolveEquipmentRole,
  resolveFixtureDmxMetadata,
  resolveShapeOrigin
} from './legacy-migrator';
import { AV_ATTRS } from './schema';
import type {
  CableEntity,
  DiagramSettings,
  EquipmentEntity,
  PortSpec,
  SignalTypeStyle
} from './types';
import { stripHtmlToText } from './utils';

export interface ActivePageScanResult {
  equipment: EquipmentEntity[];
  cables: CableEntity[];
  equipmentById: Map<string, EquipmentEntity>;
  cableById: Map<string, CableEntity>;
  /** Maps any internal `av-part` or decorative child cell ID back to its owning EquipmentEntity cellId */
  ownerEquipmentIdByChildId: Map<string, string>;
}

interface PortTerminalRef {
  equipmentCellId: string;
  portId: string;
  portName: string;
  direction: 'in' | 'out';
}

function getEquipmentEndpointLabel(entity: EquipmentEntity): string {
  if (entity.role.trim()) {
    return entity.role.trim();
  }
  if (entity.kind === 'fixture' && entity.fixtureId.trim()) {
    const modelPart = entity.model.trim() || 'Fixture';
    return `${modelPart} (${entity.fixtureId.trim()})`;
  }
  const makeModel = [entity.make.trim(), entity.model.trim()].filter(Boolean).join(' ');
  return makeModel || 'Unnamed';
}

/**
 * Recursively scans the active page starting from `graph.getDefaultParentId()` at arbitrary depth:
 * - Resolves nested Location paths (`'Outer / Inner'` or `'Unassigned'`)
 * - Skips Schedule cells and internal `av-part` rows
 * - Extracts self-contained and legacy Equipment + Fixture entities with ports
 * - Resolves Cable endpoints whether terminated on a Port child cell or directly on Equipment/Fixture
 */
export function scanActivePage(
  graph: GraphAdapter,
  catalog: DeviceCatalogService,
  settings: DiagramSettings,
  signalTypes: readonly SignalTypeStyle[]
): ActivePageScanResult {
  const defaultParentId = graph.getDefaultParentId();
  const allCells = graph.getAllPageCells();
  const cellMap = new Map<string, GraphCellSnapshot>();
  for (const c of allCells) {
    cellMap.set(c.id, c);
  }
  const defaultParentCell = graph.getCell(defaultParentId);
  if (defaultParentCell) {
    cellMap.set(defaultParentId, defaultParentCell);
  }

  const equipment: EquipmentEntity[] = [];
  const equipmentById = new Map<string, EquipmentEntity>();
  const portLookup = new Map<string, PortTerminalRef>();
  const ownerEquipmentIdByChildId = new Map<string, string>();
  const rawEdges: Array<{ cell: GraphCellSnapshot; enclosingLocationPath: string }> = [];

  const indexEquipmentSubtree = (
    eqCell: GraphCellSnapshot,
    portsInOut: { portsIn: PortSpec[]; portsOut: PortSpec[] }
  ): void => {
    const collectDecorativeDescendants = (parent: GraphCellSnapshot): void => {
      for (const childId of parent.childIds) {
        ownerEquipmentIdByChildId.set(childId, eqCell.id);
        const child = cellMap.get(childId);
        if (child) {
          collectDecorativeDescendants(child);
        }
      }
    };
    collectDecorativeDescendants(eqCell);

    for (const childId of eqCell.childIds) {
      const child = cellMap.get(childId);
      if (!child || !child.isVertex) continue;

      const part = child.attributes[AV_ATTRS.part];
      const plainLabel = stripHtmlToText(child.attributes[AV_ATTRS.label] ?? child.valueText);

      const isInGroup =
        part === 'in-group' ||
        (!part && child.styleMap['shape'] === 'swimlane' && plainLabel.toLowerCase() === 'input');
      const isOutGroup =
        part === 'out-group' ||
        (!part && child.styleMap['shape'] === 'swimlane' && plainLabel.toLowerCase() === 'output');

      if (isInGroup || isOutGroup) {
        const direction: 'in' | 'out' = isInGroup ? 'in' : 'out';
        const targetList = isInGroup ? portsInOut.portsIn : portsInOut.portsOut;
        for (const portCellId of child.childIds) {
          const portCell = cellMap.get(portCellId);
          if (!portCell || !portCell.isVertex) continue;
          const portId = portCell.attributes[AV_ATTRS.portId]?.trim() || portCell.id;
          const portName = stripHtmlToText(
            portCell.attributes[AV_ATTRS.label] ?? portCell.valueText
          );
          const spec: PortSpec = {
            id: portId,
            name: portName || portId,
            direction
          };
          targetList.push(spec);
          portLookup.set(portCell.id, {
            equipmentCellId: eqCell.id,
            portId: spec.id,
            portName: spec.name,
            direction
          });
        }
      } else if (part === 'port-in' || part === 'port-out') {
        const direction: 'in' | 'out' = part === 'port-in' ? 'in' : 'out';
        const portId = child.attributes[AV_ATTRS.portId]?.trim() || child.id;
        const portName = plainLabel || portId;
        const spec: PortSpec = { id: portId, name: portName, direction };
        if (direction === 'in') {
          portsInOut.portsIn.push(spec);
        } else {
          portsInOut.portsOut.push(spec);
        }
        portLookup.set(child.id, {
          equipmentCellId: eqCell.id,
          portId: spec.id,
          portName: spec.name,
          direction
        });
      }
    }
  };

  const buildEquipmentEntity = (
    cell: GraphCellSnapshot,
    kind: 'equipment' | 'fixture',
    locationPath: string,
    absX: number,
    absY: number
  ): EquipmentEntity => {
    const origin = resolveShapeOrigin(cell, kind);
    const make = (cell.attributes[AV_ATTRS.make] ?? '').trim();
    const model = (cell.attributes[AV_ATTRS.model] ?? '').trim();
    const role = resolveEquipmentRole(cell, kind, make);

    const rawWatts = Number(cell.attributes[AV_ATTRS.wattage] ?? 0);
    const wattage = Number.isFinite(rawWatts) && rawWatts >= 0 ? Math.round(rawWatts * 100) / 100 : 0;

    const rawWeight = Number(cell.attributes[AV_ATTRS.weight] ?? 0);
    const weight = Number.isFinite(rawWeight) && rawWeight >= 0 ? Math.round(rawWeight * 100) / 100 : 0;

    const ip = (cell.attributes[AV_ATTRS.ip] ?? '').trim();
    const laneColor =
      cell.attributes[AV_ATTRS.laneColor]?.trim() ||
      cell.styleMap['fillColor'] ||
      '#f5f5f5';
    const showCaption = cell.attributes[AV_ATTRS.caption] === '1';

    const portsFromChildren: { portsIn: PortSpec[]; portsOut: PortSpec[] } = {
      portsIn: [],
      portsOut: []
    };
    indexEquipmentSubtree(cell, portsFromChildren);

    const portsIn =
      portsFromChildren.portsIn.length > 0 || origin === 'block'
        ? portsFromChildren.portsIn
        : parseStoredPortSpecs(cell.attributes[AV_ATTRS.portsIn], 'in');

    const portsOut =
      portsFromChildren.portsOut.length > 0 || origin === 'block'
        ? portsFromChildren.portsOut
        : parseStoredPortSpecs(cell.attributes[AV_ATTRS.portsOut], 'out');

    const dmx =
      kind === 'fixture'
        ? resolveFixtureDmxMetadata(cell, make, model, catalog)
        : {
            fixtureId: '',
            dmxMode: '',
            dmxFootprint: 0,
            dmxUniverse: 0,
            dmxChannel: 0
          };

    return {
      cellId: cell.id,
      kind,
      origin,
      role,
      make,
      model,
      wattage,
      weight,
      ip,
      laneColor,
      showCaption,
      portsIn,
      portsOut,
      locationPath,
      x: absX,
      y: absY,
      fixtureId: dmx.fixtureId,
      dmxMode: dmx.dmxMode,
      dmxFootprint: dmx.dmxFootprint,
      dmxUniverse: dmx.dmxUniverse,
      dmxChannel: dmx.dmxChannel
    };
  };

  const visited = new Set<string>();

  const visitContainerChildren = (
    childIds: readonly string[],
    locationSegments: readonly string[],
    offsetX: number,
    offsetY: number
  ): void => {
    const currentLocationPath =
      locationSegments.length > 0 ? locationSegments.join(' / ') : 'Unassigned';

    for (const childId of childIds) {
      if (visited.has(childId)) continue;
      visited.add(childId);

      const cell = cellMap.get(childId);
      if (!cell) continue;

      if (cell.isEdge) {
        rawEdges.push({ cell, enclosingLocationPath: currentLocationPath });
        continue;
      }

      if (!cell.isVertex) continue;

      // Skip Schedules and their child cells completely
      if (detectScheduleKind(cell, settings.cableScheduleMode) !== null) {
        continue;
      }

      // Skip orphaned internal av-part vertices
      if (cell.attributes[AV_ATTRS.part]) {
        continue;
      }

      const absX = offsetX + cell.geometry.x;
      const absY = offsetY + cell.geometry.y;

      const entityKind = detectEquipmentOrFixtureKind(cell);
      if (entityKind !== null) {
        const entity = buildEquipmentEntity(
          cell,
          entityKind,
          currentLocationPath,
          absX,
          absY
        );
        equipment.push(entity);
        equipmentById.set(entity.cellId, entity);
        // Recursively collect any edges parented inside Equipment subtrees (e.g. port-to-port jumpers in out-group or custom groups)
        const collectInnerEdges = (parentCell: GraphCellSnapshot): void => {
          for (const innerId of parentCell.childIds) {
            const inner = cellMap.get(innerId);
            if (!inner) continue;
            if (inner.isEdge && !visited.has(inner.id)) {
              visited.add(inner.id);
              rawEdges.push({ cell: inner, enclosingLocationPath: currentLocationPath });
            } else if (inner.childIds.length > 0) {
              collectInnerEdges(inner);
            }
          }
        };
        collectInnerEdges(cell);
        continue;
      }

      // Non-Equipment, non-Schedule vertex: if it encloses children, recurse as a Location container
      if (cell.childIds.length > 0) {
        const containerName = stripHtmlToText(
          cell.attributes[AV_ATTRS.label] ?? cell.valueText
        );
        const nextSegments = containerName
          ? [...locationSegments, containerName]
          : locationSegments;
        visitContainerChildren(cell.childIds, nextSegments, absX, absY);
      }
    }
  };

  const topLevelChildIds = defaultParentCell
    ? defaultParentCell.childIds
    : allCells.filter((c) => c.parentId === defaultParentId).map((c) => c.id);

  visitContainerChildren(topLevelChildIds, [], 0, 0);

  const resolveTerminal = (
    terminalCellId: string | null
  ): { equipmentLabel: string; portName: string; equipmentEntity: EquipmentEntity | null } => {
    if (!terminalCellId) {
      return { equipmentLabel: '', portName: '', equipmentEntity: null };
    }

    const portRef = portLookup.get(terminalCellId);
    if (portRef) {
      const eq = equipmentById.get(portRef.equipmentCellId) ?? null;
      return {
        equipmentLabel: eq ? getEquipmentEndpointLabel(eq) : '',
        portName: portRef.portName,
        equipmentEntity: eq
      };
    }

    const directEq = equipmentById.get(terminalCellId);
    if (directEq) {
      return {
        equipmentLabel: getEquipmentEndpointLabel(directEq),
        portName: '',
        equipmentEntity: directEq
      };
    }

    const ownerEqId = ownerEquipmentIdByChildId.get(terminalCellId);
    if (ownerEqId) {
      const ownerEq = equipmentById.get(ownerEqId) ?? null;
      return {
        equipmentLabel: ownerEq ? getEquipmentEndpointLabel(ownerEq) : '',
        portName: '',
        equipmentEntity: ownerEq
      };
    }

    const rawVertex = cellMap.get(terminalCellId);
    if (rawVertex) {
      const plain = stripHtmlToText(
        rawVertex.attributes[AV_ATTRS.label] ?? rawVertex.valueText
      );
      return {
        equipmentLabel: plain,
        portName: '',
        equipmentEntity: null
      };
    }

    return { equipmentLabel: '', portName: '', equipmentEntity: null };
  };

  const cables: CableEntity[] = [];
  const cableById = new Map<string, CableEntity>();

  for (const { cell, enclosingLocationPath } of rawEdges) {
    const cableId = (cell.attributes[AV_ATTRS.cableId] ?? '').trim();
    const signalType = resolveCableSignalType(cell, signalTypes);
    const { lengthValue, formattedLength } = resolveCableLength(cell, settings.unit);

    const fromTerm = resolveTerminal(cell.sourceId);
    const toTerm = resolveTerminal(cell.targetId);

    let resolvedLocation = enclosingLocationPath;
    if (resolvedLocation === 'Unassigned') {
      const srcLoc = fromTerm.equipmentEntity?.locationPath;
      const tgtLoc = toTerm.equipmentEntity?.locationPath;
      if (srcLoc && tgtLoc && srcLoc === tgtLoc && srcLoc !== 'Unassigned') {
        resolvedLocation = srcLoc;
      } else if (srcLoc && !toTerm.equipmentEntity && srcLoc !== 'Unassigned') {
        resolvedLocation = srcLoc;
      } else if (tgtLoc && !fromTerm.equipmentEntity && tgtLoc !== 'Unassigned') {
        resolvedLocation = tgtLoc;
      }
    }

    const cable: CableEntity = {
      cellId: cell.id,
      cableId,
      signalType,
      lengthValue,
      formattedLength,
      fromEquipment: fromTerm.equipmentLabel,
      fromPort: fromTerm.portName,
      toEquipment: toTerm.equipmentLabel,
      toPort: toTerm.portName,
      locationPath: resolvedLocation
    };
    cables.push(cable);
    cableById.set(cable.cellId, cable);
  }

  return {
    equipment,
    cables,
    equipmentById,
    cableById,
    ownerEquipmentIdByChildId
  };
}
