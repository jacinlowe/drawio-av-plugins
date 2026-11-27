export type LengthUnit = 'ft' | 'm';
export type NominalVoltage = 120 | 208 | 230 | 240;
export type DmxFormat = 'dot' | 'slash';
export type DmxSortMode = 'spatial' | 'selection';
export type DmxScheduleSort = 'address' | 'fixtureId';
export type CableScheduleMode = 'pull' | 'run';

export type ArrowKind = 'none' | 'classic' | 'oval' | 'diamond' | 'block';

export interface SignalTypeStyle {
  key: string;
  label: string;
  color: string; // #RRGGBB
  startArrow: ArrowKind;
  endArrow: ArrowKind;
  startFill: 0 | 1;
  endFill: 0 | 1;
  dashed?: boolean;
  builtIn?: boolean;
}

export interface DiagramSettings {
  unit: LengthUnit;
  nominalVoltage: NominalVoltage;
  dmxFormat: DmxFormat;
  autoUpdateSchedules: boolean;
  groupByLocation: boolean;
  dmxScheduleSort: DmxScheduleSort;
  cableScheduleMode: CableScheduleMode;
  customSignalTypes: Record<string, SignalTypeStyle>;
}

export interface PortSpec {
  id: string;
  name: string;
  direction: 'in' | 'out';
}

export interface DmxModeSpec {
  name: string;
  footprint: number;
}

export type FixtureShapeKind =
  | 'ellipse'
  | 'trapezoid'
  | 'hexagon'
  | 'rhombus'
  | 'triangle'
  | 'rectangle';

export type DeviceCategory = 'video' | 'audio' | 'lighting' | 'network' | 'other';

export interface DeviceProfile {
  id: string;
  category: DeviceCategory;
  kind: 'equipment' | 'fixture';
  make: string;
  model: string;
  defaultRole: string;
  wattage: number;
  weight: number;
  color: string;
  strokeColor?: string;
  portsIn: string[];
  portsOut: string[];
  dmxModes?: DmxModeSpec[];
  defaultDmxMode?: string;
  fixtureShape?: FixtureShapeKind;
  builtIn?: boolean;
}

export type ShapeOrigin = 'block' | 'symbol' | 'custom';

export interface EquipmentEntity {
  cellId: string;
  kind: 'equipment' | 'fixture';
  origin: ShapeOrigin;
  role: string;
  make: string;
  model: string;
  wattage: number;
  weight: number;
  ip: string;
  laneColor: string;
  showCaption: boolean;
  portsIn: PortSpec[];
  portsOut: PortSpec[];
  locationPath: string;
  x: number;
  y: number;
  fixtureId: string;
  dmxMode: string;
  dmxFootprint: number;
  dmxUniverse: number;
  dmxChannel: number;
}

export interface CableEntity {
  cellId: string;
  cableId: string;
  signalType: string;
  lengthValue: number | null; // stored in DiagramSettings.unit
  formattedLength: string;
  fromEquipment: string;
  fromPort: string;
  toEquipment: string;
  toPort: string;
  locationPath: string;
}

export interface CablePullBucket {
  signalType: string;
  color: string;
  totalCount: number;
  totalLength: number;
  byLength: Array<{
    formattedLength: string;
    lengthValue: number;
    count: number;
    subtotalLength: number;
  }>;
}

export type ScheduleKind =
  | 'bom'
  | 'power'
  | 'ip'
  | 'cable-pull'
  | 'cable-run'
  | 'dmx-patch';

export type AuditCategory =
  | 'dmx-overlap'
  | 'dmx-overflow'
  | 'duplicate-fid'
  | 'duplicate-ip'
  | 'invalid-ip'
  | 'missing-cable-length';

export interface AuditFinding {
  id: string;
  severity: 'error' | 'warning';
  category: AuditCategory;
  message: string;
  cellIds: string[];
}

export interface EquipmentPatchInput {
  role?: string;
  make?: string;
  model?: string;
  wattage?: number;
  weight?: number;
  ip?: string;
  laneColor?: string;
  showCaption?: boolean;
  fixtureId?: string;
  dmxMode?: string;
  dmxFootprint?: number;
  dmxUniverse?: number;
  dmxChannel?: number;
}

export interface CablePatchInput {
  cableId?: string;
  signalType?: string;
  lengthInput?: string; // e.g. '25', '25ft', '10m', or '' to clear
}

export interface CustomEquipmentBuildInput {
  role: string;
  make: string;
  model: string;
  wattage: number;
  weight: number;
  ip?: string;
  laneColor: string;
  portsInText: string;
  portsOutText: string;
  saveToCatalog?: boolean;
  category?: DeviceCategory;
}

export interface AutoIdOptions {
  prefix: string;
  startNumber: number;
  sortMode: DmxSortMode;
}

export interface AutoPatchOptions {
  startUniverse: number;
  startChannel: number;
  channelGap: number;
  newUniversePerLocation: boolean;
  sortMode: DmxSortMode;
}

export interface SelectionInspectorState {
  mode: 'empty' | 'unprovisioned' | 'equipment' | 'fixture' | 'cable' | 'heterogeneous';
  selectedCount: number;
  cellIds: string[];
  mixedFields: string[];
  equipmentValues?: {
    role: string;
    make: string;
    model: string;
    wattage: string;
    weight: string;
    ip: string;
    laneColor: string;
    showCaption: boolean;
    origin: ShapeOrigin | 'mixed';
    portsIn: PortSpec[];
    portsOut: PortSpec[];
  };
  fixtureValues?: {
    fixtureId: string;
    dmxMode: string;
    dmxFootprint: string;
    dmxUniverse: string;
    dmxChannel: string;
  };
  cableValues?: {
    cableId: string;
    signalType: string;
    lengthInput: string;
  };
}
