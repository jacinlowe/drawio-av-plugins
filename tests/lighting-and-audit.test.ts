import { describe, expect, it } from 'vitest';
import {
  InMemoryGraphAdapter,
  MemoryStorageAdapter
} from '../src/adapters/in-memory-graph-adapter';
import { AvEngine } from '../src/domain/av-engine';
import type { FixtureShapeKind } from '../src/domain/types';

describe('Lighting DMX Patching, Spatial/Selection Sorting & Engineering Audits', () => {
  it('places all 6 FixtureShapeKind symbol shapes and updates DMX format between dot and slash', () => {
    const graph = new InMemoryGraphAdapter();
    const storage = new MemoryStorageAdapter();
    const engine = new AvEngine(graph, storage);

    const shapes: FixtureShapeKind[] = [
      'ellipse',
      'trapezoid',
      'hexagon',
      'rhombus',
      'triangle',
      'rectangle'
    ];

    const placedIds: string[] = [];
    for (const shape of shapes) {
      const p = engine.saveProfile({
        category: 'lighting',
        kind: 'fixture',
        make: 'Generic',
        model: `Shape-${shape}`,
        defaultRole: 'Wash',
        wattage: 200,
        weight: 20,
        color: '#dae8fc',
        portsIn: [],
        portsOut: [],
        dmxModes: [{ name: 'Ext', footprint: 16 }],
        defaultDmxMode: 'Ext',
        fixtureShape: shape
      });
      placedIds.push(engine.placeFromProfile(p.id)!);
    }

    expect(engine.getFixtures()).toHaveLength(6);
    const firstCell = graph.getCell(placedIds[0]!)!;
    expect(firstCell.valueText).toContain('FID: %fixture-id%');
    expect(firstCell.valueText).toContain('DMX: 1.1');
    expect(firstCell.valueText).toContain('Ext (16ch)');

    // Toggle DMX format to 'slash' -> live-updates symbol labels to '1/001'
    engine.updateSettings({ dmxFormat: 'slash' });
    expect(graph.getCell(placedIds[0]!)!.valueText).toContain('DMX: 1/001');
  });

  it('sorts fixtures by 40px spatial Y-bands vs exact selection order for Auto-ID and Auto-Patch', () => {
    const graph = new InMemoryGraphAdapter();
    const storage = new MemoryStorageAdapter();
    const engine = new AvEngine(graph, storage);

    // Place 3 Diablo S Profile fixtures (34ch each)
    const fRightRow0 = engine.placeFromProfile('builtin-light-diablo-s-profile')!;
    const fLeftRow0 = engine.placeFromProfile('builtin-light-diablo-s-profile')!;
    const fRow1 = engine.placeFromProfile('builtin-light-diablo-s-profile')!;

    // Row band 0: y=10 and y=35 both floor(y/40) === 0! fLeftRow0 (x=50) should precede fRightRow0 (x=300)
    graph.setCellGeometry(fRightRow0, { x: 300, y: 10 });
    graph.setCellGeometry(fLeftRow0, { x: 50, y: 35 });
    // Row band 2: y=95 -> floor(95/40) === 2
    graph.setCellGeometry(fRow1, { x: 20, y: 95 });

    graph.setSelectedCellIds([fRightRow0, fRow1, fLeftRow0]);
    expect(
      engine.autoNumberLightingIds({
        prefix: 'LX-',
        startNumber: 101,
        sortMode: 'spatial'
      })
    ).toBe(3);

    const byIdSpatial = new Map(engine.getFixtures().map((f) => [f.cellId, f]));
    expect(byIdSpatial.get(fLeftRow0)!.fixtureId).toBe('LX-101');
    expect(byIdSpatial.get(fRightRow0)!.fixtureId).toBe('LX-102');
    expect(byIdSpatial.get(fRow1)!.fixtureId).toBe('LX-103');

    // Now test exact selection click order: [fRow1, fRightRow0, fLeftRow0]
    graph.setSelectedCellIds([fRow1, fRightRow0, fLeftRow0]);
    engine.autoNumberLightingIds({
      prefix: 'S',
      startNumber: 1,
      sortMode: 'selection'
    });

    const byIdSel = new Map(engine.getFixtures().map((f) => [f.cellId, f]));
    expect(byIdSel.get(fRow1)!.fixtureId).toBe('S1');
    expect(byIdSel.get(fRightRow0)!.fixtureId).toBe('S2');
    expect(byIdSel.get(fLeftRow0)!.fixtureId).toBe('S3');
  });

  it('handles >512 universe rollover, channelGap, and newUniversePerLocation in autoPatchDmx', () => {
    const graph = new InMemoryGraphAdapter();
    const storage = new MemoryStorageAdapter();
    const engine = new AvEngine(graph, storage);

    const trussA = graph.insertVertex({
      label: 'DS Truss',
      style: 'swimlane;',
      x: 0,
      y: 0,
      width: 600,
      height: 120
    });
    const trussB = graph.insertVertex({
      label: 'US Truss',
      style: 'swimlane;',
      x: 0,
      y: 200,
      width: 600,
      height: 120
    });

    // Maverick Storm 2 in Tour mode = 82ch!
    // 6 fixtures * 82ch = 492ch (fits in Universe 1: 1, 83, 165, 247, 329, 411..492).
    // 7th fixture (493 + 82 - 1 = 574 > 512) MUST roll over to Universe 2, Channel 1!
    const trussAFixtures: string[] = [];
    for (let i = 0; i < 7; i++) {
      const id = engine.placeFromProfile('builtin-light-maverick-storm-2')!;
      graph.reparentCell(id, trussA, { x: i * 70, y: 20 });
      trussAFixtures.push(id);
    }

    const fTrussB = engine.placeFromProfile('builtin-light-diablo-s-profile')!;
    graph.reparentCell(fTrussB, trussB, { x: 20, y: 20 });

    // Deselect all to patch whole plot with channelGap=2 and newUniversePerLocation=true
    graph.setSelectedCellIds([]);
    const patchedCount = engine.autoPatchDmx({
      startUniverse: 1,
      startChannel: 1,
      channelGap: 2,
      newUniversePerLocation: true,
      sortMode: 'spatial'
    });
    expect(patchedCount).toBe(8);

    const fixMap = new Map(engine.getFixtures().map((f) => [f.cellId, f]));
    // With gap=2 and footprint=82, stride is 84:
    // idx 0: 1.1 (1..82)
    // idx 1: 1.85 (85..166)
    // idx 2: 1.169 (169..250)
    // idx 3: 1.253 (253..334)
    // idx 4: 1.337 (337..418)
    // idx 5: 1.421 (421..502)
    // idx 6: next ch=505; 505 + 82 - 1 = 586 > 512 -> rolls over to Universe 2, Channel 1!
    expect(fixMap.get(trussAFixtures[0]!)!.dmxChannel).toBe(1);
    expect(fixMap.get(trussAFixtures[1]!)!.dmxChannel).toBe(85);
    expect(fixMap.get(trussAFixtures[5]!)!.dmxUniverse).toBe(1);
    expect(fixMap.get(trussAFixtures[5]!)!.dmxChannel).toBe(421);
    expect(fixMap.get(trussAFixtures[6]!)!.dmxUniverse).toBe(2);
    expect(fixMap.get(trussAFixtures[6]!)!.dmxChannel).toBe(1);

    // US Truss starts a fresh Universe after Universe 2 -> Universe 3, Channel 1!
    expect(fixMap.get(fTrussB)!.dmxUniverse).toBe(3);
    expect(fixMap.get(fTrussB)!.dmxChannel).toBe(1);
    expect(engine.runAudit()).toHaveLength(0);
  });

  it('detects all 6 AuditCategory defects accurately and highlights offending cells', () => {
    const graph = new InMemoryGraphAdapter();
    const storage = new MemoryStorageAdapter();
    const engine = new AvEngine(graph, storage);

    // 1 & 2 & 3: Fixtures with duplicate FID, DMX overlap, and DMX >512 overflow
    const f1 = engine.placeFromProfile('builtin-light-diablo-s-profile')!; // 34ch
    const f2 = engine.placeFromProfile('builtin-light-diablo-s-profile')!; // 34ch
    const f3 = engine.placeFromProfile('builtin-light-diablo-s-profile')!; // 34ch

    engine.applyEquipmentPatch([f1], {
      fixtureId: '101',
      dmxUniverse: 1,
      dmxChannel: 10 // 1.10 - 1.43
    });
    engine.applyEquipmentPatch([f2], {
      fixtureId: '101', // duplicate-fid!
      dmxUniverse: 1,
      dmxChannel: 30 // 1.30 - 1.63 -> overlaps f1!
    });
    engine.applyEquipmentPatch([f3], {
      fixtureId: '103',
      dmxUniverse: 1,
      dmxChannel: 500 // 500 + 34 - 1 = 533 > 512 -> dmx-overflow!
    });

    // 4 & 5: Duplicate IP and Invalid IP
    const eq1 = engine.placeFromProfile('builtin-net-luminex-gigacore-16rfo')!;
    const eq2 = engine.placeFromProfile('builtin-net-netgear-m4250')!;
    const eq3 = engine.placeFromProfile('builtin-video-brompton-sx40')!;

    engine.applyEquipmentPatch([eq1], { ip: '192.168.10.5' });
    engine.applyEquipmentPatch([eq2], { ip: '192.168.10.5' }); // duplicate-ip!
    engine.applyEquipmentPatch([eq3], { ip: '192.168.999.01' }); // invalid-ip!

    // 6: Missing cable length
    const cableNoLen = graph.insertEdge({ sourceId: eq1, targetId: eq2 });
    engine.applyCablePatch([cableNoLen], { signalType: 'ETHERNET' });

    const findings = engine.runAudit();
    const categories = new Set(findings.map((f) => f.category));
    expect(categories).toEqual(
      new Set([
        'dmx-overlap',
        'dmx-overflow',
        'duplicate-fid',
        'duplicate-ip',
        'invalid-ip',
        'missing-cable-length'
      ])
    );

    const overlapFinding = findings.find((f) => f.category === 'dmx-overlap')!;
    expect(overlapFinding.cellIds).toEqual(expect.arrayContaining([f1, f2]));

    engine.selectAndHighlightCells(overlapFinding.cellIds);
    expect(graph.getSelectedCellIds()).toEqual(overlapFinding.cellIds);
    expect(graph.getHighlightedCellIds()).toEqual(overlapFinding.cellIds);
  });
});
