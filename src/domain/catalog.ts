import type { StorageAdapter } from '../seam/graph-adapter';
import { STORAGE_KEYS } from './schema';
import type {
  ArrowKind,
  DeviceCategory,
  DeviceProfile,
  DmxModeSpec,
  FixtureShapeKind,
  SignalTypeStyle
} from './types';

export const BUILT_IN_SIGNAL_TYPES: readonly SignalTypeStyle[] = [
  {
    key: 'SDI',
    label: 'SDI',
    color: '#00FF00',
    startArrow: 'none',
    endArrow: 'classic',
    startFill: 0,
    endFill: 1,
    builtIn: true
  },
  {
    key: 'HDMI',
    label: 'HDMI',
    color: '#EF3025',
    startArrow: 'oval',
    endArrow: 'classic',
    startFill: 1,
    endFill: 1,
    builtIn: true
  },
  {
    key: 'DISPLAYPORT',
    label: 'DisplayPort',
    color: '#3333FF',
    startArrow: 'none',
    endArrow: 'classic',
    startFill: 0,
    endFill: 1,
    builtIn: true
  },
  {
    key: 'FIBER',
    label: 'Fiber',
    color: '#00FFFF',
    startArrow: 'none',
    endArrow: 'classic',
    startFill: 0,
    endFill: 1,
    builtIn: true
  },
  {
    key: 'SMPTE FIBER',
    label: 'SMPTE Fiber',
    color: '#0EA5E9',
    startArrow: 'diamond',
    endArrow: 'classic',
    startFill: 1,
    endFill: 1,
    dashed: true,
    builtIn: true
  },
  {
    key: 'ETHERNET',
    label: 'Ethernet',
    color: '#000000',
    startArrow: 'diamond',
    endArrow: 'diamond',
    startFill: 1,
    endFill: 1,
    builtIn: true
  },
  {
    key: 'DMX',
    label: 'DMX',
    color: '#FFFF00',
    startArrow: 'none',
    endArrow: 'classic',
    startFill: 0,
    endFill: 1,
    builtIn: true
  },
  {
    key: 'XLR',
    label: 'XLR',
    color: '#CC00CC',
    startArrow: 'none',
    endArrow: 'classic',
    startFill: 0,
    endFill: 1,
    builtIn: true
  },
  {
    key: 'NL4',
    label: 'NL4 Speaker',
    color: '#7C3AED',
    startArrow: 'none',
    endArrow: 'block',
    startFill: 0,
    endFill: 1,
    builtIn: true
  },
  {
    key: 'USB',
    label: 'USB',
    color: '#FF9104',
    startArrow: 'oval',
    endArrow: 'oval',
    startFill: 1,
    endFill: 1,
    builtIn: true
  },
  {
    key: 'BNC/GENLOCK',
    label: 'BNC / Genlock',
    color: '#16A34A',
    startArrow: 'oval',
    endArrow: 'classic',
    startFill: 0,
    endFill: 1,
    dashed: true,
    builtIn: true
  },
  {
    key: 'TRUE1',
    label: 'powerCON TRUE1',
    color: '#DC2626',
    startArrow: 'block',
    endArrow: 'block',
    startFill: 1,
    endFill: 1,
    dashed: true,
    builtIn: true
  },
  {
    key: 'SOCAPEX',
    label: 'Socapex 19-Pin',
    color: '#991B1B',
    startArrow: 'diamond',
    endArrow: 'block',
    startFill: 1,
    endFill: 1,
    dashed: true,
    builtIn: true
  }
] as const;

