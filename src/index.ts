import {
  BrowserStorageAdapter,
  MxGraphAdapter,
  type MxCellLike,
  type MxEditorUiLike
} from './adapters/mx-graph-adapter';
import { AvEngine } from './domain/av-engine';
import type { AvTabId } from './domain/av-engine-interface';
import { AV_ATTRS, LEGACY_ATTRS } from './domain/schema';
import { AvWorkspace } from './ui/av-workspace';
import type { DrawIoHostLike } from './ui/dock-shell';

export interface DrawIoMenuPopupLike {
  addItem(
    title: string,
    image: string | null,
    funct: () => void,
    parent?: unknown,
    iconCls?: string | null,
    enabled?: boolean,
    active?: boolean,
    noHover?: boolean
  ): HTMLElement | null;
  addSeparator(parent?: unknown): void;
}

export interface DrawIoMenuEntryLike {
  funct: (menu: DrawIoMenuPopupLike, parent?: unknown) => void;
  enabled?: boolean;
  isEnabled?: () => boolean;
}

export interface DrawIoPluginUiLike extends MxEditorUiLike, DrawIoHostLike {
  __drawIoAvInstalled?: boolean;
  actions?: {
    addAction(
      key: string,
      funct: () => void,
      enabled?: boolean,
      iconCls?: string | null,
      shortcut?: string
    ): unknown;
    get(key: string): { funct: () => void } | undefined;
  };
  keyHandler?: {
    bindAction(code: number, control: boolean, key: string, shift?: boolean): void;
  };
  menus?: {
    get(name: string): DrawIoMenuEntryLike | undefined;
    put?(name: string, menu: DrawIoMenuEntryLike): void;
  };
  menubar?: {
    container?: HTMLElement | null;
    addMenu?(label: string, funct: (menu: DrawIoMenuPopupLike, parent?: unknown) => void, before?: Node | null): HTMLElement | null;
  };
}

interface DrawGlobals {
  Draw?: {
    loadPlugin(callback: (ui: DrawIoPluginUiLike) => void): void;
  };
  Menu?: new (
    funct: (menu: DrawIoMenuPopupLike, parent?: unknown) => void,
    enabled?: boolean
  ) => DrawIoMenuEntryLike;
  mxEvent?: {
    CHANGE: string;
    CELLS_ADDED: string;
  };
  mxUtils?: {
    isNode(value: unknown): value is Element;
  };
  Graph?: {
    prototype?: {
      defaultEdgeStyle?: Record<string, unknown>;
    };
  };
}

function getCellAttr(cell: MxCellLike, attrName: string): string {
  const val = cell.value;
  if (
    typeof val === 'object' &&
    val !== null &&
    'getAttribute' in val &&
    typeof (val as Element).getAttribute === 'function'
  ) {
    return (val as Element).getAttribute(attrName) ?? '';
  }
  return '';
}

function isAlreadyProvisionedCable(cell: MxCellLike): boolean {
  if (getCellAttr(cell, AV_ATTRS.kind).toLowerCase() === 'cable') {
    return true;
  }
  if (
    getCellAttr(cell, AV_ATTRS.signalType) !== '' ||
    getCellAttr(cell, LEGACY_ATTRS.lineType) !== '' ||
    getCellAttr(cell, AV_ATTRS.cableId) !== '' ||
    getCellAttr(cell, AV_ATTRS.cableLength) !== ''
  ) {
    return true;
  }
  const tags = getCellAttr(cell, AV_ATTRS.tags).toLowerCase();
  return tags.split(/[\s,;]+/).includes('cable');
}

export interface InstalledAvPluginHandle {
  engine: AvEngine;
  workspace: AvWorkspace;
  adapter: MxGraphAdapter;
  destroy(): void;
}

/**
 * Installs the unified DrawIO AV Suite into a Draw.io `EditorUi` host instance.
 */
