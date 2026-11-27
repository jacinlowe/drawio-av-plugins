// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { installDrawIoAvPlugin, type DrawIoPluginUiLike } from '../src/index';
import type { MxCellLike } from '../src/adapters/mx-graph-adapter';

function createFakeMxHost() {
  const root: MxCellLike = { id: '0', children: [] };
  const layer0: MxCellLike = { id: '1', parent: root, children: [] };
  root.children = [layer0];

  const cellsById = new Map<string, MxCellLike>([
    ['0', root],
    ['1', layer0]
  ]);
  let nextId = 10;
  let selection: MxCellLike[] = [];

  const modelListeners: Array<(sender: unknown, evt: unknown) => void> = [];
  const selectionListeners: Array<(sender: unknown, evt: unknown) => void> = [];
  const cellsAddedListeners: Array<(sender: unknown, evt: { getProperty(k: string): unknown }) => void> = [];

  const model = {
    cells: Object.fromEntries(cellsById),
    getRoot: () => root,
    getCell: (id: string) => cellsById.get(id),
    isVertex: (c: MxCellLike | null | undefined) => Boolean(c?.vertex),
    isEdge: (c: MxCellLike | null | undefined) => Boolean(c?.edge),
    getParent: (c: MxCellLike) => c.parent ?? null,
    getChildCount: (c: MxCellLike) => c.children?.length ?? 0,
    getChildAt: (c: MxCellLike, i: number) => c.children![i]!,
    getTerminal: (c: MxCellLike, isSource: boolean) => (isSource ? c.source ?? null : c.target ?? null),
    getValue: (c: MxCellLike) => c.value,
    setValue: (c: MxCellLike, v: unknown) => {
      c.value = v;
    },
    getStyle: (c: MxCellLike) => c.style ?? '',
    setStyle: (c: MxCellLike, s: string) => {
      c.style = s;
    },
    getGeometry: (c: MxCellLike) =>
      c.geometry ?? {
        x: 0,
        y: 0,
        width: 100,
        height: 40,
        clone() {
          return { ...this };
        }
      },
    setGeometry: (c: MxCellLike, g: MxCellLike['geometry']) => {
      c.geometry = g;
    },
    add: (parent: MxCellLike, child: MxCellLike, index?: number) => {
      if (child.parent?.children) {
        child.parent.children = child.parent.children.filter((x) => x !== child);
      }
      child.parent = parent;
      parent.children = parent.children ?? [];
      if (index !== undefined && index >= 0 && index <= parent.children.length) {
        parent.children.splice(index, 0, child);
      } else {
        parent.children.push(child);
      }
      cellsById.set(child.id, child);
      return child;
    },
    beginUpdate: vi.fn(),
    endUpdate: vi.fn(),
    addListener: (_name: string, fn: (s: unknown, e: unknown) => void) => modelListeners.push(fn),
    removeListener: (fn: (s: unknown, e: unknown) => void) => {
      const idx = modelListeners.indexOf(fn);
      if (idx >= 0) modelListeners.splice(idx, 1);
    }
  };

  const graph = {
    currentEdgeStyle: {
      edgeStyle: 'orthogonalEdgeStyle',
      rounded: '0',
      defaultLabelBackgroundColor: 'page'
    } as Record<string, unknown>,
    view: {
      scale: 1,
      translate: { x: 0, y: 0 },
      getState: () => ({})
    },
    getModel: () => model,
    getDefaultParent: () => layer0,
    getSelectionCells: () => selection,
    setSelectionCells: (cells: MxCellLike[]) => {
      selection = [...cells];
      selectionListeners.forEach((fn) => fn(graph, {}));
    },
    getSelectionModel: () => ({
      addListener: (_name: string, fn: (s: unknown, e: unknown) => void) => selectionListeners.push(fn),
      removeListener: (fn: (s: unknown, e: unknown) => void) => {
        const idx = selectionListeners.indexOf(fn);
        if (idx >= 0) selectionListeners.splice(idx, 1);
      }
    }),
    getInsertPoint: () => ({ x: 120, y: 80 }),
    insertVertex: (
      parent: MxCellLike,
      id: string | null,
      value: unknown,
      x: number,
      y: number,
      width: number,
      height: number,
      style?: string
    ) => {
      const cellId = id ?? `cell-${++nextId}`;
      const v: MxCellLike = {
        id: cellId,
        vertex: true,
        value,
        style: style ?? '',
        geometry: {
          x,
          y,
          width,
          height,
          clone() {
            return { ...this };
          }
        },
        children: []
      };
      model.add(parent, v);
      return v;
    },
    removeCells: (cells: MxCellLike[]) => {
      for (const c of cells) {
        if (c.parent?.children) {
          c.parent.children = c.parent.children.filter((x) => x !== c);
        }
        cellsById.delete(c.id);
      }
      return cells;
    },
    groupCells: (_grp: MxCellLike | null, _border: number, cells: MxCellLike[]) => {
      const grp = graph.insertVertex(layer0, null, 'Group', 0, 0, 200, 200, 'group');
      cells.forEach((c) => model.add(grp, c));
      return grp;
    },
    setCellStyles: (key: string, value: string | null, cells: MxCellLike[]) => {
      for (const c of cells) {
        const parts = (c.style ?? '').split(';').filter(Boolean);
        const filtered = parts.filter((p) => !p.startsWith(`${key}=`));
        if (value !== null) filtered.push(`${key}=${value}`);
        c.style = filtered.join(';') + ';';
      }
    },
    updateCellSize: vi.fn(),
    addListener: (name: string, fn: (s: unknown, e: { getProperty(k: string): unknown }) => void) => {
      if (name === 'cellsAdded') cellsAddedListeners.push(fn);
    },
    removeListener: (fn: (s: unknown, e: { getProperty(k: string): unknown }) => void) => {
      const idx = cellsAddedListeners.indexOf(fn);
      if (idx >= 0) cellsAddedListeners.splice(idx, 1);
    }
  };

  const actionsMap = new Map<string, () => void>();
  const boundKeys: Array<{ code: number; control: boolean; key: string; shift?: boolean }> = [];
  const registeredMenus = new Map<string, { funct: (m: unknown, p?: unknown) => void }>();
  const addedTopMenus: string[] = [];

  const hostContainer = document.createElement('div');
  const diagramContainer = document.createElement('div');
  diagramContainer.style.right = '240px';
  const formatContainer = document.createElement('div');
  Object.defineProperty(formatContainer, 'offsetWidth', { value: 240, configurable: true });
  hostContainer.append(diagramContainer, formatContainer);
  document.body.appendChild(hostContainer);

  const ui: DrawIoPluginUiLike = {
    container: hostContainer,
    diagramContainer,
    formatContainer,
    refresh: () => {
      diagramContainer.style.right = '240px';
    },
    editor: {
      graph
    },
    actions: {
      addAction: (k, fn) => {
        actionsMap.set(k, fn);
        return { funct: fn };
      },
      get: (k) => {
        const fn = actionsMap.get(k);
        return fn ? { funct: fn } : undefined;
      }
    },
    keyHandler: {
      bindAction: (code, control, key, shift) => {
        boundKeys.push({ code, control, key, shift });
      }
    },
    menus: {
      get: (name) => registeredMenus.get(name),
      put: (name, menu) => {
        registeredMenus.set(name, menu as { funct: (m: unknown, p?: unknown) => void });
      }
    },
    menubar: {
      container: document.createElement('div'),
      addMenu: (label) => {
        addedTopMenus.push(label);
        return document.createElement('div');
      }
    }
  };

  return {
    ui,
    model,
    graph,
    layer0,
    actionsMap,
    boundKeys,
    addedTopMenus,
    simulateEdgeDrawn(edgeId: string, existingValue?: unknown): MxCellLike {
      const edge: MxCellLike = {
        id: edgeId,
        edge: true,
        value: existingValue ?? '',
        style: 'edgeStyle=orthogonalEdgeStyle;',
        geometry: {
          x: 0,
          y: 0,
          width: 0,
          height: 0,
          clone() {
            return { ...this };
          }
        }
      };
      model.add(layer0, edge);
      cellsAddedListeners.forEach((fn) =>
        fn(graph, {
          getProperty: (k: string) => (k === 'cells' ? [edge] : undefined)
        })
      );
      return edge;
    }
  };
}

