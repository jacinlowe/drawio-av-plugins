import type { DmxFormat, LengthUnit } from './types';

export const FEET_PER_METER = 3.28084;

const HTML_ESCAPE_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
};

/**
 * Strictly escapes untrusted or user-supplied strings before injecting into HTML labels or Schedule tables.
 */
export function escapeHtml(value: unknown): string {
  const str = value == null ? '' : String(value);
  return str.replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch] ?? ch);
}

const HTML_ENTITY_DECODE_MAP: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  '#39': "'"
};

/**
 * Strips HTML tags and decodes common entities in a single pass into plain text for container/port label inspection.
 */
export function stripHtmlToText(html: string): string {
  if (!html) return '';
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(nbsp|amp|lt|gt|quot|#39);/gi, (full, entity: string) => {
      return HTML_ENTITY_DECODE_MAP[entity.toLowerCase()] ?? full;
    })
    .trim();
}

/**
 * Parses a strict dotted-quad IPv4 address into an unsigned 32-bit integer (0 .. 4294967295).
 * Returns null if malformed or any octet is out of [0, 255].
 */
export function parseIpv4(ip: string): number | null {
  const trimmed = ip.trim();
  if (!trimmed) return null;
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(trimmed);
  if (!match) return null;

  let result = 0;
  for (let i = 1; i <= 4; i++) {
    const part = match[i];
    if (part === undefined) return null;
    if (part.length > 1 && part.startsWith('0')) return null;
    const octet = Number(part);
    if (!Number.isInteger(octet) || octet < 0 || octet > 255) {
      return null;
    }
    result = result * 256 + octet;
  }
  return result >>> 0;
}

export function isValidIpv4(ip: string): boolean {
  return parseIpv4(ip) !== null;
}

/**
 * Compares two IPv4 strings numerically using unsigned 32-bit ordering.
 * Valid IPv4 strings sort before invalid strings.
 */
export function compareIpv4(a: string, b: string): number {
  const numA = parseIpv4(a);
  const numB = parseIpv4(b);
  if (numA !== null && numB !== null) {
    return numA - numB;
  }
  if (numA !== null) return -1;
  if (numB !== null) return 1;
  return a.trim().localeCompare(b.trim());
}

/**
 * Rounds a cable length to at most 2 decimal places while preserving lossless ft <-> m round-trips.
 */
export function roundLength(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface ParsedLength {
  value: number;
  unit: LengthUnit;
}

/**
 * Parses user length input such as '25', '25ft', '25 ft', '10m', '7.5 meters'.
 * Returns null for blank, zero/negative, or unparseable input.
 */
export function parseLengthInput(raw: string, defaultUnit: LengthUnit): ParsedLength | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const match = /^([+-]?\d+(?:\.\d+)?)\s*(ft|feet|foot|'|m|meters?|metres?)?$/i.exec(trimmed);
  if (!match) return null;

  const numStr = match[1];
  if (numStr === undefined) return null;
  const numeric = Number(numStr);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return null;
  }

  const rawUnit = match[2]?.toLowerCase();
  let unit: LengthUnit = defaultUnit;
  if (rawUnit) {
    if (rawUnit === 'm' || rawUnit.startsWith('meter') || rawUnit.startsWith('metre')) {
      unit = 'm';
    } else {
      unit = 'ft';
    }
  }

  return {
    value: roundLength(numeric),
    unit
  };
}

/**
 * Converts a length value between 'ft' and 'm' using 1 m = 3.28084 ft.
 */
export function convertLength(value: number, fromUnit: LengthUnit, toUnit: LengthUnit): number {
  if (!Number.isFinite(value)) return 0;
  if (fromUnit === toUnit) return roundLength(value);
  if (fromUnit === 'm' && toUnit === 'ft') {
    return roundLength(value * FEET_PER_METER);
  }
  return roundLength(value / FEET_PER_METER);
}

/**
 * Formats a numeric length value with its unit suffix (e.g., '25ft' or '10m'), or '' when null.
 */