export const BUILT_IN_PROFILES: readonly DeviceProfile[] = [
  // --- LIGHTING ---
  {
    id: 'builtin-light-eclipse-fs-leko',
    category: 'lighting',
    kind: 'fixture',
    make: 'PROLIGHTS',
    model: 'Eclipse FS Leko',
    defaultRole: 'FOH Leko',
    wattage: 220,
    weight: 16,
    color: '#d5e8d4',
    strokeColor: '#82b366',
    portsIn: ['DMX In', 'TRUE1 In'],
    portsOut: ['DMX Thru', 'TRUE1 Thru'],
    dmxModes: [
      { name: '1ch Dimmer', footprint: 1 },
      { name: '6ch RGBW', footprint: 6 },
      { name: '13ch Studio', footprint: 13 }
    ],
    defaultDmxMode: '1ch Dimmer',
    fixtureShape: 'trapezoid',
    builtIn: true
  },
  {
    id: 'builtin-light-diablo-s-profile',
    category: 'lighting',
    kind: 'fixture',
    make: 'Ayrton',
    model: 'Diablo S Profile',
    defaultRole: 'Key Profile',
    wattage: 550,
    weight: 48,
    color: '#dae8fc',
    strokeColor: '#6c8ebf',
    portsIn: ['DMX In', 'TRUE1 In'],
    portsOut: ['DMX Thru'],
    dmxModes: [
      { name: 'Standard (34ch)', footprint: 34 },
      { name: 'Basic (22ch)', footprint: 22 },
      { name: 'Extended (55ch)', footprint: 55 }
    ],
    defaultDmxMode: 'Standard (34ch)',
    fixtureShape: 'ellipse',
    builtIn: true
  },
  {
    id: 'builtin-light-maverick-storm-2',
    category: 'lighting',
    kind: 'fixture',
    make: 'Chauvet Professional',
    model: 'Maverick Storm 2',
    defaultRole: 'Spot / Profile',
    wattage: 800,
    weight: 71,
    color: '#f8cecc',
    strokeColor: '#b85450',
    portsIn: ['DMX In', 'EtherCON In', 'TRUE1 In'],
    portsOut: ['DMX Thru', 'EtherCON Thru'],
    dmxModes: [
      { name: 'Tour (82ch)', footprint: 82 },
      { name: 'Advanced (50ch)', footprint: 50 },
      { name: 'Basic (34ch)', footprint: 34 }
    ],
    defaultDmxMode: 'Tour (82ch)',
    fixtureShape: 'hexagon',
    builtIn: true
  },
  {
    id: 'builtin-light-mac-aura-pxl',
    category: 'lighting',
    kind: 'fixture',
    make: 'Martin',
    model: 'MAC Aura PXL',
    defaultRole: 'LED Wash',
    wattage: 520,
    weight: 34,
    color: '#fff2cc',
    strokeColor: '#d6b656',
    portsIn: ['DMX In', 'EtherCON In', 'TRUE1 In'],
    portsOut: ['DMX Thru', 'EtherCON Thru', 'TRUE1 Thru'],
    dmxModes: [
      { name: 'Compact (17ch)', footprint: 17 },
      { name: 'Basic (28ch)', footprint: 28 },
      { name: 'Ludicrous (165ch)', footprint: 165 }
    ],
    defaultDmxMode: 'Basic (28ch)',
    fixtureShape: 'rhombus',
    builtIn: true
  },
  {
    id: 'builtin-light-grandma3-light',
    category: 'lighting',
    kind: 'equipment',
    make: 'MA Lighting',
    model: 'grandMA3 light',
    defaultRole: 'Lighting Console',
    wattage: 300,
    weight: 73,
    color: '#fef3c7',
    strokeColor: '#d97706',
    portsIn: ['LTC In', 'DMX In'],
    portsOut: ['EtherCON 1', 'EtherCON 2', 'EtherCON 3', 'DMX A', 'DMX B', 'DMX C', 'DMX D', 'DP Out 1', 'DP Out 2'],
    builtIn: true
  },
  {
    id: 'builtin-light-luminode-12',
    category: 'lighting',
    kind: 'equipment',
    make: 'Luminex',
    model: 'LumiNode 12',
    defaultRole: 'sACN / Art-Net Node',
    wattage: 30,
    weight: 7,
    color: '#fef9c3',
    strokeColor: '#ca8a04',
    portsIn: ['EtherCON 1', 'EtherCON 2'],
    portsOut: ['DMX 1', 'DMX 2', 'DMX 3', 'DMX 4', 'DMX 5', 'DMX 6', 'DMX 7', 'DMX 8'],
    builtIn: true
  },

  // --- VIDEO ---
  {
    id: 'builtin-video-barco-e2-gen2',
    category: 'video',
    kind: 'equipment',
    make: 'Barco',
    model: 'Event Master E2 Gen 2',
    defaultRole: 'Presentation Switcher',
    wattage: 1100,
    weight: 68,
    color: '#dbeafe',
    strokeColor: '#2563eb',
    portsIn: ['SDI In 1', 'SDI In 2', 'SDI In 3', 'SDI In 4', 'HDMI In 1', 'HDMI In 2', 'DP In 1', 'DP In 2', 'Genlock In'],
    portsOut: ['PGM SDI 1', 'PGM SDI 2', 'HDMI Out 1', 'HDMI Out 2', 'Multiviewer 1', 'Multiviewer 2'],
    builtIn: true
  },
  {
    id: 'builtin-video-atem-constellation-8k',
    category: 'video',
    kind: 'equipment',
    make: 'Blackmagic Design',
    model: 'ATEM Constellation 8K',
    defaultRole: 'Camera Switcher',
    wattage: 300,
    weight: 28,
    color: '#e0f2fe',
    strokeColor: '#0284c7',
    portsIn: ['SDI In 1', 'SDI In 2', 'SDI In 3', 'SDI In 4', 'SDI In 5', 'SDI In 6', 'SDI In 7', 'SDI In 8', 'Ref In'],
    portsOut: ['PGM Out 1', 'PGM Out 2', 'AUX 1', 'AUX 2', 'MV Out 1', 'MV Out 2'],
    builtIn: true
  },
  {
    id: 'builtin-video-brompton-sx40',
    category: 'video',
    kind: 'equipment',
    make: 'Brompton Technology',
    model: 'Tessera SX40',
    defaultRole: 'LED Wall Processor',
    wattage: 90,
    weight: 17,
    color: '#dcfce7',
    strokeColor: '#16a34a',
    portsIn: ['12G-SDI In', 'HDMI 2.0 In', 'DP 1.2 In', 'Genlock In'],
    portsOut: ['Fiber Out 1', 'Fiber Out 2', 'XD Port 1', 'XD Port 2', 'XD Port 3', 'XD Port 4'],
    builtIn: true
  },
  {
    id: 'builtin-video-panasonic-rq35k',
    category: 'video',
    kind: 'equipment',
    make: 'Panasonic',
    model: 'PT-RQ35K',
    defaultRole: 'Main Screen Projector',
    wattage: 2400,
    weight: 154,
    color: '#e0e7ff',
    strokeColor: '#4f46e5',
    portsIn: ['12G-SDI 1', '12G-SDI 2', 'HDMI 1', 'HDMI 2', 'Fiber Link'],
    portsOut: ['12G-SDI Loop'],
    builtIn: true
  },

  // --- AUDIO ---
  {
    id: 'builtin-audio-yamaha-dm7',
    category: 'audio',
    kind: 'equipment',
    make: 'Yamaha',
    model: 'DM7',
    defaultRole: 'FOH Mixing Console',
    wattage: 240,
    weight: 52,
    color: '#fae8ff',
    strokeColor: '#a21caf',
    portsIn: ['Dante Pri', 'Dante Sec', 'Mic/Line 1', 'Mic/Line 2', 'Mic/Line 3', 'Mic/Line 4', 'Word Clock In'],
    portsOut: ['Omni Out 1', 'Omni Out 2', 'Omni Out 3', 'Omni Out 4', 'AES Out'],
    builtIn: true
  },
  {
    id: 'builtin-audio-shure-ad4q',
    category: 'audio',
    kind: 'equipment',
    make: 'Shure',
    model: 'Axient Digital AD4Q',
    defaultRole: 'Wireless Quad Receiver',
    wattage: 45,
    weight: 11,
    color: '#f3e8ff',
    strokeColor: '#7e22ce',
    portsIn: ['RF Ant A', 'RF Ant B', 'Dante Pri', 'Dante Sec'],
    portsOut: ['XLR Out 1', 'XLR Out 2', 'XLR Out 3', 'XLR Out 4'],
    builtIn: true
  },
  {
    id: 'builtin-audio-lacoustics-la12x',
    category: 'audio',
    kind: 'equipment',
    make: 'L-Acoustics',
    model: 'LA12X',
    defaultRole: 'PA Amplified Controller',
    wattage: 3300,
    weight: 32,
    color: '#fce7f3',
    strokeColor: '#be185d',
    portsIn: ['AVB Pri', 'AVB Sec', 'AES In', 'Analog In 1', 'Analog In 2'],
    portsOut: ['NL4 Out 1', 'NL4 Out 2', 'NL4 Out 3', 'NL4 Out 4'],
    builtIn: true
  },

  // --- NETWORK ---
  {
    id: 'builtin-net-luminex-gigacore-16rfo',
    category: 'network',
    kind: 'equipment',
    make: 'Luminex',
    model: 'GigaCore 16RFO',
    defaultRole: 'Core AV Switch',
    wattage: 65,
    weight: 10,
    color: '#f1f5f9',
    strokeColor: '#334155',
    portsIn: ['Fiber ISL 1', 'Fiber ISL 2'],
    portsOut: ['EtherCON 1', 'EtherCON 2', 'EtherCON 3', 'EtherCON 4', 'EtherCON 5', 'EtherCON 6', 'EtherCON 7', 'EtherCON 8'],
    builtIn: true
  },
  {
    id: 'builtin-net-netgear-m4250',
    category: 'network',
    kind: 'equipment',
    make: 'Netgear',
    model: 'M4250-10G2XF-PoE+',
    defaultRole: 'Rack Network Switch',
    wattage: 290,
    weight: 9,
    color: '#e2e8f0',
    strokeColor: '#475569',
    portsIn: ['SFP+ Uplink 1', 'SFP+ Uplink 2'],
    portsOut: ['PoE+ 1', 'PoE+ 2', 'PoE+ 3', 'PoE+ 4', 'PoE+ 5', 'PoE+ 6', 'PoE+ 7', 'PoE+ 8'],
    builtIn: true
  }
] as const;

