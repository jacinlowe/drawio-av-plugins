import type { GraphAdapter, GraphCellSnapshot } from '../seam/graph-adapter';
import { detectScheduleKind, isLegacyScheduleVertex } from './legacy-migrator';
import { AV_ATTRS, LEGACY_ATTRS } from './schema';
import type {
  CableEntity,
  CablePullBucket,
  DiagramSettings,
  EquipmentEntity,
  ScheduleKind,
  SignalTypeStyle
} from './types';
import {
  compareIpv4,
  compareNatural,
  escapeHtml,
  formatDmxAddress,
  formatDmxRange,
  roundLength,
  serializeCsv
} from './utils';

export const SCHEDULE_VERTEX_STYLE =
  'text;html=1;align=left;verticalAlign=top;whiteSpace=nowrap;overflow=fill;fillColor=#ffffff;strokeColor=#cbd5e1;strokeWidth=1;rounded=1;arcSize=4;spacing=0;editable=0;resizable=0;rotatable=0;connectable=0;';

export interface ScheduleInputData {
  equipment: readonly EquipmentEntity[];
  cables: readonly CableEntity[];
  signalTypes: readonly SignalTypeStyle[];
}

export interface RenderedScheduleHtml {
  title: string;
  html: string;
  estimatedWidth: number;
  estimatedHeight: number;
}

const SCHEDULE_TITLES: Record<ScheduleKind, string> = {
  bom: 'Bill of Materials (BOM)',
  power: 'Power Schedule',
  ip: 'IP Schedule',
  'cable-pull': 'Cable Pull Summary',
  'cable-run': 'Cable Run Schedule',
  'dmx-patch': 'DMX Patch Schedule'
};

/**
 * Aggregates `CableEntity[]` into `CablePullBucket[]` grouped by `signalType` and `formattedLength`.
 */
export function buildCablePullBuckets(
  cables: readonly CableEntity[],
  signalTypes: readonly SignalTypeStyle[]
): CablePullBucket[] {
  const colorBySignal = new Map<string, string>();
  for (const st of signalTypes) {
    colorBySignal.set(st.key.toUpperCase(), st.color);
  }

  const map = new Map<
    string,
    {
      signalType: string;
      color: string;
      totalCount: number;
      totalLength: number;
      lengths: Map<string, { formattedLength: string; lengthValue: number; count: number }>;
    }
  >();

  for (const cable of cables) {
    const sigKey = cable.signalType.trim() || 'OTHER';
    const color = colorBySignal.get(sigKey.toUpperCase()) ?? '#64748B';

    let bucket = map.get(sigKey);
    if (!bucket) {
      bucket = {
        signalType: sigKey,
        color,
        totalCount: 0,
        totalLength: 0,
        lengths: new Map()
      };
      map.set(sigKey, bucket);
    }

    const hasLength = cable.lengthValue !== null && cable.lengthValue > 0;
    const lenLabel = hasLength ? cable.formattedLength : 'Unset';
    const lenNum = hasLength ? cable.lengthValue! : 0;

    let lenEntry = bucket.lengths.get(lenLabel);
    if (!lenEntry) {
      lenEntry = {
        formattedLength: lenLabel,
        lengthValue: lenNum,
        count: 0
      };
      bucket.lengths.set(lenLabel, lenEntry);
    }
    lenEntry.count += 1;
    bucket.totalCount += 1;
    bucket.totalLength = roundLength(bucket.totalLength + lenNum);
  }

  const sortedKeys = Array.from(map.keys()).sort(compareNatural);
  return sortedKeys.map((key) => {
    const b = map.get(key)!;
    const byLength = Array.from(b.lengths.values())
      .sort((a, c) => {
        const aUnset = a.formattedLength === 'Unset';
        const cUnset = c.formattedLength === 'Unset';
        if (aUnset && !cUnset) return 1;
        if (!aUnset && cUnset) return -1;
        if (a.lengthValue !== c.lengthValue) return a.lengthValue - c.lengthValue;
        return compareNatural(a.formattedLength, c.formattedLength);
      })
      .map((entry) => ({
        formattedLength: entry.formattedLength,
        lengthValue: entry.lengthValue,
        count: entry.count,
        subtotalLength: roundLength(entry.count * entry.lengthValue)
      }));

    return {
      signalType: b.signalType,
      color: b.color,
      totalCount: b.totalCount,
      totalLength: b.totalLength,
      byLength
    };
  });
}

