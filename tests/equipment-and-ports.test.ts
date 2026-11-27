import { describe, expect, it } from 'vitest';
import {
  InMemoryGraphAdapter,
  MemoryStorageAdapter
} from '../src/adapters/in-memory-graph-adapter';
import { AvEngine } from '../src/domain/av-engine';
import { AV_ATTRS } from '../src/domain/schema';

describe('Equipment Catalog, Non-Destructive Ports, Provisioning & Multi-Select Inspector', () => {
  it('supports DeviceCatalog CRUD, localStorage persistence, resetBuiltInProfiles, and validated JSON import/export', () => {
    const graph = new InMemoryGraphAdapter();
    const storage = new MemoryStorageAdapter();
    const engine = new AvEngine(graph, storage);

    const initialCatalog = engine.getCatalog();
    expect(initialCatalog.length).toBeGreaterThanOrEqual(12);
    expect(initialCatalog.some((p) => p.category === 'lighting')).toBe(true);
    expect(initialCatalog.some((p) => p.category === 'video')).toBe(true);
    expect(initialCatalog.some((p) => p.category === 'audio')).toBe(true);
    expect(initialCatalog.some((p) => p.category === 'network')).toBe(true);

    const saved = engine.saveProfile({
      category: 'video',
      kind: 'equipment',
      make: 'Disguise',
      model: 'gx 3',
      defaultRole: 'Media Server',
      wattage: 950,
      weight: 42,
      color: '#e0f2fe',
      portsIn: ['SDI In 1', 'SDI In 2', 'Genlock'],
      portsOut: ['VFC Out 1', 'VFC Out 2', 'VFC Out 3', 'VFC Out 4']
    });
    expect(saved.id).toContain('disguise-gx-3');

    // Verify persistence across fresh engine boot
    const engine2 = new AvEngine(new InMemoryGraphAdapter(), storage);
    expect(engine2.getCatalog().some((p) => p.id === saved.id)).toBe(true);

    // Delete a built-in profile, then restore via resetBuiltInProfiles while keeping custom gx 3
    engine2.deleteProfile('builtin-video-barco-e2-gen2');
    expect(engine2.getCatalog().some((p) => p.id === 'builtin-video-barco-e2-gen2')).toBe(false);
    engine2.resetBuiltInProfiles();
    expect(engine2.getCatalog().some((p) => p.id === 'builtin-video-barco-e2-gen2')).toBe(true);
    expect(engine2.getCatalog().some((p) => p.id === saved.id)).toBe(true);

    // Export and import in replace mode
    const exportedJson = engine2.exportCatalogJson();
    const engine3 = new AvEngine(new InMemoryGraphAdapter(), new MemoryStorageAdapter());
    const importRes = engine3.importCatalogJson(exportedJson, 'replace');
    expect(importRes.imported).toBe(engine2.getCatalog().length);

    // Reject invalid JSON or missing required fields
    expect(() => engine3.importCatalogJson('{broken-json')).toThrow(/parse error/i);
    expect(() =>
      engine3.importCatalogJson(JSON.stringify([{ kind: 'equipment', make: 'NoModel' }]))
    ).toThrow(/model/i);
  });

  it('expands port shorthand and preserves attached Cable edges during non-destructive port diffing', () => {
    const graph = new InMemoryGraphAdapter();
    const storage = new MemoryStorageAdapter();
    const engine = new AvEngine(graph, storage);

    const parsedIn = engine.parsePortShorthand('3x sdi in, 2x hdmi, genlock', 'in');
    expect(parsedIn.map((p) => p.name)).toEqual([
      'SDI In 1',
      'SDI In 2',
      'SDI In 3',
      'HDMI 1',
      'HDMI 2',
      'Genlock'
    ]);

    const switcherId = engine.buildCustomEquipmentBlock({
      role: 'PGM Switcher',
      make: 'Barco',
      model: 'E2',
      wattage: 1100,
      weight: 68,
      ip: '192.168.1.10',
      laneColor: '#dbeafe',
      portsInText: 'SDI 1, SDI 2, SDI 3',
      portsOutText: 'PGM 1, PGM 2'
    });

    const projectorId = engine.buildCustomEquipmentBlock({
      role: 'Center Projector',
      make: 'Panasonic',
      model: 'PT-RQ35K',
      wattage: 2400,
      weight: 154,
      laneColor: '#e0e7ff',
      portsInText: '12G-SDI 1, HDMI 1',
      portsOutText: ''
    });

    // Locate child port vertex IDs for PGM 2 -> 12G-SDI 1
    const switcherSnap = graph.getCell(switcherId)!;
    const outGroupSnap = switcherSnap.childIds
      .map((id) => graph.getCell(id)!)
      .find((c) => c.attributes[AV_ATTRS.part] === 'out-group')!;
    const pgm2CellId = outGroupSnap.childIds[1]!;
    const pgm2PortId = graph.getCell(pgm2CellId)!.attributes[AV_ATTRS.portId]!;

    const projSnap = graph.getCell(projectorId)!;
    const projInGroupSnap = projSnap.childIds
      .map((id) => graph.getCell(id)!)
      .find((c) => c.attributes[AV_ATTRS.part] === 'in-group')!;
    const projSdi1CellId = projInGroupSnap.childIds[0]!;

    const cableId = graph.insertEdge({
      sourceId: pgm2CellId,
      targetId: projSdi1CellId
    });
    engine.applyCablePatch([cableId], {
      cableId: 'V-101',
      signalType: 'SDI',
      lengthInput: '100'
    });

    // Now reorder, rename, add, and remove ports on switcher!
    // Remove PGM 1, rename pgm2PortId to "Program Main SDI", and add "Multiviewer Out" before it!
    const switcherEntity = engine.getEquipmentList().find((e) => e.cellId === switcherId)!;
    engine.updateEquipmentPorts(switcherId, switcherEntity.portsIn, [
      { id: 'out-mv-new', name: 'Multiviewer Out', direction: 'out' },
      { id: pgm2PortId, name: 'Program Main SDI', direction: 'out' }
    ]);

    // Verify pgm2CellId STILL exists, was moved to index 1, and cable V-101 is STILL connected to it!
    const updatedEdge = graph.getCell(cableId)!;
    expect(updatedEdge.sourceId).toBe(pgm2CellId);
    expect(updatedEdge.targetId).toBe(projSdi1CellId);

    const cables = engine.getCables();
    expect(cables).toHaveLength(1);
    expect(cables[0]!.fromEquipment).toBe('PGM Switcher');
    expect(cables[0]!.fromPort).toBe('Program Main SDI');
    expect(cables[0]!.toEquipment).toBe('Center Projector');
    expect(cables[0]!.toPort).toBe('12G-SDI 1');
  });

  it('keeps placed entities self-contained until syncCanvasFromProfile is invoked (ADR-0001)', () => {
    const graph = new InMemoryGraphAdapter();
    const storage = new MemoryStorageAdapter();
    const engine = new AvEngine(graph, storage);

    const profile = engine.saveProfile({
      category: 'audio',
      kind: 'equipment',
      make: 'Meyer Sound',
      model: 'Galileo GALAXY 816',
      defaultRole: 'PA Processor',
      wattage: 100,
      weight: 19,
      color: '#fae8ff',
      portsIn: ['AVB In', 'AES 1'],
      portsOut: ['Out 1', 'Out 2']
    });

    const placedId = engine.placeFromProfile(profile.id)!;
    expect(engine.getEquipmentList()[0]!.wattage).toBe(100);

    // Update catalog profile wattage & ports
    engine.saveProfile({
      ...profile,
      wattage: 135,
      portsIn: ['AVB In', 'AES 1', 'AES 2'],
      portsOut: ['Out 1', 'Out 2', 'Out 3']
    });

    // Placed diagram entity remains untouched until explicit sync!
    expect(engine.getEquipmentList()[0]!.wattage).toBe(100);
    expect(engine.getEquipmentList()[0]!.portsOut).toHaveLength(2);

    const syncedCount = engine.syncCanvasFromProfile(profile.id);
    expect(syncedCount).toBe(1);

    const afterSync = engine.getEquipmentList().find((e) => e.cellId === placedId)!;
    expect(afterSync.wattage).toBe(135);
    expect(afterSync.portsOut.map((p) => p.name)).toEqual(['Out 1', 'Out 2', 'Out 3']);
  });

  it('provisions custom shapes (including groupFirst stripping inner tags) and toggles bottom placeholder captions', () => {
    const graph = new InMemoryGraphAdapter();
    const storage = new MemoryStorageAdapter();
    const engine = new AvEngine(graph, storage);

    const shapeA = graph.insertVertex({
      label: 'Body',
      attributes: { tags: 'equipment', 'eq-make': 'OldInner' },
      style: 'rounded=1;',
      x: 100,
      y: 100,
      width: 60,
      height: 40
    });
    const shapeB = graph.insertVertex({
      label: 'Lens',
      attributes: { tags: 'lighting' },
      style: 'ellipse;',
      x: 120,
      y: 80,
      width: 20,
      height: 20
    });

    graph.setSelectedCellIds([shapeA, shapeB]);
    expect(engine.provisionSelection('equipment', true)).toBe(1);

    // Inner shapes were stripped so only 1 composite Equipment exists!
    const eqList = engine.getEquipmentList();
    expect(eqList).toHaveLength(1);
    const groupEq = eqList[0]!;
    expect(groupEq.origin).toBe('custom');

    // Toggle showCaption on -> injects %eq-role% placeholder caption
    engine.applyEquipmentPatch([groupEq.cellId], {
      role: 'Robo Cam 1',
      make: 'Sony',
      model: 'FR7',
      ip: '192.168.5.11',
      showCaption: true
    });
    const withCaption = graph.getCell(groupEq.cellId)!;
    expect(withCaption.attributes[AV_ATTRS.placeholders]).toBe('1');
    expect(withCaption.valueText).toContain('%eq-role%');
    expect(withCaption.valueText).toContain('%eq-ip%');

    // Toggle showCaption off -> restores original pre-caption label cleanly
    engine.applyEquipmentPatch([groupEq.cellId], { showCaption: false });
    const withoutCaption = graph.getCell(groupEq.cellId)!;
    expect(withoutCaption.valueText).toBe('');
    expect(withoutCaption.attributes[AV_ATTRS.placeholders]).toBeUndefined();
  });

  it('computes multi-select SelectionInspectorState with mixedFields and applies partial batch patches', () => {
    const graph = new InMemoryGraphAdapter();
    const storage = new MemoryStorageAdapter();
    const engine = new AvEngine(graph, storage);

    expect(engine.getSelectionInspectorState().mode).toBe('empty');

    const rawVertex = graph.insertVertex({
      label: 'Raw Box',
      style: 'rounded=1;',
      x: 10,
      y: 10,
      width: 80,
      height: 40
    });
    graph.setSelectedCellIds([rawVertex]);
    expect(engine.getSelectionInspectorState().mode).toBe('unprovisioned');

    const eq1 = engine.placeFromProfile('builtin-net-luminex-gigacore-16rfo')!;
    const eq2 = engine.placeFromProfile('builtin-net-luminex-gigacore-16rfo')!;
    engine.applyEquipmentPatch([eq1], { role: 'FOH Switch', ip: '10.0.0.1' });
    engine.applyEquipmentPatch([eq2], { role: 'Monitor Switch', ip: '10.0.0.2' });

    graph.setSelectedCellIds([eq1, eq2]);
    const state = engine.getSelectionInspectorState();
    expect(state.mode).toBe('equipment');
    expect(state.selectedCount).toBe(2);
    expect(state.mixedFields).toContain('role');
    expect(state.mixedFields).toContain('ip');
    expect(state.mixedFields).not.toContain('make');
    expect(state.equipmentValues?.make).toBe('Luminex');
    expect(state.equipmentValues?.role).toBe('');

    // Partial batch patch updates wattage on BOTH without overwriting their individual roles or IPs!
    engine.applyEquipmentPatch([eq1, eq2], { wattage: 75 });
    const updatedList = engine.getEquipmentList();
    const u1 = updatedList.find((e) => e.cellId === eq1)!;
    const u2 = updatedList.find((e) => e.cellId === eq2)!;
    expect(u1.wattage).toBe(75);
    expect(u2.wattage).toBe(75);
    expect(u1.role).toBe('FOH Switch');
    expect(u2.role).toBe('Monitor Switch');
    expect(u1.ip).toBe('10.0.0.1');
    expect(u2.ip).toBe('10.0.0.2');

    // Heterogeneous selection (equipment + unprovisioned)
    graph.setSelectedCellIds([eq1, rawVertex]);
    expect(engine.getSelectionInspectorState().mode).toBe('heterogeneous');
  });
});