const VALID_CATEGORIES = new Set<DeviceCategory>(['video', 'audio', 'lighting', 'network', 'other']);
const VALID_SHAPES = new Set<FixtureShapeKind>([
  'ellipse',
  'trapezoid',
  'hexagon',
  'rhombus',
  'triangle',
  'rectangle'
]);
const VALID_ARROWS = new Set<ArrowKind>(['none', 'classic', 'oval', 'diamond', 'block']);

function cloneProfile(profile: DeviceProfile): DeviceProfile {
  const cloned: DeviceProfile = {
    id: profile.id,
    category: profile.category,
    kind: profile.kind,
    make: profile.make,
    model: profile.model,
    defaultRole: profile.defaultRole,
    wattage: profile.wattage,
    weight: profile.weight,
    color: profile.color,
    portsIn: [...profile.portsIn],
    portsOut: [...profile.portsOut]
  };
  if (profile.strokeColor !== undefined) cloned.strokeColor = profile.strokeColor;
  if (profile.dmxModes !== undefined) {
    cloned.dmxModes = profile.dmxModes.map((m) => ({ name: m.name, footprint: m.footprint }));
  }
  if (profile.defaultDmxMode !== undefined) cloned.defaultDmxMode = profile.defaultDmxMode;
  if (profile.fixtureShape !== undefined) cloned.fixtureShape = profile.fixtureShape;
  if (profile.builtIn !== undefined) cloned.builtIn = profile.builtIn;
  return cloned;
}