function wrapScheduleHtml(
  title: string,
  subtitle: string,
  headers: readonly string[],
  bodyRowsHtml: readonly string[],
  footerRowHtml = ''
): string {
  const thCells = headers
    .map(
      (h) =>
        `<th style="padding:6px 10px;background:#1e293b;color:#f8fafc;font-weight:700;text-align:left;border:1px solid #334155;white-space:nowrap;">${escapeHtml(h)}</th>`
    )
    .join('');

  const subtitleSpan = subtitle
    ? `<span style="font-size:11px;font-weight:400;color:#cbd5e1;margin-left:8px;">${escapeHtml(subtitle)}</span>`
    : '';

  const emptyRow =
    bodyRowsHtml.length === 0
      ? `<tr><td colspan="${headers.length}" style="padding:10px;text-align:center;color:#64748b;border:1px solid #cbd5e1;">No matching items on active diagram.</td></tr>`
      : bodyRowsHtml.join('');

  return (
    `<div style="font-family:Helvetica,Arial,sans-serif;font-size:12px;color:#0f172a;background:#ffffff;">` +
    `<div style="background:#0f172a;color:#ffffff;padding:7px 10px;font-weight:700;font-size:13px;">${escapeHtml(title)}${subtitleSpan}</div>` +
    `<table style="width:100%;border-collapse:collapse;font-size:11px;">` +
    `<thead><tr>${thCells}</tr></thead>` +
    `<tbody>${emptyRow}</tbody>` +
    (footerRowHtml ? `<tfoot>${footerRowHtml}</tfoot>` : '') +
    `</table></div>`
  );
}

function td(escapedContent: string, align: 'left' | 'right' | 'center' = 'left', extraStyle = ''): string {
  return `<td style="padding:5px 10px;border:1px solid #cbd5e1;text-align:${align};white-space:nowrap;${extraStyle}">${escapedContent}</td>`;
}

function sortLocations(locations: Iterable<string>): string[] {
  return Array.from(locations).sort((a, b) => {
    if (a === 'Unassigned' && b !== 'Unassigned') return 1;
    if (b === 'Unassigned' && a !== 'Unassigned') return -1;
    return compareNatural(a, b);
  });
}

function formatAmps(watts: number, voltage: number): string {
  const amps = watts / voltage;
  return amps.toFixed(2);
}

function sortDmxFixtures(
  fixtures: readonly EquipmentEntity[],
  mode: DiagramSettings['dmxScheduleSort']
): EquipmentEntity[] {
  return [...fixtures].sort((a, b) => {
    if (mode === 'fixtureId') {
      const fidCmp = compareNatural(a.fixtureId || '', b.fixtureId || '');
      if (fidCmp !== 0) return fidCmp;
      if (a.dmxUniverse !== b.dmxUniverse) return a.dmxUniverse - b.dmxUniverse;
      return a.dmxChannel - b.dmxChannel;
    }
    if (a.dmxUniverse !== b.dmxUniverse) return a.dmxUniverse - b.dmxUniverse;
    if (a.dmxChannel !== b.dmxChannel) return a.dmxChannel - b.dmxChannel;
    return compareNatural(a.fixtureId || '', b.fixtureId || '');
  });
}

/**
 * Renders any of the 6 `ScheduleKind` views into an XSS-safe single-vertex HTML `<table>` string.
 */
