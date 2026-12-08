import type { Mark } from './api.js';
import type { BuildingElement } from './types.js';
import { CONFIDENCE, DIRECTIONS, type Direction, type Finding, MODEL_STATUSES, type ModelStatus, type SecondLook, handoffFor } from './findings.js';
import { assess } from './severity.js';

export interface MarkedElement {
  mark: Mark;
  element: BuildingElement;
}

/** One answer as it comes back from a model, after loose parsing. Nothing in it is trusted. */
export interface RawFinding {
  mark?: unknown;
  status?: unknown;
  confidence?: unknown;
  offset_cm?: unknown;
  direction?: unknown;
  note?: unknown;
  /** What the model saw inside the outline on site. Used as the note when no note is given. */
  site_shows?: unknown;
}

export interface Judgement {
  n: number;
  status: ModelStatus;
  confidence: number;
  offsetCm?: number;
  direction?: Direction;
  note: string;
}

const NOTE_MAX = 240;

function cleanNote(value: unknown): string {
  if (typeof value !== 'string') return '';
  // Drop control and invisible direction characters and collapse whitespace; the text is
  // shown, never interpreted.
  let kept = '';
  for (const ch of value) {
    const c = ch.codePointAt(0) ?? 0;
    const hidden = c < 0x20 || c === 0x7f || (c >= 0x200b && c <= 0x200f) || (c >= 0x2028 && c <= 0x202e);
    kept += hidden ? ' ' : ch;
  }
  const flat = kept.replace(/ +/g, ' ').trim();
  return flat.length > NOTE_MAX ? `${flat.slice(0, NOTE_MAX - 1)}…` : flat;
}

function toNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
  return undefined;
}

/**
 * Turn whatever a model returned into judgements we can use. Anything that does not fit is
 * dropped or downgraded, and each repair is written to `warnings`. Never throws.
 */
export function readJudgements(raw: unknown, allowed: ReadonlySet<number>, warnings: string[]): Map<number, Judgement> {
  const out = new Map<number, Judgement>();
  const list: unknown =
    Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? (raw as { findings?: unknown }).findings : undefined;
  if (!Array.isArray(list)) {
    warnings.push('The model’s answer was not a list of findings.');
    return out;
  }
  for (const item of list) {
    if (!item || typeof item !== 'object') {
      warnings.push('Dropped an answer that was not an object.');
      continue;
    }
    const r = item as RawFinding;
    const n = toNumber(r.mark);
    if (n === undefined || !Number.isInteger(n) || !allowed.has(n)) {
      warnings.push(`Dropped an answer for mark ${String(r.mark).slice(0, 12)}, which was not in the request.`);
      continue;
    }
    if (out.has(n)) {
      warnings.push(`Dropped a second answer for mark ${n}.`);
      continue;
    }
    let status: ModelStatus;
    if (typeof r.status === 'string' && (MODEL_STATUSES as readonly string[]).includes(r.status)) {
      status = r.status as ModelStatus;
    } else {
      warnings.push(`Mark ${n}: unknown status, shown as “Cannot judge”.`);
      status = 'cannot_judge';
    }
    let confidence = toNumber(r.confidence);
    if (confidence === undefined) {
      warnings.push(`Mark ${n}: no confidence given, treated as 0.`);
      confidence = 0;
    }
    confidence = Math.min(1, Math.max(0, confidence));
    if (status !== 'cannot_judge' && confidence < CONFIDENCE.floor) {
      warnings.push(`Mark ${n}: confidence ${confidence.toFixed(2)} is below ${CONFIDENCE.floor}, shown as “Cannot judge”.`);
      status = 'cannot_judge';
    }
    const j: Judgement = { n, status, confidence, note: cleanNote(r.note) || cleanNote(r.site_shows) };
    if (status === 'shifted') {
      const offset = toNumber(r.offset_cm);
      if (offset !== undefined && offset > 0) {
        // Tens of centimetres only. A phone photo cannot support anything finer.
        j.offsetCm = Math.min(300, Math.max(10, Math.round(offset / 10) * 10));
      }
      if (typeof r.direction === 'string' && (DIRECTIONS as readonly string[]).includes(r.direction)) {
        j.direction = r.direction as Direction;
      }
    }
    out.set(n, j);
  }
  return out;
}

export function toFinding(me: MarkedElement, j: Judgement | undefined, secondLook: SecondLook = 'none'): Finding {
  const { mark, element } = me;
  const base = { n: mark.n, elementId: element.id, kind: element.kind, label: element.label };
  if (!j) {
    const blank: Finding = { ...base, status: 'not_assessed', confidence: 0, note: '', box: mark.box, secondLook: 'none', ...assess(element.kind, 'not_assessed') };
    const handoff = handoffFor(blank);
    return handoff ? { ...blank, handoff } : blank;
  }
  const f: Finding = {
    ...base,
    status: j.status,
    confidence: Math.round(j.confidence * 100) / 100,
    note: j.note,
    box: mark.box,
    secondLook,
    ...assess(element.kind, j.status),
  };
  if (j.offsetCm !== undefined) f.offsetCm = j.offsetCm;
  if (j.direction !== undefined) f.direction = j.direction;
  const handoff = handoffFor(f);
  if (handoff) f.handoff = handoff;
  return f;
}

/** A total function from any model output to one finding per mark, in mark order. */
export function repairCheck(raw: unknown, marked: MarkedElement[]): { findings: Finding[]; warnings: string[] } {
  const warnings: string[] = [];
  const allowed = new Set(marked.map((m) => m.mark.n));
  const judgements = readJudgements(raw, allowed, warnings);
  const findings = marked.map((me) => toFinding(me, judgements.get(me.mark.n)));
  const unanswered = findings.filter((f) => f.status === 'not_assessed').length;
  if (unanswered > 0) warnings.push(`${unanswered} marked element${unanswered === 1 ? ' was' : 's were'} not answered and ${unanswered === 1 ? 'is' : 'are'} shown as “not assessed”.`);
  return { findings, warnings };
}