export function formatLength(value: number | null, unit: LengthUnit): string {
  if (value === null || !Number.isFinite(value) || value <= 0) {
    return '';
  }
  return `${roundLength(value)}${unit}`;
}

/**
 * Formats a single DMX universe/channel address as '1.1' ('dot') or '1/001' ('slash').
 */
export function formatDmxAddress(
  universe: number,
  channel: number,
  format: DmxFormat
): string {
  const u = Math.max(0, Math.trunc(universe));
  const c = Math.max(0, Math.trunc(channel));
  if (u <= 0 || c <= 0) {
    return 'Unpatched';
  }
  if (format === 'slash') {
    return `${u}/${String(c).padStart(3, '0')}`;
  }
  return `${u}.${c}`;
}

/**
 * Formats a DMX address range as '1.1–1.34' ('dot') or '1/001–034' ('slash').
 */
export function formatDmxRange(
  universe: number,
  startChannel: number,
  footprint: number,
  format: DmxFormat
): string {
  const u = Math.max(0, Math.trunc(universe));
  const start = Math.max(0, Math.trunc(startChannel));
  const fp = Math.max(1, Math.trunc(footprint || 1));
  if (u <= 0 || start <= 0) {
    return 'Unpatched';
  }
  const end = start + fp - 1;
  if (fp === 1) {
    return formatDmxAddress(u, start, format);
  }
  if (format === 'slash') {
    return `${u}/${String(start).padStart(3, '0')}–${String(end).padStart(3, '0')}`;
  }
  return `${u}.${start}–${u}.${end}`;
}

/**
 * Natural alphanumeric comparator (e.g. 'L2' < 'L10', 'C-1' < 'C-12').
 */
export function compareNatural(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

function encodeCsvCell(value: string | number | null | undefined): string {
  const raw = value == null ? '' : String(value);
  if (/[",\r\n]/.test(raw) || raw.startsWith(' ') || raw.endsWith(' ')) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

/**
 * Serializes tabular data strictly per RFC-4180 (CRLF line endings, doubled quotes).
 */
export function serializeCsv(
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<string | number | null | undefined>>
): string {
  const lines: string[] = [];
  lines.push(headers.map((h) => encodeCsvCell(h)).join(','));
  for (const row of rows) {
    lines.push(row.map((cell) => encodeCsvCell(cell)).join(','));
  }
  return lines.join('\r\n');
}

/**
 * Parses a semicolon-delimited Draw.io style string into base tokens and key/value map.
 */
export function parseStyle(style: string): {
  baseTokens: string[];
  map: Record<string, string>;
} {
  const baseTokens: string[] = [];
  const map: Record<string, string> = {};
  if (!style) {
    return { baseTokens, map };
  }
  const parts = style.split(';');
  for (const rawPart of parts) {
    const part = rawPart.trim();
    if (!part) continue;
    const eqIndex = part.indexOf('=');
    if (eqIndex === -1) {
      baseTokens.push(part);
    } else {
      const key = part.slice(0, eqIndex).trim();
      const val = part.slice(eqIndex + 1).trim();
      if (key) {
        map[key] = val;
      }
    }
  }
  return { baseTokens, map };
}

/**
 * Builds an evaluated style map where leading base shape tokens (e.g. 'swimlane', 'ellipse')
 * populate `shape` if `shape` was not explicitly specified.
 */
export function toEvaluatedStyleMap(style: string): Record<string, string> {
  const { baseTokens, map } = parseStyle(style);
  const out: Record<string, string> = { ...map };
  const firstToken = baseTokens[0];
  if (firstToken && out['shape'] === undefined) {
    out['shape'] = firstToken;
  }
  return out;
}

/**
 * Serializes base tokens and key/value style map back into a Draw.io style string.
 */
export function serializeStyle(baseTokens: readonly string[], map: Record<string, string>): string {
  const segments: string[] = [...baseTokens];
  for (const [key, val] of Object.entries(map)) {
    segments.push(`${key}=${val}`);
  }
  return segments.length > 0 ? `${segments.join(';')};` : '';
}