export function renderScheduleHtml(
  kind: ScheduleKind,
  data: ScheduleInputData,
  settings: DiagramSettings
): RenderedScheduleHtml {
  const title = SCHEDULE_TITLES[kind];

  switch (kind) {
    case 'bom': {
      if (settings.groupByLocation) {
        const byLoc = new Map<string, Map<string, { make: string; model: string; qty: number }>>();
        let grandTotal = 0;

        for (const item of data.equipment) {
          const loc = item.locationPath || 'Unassigned';
          const make = item.make.trim() || 'Unspecified';
          const model = item.model.trim() || 'Unspecified';
          const key = `${make.toLowerCase()}||${model.toLowerCase()}`;

          let locMap = byLoc.get(loc);
          if (!locMap) {
            locMap = new Map();
            byLoc.set(loc, locMap);
          }
          const existing = locMap.get(key);
          if (existing) {
            existing.qty += 1;
          } else {
            locMap.set(key, { make, model, qty: 1 });
          }
          grandTotal += 1;
        }

        const bodyRows: string[] = [];
        for (const loc of sortLocations(byLoc.keys())) {
          const locMap = byLoc.get(loc)!;
          const entries = Array.from(locMap.values()).sort((a, b) =>
            compareNatural(`${a.make} ${a.model}`, `${b.make} ${b.model}`)
          );
          let locQty = 0;
          for (const entry of entries) {
            locQty += entry.qty;
            bodyRows.push(
              `<tr>` +
                td(escapeHtml(loc)) +
                td(escapeHtml(entry.make)) +
                td(escapeHtml(entry.model)) +
                td(escapeHtml(entry.qty), 'center', 'font-weight:600;') +
              `</tr>`
            );
          }
          bodyRows.push(
            `<tr style="background:#f1f5f9;font-weight:700;">` +
              `<td colspan="3" style="padding:5px 10px;border:1px solid #cbd5e1;text-align:right;">${escapeHtml(loc)} Subtotal:</td>` +
              td(escapeHtml(locQty), 'center') +
            `</tr>`
          );
        }

        const footer =
          data.equipment.length > 0
            ? `<tr style="background:#fef3c7;font-weight:700;">` +
              `<td colspan="3" style="padding:6px 10px;border:1px solid #cbd5e1;text-align:right;">Grand Total Qty:</td>` +
              td(escapeHtml(grandTotal), 'center') +
              `</tr>`
            : '';

        const html = wrapScheduleHtml(
          title,
          'Grouped by Location',
          ['Location', 'Make', 'Model', 'Qty'],
          bodyRows,
          footer
        );
        return {
          title,
          html,
          estimatedWidth: 440,
          estimatedHeight: 74 + Math.max(1, bodyRows.length + 1) * 26
        };
      }

      const counts = new Map<string, { make: string; model: string; qty: number }>();
      let grandTotal = 0;
      for (const item of data.equipment) {
        const make = item.make.trim() || 'Unspecified';
        const model = item.model.trim() || 'Unspecified';
        const key = `${make.toLowerCase()}||${model.toLowerCase()}`;
        const existing = counts.get(key);
        if (existing) {
          existing.qty += 1;
        } else {
          counts.set(key, { make, model, qty: 1 });
        }
        grandTotal += 1;
      }

      const sortedEntries = Array.from(counts.values()).sort((a, b) =>
        compareNatural(`${a.make} ${a.model}`, `${b.make} ${b.model}`)
      );

      const bodyRows = sortedEntries.map(
        (entry) =>
          `<tr>` +
          td(escapeHtml(entry.make)) +
          td(escapeHtml(entry.model)) +
          td(escapeHtml(entry.qty), 'center', 'font-weight:600;') +
          `</tr>`
      );

      const footer =
        sortedEntries.length > 0
          ? `<tr style="background:#fef3c7;font-weight:700;">` +
            `<td colspan="2" style="padding:6px 10px;border:1px solid #cbd5e1;text-align:right;">Grand Total Qty:</td>` +
            td(escapeHtml(grandTotal), 'center') +
            `</tr>`
          : '';

      const html = wrapScheduleHtml(title, '', ['Make', 'Model', 'Qty'], bodyRows, footer);
      return {
        title,
        html,
        estimatedWidth: 360,
        estimatedHeight: 74 + Math.max(1, bodyRows.length + 1) * 26
      };
    }

    case 'power': {
      const v = settings.nominalVoltage;
      const headers = ['Location', 'Role / ID', 'Make / Model', 'Watts', `Est. Amps (${v}V)`];
      const bodyRows: string[] = [];
      let grandWatts = 0;

      const formatItemLabel = (item: EquipmentEntity): string => {
        if (item.role.trim()) return item.role.trim();
        if (item.kind === 'fixture' && item.fixtureId.trim()) {
          return `FID ${item.fixtureId.trim()}`;
        }
        return item.model.trim() || 'Unnamed';
      };

      const formatMakeModel = (item: EquipmentEntity): string =>
        [item.make.trim(), item.model.trim()].filter(Boolean).join(' ') || '—';

      if (settings.groupByLocation) {
        const byLoc = new Map<string, EquipmentEntity[]>();
        for (const item of data.equipment) {
          const loc = item.locationPath || 'Unassigned';
          let arr = byLoc.get(loc);
          if (!arr) {
            arr = [];
            byLoc.set(loc, arr);
          }
          arr.push(item);
        }

        for (const loc of sortLocations(byLoc.keys())) {
          const items = byLoc.get(loc)!;
          let subWatts = 0;
          for (const item of items) {
            subWatts += item.wattage;
            grandWatts += item.wattage;
            bodyRows.push(
              `<tr>` +
                td(escapeHtml(loc)) +
                td(escapeHtml(formatItemLabel(item))) +
                td(escapeHtml(formatMakeModel(item))) +
                td(`${escapeHtml(roundLength(item.wattage))}W`, 'right') +
                td(`${escapeHtml(formatAmps(item.wattage, v))}A`, 'right') +
              `</tr>`
            );
          }
          bodyRows.push(
            `<tr style="background:#f1f5f9;font-weight:700;">` +
              `<td colspan="3" style="padding:5px 10px;border:1px solid #cbd5e1;text-align:right;">${escapeHtml(loc)} Subtotal:</td>` +
              td(`${escapeHtml(roundLength(subWatts))}W`, 'right') +
              td(`${escapeHtml(formatAmps(subWatts, v))}A`, 'right') +
            `</tr>`
          );
        }
      } else {
        for (const item of data.equipment) {
          grandWatts += item.wattage;
          bodyRows.push(
            `<tr>` +
              td(escapeHtml(item.locationPath || 'Unassigned')) +
              td(escapeHtml(formatItemLabel(item))) +
              td(escapeHtml(formatMakeModel(item))) +
              td(`${escapeHtml(roundLength(item.wattage))}W`, 'right') +
              td(`${escapeHtml(formatAmps(item.wattage, v))}A`, 'right') +
            `</tr>`
          );
        }
      }

      const footer =
        data.equipment.length > 0
          ? `<tr style="background:#fef3c7;font-weight:700;">` +
            `<td colspan="3" style="padding:6px 10px;border:1px solid #cbd5e1;text-align:right;">Grand Total (@ ${escapeHtml(v)}V):</td>` +
            td(`${escapeHtml(roundLength(grandWatts))}W`, 'right') +
            td(`${escapeHtml(formatAmps(grandWatts, v))}A`, 'right') +
            `</tr>`
          : '';

      const html = wrapScheduleHtml(title, `${v}V Reference`, headers, bodyRows, footer);
      return {
        title,
        html,
        estimatedWidth: 540,
        estimatedHeight: 74 + Math.max(1, bodyRows.length + 1) * 26
      };
    }

    case 'ip': {
      const ipItems = data.equipment.filter((e) => e.ip.trim() !== '');
      const headers = ['Location', 'Role', 'Make / Model', 'IP Address'];
      const bodyRows: string[] = [];

      const renderRow = (item: EquipmentEntity): string => {
        const roleLabel =
          item.role.trim() ||
          (item.kind === 'fixture' && item.fixtureId.trim()
            ? `FID ${item.fixtureId.trim()}`
            : '—');
        const hw = [item.make.trim(), item.model.trim()].filter(Boolean).join(' ') || '—';
        return (
          `<tr>` +
          td(escapeHtml(item.locationPath || 'Unassigned')) +
          td(escapeHtml(roleLabel)) +
          td(escapeHtml(hw)) +
          td(escapeHtml(item.ip.trim()), 'left', 'font-family:monospace;font-weight:600;') +
          `</tr>`
        );
      };

      if (settings.groupByLocation) {
        const byLoc = new Map<string, EquipmentEntity[]>();
        for (const item of ipItems) {
          const loc = item.locationPath || 'Unassigned';
          let arr = byLoc.get(loc);
          if (!arr) {
            arr = [];
            byLoc.set(loc, arr);
          }
          arr.push(item);
        }
        for (const loc of sortLocations(byLoc.keys())) {
          const sorted = [...byLoc.get(loc)!].sort((a, b) => compareIpv4(a.ip, b.ip));
          for (const item of sorted) {
            bodyRows.push(renderRow(item));
          }
        }
      } else {
        const sorted = [...ipItems].sort((a, b) => compareIpv4(a.ip, b.ip));
        for (const item of sorted) {
          bodyRows.push(renderRow(item));
        }
      }

      const html = wrapScheduleHtml(title, `${ipItems.length} Assigned`, headers, bodyRows);
      return {
        title,
        html,
        estimatedWidth: 480,
        estimatedHeight: 74 + Math.max(1, bodyRows.length) * 26
      };
    }

    case 'cable-pull': {
      const buckets = buildCablePullBuckets(data.cables, data.signalTypes);
      const unitLabel = settings.unit;
      const headers = ['Signal Type', 'Length', 'Qty', `Subtotal (${unitLabel})`];
      const bodyRows: string[] = [];
      let grandCount = 0;
      let grandLength = 0;

      for (const bucket of buckets) {
        grandCount += bucket.totalCount;
        grandLength = roundLength(grandLength + bucket.totalLength);
        const swatch = `<span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${escapeHtml(bucket.color)};margin-right:6px;vertical-align:middle;"></span>`;

        bodyRows.push(
          `<tr style="background:#f1f5f9;font-weight:700;">` +
            td(`${swatch}${escapeHtml(bucket.signalType)}`) +
            td('TOTAL', 'center', 'color:#475569;font-size:10px;') +
            td(escapeHtml(bucket.totalCount), 'center') +
            td(`${escapeHtml(bucket.totalLength)}${escapeHtml(unitLabel)}`, 'right') +
          `</tr>`
        );

        for (const lenRow of bucket.byLength) {
          const subText =
            lenRow.formattedLength === 'Unset'
              ? '—'
              : `${escapeHtml(lenRow.subtotalLength)}${escapeHtml(unitLabel)}`;
          bodyRows.push(
            `<tr>` +
              td('&rarr;', 'right', 'color:#94a3b8;') +
              td(escapeHtml(lenRow.formattedLength), 'center') +
              td(escapeHtml(lenRow.count), 'center') +
              td(subText, 'right') +
            `</tr>`
          );
        }
      }

      const footer =
        buckets.length > 0
          ? `<tr style="background:#fef3c7;font-weight:700;">` +
            `<td colspan="2" style="padding:6px 10px;border:1px solid #cbd5e1;text-align:right;">Grand Total:</td>` +
            td(escapeHtml(grandCount), 'center') +
            td(`${escapeHtml(grandLength)}${escapeHtml(unitLabel)}`, 'right') +
            `</tr>`
          : '';

      const html = wrapScheduleHtml(title, `Unit: ${unitLabel}`, headers, bodyRows, footer);
      return {
        title,
        html,
        estimatedWidth: 380,
        estimatedHeight: 74 + Math.max(1, bodyRows.length + 1) * 26
      };
    }

    case 'cable-run': {
      const headers = [
        'Cable ID',
        'Signal Type',
        'Length',
        'From Equipment',
        'From Port',
        'To Equipment',
        'To Port',
        'Location'
      ];

      const sortedCables = [...data.cables].sort((a, b) => {
        if (settings.groupByLocation && a.locationPath !== b.locationPath) {
          return sortLocations([a.locationPath, b.locationPath])[0] === a.locationPath ? -1 : 1;
        }
        const idCmp = compareNatural(a.cableId || '', b.cableId || '');
        if (idCmp !== 0) return idCmp;
        return compareNatural(a.signalType, b.signalType);
      });

      const bodyRows = sortedCables.map(
        (c) =>
          `<tr>` +
          td(escapeHtml(c.cableId || '—'), 'left', 'font-weight:600;') +
          td(escapeHtml(c.signalType)) +
          td(escapeHtml(c.formattedLength || 'Unset'), 'center') +
          td(escapeHtml(c.fromEquipment || '—')) +
          td(escapeHtml(c.fromPort || '—')) +
          td(escapeHtml(c.toEquipment || '—')) +
          td(escapeHtml(c.toPort || '—')) +
          td(escapeHtml(c.locationPath || 'Unassigned')) +
          `</tr>`
      );

      const html = wrapScheduleHtml(title, `${sortedCables.length} Runs`, headers, bodyRows);
      return {
        title,
        html,
        estimatedWidth: 700,
        estimatedHeight: 74 + Math.max(1, bodyRows.length) * 26
      };
    }

    case 'dmx-patch': {
      const fixtures = data.equipment.filter((e) => e.kind === 'fixture');
      const headers = [
        'FID',
        'Location',
        'Make / Model',
        'DMX Mode',
        'Footprint',
        'Address',
        'Range'
      ];
      const bodyRows: string[] = [];

      const renderFixtureRow = (f: EquipmentEntity): string => {
        const hw = [f.make.trim(), f.model.trim()].filter(Boolean).join(' ') || 'Fixture';
        const addr = formatDmxAddress(f.dmxUniverse, f.dmxChannel, settings.dmxFormat);
        const range = formatDmxRange(
          f.dmxUniverse,
          f.dmxChannel,
          f.dmxFootprint,
          settings.dmxFormat
        );
        return (
          `<tr>` +
          td(escapeHtml(f.fixtureId || '—'), 'center', 'font-weight:700;') +
          td(escapeHtml(f.locationPath || 'Unassigned')) +
          td(escapeHtml(hw)) +
          td(escapeHtml(f.dmxMode || 'Standard')) +
          td(`${escapeHtml(Math.max(1, f.dmxFootprint))}ch`, 'center') +
          td(escapeHtml(addr), 'left', 'font-family:monospace;font-weight:600;') +
          td(escapeHtml(range), 'left', 'font-family:monospace;') +
          `</tr>`
        );
      };

      if (settings.groupByLocation) {
        const byLoc = new Map<string, EquipmentEntity[]>();
        for (const f of fixtures) {
          const loc = f.locationPath || 'Unassigned';
          let arr = byLoc.get(loc);
          if (!arr) {
            arr = [];
            byLoc.set(loc, arr);
          }
          arr.push(f);
        }
        for (const loc of sortLocations(byLoc.keys())) {
          const sorted = sortDmxFixtures(byLoc.get(loc)!, settings.dmxScheduleSort);
          for (const f of sorted) {
            bodyRows.push(renderFixtureRow(f));
          }
        }
      } else {
        const sorted = sortDmxFixtures(fixtures, settings.dmxScheduleSort);
        for (const f of sorted) {
          bodyRows.push(renderFixtureRow(f));
        }
      }

      const sortSubtitle =
        settings.dmxScheduleSort === 'fixtureId' ? 'Sorted by FID' : 'Sorted by Address';
      const html = wrapScheduleHtml(title, sortSubtitle, headers, bodyRows);
      return {
        title,
        html,
        estimatedWidth: 620,
        estimatedHeight: 74 + Math.max(1, bodyRows.length) * 26
      };
    }
  }
}