function normalizeHexColor(color: unknown, fallback = '#f5f5f5'): string {
  if (typeof color !== 'string') return fallback;
  const trimmed = color.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed;
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) return `#${trimmed}`;
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1]!;
    const g = trimmed[2]!;
    const b = trimmed[3]!;
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return fallback;
}

export function sanitizeSignalTypeStyle(raw: unknown): SignalTypeStyle | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const rec = raw as Record<string, unknown>;
  const key = typeof rec['key'] === 'string' ? rec['key'].trim().toUpperCase() : '';
  if (!key) return null;
  const label = typeof rec['label'] === 'string' && rec['label'].trim() ? rec['label'].trim() : key;
  const color = normalizeHexColor(rec['color'], '#64748B').toUpperCase();
  const startArrow = VALID_ARROWS.has(rec['startArrow'] as ArrowKind)
    ? (rec['startArrow'] as ArrowKind)
    : 'none';
  const endArrow = VALID_ARROWS.has(rec['endArrow'] as ArrowKind)
    ? (rec['endArrow'] as ArrowKind)
    : 'classic';
  const startFill: 0 | 1 = rec['startFill'] === 1 ? 1 : 0;
  const endFill: 0 | 1 = rec['endFill'] === 0 ? 0 : 1;

  const style: SignalTypeStyle = {
    key,
    label,
    color,
    startArrow,
    endArrow,
    startFill,
    endFill
  };
  if (typeof rec['dashed'] === 'boolean') style.dashed = rec['dashed'];
  if (typeof rec['builtIn'] === 'boolean') style.builtIn = rec['builtIn'];
  return style;
}

