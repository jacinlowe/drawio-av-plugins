import { describe, expect, it } from 'vitest';
import {
  InMemoryGraphAdapter,
  MemoryStorageAdapter
} from '../src/adapters/in-memory-graph-adapter';
import { AvEngine } from '../src/domain/av-engine';
import type { ScheduleKind } from '../src/domain/types';

describe('On-Canvas Single-Vertex HTML Schedules, RFC-4180 CSV & XSS Security', () => {
  it('renders all 6 ScheduleKind views with power amperage math, unsigned IPv4 sort, and non-overlapping stagger', () => {
    const graph = new InMemoryGraphAdapter();
    const storage = new MemoryStorageAdapter();
    const engine = new AvEngine(graph, storage);

    const rackA = graph.insertVertex({
      label: 'Rack A',
      style: 'swimlane;',
      x: 40,
      y: 40,
      width: 400,
      height: 400
    });

    const sw1 = engine.placeFromProfile('builtin-video-barco-e2-gen2')!; // 1100W
    const sw2 = engine.placeFromProfile('builtin-net-luminex-gigacore-16rfo')!; // 65W
    const sw3 = engine.placeFromProfile('builtin-net-netgear-m4250')!; // 290W
    graph.reparentCell(sw1, rackA, { x: 10, y: 20 });
    graph.reparentCell(sw2, rackA, { x: 10, y: 180 });

    // Assign IPs crossing >128 signed 32-bit boundary to verify unsigned numeric IPv4 sort!
    engine.applyEquipmentPatch([sw1], { role: 'Multicast TX', ip: '239.10.0.5' });
    engine.applyEquipmentPatch([sw2], { role: 'Core Switch', ip: '10.0.0.2' });
    engine.applyEquipmentPatch([sw3], { role: 'Edge Switch', ip: '192.168.1.10' });

    // Add 2 fixtures & patch DMX
    const fix1 = engine.placeFromProfile('builtin-light-diablo-s-profile')!; // 550W, 34ch
    const fix2 = engine.placeFromProfile('builtin-light-eclipse-fs-leko')!; // 220W, 1ch
    engine.applyEquipmentPatch([fix1], {
      fixtureId: 'L10',
      dmxUniverse: 1,
      dmxChannel: 1
    });
    engine.applyEquipmentPatch([fix2], {
      fixtureId: 'L2',
      dmxUniverse: 1,
      dmxChannel: 35
    });

    // Add cable
    const edgeId = graph.insertEdge({ sourceId: sw2, targetId: sw3 });
    engine.applyCablePatch([edgeId], {
      cableId: 'NET-01',
      signalType: 'ETHERNET',
      lengthInput: '50'
    });

    engine.updateSettings({
      nominalVoltage: 208,
      groupByLocation: true,
      dmxFormat: 'slash',
      dmxScheduleSort: 'fixtureId'
    });

    const allKinds: ScheduleKind[] = [
      'bom',
      'power',
      'ip',
      'cable-pull',
      'cable-run',
      'dmx-patch'
    ];
    const scheduleCellIds = allKinds.map((k) => engine.insertOrRefreshSchedule(k));

    expect(new Set(scheduleCellIds).size).toBe(6);
    expect(engine.getActiveScheduleKinds()).toHaveLength(6);

    // Verify staggered non-overlapping coordinates
    const coords = scheduleCellIds.map((id) => {
      const geo = graph.getCell(id)!.geometry;
      return `${geo.x},${geo.y}`;
    });
    expect(new Set(coords).size).toBe(6);

    // Verify Power Schedule math at 208V: total = 1100 + 65 + 290 + 550 + 220 = 2225W -> 2225 / 208 = 10.70A
    const powerHtml = graph.getCell(scheduleCellIds[1]!)!.valueText;
    expect(powerHtml).toContain('208V');
    expect(powerHtml).toContain('2225W');
    expect(powerHtml).toContain('10.70A');
    expect(powerHtml).toContain('Rack A Subtotal:');

    // Verify IP CSV is sorted numerically: 10.0.0.2 -> 192.168.1.10 -> 239.10.0.5
    const ipCsv = engine.exportScheduleCsv('ip').csv;
    const idx10 = ipCsv.indexOf('10.0.0.2');
    const idx192 = ipCsv.indexOf('192.168.1.10');
    const idx239 = ipCsv.indexOf('239.10.0.5');
    expect(idx10).toBeGreaterThan(0);
    expect(idx10).toBeLessThan(idx192);
    expect(idx192).toBeLessThan(idx239);

    // Verify DMX Patch Schedule sorted naturally by fixtureId ('L2' before 'L10') and formatted in 'slash' ('1/001–034')
    const dmxCsv = engine.exportScheduleCsv('dmx-patch').csv;
    expect(dmxCsv.indexOf('L2')).toBeLessThan(dmxCsv.indexOf('L10'));
    expect(dmxCsv).toContain('1/001–034');
    expect(dmxCsv).toContain('1/035');
  });

  it('escapes malicious HTML/XSS payloads across all entity labels, ports, cables, and all 6 HTML Schedules', () => {
    const graph = new InMemoryGraphAdapter();
    const storage = new MemoryStorageAdapter();
    const engine = new AvEngine(graph, storage);

    const xssLoc = graph.insertVertex({
      label: '&lt;div&gt;<script>alert("loc")</script>',
      style: 'swimlane;',
      x: 20,
      y: 20,
      width: 500,
      height: 500
    });

    const xssEq = engine.buildCustomEquipmentBlock({
      role: '<img src=x onerror="alert(1)">',
      make: 'Evil & Co "<svg onload=alert(2)>"',
      model: "Model 'X' <script>evil()</script>",
      wattage: 500,
      weight: 25,
      ip: '10.0.0.99',
      laneColor: '#f5f5f5',
      portsInText: '<b onclick=evil()>InPort</b>',
      portsOutText: '<iframe src="javascript:alert(3)">OutPort'
    });
    graph.reparentCell(xssEq, xssLoc, { x: 10, y: 30 });

    const xssFixture = engine.placeFromProfile('builtin-light-diablo-s-profile')!;
    engine.applyEquipmentPatch([xssFixture], {
      model: '<script>fix()</script>',
      fixtureId: '"><svg onload=alert(4)>',
      dmxMode: '<marquee>34ch</marquee>'
    });

    const xssEdge = graph.insertEdge({ sourceId: xssEq, targetId: xssFixture });
    engine.applyCablePatch([xssEdge], {
      cableId: '<script>cab()</script>',
      signalType: 'SDI',
      lengthInput: '25ft'
    });

    // Check all AvEngine-managed Equipment, Port, Fixture & Cable cell labels have ZERO raw XSS tags
    for (const cell of graph.getAllPageCells()) {
      if (cell.id === xssLoc) continue;
      expect(cell.valueText).not.toContain('<script>');
      expect(cell.valueText).not.toContain('<img ');
      expect(cell.valueText).not.toContain('<svg ');
      expect(cell.valueText).not.toContain('<iframe');
    }

    // Insert all 6 Schedules and verify zero unescaped injection in any Schedule HTML!
    const kinds: ScheduleKind[] = [
      'bom',
      'power',
      'ip',
      'cable-pull',
      'cable-run',
      'dmx-patch'
    ];
    for (const kind of kinds) {
      const schedId = engine.insertOrRefreshSchedule(kind);
      const html = graph.getCell(schedId)!.valueText;
      expect(html).not.toContain('<script>');
      expect(html).not.toContain('<img ');
      expect(html).not.toContain('<svg ');
      expect(html).not.toContain('<iframe');
      expect(html).not.toContain('<marquee>');
    }

    // Verify RFC-4180 CSV properly quotes fields containing commas, double quotes, and newlines without HTML entity mangling
    const bomCsv = engine.exportScheduleCsv('bom').csv;
    expect(bomCsv).toContain('\r\n');
    expect(bomCsv).toContain('"Evil & Co ""<svg onload=alert(2)>"""');
  });
});
