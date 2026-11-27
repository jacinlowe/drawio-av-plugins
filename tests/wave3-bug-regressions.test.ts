// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import {
  InMemoryGraphAdapter,
  MemoryStorageAdapter
} from '../src/adapters/in-memory-graph-adapter';
import {
  MxGraphAdapter,
  type MxCellLike,
  type MxEditorUiLike,
  type MxUndoChangeLike,
  type MxUndoableEditLike
} from '../src/adapters/mx-graph-adapter';
import { AvEngine } from '../src/domain/av-engine';
import { AV_ATTRS } from '../src/domain/schema';
import { stripHtmlToText } from '../src/domain/utils';
import { installDrawIoAvPlugin, type DrawIoMenuPopupLike, type DrawIoPluginUiLike } from '../src/index';
import { AvWorkspace } from '../src/ui/av-workspace';
import { AvDockShell } from '../src/ui/dock-shell';

function createRealOrderMxEnvironment() {
  const cellsById: Record<string, MxCellLike> = {};
  const rootCell: MxCellLike = { id: '0', children: [] };
  const defaultParent: MxCellLike = { id: '1', parent: rootCell, children: [] };
  rootCell.children = [defaultParent];
  cellsById['0'] = rootCell;
  cellsById['1'] = defaultParent;

  let idSeq = 10;
  const modelChangeListeners: Array<(sender: unknown, evt: { getProperty(k: string): unknown }) => void> = [];

  const undoManager = {
    history: [] as MxUndoableEditLike[],
    indexOfNextAdd: 0,
    undoableEditHappened(edit: MxUndoableEditLike): void {
      this.history.splice(this.indexOfNextAdd);
      this.history.push(edit);
      this.indexOfNextAdd = this.history.length;
    }
  };

  // Mirrors real mxGraphModel.js where `endingUpdate` is true during CHANGE and
  // Editor's undoManager.undoableEditHappened fires AFTER model CHANGE (via view NOTIFY/UNDO).
  const model = {
    cells: cellsById,
    updateLevel: 0,
    endingUpdate: false,
    currentChanges: [] as MxUndoChangeLike[],
    getRoot: () => rootCell,
    getCell: (id: string) => cellsById[id],
    isVertex: (c: MxCellLike | null | undefined) => Boolean(c?.vertex),
    isEdge: (c: MxCellLike | null | undefined) => Boolean(c?.edge),
    getParent: (c: MxCellLike) => c.parent ?? null,
    getChildCount: (c: MxCellLike) => c.children?.length ?? 0,
    getChildAt: (c: MxCellLike, idx: number) => c.children![idx]!,
    getTerminal: (c: MxCellLike, isSource: boolean) =>
      isSource ? (c.source ?? null) : (c.target ?? null),
    getValue: (c: MxCellLike) => c.value,
    setValue(c: MxCellLike, newVal: unknown): void {
      const prevVal = c.value;
      c.value = newVal;
      this.currentChanges.push({
        execute: () => {
          c.value = prevVal;
        }
      });
    },
    getStyle: (c: MxCellLike) => c.style ?? '',
    setStyle(c: MxCellLike, newStyle: string): void {
      const prevStyle = c.style;
      c.style = newStyle;
      this.currentChanges.push({
        execute: () => {
          c.style = prevStyle;
        }
      });
    },
    getGeometry: (c: MxCellLike) => c.geometry ?? null,
    setGeometry(c: MxCellLike, geo: MxCellLike['geometry']): void {
      const prevGeo = c.geometry ?? null;
      c.geometry = geo ?? null;
      this.currentChanges.push({
        execute: () => {
          c.geometry = prevGeo;
        }
      });
    },
    add(parent: MxCellLike, child: MxCellLike, index?: number): MxCellLike {
      parent.children = parent.children ?? [];
      parent.children = parent.children.filter((x) => x.id !== child.id);
      const targetIdx = index ?? parent.children.length;
      parent.children.splice(targetIdx, 0, child);
      child.parent = parent;
      cellsById[child.id] = child;
      return child;
    },
    beginUpdate(): void {
      this.updateLevel += 1;
    },
    endUpdate(): void {
      this.updateLevel = Math.max(0, this.updateLevel - 1);
      if (!this.endingUpdate) {
        this.endingUpdate = this.updateLevel === 0;
        try {
          if (this.endingUpdate && this.currentChanges.length > 0) {
            const edit: MxUndoableEditLike = {
              source: graph.view, // Draw.io often records view or model as source
              changes: this.currentChanges
            };
            this.currentChanges = [];
            const evt = {
              getProperty: (k: string) => (k === 'edit' ? edit : undefined)
            };
            // 1. CHANGE fires first while endingUpdate === true
            for (const fn of [...modelChangeListeners]) {
              fn(this, evt);
            }
            // 2. undoManager records edit AFTER CHANGE
            undoManager.undoableEditHappened(edit);
          }
        } finally {
          this.endingUpdate = false;
        }
      }
    },
    addListener(name: string, fn: (sender: unknown, evt: unknown) => void): void {
      if (name === 'change') {
        modelChangeListeners.push(fn as (s: unknown, e: { getProperty(k: string): unknown }) => void);
      }
    },
    removeListener(fn: (sender: unknown, evt: unknown) => void): void {
      const idx = modelChangeListeners.indexOf(
        fn as (s: unknown, e: { getProperty(k: string): unknown }) => void
      );
      if (idx >= 0) modelChangeListeners.splice(idx, 1);
    }
  };

  const graph: MxEditorUiLike['editor']['graph'] = {
    view: {
      scale: 1,
      translate: { x: 0, y: 0 },
      getState: () => ({})
    },
    getModel: () => model,
    getDefaultParent: () => defaultParent,
    getSelectionCells: () => [],
    setSelectionCells: () => {},
    getSelectionModel: () => ({}),
    insertVertex(parent, id, value, x, y, width, height, style) {
      const assignedId = id ?? `v-${idSeq++}`;
      const v: MxCellLike = {
        id: assignedId,
        vertex: true,
        parent,
        children: [],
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
        }
      };
      parent.children = parent.children ?? [];
      parent.children.push(v);
      cellsById[assignedId] = v;
      model.currentChanges.push({
        execute: () => {
          parent.children = (parent.children ?? []).filter((c) => c.id !== assignedId);
          delete cellsById[assignedId];
        }
      });
      return v;
    },
    removeCells(cells) {
      for (const c of cells) {
        if (c.parent?.children) {
          c.parent.children = c.parent.children.filter((ch) => ch.id !== c.id);
        }
        delete cellsById[c.id];
      }
      return cells;
    },
    groupCells(_g, _b, cells) {
      return cells[0]!;
    },
    setCellStyles(key, val, cells) {
      for (const c of cells) {
        const prev = c.style ?? '';
        const parts = prev.split(';').filter((p) => p && !p.startsWith(`${key}=`));
        if (val !== null) parts.push(`${key}=${val}`);
        const next = parts.join(';') + ';';
        model.setStyle(c, next);
      }
    },
    updateCellSize: () => {}
  };

  return { model, graph, undoManager };
}

