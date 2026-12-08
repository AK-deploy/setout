import type { Box } from '../findings.js';
import { CANNOT_READ_REASONS, type CannotReadReason, type HiddenPart, type PlatePart, type PlateText } from './types.js';

/**
 * Turning a model's reply about a nameplate into a plate part. The model reports the lines of
 * text it can see, each with its box, and says which line holds the model and which holds the
 * serial. Code then decides what to believe: a model or a serial stands only when its text is
 * found, character for character, inside the line it quotes. Nothing is normalised, nothing is
 * completed, and this file never sees the records. A reply that contradicts itself is not used
 * at all. Loose parsing, nothing trusted, never throws.
 */

export const PLATE_LINES_MAX = 12;
const TEXT_MAX = 80;

/** One reply as the model gave it. Nothing here is trusted yet. */
export interface RawPlate {
  plate_found?: unknown;
  plate_box?: unknown;
  lines?: unknown;
  model?: unknown;
  serial?: unknown;
  cannot_read?: unknown;
  hidden?: unknown;
}

interface Line {
  text: string;
  box?: Box;
}

const HIDDEN_PARTS: readonly HiddenPart[] = ['first', 'last', 'some'];

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Text as shown (a line is cut at TEXT_MAX; a value is never cut, so a value longer than its line cannot stand): control and invisible direction characters become a space, white space at
 * both ends goes, and the length is cut. No other character changes: no case, no inner spaces,
 * no O for 0.
 */
function cleanText(value: unknown, max = Infinity): string {
  if (typeof value !== 'string') return '';
  let kept = '';
  for (const ch of value) {
    const c = ch.codePointAt(0) ?? 0;
    const hidden = c < 0x20 || c === 0x7f || (c >= 0x200b && c <= 0x200f) || (c >= 0x2028 && c <= 0x202e);
    kept += hidden ? ' ' : ch;
  }
  return kept.trim().slice(0, max).trim();
}

/** A box in pixels as fractions of the picture, or undefined when it is not four numbers that make a box inside the picture. */
function toBox(value: unknown, size: { width: number; height: number }): Box | undefined {
  if (!Array.isArray(value) || value.length !== 4) return undefined;
  if (!value.every((n) => typeof n === 'number' && Number.isFinite(n))) return undefined;
  const { width, height } = size;
  if (!(width > 0) || !(height > 0) || !Number.isFinite(width) || !Number.isFinite(height)) return undefined;
  const [l, t, r, b] = value as [number, number, number, number];
  if (!(r > l) || !(b > t)) return undefined;
  const left = Math.min(width, Math.max(0, l));
  const top = Math.min(height, Math.max(0, t));
  const right = Math.min(width, Math.max(0, r));
  const bottom = Math.min(height, Math.max(0, b));
  if (!(right > left) || !(bottom > top)) return undefined;
  return [left / width, top / height, right / width, bottom / height];
}

/** The lines the model reported, by the index the model used. A line that is empty or not an object is a hole. */
function toLines(value: unknown[], size: { width: number; height: number }): (Line | undefined)[] {
  return value.slice(0, PLATE_LINES_MAX).map((entry) => {
    if (!isObject(entry)) return undefined;
    const text = cleanText(entry.text, TEXT_MAX);
    if (text === '') return undefined;
    const box = toBox(entry.box, size);
    return box ? { text, box } : { text };
  });
}

type Value = { given: false } | { given: true; stands: false } | { given: true; stands: true; part: PlateText };

/** One of `model` and `serial`: it stands only when its text is inside the line it quotes. */
function toValue(value: unknown, lines: (Line | undefined)[]): Value {
  if (value === null || value === undefined) return { given: false };
  if (!isObject(value)) return { given: true, stands: false };
  const text = cleanText(value.text);
  const index = value.line;
  if (text === '' || typeof index !== 'number' || !Number.isInteger(index) || index < 0) return { given: true, stands: false };
  const line = lines[index];
  if (!line || !line.text.includes(text)) return { given: true, stands: false };
  return { given: true, stands: true, part: line.box ? { text, box: line.box } : { text } };
}

const INCOMPLETE: PlatePart = { status: 'not_assessed', reason: 'incomplete' };
const NO_PLATE: PlatePart = { status: 'cannot_read', reason: 'no_plate_found' };

/**
 * The reply as a plate part: read (the model and serial that stand), cannot read (one closed
 * reason) or not assessed (the reply is not usable). Total: any input gives a part.
 */
export function readPlate(raw: unknown, size: { width: number; height: number }): PlatePart {
  if (!isObject(raw)) return { ...INCOMPLETE };
  const r = raw as RawPlate;
  const reasonRaw = r.cannot_read;
  const reason = (CANNOT_READ_REASONS as readonly unknown[]).includes(reasonRaw) ? (reasonRaw as CannotReadReason) : undefined;
  if (!Array.isArray(r.lines) || (reasonRaw !== 'none' && reason === undefined)) return { ...INCOMPLETE };

  const lines = toLines(r.lines, size);
  if (r.plate_found === false || !lines.some((l) => l !== undefined)) return { ...NO_PLATE };

  const box = toBox(r.plate_box, size);
  const model = toValue(r.model, lines);
  const serial = toValue(r.serial, lines);

  if (reason !== undefined) {
    const out: PlatePart = { status: 'cannot_read', reason, readSoFar: {} };
    if (reason === 'characters_hidden') out.hidden = HIDDEN_PARTS.find((p) => p === r.hidden) ?? 'some';
    if (model.given && model.stands) out.readSoFar!.model = model.part.text;
    if (serial.given && serial.stands) out.readSoFar!.serial = serial.part.text;
    if (box) out.box = box;
    return out;
  }

  if ((model.given && !model.stands) || (serial.given && !serial.stands)) return { ...INCOMPLETE };
  if (!model.given || !model.stands) return { ...NO_PLATE };

  const out: PlatePart = { status: 'read', model: model.part };
  if (serial.given && serial.stands) out.serial = serial.part;
  if (box) out.box = box;
  return out;
}
