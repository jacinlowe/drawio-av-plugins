import type { GraphCellSnapshot } from '../seam/graph-adapter';
import type { DeviceCatalogService } from './catalog';
import { AV_ATTRS, LEGACY_ATTRS } from './schema';
import type {
  CableScheduleMode,
  LengthUnit,
  PortSpec,
  ScheduleKind,
  ShapeOrigin,
  SignalTypeStyle
} from './types';
import {
  convertLength,
  formatLength,
  parseLengthInput,
  stripHtmlToText
} from './utils';

const VALID_SCHEDULE_KINDS = new Set<ScheduleKind>([
  'bom',
  'power',
  'ip',
  'cable-pull',
  'cable-run',
  'dmx-patch'
]);

export function hasTagToken(rawTags: string | undefined, targetTag: string): boolean {
  if (!rawTags) return false;
  const tokens = rawTags
    .toLowerCase()
    .split(/[\s,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  return tokens.includes(targetTag.toLowerCase());
}

/**
 * Detects whether a vertex is a modern `av-schedule` or legacy `is-*-table` Schedule vertex.
 */
export function detectScheduleKind(
  cell: GraphCellSnapshot,
  cableScheduleMode: CableScheduleMode = 'pull'
): ScheduleKind | null {
  if (!cell.isVertex) return null;

  const explicit = cell.attributes[AV_ATTRS.schedule] as ScheduleKind | undefined;
  if (explicit && VALID_SCHEDULE_KINDS.has(explicit)) {
    return explicit;
  }

  if (cell.attributes[LEGACY_ATTRS.bomTable] === 'true') return 'bom';
  if (cell.attributes[LEGACY_ATTRS.powerTable] === 'true') return 'power';
  if (cell.attributes[LEGACY_ATTRS.ipTable] === 'true') return 'ip';
  if (cell.attributes[LEGACY_ATTRS.cableTable] === 'true') {
    return cableScheduleMode === 'run' ? 'cable-run' : 'cable-pull';
  }

  return null;
}

export function isLegacyScheduleVertex(cell: GraphCellSnapshot): boolean {
  if (!cell.isVertex) return false;
  if (cell.attributes[AV_ATTRS.schedule]) return false;
  return (
    cell.attributes[LEGACY_ATTRS.bomTable] === 'true' ||
    cell.attributes[LEGACY_ATTRS.powerTable] === 'true' ||
    cell.attributes[LEGACY_ATTRS.ipTable] === 'true' ||
    cell.attributes[LEGACY_ATTRS.cableTable] === 'true'
  );
}

/**
 * Recognizes modern and legacy Equipment / Fixture vertices while ignoring internal `av-part` and Schedule cells.
 */
export function detectEquipmentOrFixtureKind(
  cell: GraphCellSnapshot
): 'equipment' | 'fixture' | null {
  if (!cell.isVertex) return null;
  if (cell.attributes[AV_ATTRS.part]) return null;
  if (detectScheduleKind(cell) !== null) return null;

  const explicitKind = cell.attributes[AV_ATTRS.kind];
  if (explicitKind === 'fixture') return 'fixture';
  if (explicitKind === 'equipment') return 'equipment';

  const tags = cell.attributes[AV_ATTRS.tags];
  // Check 'lighting' first because legacy light_patcher.js sets tags="equipment, lighting"
  if (hasTagToken(tags, 'lighting')) {
    return 'fixture';
  }
  if (hasTagToken(tags, 'equipment')) {
    return 'equipment';
  }

  if (
    cell.attributes[AV_ATTRS.fixtureId] !== undefined ||
    cell.attributes[AV_ATTRS.dmxUniverse] !== undefined ||
    cell.attributes[AV_ATTRS.dmxChannel] !== undefined
  ) {
    return 'fixture';
  }

  return null;
}

/**
 * Infers ShapeOrigin for modern or legacy cells.
 */
export function resolveShapeOrigin(
  cell: GraphCellSnapshot,
  kind: 'equipment' | 'fixture'
): ShapeOrigin {
  const explicit = cell.attributes[AV_ATTRS.origin];
  if (explicit === 'block' || explicit === 'symbol' || explicit === 'custom') {
    return explicit;
  }

  if (kind === 'fixture') {
    const rawLabel = cell.attributes[AV_ATTRS.label] ?? cell.valueText;
    if (
      cell.attributes[AV_ATTRS.placeholders] === '1' &&
      rawLabel.includes('%fixture-id%')
    ) {
      return 'symbol';
    }
    return 'custom';
  }

  if (
    cell.styleMap['shape'] === 'swimlane' &&
    cell.styleMap['childLayout'] === 'stackLayout'
  ) {
    return 'block';
  }
  return 'custom';
}

/**
 * Resolves `role` cleanly, splitting legacy `Make<br>Purpose` labels when `eq-role` is missing.
 */
export function resolveEquipmentRole(
  cell: GraphCellSnapshot,
  kind: 'equipment' | 'fixture',
  make: string
): string {
  const explicitRole = cell.attributes[AV_ATTRS.role];
  if (explicitRole !== undefined) {
    return explicitRole;
  }

  const rawLabel = cell.attributes[AV_ATTRS.label] ?? cell.valueText ?? '';
  if (!rawLabel) return '';

  // Legacy light_patcher.js symbol labels embed %fixture-id% and %dmx-universe% rather than role
  if (
    kind === 'fixture' &&
    (cell.attributes[AV_ATTRS.placeholders] === '1' || rawLabel.includes('%fixture-id%'))
  ) {
    return '';
  }

  const parts = rawLabel.split(/<br\s*\/?>|\r?\n/i);
  if (parts.length >= 2) {
    const firstLine = stripHtmlToText(parts[0]!);
    const restText = stripHtmlToText(parts.slice(1).join(' '));
    if (make.trim() && firstLine.toLowerCase() === make.trim().toLowerCase()) {
      return restText;
    }
    if (!make.trim() && firstLine && restText) {
      return restText;
    }
  }

  return stripHtmlToText(rawLabel);
}

/**
 * Resolves Fixture ID, DMX Mode, DMX Footprint (via catalog model match or 1 for legacy cells), Universe, and Channel.
 */
export function resolveFixtureDmxMetadata(
  cell: GraphCellSnapshot,
  make: string,
  model: string,
  catalog: DeviceCatalogService
): {
  fixtureId: string;
  dmxMode: string;
  dmxFootprint: number;
  dmxUniverse: number;
  dmxChannel: number;
} {
  const fixtureId = (cell.attributes[AV_ATTRS.fixtureId] ?? '').trim();
  let dmxMode = (cell.attributes[AV_ATTRS.dmxMode] ?? '').trim();

  const rawFpStr = cell.attributes[AV_ATTRS.dmxFootprint];
  const parsedFp = rawFpStr !== undefined && rawFpStr !== '' ? Number(rawFpStr) : Number.NaN;

  let dmxFootprint = 1;
  if (Number.isFinite(parsedFp) && parsedFp >= 1) {
    dmxFootprint = Math.trunc(parsedFp);
  } else {
    const matchedProfile = catalog.findProfileByModel(model, make);
    if (matchedProfile?.dmxModes && matchedProfile.dmxModes.length > 0) {
      const targetModeName = dmxMode || matchedProfile.defaultDmxMode || '';
      const matchedMode =
        matchedProfile.dmxModes.find(
          (m) => m.name.toLowerCase() === targetModeName.toLowerCase()
        ) ?? matchedProfile.dmxModes[0]!;
      dmxFootprint = Math.max(1, Math.trunc(matchedMode.footprint));
      if (!dmxMode) {
        dmxMode = matchedMode.name;
      }
    }
  }

  const rawUniv = cell.attributes[AV_ATTRS.dmxUniverse];
  const parsedUniv = rawUniv !== undefined && rawUniv.trim() !== '' ? Number(rawUniv) : 0;
  const dmxUniverse = Number.isFinite(parsedUniv) ? Math.trunc(parsedUniv) : 0;

  const rawChan = cell.attributes[AV_ATTRS.dmxChannel];
  const parsedChan = rawChan !== undefined && rawChan.trim() !== '' ? Number(rawChan) : 0;
  const dmxChannel = Number.isFinite(parsedChan) ? Math.trunc(parsedChan) : 0;

  return {
    fixtureId,
    dmxMode,
    dmxFootprint,
    dmxUniverse,
    dmxChannel
  };
}

export function parseStoredPortSpecs(
  rawAttr: string | undefined,
  direction: 'in' | 'out'
): PortSpec[] {
  if (!rawAttr || !rawAttr.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(rawAttr);
    if (Array.isArray(parsed)) {
      const out: PortSpec[] = [];
      for (let i = 0; i < parsed.length; i++) {
        const entry = parsed[i];
        if (typeof entry === 'string' && entry.trim()) {
          out.push({
            id: `${direction}-${i + 1}`,
            name: entry.trim(),
            direction
          });
        } else if (typeof entry === 'object' && entry !== null) {
          const rec = entry as Record<string, unknown>;
          const name = typeof rec['name'] === 'string' ? rec['name'].trim() : '';
          const id =
            typeof rec['id'] === 'string' && rec['id'].trim()
              ? rec['id'].trim()
              : `${direction}-${i + 1}`;
          if (name) {
            out.push({ id, name, direction });
          }
        }
      }
      return out;
    }
  } catch {
    // Fallback for plain comma-delimited string
    return rawAttr
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((name, idx) => ({
        id: `${direction}-${idx + 1}`,
        name,
        direction
      }));
  }
  return [];
}

function normalizeColorHexForMatch(color: string | undefined): string {
  if (!color) return '';
  const cleaned = color.trim().replace(/^#/, '').toUpperCase();
  if (cleaned.length === 3 && /^[0-9A-F]{3}$/.test(cleaned)) {
    return `#${cleaned[0]}${cleaned[0]}${cleaned[1]}${cleaned[1]}${cleaned[2]}${cleaned[2]}`;
  }
  if (cleaned.length === 6 && /^[0-9A-F]{6}$/.test(cleaned)) {
    return `#${cleaned}`;
  }
  return '';
}

/**
 * Resolves a Cable's `signalType` from modern `signal-type`, legacy `line-type`, or edge `strokeColor` match.
 */
export function resolveCableSignalType(
  cell: GraphCellSnapshot,
  signalTypes: readonly SignalTypeStyle[]
): string {
  const modern = cell.attributes[AV_ATTRS.signalType]?.trim();
  if (modern) {
    const matched = signalTypes.find((s) => s.key.toLowerCase() === modern.toLowerCase());
    return matched ? matched.key : modern.toUpperCase();
  }

  const legacy = cell.attributes[LEGACY_ATTRS.lineType]?.trim();
  if (legacy) {
    const matched = signalTypes.find((s) => s.key.toLowerCase() === legacy.toLowerCase());
    return matched ? matched.key : legacy.toUpperCase();
  }

  const strokeHex = normalizeColorHexForMatch(cell.styleMap['strokeColor']);
  if (strokeHex) {
    const byColor = signalTypes.find(
      (s) => normalizeColorHexForMatch(s.color) === strokeHex
    );
    if (byColor) {
      return byColor.key;
    }
  }

  return 'OTHER';
}

/**
 * Resolves and converts a Cable's stored length into the active `DiagramSettings.unit`.
 */
export function resolveCableLength(
  cell: GraphCellSnapshot,
  diagramUnit: LengthUnit
): { lengthValue: number | null; formattedLength: string } {
  const storedValStr = cell.attributes[AV_ATTRS.cableLengthValue]?.trim();
  const storedUnitStr = cell.attributes[AV_ATTRS.cableLengthUnit]?.trim();

  if (
    storedValStr &&
    (storedUnitStr === 'ft' || storedUnitStr === 'm')
  ) {
    const num = Number(storedValStr);
    if (Number.isFinite(num) && num > 0) {
      const converted = convertLength(num, storedUnitStr, diagramUnit);
      return {
        lengthValue: converted,
        formattedLength: formatLength(converted, diagramUnit)
      };
    }
  }

  const rawLengthAttr = cell.attributes[AV_ATTRS.cableLength]?.trim() ?? '';
  if (rawLengthAttr) {
    const parsed = parseLengthInput(rawLengthAttr, diagramUnit);
    if (parsed) {
      const converted = convertLength(parsed.value, parsed.unit, diagramUnit);
      return {
        lengthValue: converted,
        formattedLength: formatLength(converted, diagramUnit)
      };
    }
  }

  return {
    lengthValue: null,
    formattedLength: ''
  };
}
