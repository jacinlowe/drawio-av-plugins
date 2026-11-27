import type { AvTabId } from '../domain/av-engine-interface';
import { STORAGE_KEYS } from '../domain/schema';
import type { AuditFinding } from '../domain/types';
import { h, uid } from './dom';
import { AV_PANEL_WIDTH, injectAvStyles } from './styles';
import type { ToastTone } from './tabs/tab-types';

export interface PersistedPanelState {
  isOpen: boolean;
  activeTab: AvTabId;
}

export interface DrawIoHostLike {
  container?: HTMLElement | null;
  diagramContainer?: HTMLElement | null;
  formatContainer?: HTMLElement | null;
  tabContainer?: HTMLElement | null;
  refresh?: (sizeDidChange?: boolean) => void;
}

export const AV_TABS: ReadonlyArray<{ id: AvTabId; label: string; title: string }> = [
  { id: 'inspector', label: 'Inspector', title: 'Selection Inspector & Batch Editor' },
  { id: 'catalog', label: 'Catalog', title: 'Device Catalog & Quick Block Builder' },
  { id: 'cables', label: 'Cables', title: 'Active Cable Mode, Presets & Pull Summary' },
  { id: 'lighting', label: 'Lighting', title: 'Fixtures, Auto-ID & DMX Auto-Patch' },
  { id: 'schedules', label: 'Schedules', title: 'Diagram Settings, Schedules, CSV & Audit' }
];

function isValidTabId(value: unknown): value is AvTabId {
  return (
    value === 'inspector' ||
    value === 'catalog' ||
    value === 'cables' ||
    value === 'lighting' ||
    value === 'schedules'
  );
}

export function loadPersistedPanelState(): PersistedPanelState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.panelState);
    if (!raw) {
      return { isOpen: false, activeTab: 'inspector' };
    }
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      const rec = parsed as Record<string, unknown>;
      return {
        isOpen: typeof rec['isOpen'] === 'boolean' ? rec['isOpen'] : false,
        activeTab: isValidTabId(rec['activeTab']) ? rec['activeTab'] : 'inspector'
      };
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return { isOpen: false, activeTab: 'inspector' };
}

export function savePersistedPanelState(state: PersistedPanelState): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.panelState, JSON.stringify(state));
  } catch {
    // Ignore storage quota or sandbox errors
  }
}

export interface DockShellCallbacks {
  onTabSelected: (tab: AvTabId) => void;
  onToggleRequested: (open: boolean) => void;
  onAuditBadgeClick: () => void;
}

export class AvDockShell {
  public readonly root: HTMLElement;
  private readonly host: DrawIoHostLike | null;
  private readonly callbacks: DockShellCallbacks;
  private readonly auditBadgeBtn: HTMLButtonElement;
  private readonly toastBar: HTMLDivElement;
  private readonly toastMsg: HTMLSpanElement;
  private readonly tabButtons = new Map<AvTabId, HTMLButtonElement>();
  private readonly tabPanels = new Map<AvTabId, HTMLElement>();