/**
 * Exports any of the 6 `ScheduleKind` views into an RFC-4180 CSV string with filename.
 */
export function renderScheduleCsv(
  kind: ScheduleKind,
  data: ScheduleInputData,
  settings: DiagramSettings
): { filename: string; csv: string } {
  switch (kind) {
    case 'bom': {
      const headers = ['Location', 'Make', 'Model', 'Qty'];
      const rows: Array<Array<string | number>> = [];

      if (settings.groupByLocation) {
        const byLoc = new Map<string, Map<string, { make: string; model: string; qty: number }>>();
        for (const item of data.equipment) {
          const loc = item.locationPath || 'Unassigned';
          const make = item.make.trim() || 'Unspecified';
          const model = item.model.trim() || 'Unspecified';
          const key = `${make.toLowerCase()}||${model.toLowerCase()}`;
          let locMap = byLoc.get(loc);
          if (!locMap) {
            locMap = new Map();
            byLoc.set(loc, locMap);
          }
          const existing = locMap.get(key);
          if (existing) existing.qty += 1;
          else locMap.set(key, { make, model, qty: 1 });
        }
        for (const loc of sortLocations(byLoc.keys())) {
          const entries = Array.from(byLoc.get(loc)!.values()).sort((a, b) =>
            compareNatural(`${a.make} ${a.model}`, `${b.make} ${b.model}`)
          );
          for (const entry of entries) {
            rows.push([loc, entry.make, entry.model, entry.qty]);
          }
        }
      } else {
        const counts = new Map<string, { make: string; model: string; qty: number }>();
        for (const item of data.equipment) {
          const make = item.make.trim() || 'Unspecified';
          const model = item.model.trim() || 'Unspecified';
          const key = `${make.toLowerCase()}||${model.toLowerCase()}`;
          const existing = counts.get(key);
          if (existing) existing.qty += 1;
          else counts.set(key, { make, model, qty: 1 });
        }
        const entries = Array.from(counts.values()).sort((a, b) =>
          compareNatural(`${a.make} ${a.model}`, `${b.make} ${b.model}`)
        );
        for (const entry of entries) {
          rows.push(['All', entry.make, entry.model, entry.qty]);
        }
      }

      return {
        filename: 'drawio-av-bom.csv',
        csv: serializeCsv(headers, rows)
      };
    }

    case 'power': {
      const v = settings.nominalVoltage;
      const headers = ['Location', 'Role / ID', 'Make', 'Model', 'Watts', `Est. Amps (${v}V)`];
      const rows: Array<Array<string | number>> = [];

      const items = settings.groupByLocation
        ? [...data.equipment].sort((a, b) =>
            compareNatural(a.locationPath || 'Unassigned', b.locationPath || 'Unassigned')
          )
        : data.equipment;

      for (const item of items) {
        const roleOrId =
          item.role.trim() ||
          (item.kind === 'fixture' && item.fixtureId.trim()
            ? `FID ${item.fixtureId.trim()}`
            : '');
        rows.push([
          item.locationPath || 'Unassigned',
          roleOrId,
          item.make,
          item.model,
          roundLength(item.wattage),
          Number(formatAmps(item.wattage, v))
        ]);
      }

      return {
        filename: 'drawio-av-power.csv',
        csv: serializeCsv(headers, rows)
      };
    }

    case 'ip': {
      const headers = ['Location', 'Role', 'Make', 'Model', 'IP Address'];
      const sorted = data.equipment
        .filter((e) => e.ip.trim() !== '')
        .sort((a, b) => compareIpv4(a.ip, b.ip));

      const rows = sorted.map((item) => [
        item.locationPath || 'Unassigned',
        item.role.trim() ||
          (item.kind === 'fixture' && item.fixtureId.trim()
            ? `FID ${item.fixtureId.trim()}`
            : ''),
        item.make,
        item.model,
        item.ip.trim()
      ]);

      return {
        filename: 'drawio-av-ip.csv',
        csv: serializeCsv(headers, rows)
      };
    }

    case 'cable-pull': {
      const unitLabel = settings.unit;
      const headers = ['Signal Type', 'Length', 'Qty', `Subtotal (${unitLabel})`, 'Unit'];
      const buckets = buildCablePullBuckets(data.cables, data.signalTypes);
      const rows: Array<Array<string | number>> = [];

      for (const bucket of buckets) {
        for (const lenRow of bucket.byLength) {
          rows.push([
            bucket.signalType,
            lenRow.formattedLength,
            lenRow.count,
            lenRow.formattedLength === 'Unset' ? 0 : lenRow.subtotalLength,
            unitLabel
          ]);
        }
      }

      return {
        filename: 'drawio-av-cable-pull.csv',
        csv: serializeCsv(headers, rows)
      };
    }

    case 'cable-run': {
      const headers = [
        'Cable ID',
        'Signal Type',
        'Length',
        'From Equipment',
        'From Port',
        'To Equipment',
        'To Port',
        'Location'
      ];
      const sorted = [...data.cables].sort((a, b) => {
        const idCmp = compareNatural(a.cableId || '', b.cableId || '');
        return idCmp !== 0 ? idCmp : compareNatural(a.signalType, b.signalType);
      });

      const rows = sorted.map((c) => [
        c.cableId,
        c.signalType,
        c.formattedLength || 'Unset',
        c.fromEquipment,
        c.fromPort,
        c.toEquipment,
        c.toPort,
        c.locationPath || 'Unassigned'
      ]);

      return {
        filename: 'drawio-av-cable-run.csv',
        csv: serializeCsv(headers, rows)
      };
    }

    case 'dmx-patch': {
      const headers = [
        'FID',
        'Location',
        'Make',
        'Model',
        'DMX Mode',
        'Footprint',
        'Universe',
        'Channel',
        'Address',
        'Range'
      ];
      const fixtures = sortDmxFixtures(
        data.equipment.filter((e) => e.kind === 'fixture'),
        settings.dmxScheduleSort
      );

      const rows = fixtures.map((f) => [
        f.fixtureId,
        f.locationPath || 'Unassigned',
        f.make,
        f.model,
        f.dmxMode,
        Math.max(1, f.dmxFootprint),
        f.dmxUniverse,
        f.dmxChannel,
        formatDmxAddress(f.dmxUniverse, f.dmxChannel, settings.dmxFormat),
        formatDmxRange(f.dmxUniverse, f.dmxChannel, f.dmxFootprint, settings.dmxFormat)
      ]);

      return {
        filename: 'drawio-av-dmx-patch.csv',
        csv: serializeCsv(headers, rows)
      };
    }
  }
}

