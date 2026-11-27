import type { GraphAdapter, GraphCellSnapshot } from '../seam/graph-adapter';
import { AV_ATTRS, LEGACY_ATTRS } from './schema';
import type {
  DiagramSettings,
  EquipmentEntity,
  FixtureShapeKind,
  PortSpec,
  SignalTypeStyle
} from './types';
import {
  escapeHtml,
  formatDmxAddress,
  stripHtmlToText
} from './utils';

export const SHAPE_CONSTANTS = {
  blockWidth: 160,
  rowHeight: 24,
  headerHeight: 42,
  groupHeaderHeight: 24,
  defaultLaneColor: '#f5f5f5',
  bodyBgColor: '#ffffff',
  inputBgColor: '#d5e8d4',
  outputBgColor: '#ffe6cc',
  fixtureSize: 54,

  parentBaseStyle:
    'swimlane;fontStyle=1;childLayout=stackLayout;horizontal=1;startSize=42;horizontalStack=0;resizeParent=1;resizeParentMax=0;resizeLast=0;collapsible=1;marginBottom=0;html=1;fontSize=12;rounded=1;absoluteArcSize=1;arcSize=12;swimlaneLine=1;strokeColor=#334155;fontColor=#0f172a;strokeWidth=2;',
  infoRowStyle:
    'text;strokeColor=#cbd5e1;fillColor=#ffffff;align=left;verticalAlign=middle;spacingLeft=6;spacingRight=6;overflow=hidden;rotatable=0;connectable=0;whiteSpace=wrap;html=1;fontSize=11;fontColor=#334155;',
  inputContainerStyle:
    'swimlane;fontStyle=1;fontSize=11;childLayout=stackLayout;horizontal=1;startSize=24;horizontalStack=0;resizeParent=1;resizeParentMax=0;resizeLast=0;collapsible=1;marginBottom=0;html=1;rounded=0;strokeColor=#82b366;fillColor=#d5e8d4;swimlaneFillColor=#ffffff;fontColor=#14532d;connectable=0;',
  outputContainerStyle:
    'swimlane;fontStyle=1;fontSize=11;childLayout=stackLayout;horizontal=1;startSize=24;horizontalStack=0;resizeParent=1;resizeParentMax=0;resizeLast=0;collapsible=1;marginBottom=0;html=1;rounded=0;strokeColor=#d79b00;fillColor=#ffe6cc;swimlaneFillColor=#ffffff;fontColor=#7c2d12;connectable=0;',
  portInStyle:
    'text;strokeColor=#e2e8f0;fillColor=#ffffff;align=left;verticalAlign=middle;spacingLeft=8;spacingRight=6;overflow=hidden;rotatable=0;points=[[0,0.5],[1,0.5]];portConstraint=eastwest;whiteSpace=wrap;html=1;fontSize=11;fontColor=#0f172a;',
  portOutStyle:
    'text;strokeColor=#e2e8f0;fillColor=#ffffff;align=right;verticalAlign=middle;spacingLeft=6;spacingRight=8;overflow=hidden;rotatable=0;points=[[0,0.5],[1,0.5]];portConstraint=eastwest;whiteSpace=wrap;html=1;fontSize=11;fontColor=#0f172a;'
} as const;

const PRE_CAPTION_LABEL_ATTR = 'av-orig-label';

export function sanitizeStyleColor(color: string | undefined, fallback: string): string {
  if (!color) return fallback;
  const trimmed = color.trim();
  if (/^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(trimmed)) {
    return trimmed;
  }
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) {
    return `#${trimmed}`;
  }
  if (trimmed.toLowerCase() === 'none') {
    return 'none';
  }
  const beforeDelimiter = trimmed.split(/[;\r\n]/)[0]?.trim() ?? '';
  if (/^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(beforeDelimiter)) {
    return beforeDelimiter;
  }
  return fallback;
}

const AV_ACRONYMS: Record<string, string> = {
  sdi: 'SDI',
  hdmi: 'HDMI',
  dp: 'DP',
  dmx: 'DMX',
  xlr: 'XLR',
  nl4: 'NL4',
  usb: 'USB',
  bnc: 'BNC',
  aes: 'AES',
  rf: 'RF',
  ip: 'IP',
  lan: 'LAN',
  poe: 'PoE',
  sfp: 'SFP',
  ltc: 'LTC',
  pgm: 'PGM',
  aux: 'AUX',
  mv: 'MV'
};