  private state: PersistedPanelState;
  private origRefresh: ((sizeDidChange?: boolean) => void) | null = null;
  private preAvDiagramRight = '';
  private appliedDiagramRightPx: string | null = null;
  private preAvTabRight = '';
  private appliedTabRightPx: string | null = null;
  private fallbackBaseRight: number | null = null;
  private fallbackBaseTabRight: number | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(host: DrawIoHostLike | null | undefined, callbacks: DockShellCallbacks) {
    this.host = host ?? null;
    this.callbacks = callbacks;
    this.state = loadPersistedPanelState();

    injectAvStyles(document);

    this.auditBadgeBtn = h(
      'button',
      {
        className: 'av-audit-pill',
        title: 'View Diagram Audit',
        aria: { label: 'Diagram audit status: clean' },
        onClick: () => this.callbacks.onAuditBadgeClick()
      },
      '✓ Clean'
    );

    const closeBtn = h(
      'button',
      {
        className: 'av-btn av-btn-ghost av-btn-icon',
        title: 'Close DrawIO AV (Ctrl+Shift+A)',
        aria: { label: 'Close DrawIO AV panel' },
        onClick: () => this.callbacks.onToggleRequested(false)
      },
      '×'
    );

    const header = h(
      'header',
      { className: 'av-header' },
      h(
        'div',
        { className: 'av-header-brand' },
        h('h2', { className: 'av-header-title' }, 'DrawIO AV'),
        h('span', { className: 'av-header-hint', title: 'Shortcut: Ctrl+Shift+A' }, 'Ctrl+Shift+A')
      ),
      h('div', { className: 'av-header-actions' }, this.auditBadgeBtn, closeBtn)
    );

    const tablist = h('div', {
      className: 'av-tablist',
      role: 'tablist',
      aria: { label: 'DrawIO AV Workspace Tabs' }
    });

    const viewport = h('div', { className: 'av-tabpanel-viewport' });

    for (const tabMeta of AV_TABS) {
      const tabDomId = uid(`av-tab-${tabMeta.id}`);
      const panelDomId = uid(`av-panel-${tabMeta.id}`);
      const isSelected = this.state.activeTab === tabMeta.id;

      const btn = h(
        'button',
        {
          id: tabDomId,
          className: 'av-tab',
          role: 'tab',
          title: tabMeta.title,
          tabIndex: isSelected ? 0 : -1,
          aria: {
            selected: isSelected,
            controls: panelDomId
          },
          onClick: () => this.setActiveTab(tabMeta.id, true),
          onKeyDown: (ev) => this.handleTabKeyDown(ev, tabMeta.id)
        },
        tabMeta.label
      );

      const panel = h('section', {
        id: panelDomId,
        className: 'av-tabpanel',
        role: 'tabpanel',
        hidden: !isSelected,
        aria: { labelledby: tabDomId }
      });

      this.tabButtons.set(tabMeta.id, btn);
      this.tabPanels.set(tabMeta.id, panel);
      tablist.appendChild(btn);
      viewport.appendChild(panel);
    }

    this.toastMsg = h('span', { className: 'av-toast-msg' });
    const dismissToastBtn = h(
      'button',
      {
        className: 'av-btn av-btn-ghost av-btn-icon',
        title: 'Dismiss message',
        aria: { label: 'Dismiss notification' },
        onClick: () => this.hideToast()
      },
      '×'
    );

    this.toastBar = h(
      'div',
      {
        className: 'av-toast-bar',
        role: 'status',
        hidden: true,
        aria: { live: 'polite' }
      },
      this.toastMsg,
      dismissToastBtn
    );

    this.root = h(
      'aside',
      {
        className: 'av-dock-panel',
        hidden: !this.state.isOpen,
        aria: { label: 'DrawIO AV Workspace' }
      },
      header,
      tablist,
      this.toastBar,
      viewport
    );

    const mountTarget = this.host?.container ?? document.body;
    mountTarget.appendChild(this.root);

    this.installHostRefreshHook();
    this.syncLayout();
  }

  public isOpen(): boolean {
    return this.state.isOpen;
  }

  public getActiveTab(): AvTabId {
    return this.state.activeTab;
  }

  public getTabPanel(tab: AvTabId): HTMLElement {
    const panel = this.tabPanels.get(tab);
    if (!panel) {
      throw new Error(`Unknown tab panel: ${tab}`);
    }
    return panel;
  }

  public setOpen(open: boolean): void {
    if (this.state.isOpen === open) {
      this.root.hidden = !open;
      return;
    }
    this.state = { ...this.state, isOpen: open };
    this.root.hidden = !open;
    savePersistedPanelState(this.state);
    this.syncLayout();
  }

  public setActiveTab(tab: AvTabId, notify = false, focusTab = false): void {
    const changed = this.state.activeTab !== tab;
    this.state = { ...this.state, activeTab: tab };

    for (const [id, btn] of this.tabButtons.entries()) {
      const selected = id === tab;
      btn.setAttribute('aria-selected', String(selected));
      btn.tabIndex = selected ? 0 : -1;
      if (selected && focusTab) {
        btn.focus();
      }
    }

    for (const [id, panel] of this.tabPanels.entries()) {
      panel.hidden = id !== tab;
    }

    if (changed) {
      savePersistedPanelState(this.state);
    }
    if (notify || changed) {
      this.callbacks.onTabSelected(tab);
    }
  }

  public updateAuditBadge(findings: readonly AuditFinding[]): void {
    let errorCount = 0;
    let warnCount = 0;
    for (const f of findings) {
      if (f.severity === 'error') errorCount += 1;
      else warnCount += 1;
    }

    this.auditBadgeBtn.classList.remove('is-warning', 'is-error');

    if (errorCount > 0) {
      this.auditBadgeBtn.classList.add('is-error');
      const total = errorCount + warnCount;
      this.auditBadgeBtn.textContent = `✕ ${total} Issue${total === 1 ? '' : 's'}`;
      this.auditBadgeBtn.title = `${errorCount} error(s), ${warnCount} warning(s) — click to inspect`;
      this.auditBadgeBtn.setAttribute(
        'aria-label',
        `Diagram audit: ${errorCount} errors and ${warnCount} warnings`
      );
    } else if (warnCount > 0) {
      this.auditBadgeBtn.classList.add('is-warning');
      this.auditBadgeBtn.textContent = `⚠ ${warnCount} Warn`;
      this.auditBadgeBtn.title = `${warnCount} warning(s) — click to inspect`;
      this.auditBadgeBtn.setAttribute('aria-label', `Diagram audit: ${warnCount} warnings`);
    } else {
      this.auditBadgeBtn.textContent = '✓ Clean';
      this.auditBadgeBtn.title = 'Zero diagram audit conflicts';
      this.auditBadgeBtn.setAttribute('aria-label', 'Diagram audit status: clean');
    }
  }