export function installDrawIoAvPlugin(ui: DrawIoPluginUiLike): InstalledAvPluginHandle | null {
  if (!ui || !ui.editor || !ui.editor.graph) {
    return null;
  }
  if (ui.__drawIoAvInstalled) {
    return null;
  }
  ui.__drawIoAvInstalled = true;

  const globals = globalThis as unknown as DrawGlobals;
  const mxEvent = globals.mxEvent ?? {
    CHANGE: 'change',
    CELLS_ADDED: 'cellsAdded'
  };

  const adapter = new MxGraphAdapter(ui);
  const storage = new BrowserStorageAdapter();
  const engine = new AvEngine(adapter, storage);
  const workspace = new AvWorkspace(ui, engine);

  const disposeAdapterEvents = adapter.bindEngineEvents(engine);

  const graph = ui.editor.graph;
  const model = graph.getModel();

  // Default all newly drawn lines to "Auto-route around shapes" (libavoidRouting=1) and transparent label backgrounds
  const graphWithEdgeDefaults = graph as unknown as {
    currentEdgeStyle?: Record<string, unknown>;
    defaultEdgeStyle?: Record<string, unknown>;
    getStylesheet?(): { getDefaultEdgeStyle?(): Record<string, unknown> | undefined };
  };

  const applyAvEdgeDefaults = (target: Record<string, unknown> | undefined): (() => void) => {
    if (!target) {
      return () => {};
    }
    const snapshot = new Map<string, { hadKey: boolean; value: unknown }>();
    const keys = [
      'edgeStyle',
      'libavoidRouting',
      'rounded',
      'curved',
      'noEdgeStyle',
      'labelBackgroundColor',
      'defaultLabelBackgroundColor'
    ];
    for (const k of keys) {
      snapshot.set(k, {
        hadKey: Object.prototype.hasOwnProperty.call(target, k),
        value: target[k]
      });
    }

    target['edgeStyle'] = 'orthogonalEdgeStyle';
    target['libavoidRouting'] = '1';
    target['rounded'] = '1';
    delete target['curved'];
    delete target['noEdgeStyle'];
    target['labelBackgroundColor'] = 'none';
    delete target['defaultLabelBackgroundColor'];

    return () => {
      for (const [k, prev] of snapshot.entries()) {
        if (prev.hadKey) {
          target[k] = prev.value;
        } else {
          delete target[k];
        }
      }
    };
  };

  const restoreEdgeDefaultFns = [
    applyAvEdgeDefaults(globals.Graph?.prototype?.defaultEdgeStyle),
    applyAvEdgeDefaults(
      graphWithEdgeDefaults.defaultEdgeStyle !== globals.Graph?.prototype?.defaultEdgeStyle
        ? graphWithEdgeDefaults.defaultEdgeStyle
        : undefined
    ),
    applyAvEdgeDefaults(graphWithEdgeDefaults.currentEdgeStyle),
    applyAvEdgeDefaults(graphWithEdgeDefaults.getStylesheet?.()?.getDefaultEdgeStyle?.())
  ];

  // Contextual selection sync: auto-focus Inspector when open unless batch-selecting in Cables/Lighting
  const onSelectionChange = (): void => {
    if (adapter.isExecutingTransaction()) {
      return;
    }
    if (!workspace.isOpen()) {
      return;
    }

    const sel = engine.getSelectionInspectorState();
    workspace.onSelectionChanged();

    if (sel.mode === 'equipment') {
      if (workspace.getActiveTab() !== 'inspector') {
        workspace.openTab('inspector');
      }
    } else if (sel.mode === 'fixture') {
      // Keep Lighting tab active if user is batch-selecting fixtures for Auto-ID / DMX Auto-Patch
      const activeTab = workspace.getActiveTab();
      if (activeTab !== 'lighting' && activeTab !== 'inspector') {
        workspace.openTab('inspector');
      }
    } else if (sel.mode === 'cable') {
      // Keep Cables tab active if user is batch-selecting cables for presets / numbering
      const activeTab = workspace.getActiveTab();
      if (activeTab !== 'cables' && activeTab !== 'inspector') {
        workspace.openTab('inspector');
      }
    }
  };

  graph.getSelectionModel().addListener?.(mxEvent.CHANGE, onSelectionChange);

  // Active Cable Mode: auto-tag newly drawn edges without clobbering copy-pasted cables or undo/redo
  const graphWithEvents = graph as unknown as {
    addListener?(name: string, handler: (sender: unknown, evt: { getProperty(key: string): unknown }) => void): void;
    removeListener?(handler: (sender: unknown, evt: { getProperty(key: string): unknown }) => void): void;
  };

  const onCellsAdded = (_sender: unknown, evt: { getProperty(key: string): unknown }): void => {
    if (adapter.isExecutingTransaction() || adapter.isUndoOrRedoInProgress()) {
      return;
    }
    const cableMode = workspace.getActiveCableMode();
    if (!cableMode.enabled) {
      return;
    }

    const rawCells = evt?.getProperty?.('cells');
    if (!Array.isArray(rawCells) || rawCells.length === 0) {
      return;
    }

    const newUntaggedEdgeIds: string[] = [];
    for (const cell of rawCells as MxCellLike[]) {
      if (cell && model.isEdge(cell) && !isAlreadyProvisionedCable(cell)) {
        newUntaggedEdgeIds.push(String(cell.id));
      }
    }

    if (newUntaggedEdgeIds.length > 0) {
      engine.autoTagNewEdges(
        newUntaggedEdgeIds,
        cableMode.signalType,
        cableMode.defaultLength
      );
    }
  };

  graphWithEvents.addListener?.(mxEvent.CELLS_ADDED, onCellsAdded);

  // Register actions
  const openTabAction = (tab: AvTabId): (() => void) => () => workspace.openTab(tab);

  const registerActions = (): void => {
    if (!ui.actions) return;
    ui.actions.addAction('avTogglePanel', () => workspace.togglePanel(), true, null, 'Ctrl+Shift+A');
    ui.actions.addAction('avOpenInspector', openTabAction('inspector'), true, null, 'Ctrl+Shift+E');
    ui.actions.addAction('avOpenCatalog', openTabAction('catalog'), true, null);
    ui.actions.addAction('avOpenCables', openTabAction('cables'), true, null, 'Ctrl+Shift+C');
    ui.actions.addAction('avOpenLighting', openTabAction('lighting'), true, null, 'Ctrl+Shift+L');
    ui.actions.addAction('avOpenSchedules', openTabAction('schedules'), true, null);
    ui.actions.addAction('avRefreshSchedules', () => {
      engine.refreshAllActiveSchedules();
      workspace.showToast('Refreshed all active Schedules.', 'success');
    });
    ui.actions.addAction('avRunAudit', () => {
      const findings = engine.runAudit();
      workspace.openTab('schedules');
      workspace.showToast(
        findings.length === 0
          ? 'Diagram audit passed with zero conflicts.'
          : `Audit found ${findings.length} issue(s).`,
        findings.length === 0 ? 'success' : 'warning'
      );
    });
  };

  registerActions();

  // Bind Keyboard Shortcuts via Draw.io keyHandler
  if (ui.keyHandler) {
    ui.keyHandler.bindAction(65, true, 'avTogglePanel', true); // Ctrl+Shift+A
    ui.keyHandler.bindAction(69, true, 'avOpenInspector', true); // Ctrl+Shift+E
    ui.keyHandler.bindAction(67, true, 'avOpenCables', true); // Ctrl+Shift+C
    ui.keyHandler.bindAction(76, true, 'avOpenLighting', true); // Ctrl+Shift+L
  }

  // Build AV Tools menu items
  const populateAvMenu = (menu: DrawIoMenuPopupLike, parent?: unknown): void => {
    const toggleLabel = workspace.isOpen()
      ? 'Hide DrawIO AV Panel (Ctrl+Shift+A)'
      : 'Show DrawIO AV Panel (Ctrl+Shift+A)';

    menu.addItem(toggleLabel, null, () => workspace.togglePanel(), parent);
    menu.addSeparator(parent);
    menu.addItem('Inspector & Equipment (Ctrl+Shift+E)', null, openTabAction('inspector'), parent);
    menu.addItem('Device Catalog & Builder', null, openTabAction('catalog'), parent);
    menu.addItem('Cables & Signal Presets (Ctrl+Shift+C)', null, openTabAction('cables'), parent);
    menu.addItem('Lighting & DMX Patcher (Ctrl+Shift+L)', null, openTabAction('lighting'), parent);
    menu.addItem('Schedules, CSV & Settings', null, openTabAction('schedules'), parent);
    menu.addSeparator(parent);
    menu.addItem('Refresh All Active Schedules', null, () => {
      engine.refreshAllActiveSchedules();
      workspace.showToast('Refreshed all active Schedules.', 'success');
    }, parent);
    menu.addItem('Run Full Diagram Audit', null, () => {
      const findings = engine.runAudit();
      workspace.openTab('schedules');
      workspace.showToast(
        findings.length === 0
          ? 'Diagram audit passed with zero conflicts.'
          : `Audit found ${findings.length} issue(s).`,
        findings.length === 0 ? 'success' : 'warning'
      );
    }, parent);
  };

  // 1. Inject top-level "AV Tools" menu into Draw.io menubar when available
  let addedMenuBarEl: HTMLElement | null = null;
  let patchedViewMenuRef: DrawIoMenuEntryLike | null = null;
  let origViewMenuFunct: DrawIoMenuEntryLike['funct'] | null = null;

  if (ui.menus) {
    const menuEntry: DrawIoMenuEntryLike =
      typeof globals.Menu === 'function'
        ? new globals.Menu(populateAvMenu, true)
        : { funct: populateAvMenu, enabled: true, isEnabled: () => true };

    ui.menus.put?.('avTools', menuEntry);

    if (ui.menubar?.addMenu) {
      const helpEl = ui.menubar.container?.lastElementChild ?? null;
      addedMenuBarEl = ui.menubar.addMenu('AV Tools', menuEntry.funct, helpEl);
    }

    // 2. Also add quick access in the "View" menu for Minimal/Sketch themes without a top menubar
    const viewMenu = ui.menus.get('view');
    if (viewMenu) {
      const origViewFunct = viewMenu.funct;
      patchedViewMenuRef = viewMenu;
      origViewMenuFunct = origViewFunct;
      viewMenu.funct = function patchedViewMenu(menu: DrawIoMenuPopupLike, parent?: unknown): void {
        origViewFunct.call(this, menu, parent);
        menu.addSeparator(parent);
        menu.addItem('DrawIO AV Panel (Ctrl+Shift+A)', null, () => workspace.togglePanel(), parent);
      };
    }
  }

  return {
    engine,
    workspace,
    adapter,
    destroy(): void {
      for (const restore of restoreEdgeDefaultFns) {
        restore();
      }
      graph.getSelectionModel().removeListener?.(onSelectionChange);
      graphWithEvents.removeListener?.(onCellsAdded);
      disposeAdapterEvents();
      if (patchedViewMenuRef && origViewMenuFunct) {
        patchedViewMenuRef.funct = origViewMenuFunct;
      }
      if (addedMenuBarEl?.parentNode) {
        addedMenuBarEl.parentNode.removeChild(addedMenuBarEl);
      }
      workspace.destroy();
      ui.__drawIoAvInstalled = false;
    }
  };
}

// Auto-register when loaded inside Draw.io runtime
const runtimeGlobals = globalThis as unknown as DrawGlobals;
if (runtimeGlobals.Draw && typeof runtimeGlobals.Draw.loadPlugin === 'function') {
  runtimeGlobals.Draw.loadPlugin((ui) => {
    installDrawIoAvPlugin(ui);
  });
}
