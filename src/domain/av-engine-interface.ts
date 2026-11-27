import type {
  AuditFinding,
  AutoIdOptions,
  AutoPatchOptions,
  CableEntity,
  CablePatchInput,
  CablePullBucket,
  CustomEquipmentBuildInput,
  DeviceProfile,
  DiagramSettings,
  EquipmentEntity,
  EquipmentPatchInput,
  PortSpec,
  ScheduleKind,
  SelectionInspectorState,
  SignalTypeStyle
} from './types';

export type AvTabId = 'inspector' | 'catalog' | 'cables' | 'lighting' | 'schedules';

export interface AvEngineContract {
  // Subscriptions & Change Notifications
  subscribe(listener: () => void): () => void;
  notifyExternalGraphChange(options?: { isUndoOrRedo?: boolean }): void;

  // Diagram Settings
  getSettings(): DiagramSettings;
  updateSettings(patch: Partial<DiagramSettings>): DiagramSettings;

  // Selection & Inspector
  getSelectionInspectorState(): SelectionInspectorState;
  provisionSelection(kind: 'equipment' | 'fixture', groupFirst?: boolean): number;
  applyEquipmentPatch(cellIds: string[], patch: EquipmentPatchInput): void;
  applyCablePatch(cellIds: string[], patch: CablePatchInput): void;
  updateEquipmentPorts(cellId: string, portsIn: PortSpec[], portsOut: PortSpec[]): void;

  // Catalog & Device Placement
  getCatalog(): DeviceProfile[];
  saveProfile(profile: Omit<DeviceProfile, 'id'> & { id?: string }): DeviceProfile;
  deleteProfile(profileId: string): void;
  resetBuiltInProfiles(): void;
  exportCatalogJson(): string;
  importCatalogJson(jsonText: string, mode?: 'merge' | 'replace'): { imported: number };
  placeFromProfile(profileId: string, options?: { dmxMode?: string }): string | null;
  buildCustomEquipmentBlock(input: CustomEquipmentBuildInput): string;
  syncCanvasFromProfile(profileId: string): number;
  parsePortShorthand(portText: string, direction: 'in' | 'out'): PortSpec[];

  // Entities & Cables
  getEquipmentList(): EquipmentEntity[];
  getFixtures(): EquipmentEntity[];
  getCables(): CableEntity[];
  getCablePullBuckets(): CablePullBucket[];
  getSignalTypes(): SignalTypeStyle[];
  saveCustomSignalType(style: SignalTypeStyle): void;
  deleteCustomSignalType(key: string): void;
  getStockLengthPresets(): number[];
  applyStockLengthToSelection(lengthInDiagramUnit: number): number;
  autoNumberSelectedCables(prefix: string, startNumber: number): number;
  autoTagNewEdges(
    edgeIds: string[],
    signalTypeKey: string,
    defaultLengthInput?: string
  ): void;
  selectAndHighlightCables(signalType: string, formattedLength?: string): number;

  // Lighting DMX
  autoNumberLightingIds(options: AutoIdOptions): number;
  autoPatchDmx(options: AutoPatchOptions): number;

  // Audits
  runAudit(): AuditFinding[];
  selectAndHighlightCells(cellIds: string[]): void;

  // Schedules & CSV Export
  getActiveScheduleKinds(): ScheduleKind[];
  insertOrRefreshSchedule(kind: ScheduleKind): string;
  refreshAllActiveSchedules(): void;
  exportScheduleCsv(kind: ScheduleKind): { filename: string; csv: string };
}