function validateAndNormalizeProfile(raw: unknown, fallbackId: string): DeviceProfile {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error('Invalid Device Profile entry: expected an object.');
  }
  const rec = raw as Record<string, unknown>;
  const model = typeof rec['model'] === 'string' ? rec['model'].trim() : '';
  if (!model) {
    throw new Error('Invalid Device Profile: "model" is required.');
  }

  const kind = rec['kind'] === 'fixture' ? 'fixture' : rec['kind'] === 'equipment' ? 'equipment' : null;
  if (!kind) {
    throw new Error(`Invalid Device Profile "${model}": "kind" must be "equipment" or "fixture".`);
  }

  const category: DeviceCategory = VALID_CATEGORIES.has(rec['category'] as DeviceCategory)
    ? (rec['category'] as DeviceCategory)
    : kind === 'fixture'
      ? 'lighting'
      : 'other';

  const id = typeof rec['id'] === 'string' && rec['id'].trim() ? rec['id'].trim() : fallbackId;
  const make = typeof rec['make'] === 'string' ? rec['make'].trim() : '';
  const defaultRole = typeof rec['defaultRole'] === 'string' ? rec['defaultRole'].trim() : model;

  const rawWatts = Number(rec['wattage'] ?? 0);
  const wattage = Number.isFinite(rawWatts) && rawWatts >= 0 ? Math.round(rawWatts * 100) / 100 : 0;

  const rawWeight = Number(rec['weight'] ?? 0);
  const weight = Number.isFinite(rawWeight) && rawWeight >= 0 ? Math.round(rawWeight * 100) / 100 : 0;

  const color = normalizeHexColor(rec['color'], '#f5f5f5');
  const strokeColor =
    typeof rec['strokeColor'] === 'string' && rec['strokeColor'].trim()
      ? normalizeHexColor(rec['strokeColor'], '#334155')
      : undefined;

  const portsIn = Array.isArray(rec['portsIn'])
    ? rec['portsIn']
        .filter((p): p is string => typeof p === 'string')
        .map((p) => p.trim())
        .filter(Boolean)
    : [];

  const portsOut = Array.isArray(rec['portsOut'])
    ? rec['portsOut']
        .filter((p): p is string => typeof p === 'string')
        .map((p) => p.trim())
        .filter(Boolean)
    : [];

  const profile: DeviceProfile = {
    id,
    category,
    kind,
    make,
    model,
    defaultRole,
    wattage,
    weight,
    color,
    portsIn,
    portsOut
  };

  if (strokeColor !== undefined) {
    profile.strokeColor = strokeColor;
  }

  if (kind === 'fixture') {
    const rawModes = Array.isArray(rec['dmxModes']) ? rec['dmxModes'] : [];
    const dmxModes: DmxModeSpec[] = [];
    for (const m of rawModes) {
      if (typeof m === 'object' && m !== null) {
        const mRec = m as Record<string, unknown>;
        const mName = typeof mRec['name'] === 'string' ? mRec['name'].trim() : '';
        const fp = Math.trunc(Number(mRec['footprint'] ?? 1));
        if (mName && Number.isFinite(fp) && fp >= 1) {
          dmxModes.push({ name: mName, footprint: Math.min(512, fp) });
        }
      }
    }
    if (dmxModes.length === 0) {
      dmxModes.push({ name: 'Standard', footprint: 1 });
    }
    profile.dmxModes = dmxModes;

    const requestedDefaultMode =
      typeof rec['defaultDmxMode'] === 'string' ? rec['defaultDmxMode'].trim() : '';
    const hasRequested = dmxModes.some((m) => m.name === requestedDefaultMode);
    profile.defaultDmxMode = hasRequested ? requestedDefaultMode : dmxModes[0]!.name;

    profile.fixtureShape = VALID_SHAPES.has(rec['fixtureShape'] as FixtureShapeKind)
      ? (rec['fixtureShape'] as FixtureShapeKind)
      : 'ellipse';
  }

  if (typeof rec['builtIn'] === 'boolean') {
    profile.builtIn = rec['builtIn'];
  }

  return profile;
}