function formatPortBaseName(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed !== trimmed.toLowerCase()) {
    return trimmed;
  }
  return trimmed
    .split(/\s+/)
    .map((word) => {
      const acr = AV_ACRONYMS[word.toLowerCase()];
      if (acr) return acr;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

/**
 * Expands shorthand port text such as `'4x SDI, 2x HDMI In, Genlock'` into deterministic `PortSpec[]`.
 */
export function parsePortShorthandText(
  portText: string,
  direction: 'in' | 'out'
): PortSpec[] {
  if (!portText || !portText.trim()) return [];
  const tokens = portText
    .split(/[,\r\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const specs: PortSpec[] = [];
  const countRegex = /^(\d+)\s*[xX]\s*(.+)$/;
  let seq = 1;

  for (const token of tokens) {
    const match = countRegex.exec(token);
    if (match) {
      const rawCount = Number(match[1]);
      const count = Math.min(128, Math.max(1, Math.trunc(rawCount)));
      const base = formatPortBaseName(match[2]!);
      for (let i = 1; i <= count; i++) {
        specs.push({
          id: `${direction}-${seq}`,
          name: `${base} ${i}`,
          direction
        });
        seq += 1;
      }
    } else {
      specs.push({
        id: `${direction}-${seq}`,
        name: formatPortBaseName(token),
        direction
      });
      seq += 1;
    }
  }

  return specs;
}

export function buildBlockHeaderHtml(role: string, make: string, model: string): string {
  const cleanRole = role.trim();
  const makeModel = [make.trim(), model.trim()].filter(Boolean).join(' ');

  if (cleanRole && makeModel) {
    return `<b>${escapeHtml(cleanRole)}</b><br><span style="font-weight:normal;font-size:10px;color:#475569;">${escapeHtml(makeModel)}</span>`;
  }
  if (cleanRole) {
    return `<b>${escapeHtml(cleanRole)}</b>`;
  }
  if (makeModel) {
    return `<b>${escapeHtml(makeModel)}</b>`;
  }
  return '<b>Equipment</b>';
}

export function buildBlockInfoHtml(
  model: string,
  wattage: number,
  weight: number,
  unit: DiagramSettings['unit']
): string {
  const weightUnit = unit === 'm' ? 'kg' : 'lb';
  const modelText = escapeHtml(model.trim() || '—');
  const wattsText = `${Math.max(0, Math.round(wattage * 100) / 100)}W`;
  const weightText = `${Math.max(0, Math.round(weight * 100) / 100)}${weightUnit}`;
  return `${modelText} &bull; ${escapeHtml(wattsText)} &bull; ${escapeHtml(weightText)}`;
}

export function buildBlockIpHtml(ip: string): string {
  const trimmed = ip.trim();
  return `IP: <span style="font-family:monospace;">${trimmed ? escapeHtml(trimmed) : '—'}</span>`;
}

export function getFixtureShapeStyle(
  shapeKind: FixtureShapeKind,
  fillColor: string,
  strokeColor = '#334155'
): string {
  let prefix = 'ellipse;';
  switch (shapeKind) {
    case 'trapezoid':
      prefix = 'shape=trapezoid;perimeter=trapezoidPerimeter;direction=south;';
      break;
    case 'hexagon':
      prefix = 'shape=hexagon;perimeter=hexagonPerimeter2;';
      break;
    case 'rhombus':
      prefix = 'rhombus;';
      break;
    case 'triangle':
      prefix = 'triangle;direction=south;';
      break;
    case 'rectangle':
      prefix = 'rounded=1;arcSize=12;';
      break;
    case 'ellipse':
    default:
      prefix = 'ellipse;';
      break;
  }

  const safeFill = sanitizeStyleColor(fillColor, '#dae8fc');
  const safeStroke = sanitizeStyleColor(strokeColor, '#334155');
  return `${prefix}whiteSpace=wrap;html=1;fillColor=${safeFill};strokeColor=${safeStroke};strokeWidth=2;placeholders=1;verticalLabelPosition=bottom;verticalAlign=top;align=center;fontFamily=Helvetica;fontSize=11;spacingTop=4;`;
}

export function buildSymbolFixtureLabelHtml(
  model: string,
  role: string,
  dmxUniverse: number,
  dmxChannel: number,
  dmxMode: string,
  dmxFootprint: number,
  dmxFormat: DiagramSettings['dmxFormat']
): string {
  const title = escapeHtml(model.trim() || role.trim() || 'Fixture');
  const formattedAddr = escapeHtml(formatDmxAddress(dmxUniverse, dmxChannel, dmxFormat));
  const fp = Math.max(1, Math.trunc(dmxFootprint || 1));
  const modeDisplay = dmxMode.trim()
    ? `${escapeHtml(dmxMode.trim())} (${fp}ch)`
    : `${fp}ch`;

  return `<b>${title}</b><br><span style="font-size:10px;">FID: %fixture-id%<br>DMX: ${formattedAddr}<br>${modeDisplay}</span>`;
}

export function buildCustomCaptionHtml(
  entity: Pick<
    EquipmentEntity,
    | 'kind'
    | 'role'
    | 'make'
    | 'model'
    | 'ip'
    | 'dmxUniverse'
    | 'dmxChannel'
    | 'dmxMode'
    | 'dmxFootprint'
  >,
  dmxFormat: DiagramSettings['dmxFormat']
): string {
  if (entity.kind === 'fixture') {
    const addr = escapeHtml(
      formatDmxAddress(entity.dmxUniverse, entity.dmxChannel, dmxFormat)
    );
    const fp = Math.max(1, Math.trunc(entity.dmxFootprint || 1));
    return `<b>%eq-model%</b><br><span style="font-size:10px;">FID: %fixture-id% &bull; ${addr} (${fp}ch)</span>`;
  }

  const lines: string[] = ['<b>%eq-role%</b>'];
  if (entity.make.trim() || entity.model.trim()) {
    lines.push('<span style="font-size:10px;">%eq-make% %eq-model%</span>');
  }
  if (entity.ip.trim()) {
    lines.push('<span style="font-size:10px;font-family:monospace;">%eq-ip%</span>');
  }
  return lines.join('<br>');
}

/**
 * Creates a brand-new generated `origin='block'` Equipment vertex with Info, IP, and Input/Output Port stacks.
 */
export function insertGeneratedEquipmentBlock(
  graph: GraphAdapter,
  spec: {
    x: number;
    y: number;
    role: string;
    make: string;
    model: string;
    wattage: number;
    weight: number;
    ip: string;
    laneColor: string;
    portsIn: PortSpec[];
    portsOut: PortSpec[];
  },
  settings: DiagramSettings
): string {
  return graph.batchTransaction(() => {
    const width = SHAPE_CONSTANTS.blockWidth;
    const laneColor = sanitizeStyleColor(spec.laneColor, SHAPE_CONSTANTS.defaultLaneColor);
    const headerHtml = buildBlockHeaderHtml(spec.role, spec.make, spec.model);

    const parentStyle = `${SHAPE_CONSTANTS.parentBaseStyle}fillColor=${laneColor};swimlaneFillColor=${SHAPE_CONSTANTS.bodyBgColor};`;
    const mainId = graph.insertVertex({
      label: headerHtml,
      attributes: {
        [AV_ATTRS.kind]: 'equipment',
        [AV_ATTRS.origin]: 'block',
        [AV_ATTRS.tags]: 'equipment',
        [AV_ATTRS.role]: spec.role,
        [AV_ATTRS.make]: spec.make,
        [AV_ATTRS.model]: spec.model,
        [AV_ATTRS.wattage]: String(spec.wattage),
        [AV_ATTRS.weight]: String(spec.weight),
        [AV_ATTRS.ip]: spec.ip,
        [AV_ATTRS.laneColor]: laneColor,
        [AV_ATTRS.caption]: '0',
        [AV_ATTRS.portsIn]: JSON.stringify(spec.portsIn),
        [AV_ATTRS.portsOut]: JSON.stringify(spec.portsOut)
      },
      style: parentStyle,
      x: spec.x,
      y: spec.y,
      width,
      height: 120
    });

    graph.insertVertex({
      parentId: mainId,
      label: buildBlockInfoHtml(spec.model, spec.wattage, spec.weight, settings.unit),
      attributes: { [AV_ATTRS.part]: 'info' },
      style: SHAPE_CONSTANTS.infoRowStyle,
      x: 0,
      y: 0,
      width,
      height: SHAPE_CONSTANTS.rowHeight
    });

    graph.insertVertex({
      parentId: mainId,
      label: buildBlockIpHtml(spec.ip),
      attributes: { [AV_ATTRS.part]: 'ip' },
      style: SHAPE_CONSTANTS.infoRowStyle,
      x: 0,
      y: 0,
      width,
      height: SHAPE_CONSTANTS.rowHeight
    });

    syncBlockPortsNonDestructive(graph, mainId, spec.portsIn, spec.portsOut, width);
    graph.updateCellSize(mainId);
    graph.setCellGeometry(mainId, { width });

    return mainId;
  });
}

/**
 * Creates a brand-new generated `origin='symbol'` 2D Fixture vertex with placeholders='1' and escaped caption.
 */
export function insertGeneratedFixtureSymbol(
  graph: GraphAdapter,
  spec: {
    x: number;
    y: number;
    shapeKind: FixtureShapeKind;
    role: string;
    make: string;
    model: string;
    wattage: number;
    weight: number;
    ip: string;
    fillColor: string;
    strokeColor?: string;
    portsIn: PortSpec[];
    portsOut: PortSpec[];
    fixtureId: string;
    dmxMode: string;
    dmxFootprint: number;
    dmxUniverse: number;
    dmxChannel: number;
  },
  settings: DiagramSettings
): string {
  return graph.batchTransaction(() => {
    const labelHtml = buildSymbolFixtureLabelHtml(
      spec.model,
      spec.role,
      spec.dmxUniverse,
      spec.dmxChannel,
      spec.dmxMode,
      spec.dmxFootprint,
      settings.dmxFormat
    );
    const safeFill = sanitizeStyleColor(spec.fillColor, '#dae8fc');
    const style = getFixtureShapeStyle(
      spec.shapeKind,
      safeFill,
      spec.strokeColor ?? '#334155'
    );

    return graph.insertVertex({
      label: labelHtml,
      attributes: {
        [AV_ATTRS.kind]: 'fixture',
        [AV_ATTRS.origin]: 'symbol',
        [AV_ATTRS.tags]: 'equipment lighting',
        [AV_ATTRS.placeholders]: '1',
        [AV_ATTRS.role]: spec.role,
        [AV_ATTRS.make]: spec.make,
        [AV_ATTRS.model]: spec.model,
        [AV_ATTRS.wattage]: String(spec.wattage),
        [AV_ATTRS.weight]: String(spec.weight),
        [AV_ATTRS.ip]: spec.ip,
        [AV_ATTRS.laneColor]: safeFill,
        [AV_ATTRS.caption]: '1',
        [AV_ATTRS.portsIn]: JSON.stringify(spec.portsIn),
        [AV_ATTRS.portsOut]: JSON.stringify(spec.portsOut),
        [AV_ATTRS.fixtureId]: spec.fixtureId,
        [AV_ATTRS.dmxMode]: spec.dmxMode,
        [AV_ATTRS.dmxFootprint]: String(spec.dmxFootprint),
        [AV_ATTRS.dmxUniverse]: String(spec.dmxUniverse),
        [AV_ATTRS.dmxChannel]: String(spec.dmxChannel)
      },
      style,
      x: spec.x,
      y: spec.y,
      width: SHAPE_CONSTANTS.fixtureSize,
      height: SHAPE_CONSTANTS.fixtureSize
    });
  });
}

/**
 * Strips `equipment` / `lighting` tags and AV entity attributes from inner decorative child shapes
 * when provisioning a group or custom composite shape.
 */
export function stripDecorativeChildrenMetadata(
  graph: GraphAdapter,
  parentCellId: string
): void {
  const parent = graph.getCell(parentCellId);
  if (!parent) return;

  for (const childId of parent.childIds) {
    const child = graph.getCell(childId);
    if (!child) continue;

    if (child.isVertex && !child.attributes[AV_ATTRS.part]) {
      const existingTags = child.attributes[AV_ATTRS.tags] ?? '';
      const cleanedTags = existingTags
        .split(/[\s,;]+/)
        .filter(
          (t) =>
            t.trim() !== '' &&
            t.toLowerCase() !== 'equipment' &&
            t.toLowerCase() !== 'lighting'
        )
        .join(' ');

      const hasAnyEntityMeta =
        child.attributes[AV_ATTRS.kind] !== undefined ||
        existingTags.toLowerCase().includes('equipment') ||
        existingTags.toLowerCase().includes('lighting') ||
        child.attributes[AV_ATTRS.make] !== undefined ||
        child.attributes[AV_ATTRS.model] !== undefined;

      if (hasAnyEntityMeta) {
        graph.setCellData(child.id, {
          attributes: {
            [AV_ATTRS.tags]: cleanedTags || null,
            [AV_ATTRS.kind]: null,
            [AV_ATTRS.origin]: null,
            [AV_ATTRS.role]: null,
            [AV_ATTRS.make]: null,
            [AV_ATTRS.model]: null,
            [AV_ATTRS.wattage]: null,
            [AV_ATTRS.weight]: null,
            [AV_ATTRS.ip]: null,
            [AV_ATTRS.fixtureId]: null,
            [AV_ATTRS.dmxMode]: null,
            [AV_ATTRS.dmxFootprint]: null,
            [AV_ATTRS.dmxUniverse]: null,
            [AV_ATTRS.dmxChannel]: null
          }
        });
      }
    }

    if (child.childIds.length > 0) {
      stripDecorativeChildrenMetadata(graph, child.id);
    }
  }
}

/**
 * Synchronizes an existing Equipment or Fixture cell's attributes, visual styles, rows, or captions
 * according to its `ShapeOrigin` (`'block'`, `'symbol'`, or `'custom'`).
 */
export function syncEntityShape(
  graph: GraphAdapter,
  entity: EquipmentEntity,
  settings: DiagramSettings
): void {
  graph.batchTransaction(() => {
    const cell = graph.getCell(entity.cellId);
    if (!cell || !cell.isVertex) return;

    const safeLaneColor = sanitizeStyleColor(
      entity.laneColor,
      entity.kind === 'fixture' ? '#dae8fc' : SHAPE_CONSTANTS.defaultLaneColor
    );
    const tags = entity.kind === 'fixture' ? 'equipment lighting' : 'equipment';
    const baseAttrs: Record<string, string | null> = {
      [AV_ATTRS.kind]: entity.kind,
      [AV_ATTRS.origin]: entity.origin,
      [AV_ATTRS.tags]: tags,
      [AV_ATTRS.role]: entity.role,
      [AV_ATTRS.make]: entity.make,
      [AV_ATTRS.model]: entity.model,
      [AV_ATTRS.wattage]: String(entity.wattage),
      [AV_ATTRS.weight]: String(entity.weight),
      [AV_ATTRS.ip]: entity.ip,
      [AV_ATTRS.laneColor]: safeLaneColor,
      [AV_ATTRS.caption]: entity.showCaption ? '1' : '0',
      [AV_ATTRS.portsIn]: JSON.stringify(entity.portsIn),
      [AV_ATTRS.portsOut]: JSON.stringify(entity.portsOut),
      [LEGACY_ATTRS.amperage]: null
    };

    if (entity.kind === 'fixture') {
      const safeFootprint =
        Number.isFinite(entity.dmxFootprint) && entity.dmxFootprint >= 1
          ? Math.trunc(entity.dmxFootprint)
          : 1;
      baseAttrs[AV_ATTRS.fixtureId] = entity.fixtureId;
      baseAttrs[AV_ATTRS.dmxMode] = entity.dmxMode;
      baseAttrs[AV_ATTRS.dmxFootprint] = String(safeFootprint);
      baseAttrs[AV_ATTRS.dmxUniverse] = String(entity.dmxUniverse);
      baseAttrs[AV_ATTRS.dmxChannel] = String(entity.dmxChannel);
    }

    if (entity.origin === 'block') {
      const width = Math.max(120, cell.geometry.width || SHAPE_CONSTANTS.blockWidth);
      const headerHtml = buildBlockHeaderHtml(entity.role, entity.make, entity.model);
      graph.setCellData(entity.cellId, {
        label: headerHtml,
        attributes: baseAttrs
      });
      graph.setCellStyleValues(entity.cellId, {
        fillColor: safeLaneColor,
        swimlaneFillColor: SHAPE_CONSTANTS.bodyBgColor,
        html: 1
      });

      syncBlockInfoAndIpRows(graph, cell, entity, settings, width);
      syncBlockPortsNonDestructive(
        graph,
        entity.cellId,
        entity.portsIn,
        entity.portsOut,
        width
      );
      graph.updateCellSize(entity.cellId);
      graph.setCellGeometry(entity.cellId, { width });
      return;
    }

    if (entity.origin === 'symbol') {
      const symbolLabel = buildSymbolFixtureLabelHtml(
        entity.model,
        entity.role,
        entity.dmxUniverse,
        entity.dmxChannel,
        entity.dmxMode,
        entity.dmxFootprint,
        settings.dmxFormat
      );
      baseAttrs[AV_ATTRS.placeholders] = '1';
      graph.setCellData(entity.cellId, {
        label: symbolLabel,
        attributes: baseAttrs
      });
      graph.setCellStyleValues(entity.cellId, {
        fillColor: safeLaneColor,
        placeholders: 1,
        html: 1
      });
      return;
    }

    // origin === 'custom': leave user geometry & inner decorative children untouched!
    const currentRawLabel = cell.attributes[AV_ATTRS.label] ?? cell.valueText ?? '';
    const savedOrigLabel = cell.attributes[PRE_CAPTION_LABEL_ATTR];

    if (entity.showCaption) {
      if (savedOrigLabel === undefined) {
        baseAttrs[PRE_CAPTION_LABEL_ATTR] = currentRawLabel;
      }
      baseAttrs[AV_ATTRS.placeholders] = '1';
      const captionHtml = buildCustomCaptionHtml(entity, settings.dmxFormat);
      graph.setCellData(entity.cellId, {
        label: captionHtml,
        attributes: baseAttrs
      });
      graph.setCellStyleValues(entity.cellId, {
        placeholders: 1,
        html: 1,
        verticalLabelPosition: 'bottom',
        verticalAlign: 'top',
        align: 'center'
      });
    } else {
      if (savedOrigLabel !== undefined) {
        baseAttrs[PRE_CAPTION_LABEL_ATTR] = null;
        baseAttrs[AV_ATTRS.placeholders] = null;
        graph.setCellData(entity.cellId, {
          label: savedOrigLabel,
          attributes: baseAttrs
        });
      } else {
        graph.setCellData(entity.cellId, {
          attributes: baseAttrs
        });
      }
    }
  });
}

function syncBlockInfoAndIpRows(
  graph: GraphAdapter,
  mainCell: GraphCellSnapshot,
  entity: EquipmentEntity,
  settings: DiagramSettings,
  width: number
): void {
  let infoCellId: string | null = null;
  let ipCellId: string | null = null;

  for (const childId of mainCell.childIds) {
    const child = graph.getCell(childId);
    if (!child || !child.isVertex) continue;
    const part = child.attributes[AV_ATTRS.part];
    const plain = stripHtmlToText(child.attributes[AV_ATTRS.label] ?? child.valueText);

    if (part === 'info' || (!part && plain.startsWith('Info:'))) {
      infoCellId = child.id;
    } else if (part === 'ip' || (!part && plain.startsWith('IP:'))) {
      ipCellId = child.id;
    }
  }

  const infoHtml = buildBlockInfoHtml(
    entity.model,
    entity.wattage,
    entity.weight,
    settings.unit
  );
  if (infoCellId) {
    graph.setCellData(infoCellId, {
      label: infoHtml,
      attributes: { [AV_ATTRS.part]: 'info' }
    });
  } else {
    infoCellId = graph.insertVertex({
      parentId: mainCell.id,
      label: infoHtml,
      attributes: { [AV_ATTRS.part]: 'info' },
      style: SHAPE_CONSTANTS.infoRowStyle,
      x: 0,
      y: 0,
      width,
      height: SHAPE_CONSTANTS.rowHeight
    });
  }

  const ipHtml = buildBlockIpHtml(entity.ip);
  if (ipCellId) {
    graph.setCellData(ipCellId, {
      label: ipHtml,
      attributes: { [AV_ATTRS.part]: 'ip' }
    });
  } else {
    ipCellId = graph.insertVertex({
      parentId: mainCell.id,
      label: ipHtml,
      attributes: { [AV_ATTRS.part]: 'ip' },
      style: SHAPE_CONSTANTS.infoRowStyle,
      x: 0,
      y: 0,
      width,
      height: SHAPE_CONSTANTS.rowHeight
    });
  }

  graph.reorderChild(mainCell.id, infoCellId, 0);
  graph.reorderChild(mainCell.id, ipCellId, 1);
}

/**
 * Non-destructively diffs `portsIn` and `portsOut` child cells by `av-port-id`:
 * - Existing ports keep their exact cell ID so attached Cable edges stay connected!
 * - Changed port labels update in place; reordered ports move via `reorderChild`;
 * - Only deleted ports are removed (`includeEdges = false`).
 */
export function syncBlockPortsNonDestructive(
  graph: GraphAdapter,
  mainCellId: string,
  portsIn: readonly PortSpec[],
  portsOut: readonly PortSpec[],
  width?: number
): void {
  graph.batchTransaction(() => {
    const mainCell = graph.getCell(mainCellId);
    if (!mainCell) return;
    const blockWidth = width ?? Math.max(120, mainCell.geometry.width || SHAPE_CONSTANTS.blockWidth);

    let inGroupId: string | null = null;
    let outGroupId: string | null = null;

    for (const childId of mainCell.childIds) {
      const child = graph.getCell(childId);
      if (!child || !child.isVertex) continue;
      const part = child.attributes[AV_ATTRS.part];
      const plain = stripHtmlToText(
        child.attributes[AV_ATTRS.label] ?? child.valueText
      ).toLowerCase();

      if (part === 'in-group' || (!part && plain === 'input')) {
        inGroupId = child.id;
      } else if (part === 'out-group' || (!part && plain === 'output')) {
        outGroupId = child.id;
      }
    }

    inGroupId = reconcilePortGroup(
      graph,
      mainCellId,
      inGroupId,
      'in',
      portsIn,
      blockWidth
    );

    outGroupId = reconcilePortGroup(
      graph,
      mainCellId,
      outGroupId,
      'out',
      portsOut,
      blockWidth
    );

    // Maintain deterministic stack ordering: [info, ip, in-group?, out-group?]
    let nextSlot = 2;
    const refreshedMain = graph.getCell(mainCellId);
    const baseRowCount = refreshedMain
      ? refreshedMain.childIds.filter((id) => {
          const c = graph.getCell(id);
          const p = c?.attributes[AV_ATTRS.part];
          return p === 'info' || p === 'ip';
        }).length
      : 2;
    nextSlot = baseRowCount;

    if (inGroupId) {
      graph.reorderChild(mainCellId, inGroupId, nextSlot);
      nextSlot += 1;
    }
    if (outGroupId) {
      graph.reorderChild(mainCellId, outGroupId, nextSlot);
    }

    graph.setCellData(mainCellId, {
      attributes: {
        [AV_ATTRS.portsIn]: JSON.stringify(portsIn),
        [AV_ATTRS.portsOut]: JSON.stringify(portsOut)
      }
    });

    graph.updateCellSize(mainCellId);
    graph.setCellGeometry(mainCellId, { width: blockWidth });
  });
}

function reconcilePortGroup(
  graph: GraphAdapter,
  mainCellId: string,
  existingGroupId: string | null,
  direction: 'in' | 'out',
  desiredPorts: readonly PortSpec[],
  width: number
): string | null {
  if (desiredPorts.length === 0) {
    if (existingGroupId) {
      graph.removeCells([existingGroupId], false);
    }
    return null;
  }

  const groupPart = direction === 'in' ? 'in-group' : 'out-group';
  const portPart = direction === 'in' ? 'port-in' : 'port-out';
  const groupTitle = direction === 'in' ? 'Inputs' : 'Outputs';
  const groupStyle =
    direction === 'in'
      ? SHAPE_CONSTANTS.inputContainerStyle
      : SHAPE_CONSTANTS.outputContainerStyle;
  const portStyle =
    direction === 'in' ? SHAPE_CONSTANTS.portInStyle : SHAPE_CONSTANTS.portOutStyle;

  let groupId = existingGroupId;
  if (!groupId) {
    groupId = graph.insertVertex({
      parentId: mainCellId,
      label: groupTitle,
      attributes: { [AV_ATTRS.part]: groupPart },
      style: groupStyle,
      x: 0,
      y: 0,
      width,
      height: SHAPE_CONSTANTS.groupHeaderHeight + desiredPorts.length * SHAPE_CONSTANTS.rowHeight
    });
  } else {
    graph.setCellData(groupId, {
      label: groupTitle,
      attributes: { [AV_ATTRS.part]: groupPart }
    });
  }

  const groupCell = graph.getCell(groupId);
  const existingByPortId = new Map<string, GraphCellSnapshot>();
  if (groupCell) {
    for (const childId of groupCell.childIds) {
      const child = graph.getCell(childId);
      if (!child || !child.isVertex) continue;
      const pid = child.attributes[AV_ATTRS.portId]?.trim() || child.id;
      existingByPortId.set(pid, child);
    }
  }

  const desiredPortIdSet = new Set<string>();
  const normalizedDesired: PortSpec[] = desiredPorts.map((p, idx) => {
    let pid = p.id.trim() || `${direction}-${idx + 1}`;
    while (desiredPortIdSet.has(pid)) {
      pid = `${pid}-${idx + 1}`;
    }
    desiredPortIdSet.add(pid);
    return {
      id: pid,
      name: p.name.trim() || `${direction.toUpperCase()} ${idx + 1}`,
      direction
    };
  });

  const toRemoveCellIds: string[] = [];
  for (const [pid, cell] of existingByPortId.entries()) {
    if (!desiredPortIdSet.has(pid)) {
      toRemoveCellIds.push(cell.id);
    }
  }
  if (toRemoveCellIds.length > 0) {
    // includeEdges = false detaches edges cleanly rather than deleting user Cables
    graph.removeCells(toRemoveCellIds, false);
  }

  for (let i = 0; i < normalizedDesired.length; i++) {
    const spec = normalizedDesired[i]!;
    const escapedName = escapeHtml(spec.name);
    const existingCell = existingByPortId.get(spec.id);

    if (existingCell) {
      graph.setCellData(existingCell.id, {
        label: escapedName,
        attributes: {
          [AV_ATTRS.part]: portPart,
          [AV_ATTRS.portId]: spec.id,
          [AV_ATTRS.portDir]: direction
        }
      });
      graph.reorderChild(groupId, existingCell.id, i);
    } else {
      const insertedPortId = graph.insertVertex({
        parentId: groupId,
        label: escapedName,
        attributes: {
          [AV_ATTRS.part]: portPart,
          [AV_ATTRS.portId]: spec.id,
          [AV_ATTRS.portDir]: direction
        },
        style: portStyle,
        x: 0,
        y: 0,
        width,
        height: SHAPE_CONSTANTS.rowHeight
      });
      graph.reorderChild(groupId, insertedPortId, i);
    }
  }

  graph.updateCellSize(groupId);
  return groupId;
}

/**
 * Applies visual SignalTypeStyle and escaped multi-part label to a Cable edge.
 */
export function syncCableEdgeVisuals(
  graph: GraphAdapter,
  cellId: string,
  spec: {
    cableId: string;
    signalType: string;
    formattedLength: string;
    lengthValue: number | null;
    unit: DiagramSettings['unit'];
  },
  signalStyle: SignalTypeStyle | undefined
): void {
  graph.batchTransaction(() => {
    const cell = graph.getCell(cellId);
    if (!cell || !cell.isEdge) return;

    const existingTags = cell.attributes[AV_ATTRS.tags] ?? '';
    const hasCableTag = existingTags
      .toLowerCase()
      .split(/[\s,;]+/)
      .includes('cable');
    const nextTags = hasCableTag
      ? existingTags
      : existingTags.trim()
        ? `${existingTags.trim()} cable`
        : 'cable';

    const labelSegments: string[] = [];
    if (spec.cableId.trim()) {
      labelSegments.push(`<b>${escapeHtml(spec.cableId.trim())}</b>`);
    }
    if (spec.signalType.trim() && spec.signalType !== 'OTHER') {
      labelSegments.push(escapeHtml(spec.signalType.trim()));
    }
    const headerLine = labelSegments.join(' ');
    const lenLine = spec.formattedLength ? `(${escapeHtml(spec.formattedLength)})` : '';
    const finalLabel =
      headerLine && lenLine
        ? `${headerLine}<br>${lenLine}`
        : headerLine || lenLine;

    graph.setCellData(cellId, {
      label: finalLabel,
      attributes: {
        [AV_ATTRS.kind]: 'cable',
        [AV_ATTRS.tags]: nextTags,
        [AV_ATTRS.cableId]: spec.cableId.trim(),
        [AV_ATTRS.signalType]: spec.signalType.trim(),
        [AV_ATTRS.cableLength]: spec.formattedLength,
        [AV_ATTRS.cableLengthValue]:
          spec.lengthValue !== null ? String(spec.lengthValue) : null,
        [AV_ATTRS.cableLengthUnit]:
          spec.lengthValue !== null ? spec.unit : null,
        [LEGACY_ATTRS.lineType]: null
      }
    });

    const styleUpdates: Record<string, string | number | null> = {
      html: 1,
      align: 'center',
      verticalAlign: 'middle',
      labelPosition: 'center',
      verticalLabelPosition: 'middle',
      labelBackgroundColor: 'none',
      defaultLabelBackgroundColor: null,
      edgeStyle: 'orthogonalEdgeStyle',
      curved: null,
      noEdgeStyle: null,
      libavoidRouting: 1,
      rounded: 1,
      jumpStyle: 'gap',
      fontSize: 11,
      fontStyle: 1
    };

    if (signalStyle) {
      styleUpdates['strokeWidth'] = 3;
      styleUpdates['strokeColor'] = signalStyle.color;
      styleUpdates['startArrow'] = signalStyle.startArrow;
      styleUpdates['endArrow'] = signalStyle.endArrow;
      styleUpdates['startFill'] = signalStyle.startFill;
      styleUpdates['endFill'] = signalStyle.endFill;
      styleUpdates['dashed'] = signalStyle.dashed ? 1 : null;
    }

    graph.setCellStyleValues(cellId, styleUpdates);

    // Ensure any child edge-label cells on this line also use a transparent background
    for (const childId of cell.childIds) {
      graph.setCellStyleValues(childId, {
        labelBackgroundColor: 'none',
        defaultLabelBackgroundColor: null
      });
    }
  });
}