describe('DrawIO AV Host Plugin Integration (src/index.ts)', () => {
  it('installs once, starts closed, binds Ctrl+Shift+A/E/C/L, injects AV Tools menu, and resizes diagramContainer when opened', () => {
    window.localStorage.clear();
    const host = createFakeMxHost();
    const handle = installDrawIoAvPlugin(host.ui);
    expect(handle).not.toBeNull();

    // Idempotent guard prevents duplicate installation
    expect(installDrawIoAvPlugin(host.ui)).toBeNull();

    // Starts closed on initial launch
    expect(handle!.workspace.isOpen()).toBe(false);
    expect(host.ui.diagramContainer!.style.right).toBe('240px');

    // Seeds currentEdgeStyle with Auto-route around shapes (libavoidRouting=1) & transparent label background
    expect(host.graph.currentEdgeStyle['edgeStyle']).toBe('orthogonalEdgeStyle');
    expect(host.graph.currentEdgeStyle['libavoidRouting']).toBe('1');
    expect(host.graph.currentEdgeStyle['labelBackgroundColor']).toBe('none');
    expect(host.graph.currentEdgeStyle['defaultLabelBackgroundColor']).toBeUndefined();

    // Menus & shortcuts wired
    expect(host.addedTopMenus).toContain('AV Tools');
    expect(host.boundKeys).toEqual([
      { code: 65, control: true, key: 'avTogglePanel', shift: true },
      { code: 69, control: true, key: 'avOpenInspector', shift: true },
      { code: 67, control: true, key: 'avOpenCables', shift: true },
      { code: 76, control: true, key: 'avOpenLighting', shift: true }
    ]);

    // Toggle panel open via action -> offsets diagramContainer by 240 + 312 = 552px
    host.actionsMap.get('avTogglePanel')!();
    expect(handle!.workspace.isOpen()).toBe(true);
    expect(host.ui.diagramContainer!.style.right).toBe('552px');

    handle!.destroy();
    expect(host.ui.diagramContainer!.style.right).toBe('240px');
  });

  it('auto-tags newly drawn edges in Active Cable Mode without clobbering copy-pasted cables', () => {
    window.localStorage.clear();
    const host = createFakeMxHost();
    const handle = installDrawIoAvPlugin(host.ui)!;

    // Enable Active Cable Mode via Cables tab UI
    handle.workspace.openTab('cables');
    const panelRoot = document.querySelector('.av-dock-panel')!;
    const activeModeCheckbox = panelRoot.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    activeModeCheckbox.checked = true;
    activeModeCheckbox.dispatchEvent(new Event('change'));

    // Draw a fresh untyped edge -> becomes tagged cable
    host.simulateEdgeDrawn('edge-new-1');
    const cablesAfterDraw = handle.engine.getCables();
    expect(cablesAfterDraw).toHaveLength(1);
    expect(cablesAfterDraw[0]!.cellId).toBe('edge-new-1');

    // Simulate copy-pasting an already-provisioned HDMI cable -> preserves HDMI
    const doc = document.implementation.createDocument(null, null, null);
    const pastedNode = doc.createElement('object');
    pastedNode.setAttribute('av-kind', 'cable');
    pastedNode.setAttribute('tags', 'cable');
    pastedNode.setAttribute('signal-type', 'HDMI');
    pastedNode.setAttribute('cable-length', '50ft');
    host.simulateEdgeDrawn('edge-pasted-hdmi', pastedNode);

    const allCables = handle.engine.getCables();
    const pasted = allCables.find((c) => c.cellId === 'edge-pasted-hdmi');
    expect(pasted?.signalType).toBe('HDMI');
    expect(pasted?.formattedLength).toBe('50ft');

    handle.destroy();
  });

  it('docks as CSS Grid column 5 in Draw.io 32+ (.geEditor) without shifting diagramContainer over sidebarContainer or covering formatContainer', () => {
    window.localStorage.clear();
    const host = createFakeMxHost();
    host.ui.container!.classList.add('geEditor');
    host.ui.diagramContainer!.style.right = '';
    host.ui.refresh = () => {
      // Draw.io 32+ EditorUi.prototype.refresh does not set diagramContainer.style.right
    };

    const handle = installDrawIoAvPlugin(host.ui)!;
    expect(host.ui.container!.classList.contains('av-has-open-dock')).toBe(false);
    expect(host.ui.diagramContainer!.style.right).toBe('');

    // Open DrawIO AV panel -> uses CSS Grid column 5 (.av-has-open-dock), never sets diagramContainer.style.right
    host.actionsMap.get('avTogglePanel')!();
    expect(handle.workspace.isOpen()).toBe(true);
    expect(host.ui.container!.classList.contains('av-has-open-dock')).toBe(true);
    expect(host.ui.diagramContainer!.style.right).toBe('');

    const dockEl = host.ui.container!.querySelector<HTMLElement>('.av-dock-panel')!;
    expect(dockEl.style.top).toBe('');
    expect(dockEl.style.right).toBe('');
    expect(dockEl.style.bottom).toBe('');

    // Close panel -> removes .av-has-open-dock cleanly
    host.actionsMap.get('avTogglePanel')!();
    expect(host.ui.container!.classList.contains('av-has-open-dock')).toBe(false);

    handle.destroy();
  });
});
