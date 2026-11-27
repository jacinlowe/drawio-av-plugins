import type { AvEngineContract, AvTabId } from '../../domain/av-engine-interface';

export type ToastTone = 'success' | 'warning' | 'error';

export interface AvTabContext {
  readonly engine: AvEngineContract;
  readonly openTab: (tab: AvTabId) => void;
  readonly showToast: (message: string, tone?: ToastTone) => void;
  readonly refreshHeaderAudit: () => void;
}

export interface AvTabView {
  readonly id: AvTabId;
  readonly root: HTMLElement;
  refresh(options?: { preserveFocus?: boolean }): void;
  destroy?(): void;
}
