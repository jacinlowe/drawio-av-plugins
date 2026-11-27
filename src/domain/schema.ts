export const AV_ATTRS = {
  kind: 'av-kind',
  origin: 'av-origin',
  part: 'av-part',
  portId: 'av-port-id',
  portDir: 'av-port-dir',
  caption: 'av-caption',
  schedule: 'av-schedule',

  tags: 'tags',
  label: 'label',
  placeholders: 'placeholders',

  role: 'eq-role',
  make: 'eq-make',
  model: 'eq-model',
  wattage: 'eq-wattage',
  weight: 'eq-weight',
  ip: 'eq-ip',
  laneColor: 'eq-lane-color',
  portsIn: 'eq-ports-in',
  portsOut: 'eq-ports-out',

  fixtureId: 'fixture-id',
  dmxMode: 'dmx-mode',
  dmxFootprint: 'dmx-footprint',
  dmxUniverse: 'dmx-universe',
  dmxChannel: 'dmx-channel',

  cableId: 'cable-id',
  signalType: 'signal-type',
  cableLength: 'cable-length',
  cableLengthValue: 'cable-length-val',
  cableLengthUnit: 'cable-length-unit',

  // Root diagram settings attributes
  rootUnit: 'av-unit',
  rootVoltage: 'av-voltage',
  rootDmxFormat: 'av-dmx-format',
  rootAutoUpdate: 'av-auto-update',
  rootGroupByLocation: 'av-group-location',
  rootDmxSort: 'av-dmx-sort',
  rootCableMode: 'av-cable-mode',
  rootCustomSignals: 'av-custom-signals'
} as const;

export const LEGACY_ATTRS = {
  lineType: 'line-type',
  countId: 'count-id',
  amperage: 'eq-amperage',
  bomTable: 'is-bom-table',
  powerTable: 'is-power-table',
  ipTable: 'is-ip-table',
  cableTable: 'is-cable-table'
} as const;

export const STORAGE_KEYS = {
  catalog: 'drawio-av.catalog.v1',
  panelState: 'drawio-av.panel-state.v1'
} as const;
