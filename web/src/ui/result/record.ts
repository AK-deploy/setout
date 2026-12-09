import type { CheckRun } from '../../../../shared/api';
import type { Project } from '../../../../shared/types';
import type { Lang } from '../../../../shared/words';
import { rupees, seconds } from '../kit';
import { noneWords, placementWords, recordRowLabels, regionFractions, tokensWords, type Say } from './text';

/**
 * The record of one finding as text, and the rows beside it. The JSON itself is made by the server (it is the object a
 * tool returns); nothing here builds it. These functions only set it in type and read the parts the rows need.
 */

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isContainer = (value: unknown): boolean => typeof value === 'object' && value !== null;

/** JSON with one space of indent, an array with nothing nested on one line, and a short object of no strings on one line. */
export function recordJson(value: unknown): string {
  return lay(value, 0);
}

function lay(value: unknown, depth: number): string {
  if (!isContainer(value)) return JSON.stringify(value) ?? 'null';
  const pad = ' '.repeat(depth + 1);
  const end = ' '.repeat(depth);
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    if (!value.some(isContainer)) return `[${value.map((v) => lay(v, 0)).join(', ')}]`;
    return `[\n${value.map((v) => pad + lay(v, depth + 1)).join(',\n')}\n${end}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined);
  if (entries.length === 0) return '{}';
  if (!entries.some(([, v]) => isContainer(v))) {
    const flat = `{ ${entries.map(([k, v]) => `${JSON.stringify(k)}: ${lay(v, 0)}`).join(', ')} }`;
    if (flat.length < 110 && !entries.some(([, v]) => typeof v === 'string')) return flat;
  }
  return `{\n${entries.map(([k, v]) => `${pad}${JSON.stringify(k)}: ${lay(v, depth + 1)}`).join(',\n')}\n${end}}`;
}

export interface RecordSources {
  photo?: { region: number[] | null; sha256: string };
  schedule?: { projectId: string; elementId: string; grid: string; fields: string[] };
}

const isStrings = (value: unknown): value is string[] => Array.isArray(value) && value.every((v) => typeof v === 'string');
const isNumbers = (value: unknown): value is number[] => Array.isArray(value) && value.every((v) => typeof v === 'number');

/** The photo and the schedule sources of a record. A source that is absent or misshapen gives nothing. */
export function sourcesOf(record: unknown): RecordSources {
  const out: RecordSources = {};
  if (!isRecord(record) || !Array.isArray(record['sources'])) return out;
  const list: unknown[] = record['sources'];
  const photo = list.find((s) => isRecord(s) && s['type'] === 'site_photo');
  if (isRecord(photo) && typeof photo['sha256'] === 'string' && (photo['region'] === null || isNumbers(photo['region']))) {
    out.photo = { region: photo['region'] as number[] | null, sha256: photo['sha256'] };
  }
  const schedule = list.find((s) => isRecord(s) && s['type'] === 'drawing_schedule');
  if (
    isRecord(schedule) &&
    typeof schedule['project_id'] === 'string' &&
    typeof schedule['element_id'] === 'string' &&
    typeof schedule['grid'] === 'string' &&
    isStrings(schedule['fields'])
  ) {
    out.schedule = { projectId: schedule['project_id'], elementId: schedule['element_id'], grid: schedule['grid'], fields: schedule['fields'] };
  }
  return out;
}

export interface RecordRow {
  label: string;
  value: string | string[];
  lang?: 'en';
}

/** The definition list of the record, in order. A row whose source is not known is left out, never guessed. */
export function recordRows(input: { record: unknown; run: CheckRun; project?: Project; t: Say; lang: Lang }): RecordRow[] {
  const { record, run, project, t } = input;
  const labels = recordRowLabels(t);
  const { photo, schedule } = sourcesOf(record);
  const virtual = run.source === 'virtual';
  const rows: RecordRow[] = [{ label: labels.checkId, value: run.id }];
  if (schedule) {
    rows.push({ label: labels.project, value: `${schedule.projectId}, ${schedule.elementId}` });
    rows.push({ label: labels.grid, value: schedule.grid });
    rows.push({ label: labels.fields, value: schedule.fields.join(', ') });
  }
  if (photo && photo.region && !virtual) rows.push({ label: labels.region, value: regionFractions(photo.region as [number, number, number, number], t) });
  if (photo) rows.push({ label: virtual ? labels.picture : labels.photoSha, value: photo.sha256 });
  rows.push({ label: labels.designSha, value: run.hashes.design });
  rows.push({ label: labels.model, value: run.model });
  rows.push({ label: labels.calls, value: String(run.usage.calls) });
  rows.push({ label: labels.tokens, value: tokensWords(run.usage.inputTokens, run.usage.outputTokens, t) });
  rows.push({ label: labels.time, value: seconds(run.durationMs) });
  rows.push({ label: labels.cost, value: rupees(run.costInr) });
  rows.push({ label: labels.appVersion, value: run.appVersion });
  rows.push(run.warnings.length > 0 ? { label: labels.repairs, value: run.warnings, lang: 'en' } : { label: labels.repairs, value: noneWords(t) });
  const anchor = project?.anchors.find((a) => a.id === run.anchorId);
  const view = run.view;
  if (anchor && view && view.codeDistanceM !== undefined && view.outlineErrorCm !== undefined) {
    rows.push({
      label: labels.placement,
      value: placementWords({ mm: Math.round(anchor.codeSize * 1000), d: view.codeDistanceM.toFixed(1), cm: Math.round(view.outlineErrorCm), m: Math.round(view.atM) }, t),
    });
  }
  return rows;
}