/**
 * Manages built-in and user Device Profiles persisted via StorageAdapter, plus Signal Type lookups.
 */
export class DeviceCatalogService {
  private readonly storage: StorageAdapter;
  private profiles: DeviceProfile[] = [];
  private idCounter = 1;

  constructor(storage: StorageAdapter) {
    this.storage = storage;
    this.loadFromStorage();
  }

  getCatalog(): DeviceProfile[] {
    return this.profiles.map(cloneProfile);
  }

  getProfileById(profileId: string): DeviceProfile | null {
    const found = this.profiles.find((p) => p.id === profileId);
    return found ? cloneProfile(found) : null;
  }

  findProfileByModel(model: string, make?: string): DeviceProfile | null {
    const targetModel = model.trim().toLowerCase();
    if (!targetModel) return null;
    const targetMake = make?.trim().toLowerCase();

    if (targetMake) {
      const exact = this.profiles.find(
        (p) => p.model.trim().toLowerCase() === targetModel && p.make.trim().toLowerCase() === targetMake
      );
      if (exact) return cloneProfile(exact);
    }

    const byModel = this.profiles.find((p) => p.model.trim().toLowerCase() === targetModel);
    return byModel ? cloneProfile(byModel) : null;
  }

  saveProfile(input: Omit<DeviceProfile, 'id'> & { id?: string }): DeviceProfile {
    const assignedId =
      input.id && input.id.trim() ? input.id.trim() : this.generateProfileId(input.make, input.model);
    const normalized = validateAndNormalizeProfile(
      { ...input, id: assignedId },
      assignedId
    );

    const existingIdx = this.profiles.findIndex((p) => p.id === normalized.id);
    if (existingIdx >= 0) {
      const prev = this.profiles[existingIdx]!;
      if (prev.builtIn && input.builtIn === undefined) {
        normalized.builtIn = true;
      }
      this.profiles[existingIdx] = normalized;
    } else {
      this.profiles.push(normalized);
    }

    this.persist();
    return cloneProfile(normalized);
  }

  deleteProfile(profileId: string): void {
    const next = this.profiles.filter((p) => p.id !== profileId);
    if (next.length !== this.profiles.length) {
      this.profiles = next;
      this.persist();
    }
  }

  resetBuiltInProfiles(): void {
    const builtInIds = new Set(BUILT_IN_PROFILES.map((p) => p.id));
    const customProfiles = this.profiles.filter((p) => !p.builtIn && !builtInIds.has(p.id));
    this.profiles = [
      ...BUILT_IN_PROFILES.map(cloneProfile),
      ...customProfiles
    ];
    this.persist();
  }

  exportCatalogJson(): string {
    return JSON.stringify(
      {
        version: 1,
        profiles: this.profiles
      },
      null,
      2
    );
  }

  importCatalogJson(jsonText: string, mode: 'merge' | 'replace' = 'merge'): { imported: number } {
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Malformed JSON';
      throw new Error(`Catalog JSON parse error: ${msg}`);
    }