describe('Wave 3 Bug Detector Regressions', () => {
  it('1. MxGraphAdapter piggybacks schedule auto-refresh when mxEvent.CHANGE fires during endingUpdate with empty prior undo history', async () => {
    const { model, graph, undoManager } = createRealOrderMxEnvironment();
    const adapter = new MxGraphAdapter({ editor: { graph, undoManager } });
    const engine = new AvEngine(adapter, new MemoryStorageAdapter());
    const dispose = adapter.bindEngineEvents(engine);

    const eqId = engine.placeFromProfile('builtin-video-barco-e2-gen2')!;
    const schedId = engine.insertOrRefreshSchedule('power');
    const initialSchedHtml = adapter.getCell(schedId)!.valueText;
    expect(initialSchedHtml).toContain('1100W');

    // Clear undo history to simulate freshly loaded diagram (indexOfNextAdd === 0)
    undoManager.history.length = 0;
    undoManager.indexOfNextAdd = 0;

    // User makes their VERY FIRST native edit on the diagram
    model.beginUpdate();
    const eqCell = model.getCell(eqId)!;
    const clonedXml = (eqCell.value as Element).cloneNode(true) as Element;
    clonedXml.setAttribute(AV_ATTRS.wattage, '3000');
    model.setValue(eqCell, clonedXml);
    model.endUpdate();

    // Flush microtasks in case endingUpdate deferred schedule refresh
    await Promise.resolve();

    // Must NOT leave stranded changes in model.currentChanges, must update schedule, and must keep 1 atomic undo step!
    expect(model.currentChanges).toHaveLength(0);
    expect(adapter.getCell(schedId)!.valueText).toContain('3000W');
    expect(undoManager.history).toHaveLength(1);

    // Undoing that single step must revert BOTH the user's edit AND the schedule refresh!
    const singleStep = undoManager.history[0]!;
    for (let i = singleStep.changes.length - 1; i >= 0; i--) {
      singleStep.changes[i]!.execute();
    }
    expect(engine.getEquipmentList()[0]!.wattage).toBe(1100);
    expect(adapter.getCell(schedId)!.valueText).toBe(initialSchedHtml);

    dispose();
  });

  it('2. InspectorTab preserves dirty unsaved form edits across input blur and redundant selection CHANGE events on the same entity', () => {
    window.localStorage.clear();
    const selectionListeners: Array<(s: unknown, e: unknown) => void> = [];
    const modelListeners: Array<(s: unknown, e: unknown) => void> = [];
    const root: MxCellLike = { id: '0', children: [] };
    const layer0: MxCellLike = { id: '1', parent: root, children: [] };
    root.children = [layer0];
    const cells = new Map<string, MxCellLike>([
      ['0', root],
      ['1', layer0]
    ]);
    let seq = 2;
    let selected: MxCellLike[] = [];

    const model = {
      getRoot: () => root,
      getCell: (id: string) => cells.get(id),
      isVertex: (c: MxCellLike | null | undefined) => Boolean(c?.vertex),
      isEdge: (c: MxCellLike | null | undefined) => Boolean(c?.edge),
      getParent: (c: MxCellLike) => c.parent ?? null,
      getChildCount: (c: MxCellLike) => c.children?.length ?? 0,
      getChildAt: (c: MxCellLike, i: number) => c.children![i]!,
      getTerminal: () => null,
      getValue: (c: MxCellLike) => c.value,
      setValue: (c: MxCellLike, v: unknown) => {
        c.value = v;
      },
      getStyle: (c: MxCellLike) => c.style ?? '',
      setStyle: (c: MxCellLike, s: string) => {
        c.style = s;
      },
      getGeometry: (c: MxCellLike) => c.geometry ?? null,
      setGeometry: (c: MxCellLike, g: MxCellLike['geometry']) => {
        c.geometry = g;
      },
      add: (p: MxCellLike, ch: MxCellLike, idx?: number) => {
        if (ch.parent?.children) ch.parent.children = ch.parent.children.filter((x) => x !== ch);
        ch.parent = p;
        p.children = p.children ?? [];
        p.children.splice(idx ?? p.children.length, 0, ch);
        cells.set(ch.id, ch);
        return ch;
      },
      beginUpdate: () => {},
      endUpdate: () => {},
      addListener: (_n: string, fn: (s: unknown, e: unknown) => void) => modelListeners.push(fn),
      removeListener: () => {}
    };

    const hostContainer = document.createElement('div');
    document.body.appendChild(hostContainer);

    const ui: DrawIoPluginUiLike = {
      container: hostContainer,
      editor: {
        graph: {
          view: { scale: 1, translate: { x: 0, y: 0 }, getState: () => ({}) },
          getModel: () => model,
          getDefaultParent: () => layer0,
          getSelectionCells: () => selected,
          setSelectionCells: (next) => {
            selected = [...next];
            selectionListeners.forEach((fn) => fn(null, {}));
          },
          getSelectionModel: () => ({
            addListener: (_n, fn) => selectionListeners.push(fn),
            removeListener: () => {}
          }),
          insertVertex: (p, id, val, x, y, w, h, st) => {
            const v: MxCellLike = {
              id: id ?? `c-${seq++}`,
              vertex: true,
              value: val,
              style: st ?? '',
              children: [],
              geometry: {
                x,
                y,
                width: w,
                height: h,
                clone() {
                  return { ...this };
                }
              }
            };
            model.add(p, v);
            return v;
          },
          removeCells: () => [],
          groupCells: (_g, _b, arr) => arr[0]!,
          setCellStyles: () => {},
          updateCellSize: () => {}
        }
      }
    };

    const handle = installDrawIoAvPlugin(ui)!;
    handle.workspace.openTab('inspector');
    const eqId = handle.engine.placeFromProfile('builtin-net-luminex-gigacore-16rfo')!;

    // User types into Role input, then blurs it and Draw.io re-fires selection CHANGE on the same equipment
    const inspectorPanel = hostContainer.querySelector('.av-dock-panel')!;
    const inputs = Array.from(inspectorPanel.querySelectorAll<HTMLInputElement>('input.av-input'));
    const roleInput = inputs[0]!;
    roleInput.focus();
    roleInput.value = 'Edited FOH Switch';
    roleInput.dispatchEvent(new Event('input', { bubbles: true }));
    roleInput.blur();

    // Re-trigger selection CHANGE on the same selected cell (e.g. clicking port/child cell of eqId)
    selectionListeners.forEach((fn) => fn(null, {}));

    const currentRoleInput = inspectorPanel.querySelectorAll<HTMLInputElement>('input.av-input')[0]!;
    expect(currentRoleInput.value).toBe('Edited FOH Switch');

    handle.destroy();
    hostContainer.remove();
  });

  it('3. AvDockShell prevents runaway diagramContainer.style.right accumulation in Minimal theme and clears hidden formatContainer offset', () => {
    window.localStorage.clear();

    // Case A: Minimal theme where host.refresh() does NOT touch diagramContainer.style.right
    const hostContainer = document.createElement('div');
    const diagramContainer = document.createElement('div');
    diagramContainer.style.right = '0px';
    const floatingFormat = document.createElement('div');
    floatingFormat.style.position = 'fixed';
    floatingFormat.style.bottom = '180px';
    hostContainer.append(diagramContainer, floatingFormat);
    document.body.appendChild(hostContainer);

    const minimalHost = {
      container: hostContainer,
      diagramContainer,
      formatContainer: floatingFormat,
      refresh: () => {
        // Minimal theme never reassigns diagramContainer.style.right
      }
    };

    const shell = new AvDockShell(minimalHost, {
      onTabSelected: () => {},
      onToggleRequested: () => {},
      onAuditBadgeClick: () => {}
    });

    shell.setOpen(true);
    expect(diagramContainer.style.right).toBe('312px');
    // Repeated host refreshes must NOT accumulate 312 -> 624 -> 936px!
    minimalHost.refresh();
    minimalHost.refresh();
    expect(diagramContainer.style.right).toBe('312px');
    // Floating format window bottom must NOT shrink docked AV panel height
    expect(shell.root.style.bottom).toBe('0px');

    // Closing panel must restore diagramContainer.style.right back to 0px
    shell.setOpen(false);
    expect(diagramContainer.style.right).toBe('0px');
    shell.destroy();

    // Case B: Fallback host where formatContainer starts open (240px) and is later hidden (display: none)
    const fallbackDiagram = document.createElement('div');
    fallbackDiagram.style.right = '240px';
    const dockFormat = document.createElement('div');
    dockFormat.style.width = '240px';
    hostContainer.append(fallbackDiagram, dockFormat);

    const shell2 = new AvDockShell(
      { container: hostContainer, diagramContainer: fallbackDiagram, formatContainer: dockFormat },
      { onTabSelected: () => {}, onToggleRequested: () => {}, onAuditBadgeClick: () => {} }
    );
    shell2.setOpen(true);
    expect(fallbackDiagram.style.right).toBe('552px');

    // Hide Draw.io format panel -> AV dock moves to right: 0px and diagram right becomes 312px (not 552px!)
    dockFormat.style.display = 'none';
    shell2.setOpen(false);
    shell2.setOpen(true);
    expect(shell2.root.style.right).toBe('0px');
    expect(fallbackDiagram.style.right).toBe('312px');

    shell2.destroy();
    hostContainer.remove();
  });

  it('4. ignores child tableRow / cell vertices inside legacy Schedules when inspecting or provisioning selection', () => {
    const graph = new InMemoryGraphAdapter();
    const engine = new AvEngine(graph, new MemoryStorageAdapter());

    const legacyTable = graph.insertVertex({
      label: 'Legacy BOM',
      attributes: { 'is-bom-table': 'true' },
      style: 'shape=table;',
      x: 50,
      y: 50,
      width: 300,
      height: 100
    });
    const tableRow = graph.insertVertex({
      parentId: legacyTable,
      label: '',
      style: 'shape=tableRow;',
      x: 0,
      y: 30,
      width: 300,
      height: 26
    });
    const tableCell = graph.insertVertex({
      parentId: tableRow,
      label: 'Barco E2',
      style: 'shape=partialRectangle;',
      x: 0,
      y: 0,
      width: 150,
      height: 26
    });

    graph.setSelectedCellIds([tableCell]);
    expect(engine.getSelectionInspectorState().mode).toBe('empty');
    expect(engine.provisionSelection('equipment', false)).toBe(0);
    expect(engine.getEquipmentList()).toHaveLength(0);
  });

  it('5. guards NaN/Infinity DMX values and handles >512 footprint in autoPatchDmx without skipping an empty starting universe', () => {
    const graph = new InMemoryGraphAdapter();
    const engine = new AvEngine(graph, new MemoryStorageAdapter());

    const f1 = engine.placeFromProfile('builtin-light-diablo-s-profile')!;
    const f2 = engine.placeFromProfile('builtin-light-eclipse-fs-leko')!;
    graph.setCellGeometry(f1, { x: 10, y: 10 });
    graph.setCellGeometry(f2, { x: 100, y: 10 });

    // NaN footprint patch must NOT corrupt dmxFootprint into NaN
    engine.applyEquipmentPatch([f1], { dmxFootprint: Number.NaN });
    expect(Number.isNaN(engine.getFixtures().find((f) => f.cellId === f1)!.dmxFootprint)).toBe(false);
    expect(graph.getCell(f1)!.attributes[AV_ATTRS.dmxFootprint]).not.toBe('NaN');

    // Set footprint > 512 (e.g. 600ch multi-cell bar) and patch starting at Universe 1, Channel 10
    engine.applyEquipmentPatch([f1], { dmxFootprint: 600 });
    graph.setSelectedCellIds([f1, f2]);
    engine.autoPatchDmx({
      startUniverse: 1,
      startChannel: 10,
      channelGap: 0,
      newUniversePerLocation: false,
      sortMode: 'selection'
    });

    const fixtures = new Map(engine.getFixtures().map((f) => [f.cellId, f]));
    // First fixture stays in Universe 1 (not skipping Universe 1 empty!), second rolls over to Universe 2 Ch 1
    expect(fixtures.get(f1)!.dmxUniverse).toBe(1);
    expect(fixtures.get(f2)!.dmxUniverse).toBe(2);
    expect(fixtures.get(f2)!.dmxChannel).toBe(1);

    // Auditor flags f1 for dmx-overflow (>512)
    const audit = engine.runAudit();
    expect(audit.some((a) => a.category === 'dmx-overflow' && a.cellIds.includes(f1))).toBe(true);
  });

  it('6. enforces strict IPv4 in InspectorTab, validates invalid cable lengths, and allows batch-clearing (Mixed) optional fields', () => {
    const graph = new InMemoryGraphAdapter();
    const engine = new AvEngine(graph, new MemoryStorageAdapter());

    const eq1 = engine.placeFromProfile('builtin-net-luminex-gigacore-16rfo')!;
    const eq2 = engine.placeFromProfile('builtin-net-netgear-m4250')!;
    engine.applyEquipmentPatch([eq1], { ip: '10.0.0.1' });
    engine.applyEquipmentPatch([eq2], { ip: '10.0.0.2' });

    const host = document.createElement('div');
    document.body.appendChild(host);
    const ui = { container: host } as unknown as DrawIoPluginUiLike;
    const ws = new AvWorkspace(ui, engine);
    ws.openTab('inspector');

    // Single-select eq1: CIDR '10.0.0.1/24' must be rejected inline by InspectorTab so it never creates invalid-ip!
    graph.setSelectedCellIds([eq1]);
    ws.onSelectionChanged();

    const ipInput = Array.from(host.querySelectorAll<HTMLInputElement>('input.av-input')).find(
      (el) => el.value === '10.0.0.1'
    )!;
    ipInput.value = '10.0.0.1/24';
    ipInput.dispatchEvent(new Event('input', { bubbles: true }));
    const applyBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes('Apply Changes')
    )!;
    applyBtn.click();

    // Must NOT have saved invalid CIDR IP
    expect(engine.getEquipmentList().find((e) => e.cellId === eq1)!.ip).toBe('10.0.0.1');
    expect(engine.runAudit().some((f) => f.category === 'invalid-ip')).toBe(false);

    // Multi-select [eq1, eq2] where IP is (Mixed): user clicks Clear button on IP field and applies -> clears both!
    graph.setSelectedCellIds([eq1, eq2]);
    ws.onSelectionChanged();

    const clearIpBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.getAttribute('aria-label')?.includes('Clear IP Address')
    );
    expect(clearIpBtn).toBeDefined();
    clearIpBtn!.click();

    const batchApplyBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes('Apply to 2 Selected')
    )!;
    batchApplyBtn.click();

    expect(engine.getEquipmentList().map((e) => e.ip)).toEqual(['', '']);

    // CablesTab: selecting Equipment (0 cables) and clicking Apply Signal Type must warn rather than claim success
    ws.openTab('cables');
    const cablesApplySigBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent === 'Apply'
    )!;
    cablesApplySigBtn.click();
    const toastMsg = host.querySelector('.av-toast-msg')?.textContent ?? '';
    expect(toastMsg).toMatch(/Select one or more Cables/i);

    ws.destroy();
    host.remove();
  });

  it('7. prevents duplicate Fixture IDs on Catalog placement/provisioning, sanitizes style colors, decodes entities in one pass, scans deep edges, and cleans up menus on destroy', () => {
    // Single-pass HTML entity decoding must NOT double-unescape `&amp;lt;` into `<`
    expect(stripHtmlToText('&amp;lt;Port&amp;gt;')).toBe('&lt;Port&gt;');

    const graph = new InMemoryGraphAdapter();
    const engine = new AvEngine(graph, new MemoryStorageAdapter());

    // Place 2 fixtures, delete the 1st, place another -> must NOT collide with existing FID "2"!
    const fxA = engine.placeFromProfile('builtin-light-eclipse-fs-leko')!; // FID 1
    const fxB = engine.placeFromProfile('builtin-light-eclipse-fs-leko')!; // FID 2
    expect(fxB).toBeTruthy();
    graph.removeCells([fxA]);
    const fxC = engine.placeFromProfile('builtin-light-eclipse-fs-leko')!; // Should get 3, not 2!
    expect(fxC).toBeTruthy();
    expect(engine.runAudit().filter((f) => f.category === 'duplicate-fid')).toHaveLength(0);

    // Provisioning multiple raw shapes as fixtures must assign distinct Fixture IDs
    const s1 = graph.insertVertex({ label: 'Par A', style: 'ellipse;', x: 0, y: 0, width: 40, height: 40 });
    const s2 = graph.insertVertex({ label: 'Par B', style: 'ellipse;', x: 60, y: 0, width: 40, height: 40 });
    graph.setSelectedCellIds([s1, s2]);
    expect(engine.provisionSelection('fixture', false)).toBe(2);
    expect(engine.runAudit().filter((f) => f.category === 'duplicate-fid')).toHaveLength(0);

    // Style injection via laneColor must strip semicolons / invalid tokens
    const eqId = engine.buildCustomEquipmentBlock({
      role: 'Test Block',
      make: 'Acme',
      model: 'M1',
      wattage: 50,
      weight: 5,
      laneColor: '#ff0000;shape=image;image=https://evil.invalid/x.png',
      portsInText: 'SDI In 1',
      portsOutText: 'SDI Out 1, SDI Out 2'
    });
    expect(graph.getCell(eqId)!.style).not.toContain('image=');

    // Edge parented inside out-group (daisy-chain / jumper between ports) is discovered by scanActivePage
    const eqSnap = graph.getCell(eqId)!;
    const outGroupId = eqSnap.childIds.find(
      (cid) => graph.getCell(cid)?.attributes[AV_ATTRS.part] === 'out-group'
    )!;
    const outGroup = graph.getCell(outGroupId)!;
    const jumperEdge = graph.insertEdge({
      parentId: outGroupId,
      sourceId: outGroup.childIds[0]!,
      targetId: outGroup.childIds[1]!
    });
    engine.applyCablePatch([jumperEdge], { signalType: 'SDI', lengthInput: '3ft' });
    expect(engine.getCables().some((c) => c.cellId === jumperEdge)).toBe(true);

    // Plugin destroy() restores patched View menu and removes added top-level menu bar element
    const viewItems: string[] = [];
    const menubarContainer = document.createElement('div');
    const viewMenuEntry = {
      funct: vi.fn((menu: DrawIoMenuPopupLike) => {
        menu.addItem('Native Zoom', null, () => {});
      })
    };
    const hostUi: DrawIoPluginUiLike = {
      container: document.createElement('div'),
      editor: {
        graph: createRealOrderMxEnvironment().graph
      },
      menus: {
        get: (name) => (name === 'view' ? viewMenuEntry : undefined),
        put: () => {}
      },
      menubar: {
        container: menubarContainer,
        addMenu: (label) => {
          const el = document.createElement('div');
          el.textContent = label;
          menubarContainer.appendChild(el);
          return el;
        }
      }
    };
    const pluginHandle = installDrawIoAvPlugin(hostUi)!;
    expect(menubarContainer.children).toHaveLength(1);
    pluginHandle.destroy();
    expect(menubarContainer.children).toHaveLength(0);

    viewMenuEntry.funct({
      addItem: (title) => {
        viewItems.push(title);
        return null;
      },
      addSeparator: () => {}
    });
    expect(viewItems).toEqual(['Native Zoom']);
  });

  it('8. defers external DOM rebuilds during in-flight pointerdown inside dock panel so mousedown -> canvas blur -> model CHANGE never drops button clicks', () => {
    window.localStorage.clear();
    const { graph, undoManager } = createRealOrderMxEnvironment();
    const hostContainer = document.createElement('div');
    document.body.appendChild(hostContainer);

    const handle = installDrawIoAvPlugin({
      container: hostContainer,
      editor: { graph, undoManager }
    })!;

    handle.workspace.openTab('schedules');
    const bomInsertBtn = Array.from(hostContainer.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent?.includes('Insert / Refresh')
    )!;
    expect(bomInsertBtn.isConnected).toBe(true);

    // Simulate user pressing mousedown on BOM "Insert / Refresh" button while Draw.io's canvas label editor blurs & commits
    bomInsertBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    handle.engine.notifyExternalGraphChange({ isUndoOrRedo: false });

    // Button MUST remain connected through mouseup & click so click is not swallowed by a mid-press DOM rebuild!
    expect(bomInsertBtn.isConnected).toBe(true);
    bomInsertBtn.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    bomInsertBtn.click();

    expect(handle.engine.getActiveScheduleKinds()).toContain('bom');

    handle.destroy();
    hostContainer.remove();
  });
});
