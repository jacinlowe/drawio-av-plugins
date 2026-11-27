import type { AvEngineContract, AvTabId } from '../domain/av-engine-interface';
import { AvDockShell, type DrawIoHostLike } from './dock-shell';
import { isInputFocusedWithin, setHostSaveDataHandler, type HostSaveDataFn } from './dom';
import { CablesTab, type ActiveCableModeState } from './tabs/cables-tab';
import { CatalogTab } from './tabs/catalog-tab';
import { InspectorTab } from './tabs/inspector-tab';
import { LightingTab } from './tabs/lighting-tab';
import { SchedulesTab } from './tabs/schedules-tab';
import type { AvTabContext, AvTabView, ToastTone } from './tabs/tab-types';

export type { ActiveCableModeState, ToastTone };

export class AvWorkspace {
  private readonly engine: AvEngineContract;
  private readonly shell: AvDockShell;
  private readonly tabs: ReadonlyMap<AvTabId, AvTabView>;
  private readonly cablesTab: CablesTab;
  private readonly unsubscribeEngine: () => void;
  private readonly cleanupPointerGuards: () => void;
  private isPointerDownInShell = false;
  private pendingRefreshWhilePressed = false;
  private destroyed = false;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  constructor(drawIoUi: any, engine: AvEngineContract) {
    this.engine = engine;

    const isElectronRuntime =
      Boolean((globalThis as Record<string, unknown>)['mxIsElectron']) &&
      drawIoUi &&
      typeof drawIoUi.saveData === 'function';
    if (isElectronRuntime) {
      const boundSave: HostSaveDataFn = (filename, format, data, mimeType, base64Encoded) =>
        drawIoUi.saveData(filename, format, data, mimeType, base64Encoded);
      setHostSaveDataHandler(boundSave);
    }

    this.shell = new AvDockShell(drawIoUi as DrawIoHostLike | null | undefined, {
      onTabSelected: (tab) => {
        if (this.destroyed) return;
        this.tabs.get(tab)?.refresh({ preserveFocus: false });
      },
      onToggleRequested: (open) => {
        this.togglePanel(open);
      },
      onAuditBadgeClick: () => {
        const findings = this.engine.runAudit();
        const allLighting =
          findings.length > 0 &&
          findings.every(
            (f) =>
              f.category === 'dmx-overlap' ||
              f.category === 'dmx-overflow' ||
              f.category === 'duplicate-fid'
          );
        this.openTab(allLighting ? 'lighting' : 'schedules');
      }
    });

    const tabContext: AvTabContext = {
      engine: this.engine,
      openTab: (tab) => this.openTab(tab),
      showToast: (message, tone) => this.showToast(message, tone),
      refreshHeaderAudit: () => this.refreshAuditIndicator()
    };

    const inspectorTab = new InspectorTab(tabContext);
    const catalogTab = new CatalogTab(tabContext);
    this.cablesTab = new CablesTab(tabContext);
    const lightingTab = new LightingTab(tabContext);
    const schedulesTab = new SchedulesTab(tabContext);

    const map = new Map<AvTabId, AvTabView>([
      ['inspector', inspectorTab],
      ['catalog', catalogTab],
      ['cables', this.cablesTab],
      ['lighting', lightingTab],
      ['schedules', schedulesTab]
    ]);
    this.tabs = map;

    for (const [id, view] of this.tabs.entries()) {
      this.shell.getTabPanel(id).appendChild(view.root);
    }

    this.refreshAuditIndicator();

    const onShellMouseDown = (): void => {
      this.isPointerDownInShell = true;
    };
    const releasePointerGuard = (): void => {
      if (!this.isPointerDownInShell) return;
      this.isPointerDownInShell = false;
      if (this.pendingRefreshWhilePressed) {
        this.pendingRefreshWhilePressed = false;
        queueMicrotask(() => {
          if (this.destroyed || !this.shell.isOpen()) return;
          const preserveFocus = isInputFocusedWithin(this.shell.root);
          const activeTab = this.shell.getActiveTab();
          this.tabs.get(activeTab)?.refresh({ preserveFocus });
        });
      }
    };

    this.shell.root.addEventListener('mousedown', onShellMouseDown, true);
    window.addEventListener('mouseup', releasePointerGuard, true);
    window.addEventListener('dragend', releasePointerGuard, true);
    window.addEventListener('blur', releasePointerGuard);

    this.cleanupPointerGuards = () => {
      this.shell.root.removeEventListener('mousedown', onShellMouseDown, true);
      window.removeEventListener('mouseup', releasePointerGuard, true);
      window.removeEventListener('dragend', releasePointerGuard, true);
      window.removeEventListener('blur', releasePointerGuard);
    };

    this.unsubscribeEngine = this.engine.subscribe(() => {
      if (this.destroyed) return;
      this.refreshAuditIndicator();
      if (!this.shell.isOpen()) return;
      if (this.isPointerDownInShell) {
        this.pendingRefreshWhilePressed = true;
        return;
      }

      const preserveFocus = isInputFocusedWithin(this.shell.root);
      const activeTab = this.shell.getActiveTab();
      this.tabs.get(activeTab)?.refresh({ preserveFocus });
    });
  }

  public togglePanel(forceOpen?: boolean): void {
    if (this.destroyed) return;
    const nextOpen = forceOpen ?? !this.shell.isOpen();
    this.shell.setOpen(nextOpen);

    if (nextOpen) {
      this.refreshAuditIndicator();
      const active = this.shell.getActiveTab();
      this.tabs.get(active)?.refresh({ preserveFocus: true });
    }
  }

  public openTab(tab: AvTabId): void {
    if (this.destroyed) return;
    if (!this.shell.isOpen()) {
      this.shell.setOpen(true);
    }
    this.shell.setActiveTab(tab, true);
    this.refreshAuditIndicator();
  }

  public isOpen(): boolean {
    return !this.destroyed && this.shell.isOpen();
  }

  public getActiveTab(): AvTabId {
    return this.shell.getActiveTab();
  }

  public onSelectionChanged(): void {
    if (this.destroyed || !this.shell.isOpen()) {
      return;
    }
    if (this.isPointerDownInShell) {
      this.pendingRefreshWhilePressed = true;
      return;
    }

    const typingInPanel = isInputFocusedWithin(this.shell.root);
    const activeTab = this.shell.getActiveTab();

    // Always keep Inspector synchronized without stealing focus while typing
    this.tabs.get('inspector')?.refresh({ preserveFocus: typingInPanel });

    if (activeTab !== 'inspector') {
      this.tabs.get(activeTab)?.refresh({ preserveFocus: true });
    }
  }

  public getActiveCableMode(): { enabled: boolean; signalType: string; defaultLength: string } {
    return this.cablesTab.getActiveCableMode();
  }

  public showToast(message: string, tone: ToastTone = 'success'): void {
    if (this.destroyed) return;
    this.shell.showToast(message, tone);
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.cleanupPointerGuards();
    this.unsubscribeEngine();
    setHostSaveDataHandler(null);

    for (const view of this.tabs.values()) {
      view.destroy?.();
    }
    this.shell.destroy();
  }

  private refreshAuditIndicator(): void {
    if (this.destroyed) return;
    const findings = this.engine.runAudit();
    this.shell.updateAuditBadge(findings);
  }
}