/**
 * Discovers all active Schedule kinds currently placed on the active diagram page
 * (including legacy `is-*-table` schedules).
 */
export function findScheduleCellsOnPage(
  graph: GraphAdapter,
  settings: DiagramSettings
): Map<ScheduleKind, GraphCellSnapshot[]> {
  const found = new Map<ScheduleKind, GraphCellSnapshot[]>();
  const cells = graph.getAllPageCells();

  for (const cell of cells) {
    if (!cell.isVertex) continue;
    const kind = detectScheduleKind(cell, settings.cableScheduleMode);
    if (!kind) continue;
    let list = found.get(kind);
    if (!list) {
      list = [];
      found.set(kind, list);
    }
    list.push(cell);
  }

  return found;
}

function findNonOverlappingSchedulePoint(
  graph: GraphAdapter,
  preferredWidth: number
): { x: number; y: number } {
  const base = graph.getViewportInsertPoint();
  const defaultParentId = graph.getDefaultParentId();
  const topCells = graph
    .getAllPageCells()
    .filter((c) => c.isVertex && c.parentId === defaultParentId);

  let x = base.x;
  let y = base.y;
  for (let attempt = 0; attempt < 30; attempt++) {
    const collides = topCells.some(
      (c) => Math.abs(c.geometry.x - x) < 30 && Math.abs(c.geometry.y - y) < 30
    );
    if (!collides) break;
    x += Math.min(60, Math.round(preferredWidth * 0.12));
    y += 40;
  }
  return { x, y };
}