  public showToast(message: string, tone: ToastTone = 'success'): void {
    if (this.toastTimer !== null) {
      clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }

    this.toastBar.classList.remove('is-warning', 'is-error');
    if (tone === 'warning') {
      this.toastBar.classList.add('is-warning');
    } else if (tone === 'error') {
      this.toastBar.classList.add('is-error');
    }

    this.toastMsg.textContent = message;
    this.toastBar.hidden = false;

    const durationMs = tone === 'error' ? 6000 : 3800;
    this.toastTimer = setTimeout(() => {
      this.hideToast();
    }, durationMs);
  }

  public hideToast(): void {
    if (this.toastTimer !== null) {
      clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    this.toastBar.hidden = true;
  }

  public destroy(): void {
    this.hideToast();

    const mountTarget = this.getMountTarget();
    mountTarget?.classList.remove('av-has-open-dock');

    if (this.host && this.origRefresh) {
      this.restorePreAvHostOffsets();
      this.host.refresh = this.origRefresh;
      this.origRefresh = null;
      this.host.refresh(true);
    } else if (!this.isGridLayoutHost() && this.host?.diagramContainer) {
      if (this.fallbackBaseRight !== null) {
        this.host.diagramContainer.style.right = `${this.fallbackBaseRight}px`;
      }
      if (this.host.tabContainer && this.fallbackBaseTabRight !== null) {
        this.host.tabContainer.style.right = `${this.fallbackBaseTabRight}px`;
      }
    }

    if (this.root.parentNode) {
      this.root.parentNode.removeChild(this.root);
    }
  }

  private handleTabKeyDown(ev: KeyboardEvent, currentTab: AvTabId): void {
    const idx = AV_TABS.findIndex((t) => t.id === currentTab);
    if (idx < 0) return;

    let nextIdx = -1;
    if (ev.key === 'ArrowRight') {
      nextIdx = (idx + 1) % AV_TABS.length;
    } else if (ev.key === 'ArrowLeft') {
      nextIdx = (idx - 1 + AV_TABS.length) % AV_TABS.length;
    } else if (ev.key === 'Home') {
      nextIdx = 0;
    } else if (ev.key === 'End') {
      nextIdx = AV_TABS.length - 1;
    }

    if (nextIdx >= 0) {
      const target = AV_TABS[nextIdx];
      if (target) {
        ev.preventDefault();
        this.setActiveTab(target.id, true, true);
      }
    }
  }

  private getMountTarget(): HTMLElement | null {
    return this.host?.container ?? this.root.parentElement;
  }

  private isGridLayoutHost(): boolean {
    const target = this.getMountTarget();
    if (!target) return false;
    if (target.classList.contains('geEditor')) {
      return true;
    }
    try {
      return window.getComputedStyle(target).display === 'grid';
    } catch {
      return false;
    }
  }

  private applyGridLayoutSync(): void {
    const target = this.getMountTarget();
    target?.classList.toggle('av-has-open-dock', this.state.isOpen);
    this.root.style.top = '';
    this.root.style.right = '';
    this.root.style.bottom = '';
  }

  private installHostRefreshHook(): void {
    const hostRef = this.host;
    const refreshFn = hostRef?.refresh;
    if (!hostRef || typeof refreshFn !== 'function') {
      return;
    }
    this.preAvDiagramRight = hostRef.diagramContainer?.style.right ?? '';
    this.preAvTabRight = hostRef.tabContainer?.style.right ?? '';

    const orig: (sizeDidChange?: boolean) => void = refreshFn.bind(hostRef);
    this.origRefresh = orig;

    hostRef.refresh = (sizeDidChange?: boolean): void => {
      if (this.isGridLayoutHost()) {
        this.restorePreAvHostOffsets();
        this.applyGridLayoutSync();
        orig(sizeDidChange);
        return;
      }
      this.restorePreAvHostOffsets();
      orig(sizeDidChange);
      this.applyHostOffsetsAfterNativeRefresh();
    };
  }

  private restorePreAvHostOffsets(): void {
    const diagram = this.host?.diagramContainer;
    if (
      diagram &&
      this.appliedDiagramRightPx !== null &&
      diagram.style.right === this.appliedDiagramRightPx
    ) {
      diagram.style.right = this.preAvDiagramRight;
    }
    this.appliedDiagramRightPx = null;

    const tab = this.host?.tabContainer;
    if (tab && this.appliedTabRightPx !== null && tab.style.right === this.appliedTabRightPx) {
      tab.style.right = this.preAvTabRight;
    }
    this.appliedTabRightPx = null;
  }

  private syncLayout(): void {
    if (this.isGridLayoutHost()) {
      this.restorePreAvHostOffsets();
      this.applyGridLayoutSync();
      if (this.host && typeof this.host.refresh === 'function') {
        this.host.refresh(true);
      } else {
        (
          this.host as { editor?: { graph?: { sizeDidChange?: () => void } } } | null
        )?.editor?.graph?.sizeDidChange?.();
      }
      return;
    }

    if (this.host && typeof this.host.refresh === 'function') {
      this.host.refresh(true);
      return;
    }
    this.applyFallbackOffsets();
  }

  private isDockedVisibleFormatPanel(formatEl: HTMLElement | null | undefined): formatEl is HTMLElement {
    if (!formatEl) return false;
    if (formatEl.hidden || formatEl.style.display === 'none') return false;
    if (formatEl.style.position === 'fixed') return false;
    return true;
  }

  private applyHostOffsetsAfterNativeRefresh(): void {
    const diagram = this.host?.diagramContainer;
    if (!diagram) {
      return;
    }

    this.preAvDiagramRight = diagram.style.right;
    if (this.host?.tabContainer) {
      this.preAvTabRight = this.host.tabContainer.style.right;
    }

    const formatEl = this.host?.formatContainer;
    const dockedFormatBottom =
      this.isDockedVisibleFormatPanel(formatEl) &&
      formatEl.style.bottom &&
      formatEl.style.bottom !== 'auto'
        ? formatEl.style.bottom
        : '';

    const nativeTop = diagram.style.top || '0px';
    const nativeBottom = dockedFormatBottom || diagram.style.bottom || '0px';
    const nativeRight = parseFloat(diagram.style.right || '0') || 0;

    this.root.style.top = nativeTop;
    this.root.style.bottom = nativeBottom;
    this.root.style.right = `${nativeRight}px`;

    if (this.state.isOpen) {
      const nextRight = `${nativeRight + AV_PANEL_WIDTH}px`;
      diagram.style.right = nextRight;
      this.appliedDiagramRightPx = nextRight;

      if (this.host?.tabContainer) {
        const nativeTabRight = parseFloat(this.host.tabContainer.style.right || '0') || 0;
        const nextTabRight = `${nativeTabRight + AV_PANEL_WIDTH}px`;
        this.host.tabContainer.style.right = nextTabRight;
        this.appliedTabRightPx = nextTabRight;
      }
    }
  }

  private applyFallbackOffsets(): void {
    const diagram = this.host?.diagramContainer;
    if (!diagram) {
      return;
    }

    if (this.fallbackBaseRight === null) {
      this.fallbackBaseRight = parseFloat(diagram.style.right || '0') || 0;
    }
    if (this.host?.tabContainer && this.fallbackBaseTabRight === null) {
      this.fallbackBaseTabRight = parseFloat(this.host.tabContainer.style.right || '0') || 0;
    }

    let formatWidth = this.fallbackBaseRight;
    const formatEl = this.host?.formatContainer;
    if (formatEl) {
      if (!this.isDockedVisibleFormatPanel(formatEl)) {
        formatWidth = 0;
      } else {
        const explicitFormatWidth =
          parseFloat(formatEl.style.width || '0') || formatEl.offsetWidth || 0;
        formatWidth = explicitFormatWidth > 0 ? explicitFormatWidth : this.fallbackBaseRight;
      }
    }

    this.root.style.top = diagram.style.top || '0px';
    this.root.style.bottom = diagram.style.bottom || '0px';
    this.root.style.right = `${formatWidth}px`;

    diagram.style.right = this.state.isOpen
      ? `${formatWidth + AV_PANEL_WIDTH}px`
      : `${formatWidth}px`;

    if (this.host?.tabContainer && this.fallbackBaseTabRight !== null) {
      this.host.tabContainer.style.right = this.state.isOpen
        ? `${this.fallbackBaseTabRight + AV_PANEL_WIDTH}px`
        : `${this.fallbackBaseTabRight}px`;
    }
  }
}
