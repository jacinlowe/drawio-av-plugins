import { describe, expect, it } from 'vitest';
import {
  InMemoryGraphAdapter,
  MemoryStorageAdapter
} from '../src/adapters/in-memory-graph-adapter';
import { AvEngine } from '../src/domain/av-engine';
import { convertLength, parseLengthInput } from '../src/domain/utils';

describe('Cables, Signal Types, Unit Conversion & Pull Summaries', () => {
  it('provides all 13 built-in SignalTypeStyle presets and supports custom signal types', () => {
    const graph = new InMemoryGraphAdapter();
    const storage = new MemoryStorageAdapter();
    const engine = new AvEngine(graph, storage);

    const keys = engine.getSignalTypes().map((s) => s.key);
    for (const expected of [
      'SDI',
      'HDMI',
      'DISPLAYPORT',
      'FIBER',
      'SMPTE FIBER',
      'ETHERNET',
      'DMX',
      'XLR',
      'NL4',
      'USB',
      'BNC/GENLOCK',
      'TRUE1',
      'SOCAPEX'
    ]) {
      expect(keys).toContain(expected);
    }

    const edgeId = graph.insertEdge({});
    engine.saveCustomSignalType({
      key: 'DANTE',
      label: 'Dante Primary',
      color: '#0D9488',
      startArrow: 'diamond',
      endArrow: 'diamond',
      startFill: 1,
      endFill: 1,
      dashed: false
    });

    engine.autoTagNewEdges([edgeId], 'DANTE', '50');
    const edgeSnap = graph.getCell(edgeId)!;
    expect(edgeSnap.styleMap['strokeColor']).toBe('#0D9488');
    expect(edgeSnap.styleMap['startArrow']).toBe('diamond');
    expect(edgeSnap.styleMap['edgeStyle']).toBe('orthogonalEdgeStyle');
    expect(edgeSnap.styleMap['libavoidRouting']).toBe('1');
    expect(edgeSnap.styleMap['labelBackgroundColor']).toBe('none');
    expect(edgeSnap.styleMap['defaultLabelBackgroundColor']).toBeUndefined();

    // Update custom signal color and verify existing cable edge updates automatically
    engine.saveCustomSignalType({
      key: 'DANTE',
      label: 'Dante Primary',
      color: '#14B8A6',
      startArrow: 'diamond',
      endArrow: 'diamond',
      startFill: 1,
      endFill: 1
    });
    expect(graph.getCell(edgeId)!.styleMap['strokeColor']).toBe('#14B8A6');

    engine.deleteCustomSignalType('DANTE');
    expect(engine.getSignalTypes().some((s) => s.key === 'DANTE')).toBe(false);
  });

  it('converts cable lengths accurately between ft and m (1 m = 3.28084 ft) and updates canvas labels on unit switch', () => {
    expect(parseLengthInput('25', 'ft')).toEqual({ value: 25, unit: 'ft' });
    expect(parseLengthInput('10m', 'ft')).toEqual({ value: 10, unit: 'm' });
    expect(parseLengthInput('  ', 'ft')).toBeNull();
    expect(parseLengthInput('-5ft', 'ft')).toBeNull();
    expect(convertLength(10, 'm', 'ft')).toBe(32.81);
    expect(convertLength(25, 'ft', 'm')).toBe(7.62);
    expect(convertLength(7.62, 'm', 'ft')).toBe(25);

    const graph = new InMemoryGraphAdapter();
    const storage = new MemoryStorageAdapter();
    const engine = new AvEngine(graph, storage);

    const c1 = graph.insertEdge({});
    const c2 = graph.insertEdge({});

    // Diagram is in 'ft'; c1 entered as '25ft', c2 entered in meters '10m' (converts to 32.81ft!)
    engine.applyCablePatch([c1], { cableId: 'S-1', signalType: 'SDI', lengthInput: '25ft' });
    engine.applyCablePatch([c2], { cableId: 'S-2', signalType: 'SDI', lengthInput: '10m' });

    let cables = engine.getCables();
    expect(cables.find((c) => c.cellId === c1)!.formattedLength).toBe('25ft');
    expect(cables.find((c) => c.cellId === c2)!.formattedLength).toBe('32.81ft');

    // Switch diagram unit to 'm' -> converts on-canvas cable lengths & labels!
    engine.updateSettings({ unit: 'm' });
    expect(engine.getStockLengthPresets()).toContain(0.5);

    cables = engine.getCables();
    expect(cables.find((c) => c.cellId === c1)!.formattedLength).toBe('7.62m');
    expect(graph.getCell(c1)!.valueText).toContain('(7.62m)');

    // Switch back to 'ft' -> lossless round-trip to 25ft!
    engine.updateSettings({ unit: 'ft' });
    cables = engine.getCables();
    expect(cables.find((c) => c.cellId === c1)!.formattedLength).toBe('25ft');
    expect(graph.getCell(c1)!.valueText).toContain('(25ft)');

    // Clear length with ''
    engine.applyCablePatch([c1], { lengthInput: '' });
    expect(engine.getCables().find((c) => c.cellId === c1)!.lengthValue).toBeNull();
  });

  it('aggregates CablePullBuckets, auto-numbers selected cables, applies stock lengths, and highlights matching runs', () => {
    const graph = new InMemoryGraphAdapter();
    const storage = new MemoryStorageAdapter();
    const engine = new AvEngine(graph, storage);

    const rackId = graph.insertVertex({
      label: 'FOH Rack',
      style: 'swimlane;',
      x: 50,
      y: 50,
      width: 400,
      height: 400
    });

    const eqA = engine.placeFromProfile('builtin-audio-yamaha-dm7')!;
    const eqB = engine.placeFromProfile('builtin-audio-lacoustics-la12x')!;
    graph.reparentCell(eqA, rackId, { x: 20, y: 40 });
    graph.reparentCell(eqB, rackId, { x: 220, y: 40 });

    // Connect direct Equipment-to-Equipment edges
    const e1 = graph.insertEdge({ sourceId: eqA, targetId: eqB });
    const e2 = graph.insertEdge({ sourceId: eqA, targetId: eqB });
    const e3 = graph.insertEdge({ sourceId: eqA, targetId: eqB });

    engine.autoTagNewEdges([e1, e2], 'XLR', '25');
    engine.autoTagNewEdges([e3], 'XLR');

    graph.setSelectedCellIds([e1, e2, e3]);
    expect(engine.autoNumberSelectedCables('A-', 101)).toBe(3);

    graph.setSelectedCellIds([e3]);
    expect(engine.applyStockLengthToSelection(50)).toBe(1);

    const cables = engine.getCables();
    expect(cables.map((c) => c.cableId)).toEqual(['A-101', 'A-102', 'A-103']);
    // Both endpoints are inside 'FOH Rack', so Cable inherits 'FOH Rack'
    expect(cables[0]!.locationPath).toBe('FOH Rack');
    expect(cables[0]!.fromEquipment).toBe('FOH Mixing Console');
    expect(cables[0]!.fromPort).toBe('');
    expect(cables[0]!.toEquipment).toBe('PA Amplified Controller');

    const buckets = engine.getCablePullBuckets();
    expect(buckets).toHaveLength(1);
    const xlrBucket = buckets[0]!;
    expect(xlrBucket.signalType).toBe('XLR');
    expect(xlrBucket.totalCount).toBe(3);
    expect(xlrBucket.totalLength).toBe(100);
    expect(xlrBucket.byLength).toEqual([
      { formattedLength: '25ft', lengthValue: 25, count: 2, subtotalLength: 50 },
      { formattedLength: '50ft', lengthValue: 50, count: 1, subtotalLength: 50 }
    ]);

    expect(engine.selectAndHighlightCables('XLR', '25ft')).toBe(2);
    expect(graph.getSelectedCellIds()).toEqual([e1, e2]);
    expect(graph.getHighlightedCellIds()).toEqual([e1, e2]);
  });
});