/**
 * Inserts a new single-vertex HTML Schedule or updates an existing Schedule in O(1),
 * transparently replacing legacy `is-*-table` vertices (and their child rows) in place.
 */
export function upsertScheduleVertexOnPage(
  graph: GraphAdapter,
  kind: ScheduleKind,
  data: ScheduleInputData,
  settings: DiagramSettings
): string {
  return graph.batchTransaction(() => {
    const rendered = renderScheduleHtml(kind, data, settings);
    const existingMap = findScheduleCellsOnPage(graph, settings);
    let matchingCells = existingMap.get(kind) ?? [];

    // Also replace legacy `is-cable-table` if user inserts either cable-pull or cable-run
    if (matchingCells.length === 0 && (kind === 'cable-pull' || kind === 'cable-run')) {
      const legacyCableCells = graph
        .getAllPageCells()
        .filter(
          (c) => c.isVertex && c.attributes[LEGACY_ATTRS.cableTable] === 'true'
        );
      if (legacyCableCells.length > 0) {
        matchingCells = legacyCableCells;
      }
    }

    if (matchingCells.length > 0) {
      const primary = matchingCells[0]!;
      const extraDuplicates = matchingCells.slice(1).map((c) => c.id);
      if (extraDuplicates.length > 0) {
        graph.removeCells(extraDuplicates, true);
      }

      // If legacy multi-cell table or legacy marker vertex, replace cleanly at exact coordinates
      if (isLegacyScheduleVertex(primary) || primary.childIds.length > 0) {
        const preservedX = primary.geometry.x;
        const preservedY = primary.geometry.y;
        const preservedParent = primary.parentId ?? graph.getDefaultParentId();
        graph.removeCells([primary.id], true);

        const newId = graph.insertVertex({
          parentId: preservedParent,
          label: rendered.html,
          attributes: {
            [AV_ATTRS.schedule]: kind
          },
          style: SCHEDULE_VERTEX_STYLE,
          x: preservedX,
          y: preservedY,
          width: rendered.estimatedWidth,
          height: rendered.estimatedHeight
        });
        graph.updateCellSize(newId);
        return newId;
      }

      graph.setCellData(primary.id, {
        label: rendered.html,
        attributes: {
          [AV_ATTRS.schedule]: kind,
          [LEGACY_ATTRS.bomTable]: null,
          [LEGACY_ATTRS.powerTable]: null,
          [LEGACY_ATTRS.ipTable]: null,
          [LEGACY_ATTRS.cableTable]: null
        }
      });
      graph.setCellStyleString(primary.id, SCHEDULE_VERTEX_STYLE);
      graph.setCellGeometry(
        primary.id,
        {
          width: rendered.estimatedWidth,
          height: rendered.estimatedHeight
        },
        true
      );
      return primary.id;
    }

    const pt = findNonOverlappingSchedulePoint(graph, rendered.estimatedWidth);
    const insertedId = graph.insertVertex({
      label: rendered.html,
      attributes: {
        [AV_ATTRS.schedule]: kind
      },
      style: SCHEDULE_VERTEX_STYLE,
      x: pt.x,
      y: pt.y,
      width: rendered.estimatedWidth,
      height: rendered.estimatedHeight
    });
    graph.updateCellSize(insertedId);
    return insertedId;
  });
}
