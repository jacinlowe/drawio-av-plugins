import { describe, expect, it } from 'vitest';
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
import { AV_ATTRS, LEGACY_ATTRS } from '../src/domain/schema';

describe('Location Hierarchy & Legacy Plugin Migration', () => {
  it('resolves arbitrary-depth nested Location paths, skips unnamed wrappers, and ignores av-part/Schedules', () => {
    const graph = new InMemoryGraphAdapter();
    const storage = new MemoryStorageAdapter();
    const engine = new AvEngine(graph, storage);

    const venueId = graph.insertVertex({
      label: '<b>Main Ballroom</b>',
      style: 'swimlane;',
      x: 50,
      y: 50,
      width: 800,
      height: 600
    });

    const anonGroup = graph.insertVertex({
      parentId: venueId,
      label: '   ',
      style: 'group',
      x: 20,
      y: 40,
      width: 700,
      height: 500
    });

    const worldId = graph.insertVertex({
      parentId: anonGroup,
      label: 'Video World',
      style: 'swimlane;',
      x: 10,
      y: 20,
      width: 600,
      height: 400
    });

    const rackId = graph.insertVertex({
      parentId: worldId,
      label: 'Rack 1',
      style: 'swimlane;',
      x: 15,
      y: 30,
      width: 300,
      height: 300
    });

    const eqId = engine.buildCustomEquipmentBlock({
      role: 'PGM Switcher',
      make: 'Barco',
      model: 'E2',
      wattage: 1100,
      weight: 68,
      ip: '192.168.10.20',
      laneColor: '#dbeafe',
      portsInText: '2x SDI In',
      portsOutText: '2x PGM Out'
    });
    graph.reparentCell(eqId, rackId, { x: 10, y: 25 });

    const topEqId = engine.buildCustomEquipmentBlock({
      role: 'FOH Laptop',
      make: 'Apple',
      model: 'MacBook Pro',
      wattage: 96,
      weight: 4,
      laneColor: '#f5f5f5',
      portsInText: '',
      portsOutText: 'HDMI Out'
    });

    // Insert a Schedule vertex inside venueId; must NOT be scanned as Equipment or Location
    engine.insertOrRefreshSchedule('bom');

    const equipment = engine.getEquipmentList();
    expect(equipment).toHaveLength(2);

    const rackEq = equipment.find((e) => e.cellId === eqId)!;
    expect(rackEq.locationPath).toBe('Main Ballroom / Video World / Rack 1');
    // Absolute coordinates accumulate parent offsets: 50 + 20 + 10 + 15 + 10 = 105, 50 + 40 + 20 + 30 + 25 = 165
    expect(rackEq.x).toBe(105);
    expect(rackEq.y).toBe(165);

    const unassignedEq = equipment.find((e) => e.cellId === topEqId)!;
    expect(unassignedEq.locationPath).toBe('Unassigned');
  });

  it('migrates legacy equipment_manager.js Make<br>Purpose labels and Input/Output swimlane ports', () => {
    const graph = new InMemoryGraphAdapter();
    const storage = new MemoryStorageAdapter();
    const engine = new AvEngine(graph, storage);

    const legacyBlockId = graph.insertVertex({
      label: 'Blackmagic Design<br>Camera Switcher',
      attributes: {
        tags: 'equipment',
        'eq-make': 'Blackmagic Design',
        'eq-model': 'ATEM 4 M/E',
        'eq-wattage': '300',
        'eq-ip': '10.0.1.50'
      },
      style: 'swimlane;childLayout=stackLayout;startSize=40;',
      x: 100,
      y: 100,
      width: 140,
      height: 180
    });

    graph.insertVertex({
      parentId: legacyBlockId,
      label: 'Info:',
      style: 'text;',
      x: 0,
      y: 40,
      width: 140,
      height: 26
    });
    graph.insertVertex({
      parentId: legacyBlockId,
      label: 'IP:',
      style: 'text;',
      x: 0,
      y: 66,
      width: 140,
      height: 26
    });

    const legacyInContainer = graph.insertVertex({
      parentId: legacyBlockId,
      label: 'Input',
      style: 'swimlane;childLayout=stackLayout;',
      x: 0,
      y: 92,
      width: 140,
      height: 52
    });
    const inPort1 = graph.insertVertex({
      parentId: legacyInContainer,
      label: 'SDI 1',
      style: 'text;',
      x: 0,
      y: 26,
      width: 140,
      height: 26
    });

    const legacyOutContainer = graph.insertVertex({
      parentId: legacyBlockId,
      label: 'Output',
      style: 'swimlane;childLayout=stackLayout;',
      x: 0,
      y: 144,
      width: 140,
      height: 52
    });
    const outPort1 = graph.insertVertex({
      parentId: legacyOutContainer,
      label: 'PGM 1',
      style: 'text;',
      x: 0,
      y: 26,
      width: 140,
      height: 26
    });

    const edgeId = graph.insertEdge({
      sourceId: outPort1,
      targetId: inPort1,
      attributes: {
        tags: 'cable',
        [LEGACY_ATTRS.lineType]: 'SDI',
        [AV_ATTRS.cableLength]: '25ft'
      }
    });

    const list = engine.getEquipmentList();
    expect(list).toHaveLength(1);
    const migrated = list[0]!;
    expect(migrated.kind).toBe('equipment');
    expect(migrated.origin).toBe('block');
    expect(migrated.role).toBe('Camera Switcher');
    expect(migrated.make).toBe('Blackmagic Design');
    expect(migrated.model).toBe('ATEM 4 M/E');
    expect(migrated.wattage).toBe(300);
    expect(migrated.portsIn.map((p) => p.name)).toEqual(['SDI 1']);
    expect(migrated.portsOut.map((p) => p.name)).toEqual(['PGM 1']);

    const cables = engine.getCables();
    expect(cables).toHaveLength(1);
    expect(cables[0]!.cellId).toBe(edgeId);
    expect(cables[0]!.fromEquipment).toBe('Camera Switcher');
    expect(cables[0]!.fromPort).toBe('PGM 1');
    expect(cables[0]!.toPort).toBe('SDI 1');
  });

  it('migrates legacy light_patcher.js fixtures, resolving missing dmx-footprint from Catalog or defaulting to 1', () => {
    const graph = new InMemoryGraphAdapter();
    const storage = new MemoryStorageAdapter();
    const engine = new AvEngine(graph, storage);

    const diabloCell = graph.insertVertex({
      label: '<b>Diablo S Profile</b><br>FID: %fixture-id%',
      attributes: {
        tags: 'equipment, lighting',
        'eq-make': 'Custom',
        'eq-model': 'Diablo S Profile',
        'eq-wattage': '550',
        'fixture-id': '101',
        'count-id': '1',
        'dmx-universe': '2',
        'dmx-channel': '15',
        placeholders: '1'
      },
      style: 'shape=ellipse;placeholders=1;',
      x: 100,
      y: 100,
      width: 50,
      height: 50
    });

    const unknownLegacyFixture = graph.insertVertex({
      label: '<b>Vintage Par 64</b><br>FID: %fixture-id%',
      attributes: {
        tags: 'lighting',
        'eq-model': 'Vintage Par 64',
        'fixture-id': '102',
        'dmx-universe': '1',
        'dmx-channel': '1',
        placeholders: '1'
      },
      style: 'shape=ellipse;placeholders=1;',
      x: 200,
      y: 100,
      width: 50,
      height: 50
    });

    const fixtures = engine.getFixtures();
    expect(fixtures).toHaveLength(2);

    const diablo = fixtures.find((f) => f.cellId === diabloCell)!;
    expect(diablo.dmxFootprint).toBe(34);
    expect(diablo.origin).toBe('symbol');
    expect(diablo.dmxUniverse).toBe(2);
    expect(diablo.dmxChannel).toBe(15);

    const par = fixtures.find((f) => f.cellId === unknownLegacyFixture)!;
    expect(par.dmxFootprint).toBe(1);
  });

  it('migrates legacy line_counter_v2.js strokeColor cables and replaces multi-cell legacy tables in place', () => {
    const graph = new InMemoryGraphAdapter();
    const storage = new MemoryStorageAdapter();
    const engine = new AvEngine(graph, storage);

    // Edge with no signal-type or line-type, only strokeColor matching HDMI (#EF3025)
    graph.insertEdge({
      style: 'edgeStyle=orthogonalEdgeStyle;strokeColor=#EF3025;',
      attributes: {
        tags: 'cable',
        'cable-length': '15ft'
      }
    });

    const cables = engine.getCables();
    expect(cables).toHaveLength(1);
    expect(cables[0]!.signalType).toBe('HDMI');
    expect(cables[0]!.lengthValue).toBe(15);

    // Simulate legacy multi-cell shape=table from line_counter_v2.js at (420, 310)
    const legacyTableId = graph.insertVertex({
      label: 'Cable Count Inventory',
      attributes: {
        [LEGACY_ATTRS.cableTable]: 'true'
      },
      style: 'shape=table;childLayout=tableLayout;',
      x: 420,
      y: 310,
      width: 260,
      height: 120
    });
    const legacyRowId = graph.insertVertex({
      parentId: legacyTableId,
      label: '',
      style: 'shape=tableRow;',
      x: 0,
      y: 30,
      width: 260,
      height: 26
    });
    const legacyCellId = graph.insertVertex({
      parentId: legacyRowId,
      label: 'HDMI',
      style: 'shape=partialRectangle;',
      x: 0,
      y: 0,
      width: 110,
      height: 26
    });

    expect(engine.getActiveScheduleKinds()).toContain('cable-pull');

    const upgradedId = engine.insertOrRefreshSchedule('cable-pull');
    expect(graph.getCell(legacyTableId)).toBeNull();
    expect(graph.getCell(legacyRowId)).toBeNull();
    expect(graph.getCell(legacyCellId)).toBeNull();

    const upgraded = graph.getCell(upgradedId)!;
    expect(upgraded.attributes[AV_ATTRS.schedule]).toBe('cable-pull');
    expect(upgraded.childIds).toHaveLength(0);
    expect(upgraded.geometry.x).toBe(420);
    expect(upgraded.geometry.y).toBe(310);
    expect(upgraded.valueText).toContain('<table');
    expect(upgraded.valueText).toContain('HDMI');
  });

  it('piggybacks schedule refreshes onto the latest mxUndoableEdit in MxGraphAdapter without extra undo steps', () => {
    const cellsById: Record<string, MxCellLike> = {};
    const rootCell: MxCellLike = { id: '0', children: [] };
    const defaultParent: MxCellLike = {
      id: '1',
      parent: rootCell,
      children: []
    };
    rootCell.children = [defaultParent];
    cellsById['0'] = rootCell;
    cellsById['1'] = defaultParent;

    let idSeq = 2;
    let updateLevel = 0;
    let activeEditChanges: MxUndoChangeLike[] | null = null;

    const undoManager = {
      history: [] as MxUndoableEditLike[],
      indexOfNextAdd: 0,
      undoableEditHappened(edit: MxUndoableEditLike): void {
        this.history.splice(this.indexOfNextAdd);
        this.history.push(edit);
        this.indexOfNextAdd = this.history.length;
      }
    };

    const model = {
      cells: cellsById,
      getRoot: () => rootCell,
      getCell: (id: string) => cellsById[id],
      isVertex: (cell: MxCellLike | null | undefined) => Boolean(cell?.vertex),
      isEdge: (cell: MxCellLike | null | undefined) => Boolean(cell?.edge),
      getParent: (cell: MxCellLike) => cell.parent ?? null,
      getChildCount: (cell: MxCellLike) => cell.children?.length ?? 0,
      getChildAt: (cell: MxCellLike, idx: number) => cell.children![idx]!,
      getTerminal: (cell: MxCellLike, isSource: boolean) =>
        isSource ? (cell.source ?? null) : (cell.target ?? null),
      getValue: (cell: MxCellLike) => cell.value,
      setValue(cell: MxCellLike, newVal: unknown): void {
        const prevVal = cell.value;
        cell.value = newVal;
        activeEditChanges?.push({
          execute: () => {
            cell.value = prevVal;
          }
        });
      },
      getStyle: (cell: MxCellLike) => cell.style ?? '',
      setStyle(cell: MxCellLike, newStyle: string): void {
        const prevStyle = cell.style;
        cell.style = newStyle;
        activeEditChanges?.push({
          execute: () => {
            cell.style = prevStyle;
          }
        });
      },
      getGeometry: (cell: MxCellLike) => cell.geometry ?? null,
      setGeometry(cell: MxCellLike, geo: MxCellLike['geometry']): void {
        cell.geometry = geo ?? null;
      },
      add(parent: MxCellLike, child: MxCellLike, index?: number): MxCellLike {
        parent.children = parent.children ?? [];
        parent.children = parent.children.filter((c) => c.id !== child.id);
        const targetIdx = index ?? parent.children.length;
        parent.children.splice(targetIdx, 0, child);
        child.parent = parent;
        return child;
      },
      beginUpdate(): void {
        updateLevel += 1;
        if (updateLevel === 1) {
          activeEditChanges = [];
        }
      },
      endUpdate(): void {
        updateLevel = Math.max(0, updateLevel - 1);
        if (updateLevel === 0 && activeEditChanges) {
          const finishedChanges = activeEditChanges;
          activeEditChanges = null;
          if (finishedChanges.length > 0) {
            undoManager.undoableEditHappened({
              source: model,
              changes: finishedChanges
            });
          }
        }
      }
    };

    const mxGraphMock: MxEditorUiLike['editor']['graph'] = {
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
        const assignedId = id ?? String(idSeq++);
        const geo = {
          x,
          y,
          width,
          height,
          clone() {
            return { ...this };
          }
        };
        const v: MxCellLike = {
          id: assignedId,
          vertex: true,
          parent,
          children: [],
          value,
          style: style ?? '',
          geometry: geo
        };
        parent.children = parent.children ?? [];
        parent.children.push(v);
        cellsById[assignedId] = v;
        activeEditChanges?.push({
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
      groupCells(_group, _border, cells) {
        return cells[0]!;
      },
      setCellStyles(key, val, cells) {
        for (const c of cells) {
          c.style = `${c.style ?? ''}${key}=${val ?? ''};`;
        }
      },
      updateCellSize: () => {}
    };

    // Provide minimal XML element creator on globalThis if running in pure Node environment
    const g = globalThis as Record<string, unknown>;
    const prevMxUtils = g['mxUtils'];
    const makeMockXmlNode = (): Record<string, unknown> => {
      const attrMap = new Map<string, string>();
      return {
        __isMockXml: true,
        get attributes() {
          const items = Array.from(attrMap.entries()).map(([name, value]) => ({ name, value }));
          return {
            length: items.length,
            item: (idx: number) => items[idx] ?? null
          };
        },
        getAttribute: (k: string) => attrMap.get(k) ?? null,
        setAttribute: (k: string, v: string) => {
          attrMap.set(k, String(v));
        },
        removeAttribute: (k: string) => {
          attrMap.delete(k);
        },
        cloneNode: () => {
          const cloned = makeMockXmlNode();
          for (const [k, v] of attrMap.entries()) {
            (cloned['setAttribute'] as (a: string, b: string) => void)(k, v);
          }
          return cloned;
        }
      };
    };

    g['mxUtils'] = {
      isNode: (v: unknown) =>
        typeof v === 'object' && v !== null && (v as { __isMockXml?: boolean }).__isMockXml === true,
      createXmlDocument: () => ({
        createElement: () => makeMockXmlNode()
      })
    };

    try {
      const adapter = new MxGraphAdapter({
        editor: {
          graph: mxGraphMock,
          undoManager
        }
      });
      const engine = new AvEngine(adapter, new MemoryStorageAdapter());

      const eqId = engine.placeFromProfile('builtin-video-barco-e2-gen2')!;
      const schedId = engine.insertOrRefreshSchedule('power');

      const stepsBeforeUserEdit = undoManager.history.length;
      const initialSchedHtml = adapter.getCell(schedId)!.valueText;
      expect(initialSchedHtml).toContain('1100W');

      // Simulate native user edit on canvas (e.g. user changed eq-wattage via Draw.io Edit Data dialog)
      model.beginUpdate();
      const eqCell = model.getCell(eqId)!;
      const clonedXml = (eqCell.value as { cloneNode: () => { setAttribute: (k: string, v: string) => void } }).cloneNode();
      clonedXml.setAttribute(AV_ATTRS.wattage, '2400');
      model.setValue(eqCell, clonedXml);
      model.endUpdate();

      expect(undoManager.history.length).toBe(stepsBeforeUserEdit + 1);
      const userEdit = undoManager.history[undoManager.indexOfNextAdd - 1]!;
      const changesBeforePiggyback = userEdit.changes.length;

      // External graph change notification merges schedule refresh into the SAME undo step!
      engine.notifyExternalGraphChange({ isUndoOrRedo: false });

      expect(undoManager.history.length).toBe(stepsBeforeUserEdit + 1);
      expect(userEdit.changes.length).toBeGreaterThan(changesBeforePiggyback);
      expect(adapter.getCell(schedId)!.valueText).toContain('2400W');

      // Executing Ctrl+Z (undoing that single edit in reverse order) reverts BOTH schedule AND user edit!
      for (let i = userEdit.changes.length - 1; i >= 0; i--) {
        userEdit.changes[i]!.execute();
      }
      engine.notifyExternalGraphChange({ isUndoOrRedo: true });

      expect(adapter.getCell(schedId)!.valueText).toBe(initialSchedHtml);
      expect(engine.getEquipmentList()[0]!.wattage).toBe(1100);
    } finally {
      g['mxUtils'] = prevMxUtils;
    }
  });
});