    let rawList: unknown[] | null = null;
    if (Array.isArray(parsed)) {
      rawList = parsed;
    } else if (
      typeof parsed === 'object' &&
      parsed !== null &&
      Array.isArray((parsed as Record<string, unknown>)['profiles'])
    ) {
      rawList = (parsed as Record<string, unknown>)['profiles'] as unknown[];
    }

    if (!rawList) {
      throw new Error('Catalog JSON must be an array of profiles or an object with a "profiles" array.');
    }

    const validated: DeviceProfile[] = rawList.map((entry, idx) =>
      validateAndNormalizeProfile(entry, this.generateProfileId('import', String(idx + 1)))
    );

    if (mode === 'replace') {
      const deduped = new Map<string, DeviceProfile>();
      for (const p of validated) {
        deduped.set(p.id, p);
      }
      this.profiles = Array.from(deduped.values());
    } else {
      for (const incoming of validated) {
        const idxById = this.profiles.findIndex((p) => p.id === incoming.id);
        if (idxById >= 0) {
          this.profiles[idxById] = incoming;
        } else {
          const idxByMakeModel = this.profiles.findIndex(
            (p) =>
              p.make.toLowerCase() === incoming.make.toLowerCase() &&
              p.model.toLowerCase() === incoming.model.toLowerCase()
          );
          if (idxByMakeModel >= 0) {
            const existingId = this.profiles[idxByMakeModel]!.id;
            this.profiles[idxByMakeModel] = { ...incoming, id: existingId };
          } else {
            this.profiles.push(incoming);
          }
        }
      }
    }

    this.persist();
    return { imported: validated.length };
  }

  getMergedSignalTypes(customSignalTypes: Record<string, SignalTypeStyle>): SignalTypeStyle[] {
    const byKey = new Map<string, SignalTypeStyle>();
    for (const preset of BUILT_IN_SIGNAL_TYPES) {
      byKey.set(preset.key, { ...preset });
    }
    for (const custom of Object.values(customSignalTypes)) {
      const clean = sanitizeSignalTypeStyle(custom);
      if (!clean) continue;
      const existing = byKey.get(clean.key);
      byKey.set(clean.key, {
        ...clean,
        builtIn: existing?.builtIn ?? false
      });
    }
    return Array.from(byKey.values());
  }

  private loadFromStorage(): void {
    const raw = this.storage.getItem(STORAGE_KEYS.catalog);
    if (!raw) {
      this.profiles = BUILT_IN_PROFILES.map(cloneProfile);
      return;
    }

    try {
      const parsed: unknown = JSON.parse(raw);
      const list = Array.isArray(parsed)
        ? parsed
        : typeof parsed === 'object' &&
            parsed !== null &&
            Array.isArray((parsed as Record<string, unknown>)['profiles'])
          ? ((parsed as Record<string, unknown>)['profiles'] as unknown[])
          : null;

      if (!list) {
        this.profiles = BUILT_IN_PROFILES.map(cloneProfile);
        return;
      }

      const loaded: DeviceProfile[] = [];
      for (let i = 0; i < list.length; i++) {
        try {
          loaded.push(validateAndNormalizeProfile(list[i], `stored-${i + 1}`));
        } catch {
          // Skip corrupted individual entry while preserving remaining profiles
        }
      }
      this.profiles = loaded;
    } catch {
      this.profiles = BUILT_IN_PROFILES.map(cloneProfile);
    }
  }

  private persist(): void {
    const payload = JSON.stringify({
      version: 1,
      profiles: this.profiles
    });
    this.storage.setItem(STORAGE_KEYS.catalog, payload);
  }

  private generateProfileId(make: string, model: string): string {
    const slug = `${make}-${model}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
    let candidate = `profile-${slug || 'custom'}-${this.idCounter}`;
    while (this.profiles.some((p) => p.id === candidate)) {
      this.idCounter += 1;
      candidate = `profile-${slug || 'custom'}-${this.idCounter}`;
    }
    this.idCounter += 1;
    return candidate;
  }
}
