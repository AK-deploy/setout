import { describe, expect, it } from 'vitest';
import type { CheckRun } from '../../../../shared/api';
import { demoProject } from '../../../../shared/demo';
import { recordJson, recordRows, sourcesOf } from './record';
import type { Say } from './text';

const en: Say = (e) => e;
const hi: Say = (_e, h) => h;

const PHOTO = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';
const DESIGN = 'f'.repeat(64);

/** A finding as the server's findingView writes it. */
const view = () => ({
  finding_n: 19,
  element_id: 'C-B3-2',
  label: 'Column B3 · second floor',
  kind: 'column',
  status: 'missing',
  status_label: 'Not built',
  confidence: null,
  confidence_band: 'high',
  severity: 'high',
  why: 'A missing column carries no load.',
  reference: 'IS 456',
  second_look: 'agreed',
  offset_cm: null,
  direction: null,
  basis: 'seen_by_eye',
  basis_text: 'Seen by eye. A model looked at the photo. Nothing was measured.',
  note: 'No column at B3.',
  handoff: { reason: 'A column is missing.', ask: 'Look at B3 on site before anyone acts.' },
  decision: { verdict: 'confirmed', at: 1, note: null },
  sources: [
    { type: 'site_photo', check_id: 'x', image: '/api/checks/x/image/photo', region: [0.554, 0.309, 0.571, 0.361], sha256: PHOTO },
    { type: 'drawing_schedule', project_id: 'shanti-a', element_id: 'C-B3-2', grid: 'B-3', fields: ['section', 'grade', 'reinforcement'] },
  ],
});

function run(over: Partial<CheckRun> = {}): CheckRun {
  return {
    id: 'x',
    createdAt: '2026-12-08T08:21:00Z',
    projectId: 'shanti-a',
    projectName: 'Shanti Residency Block A',
    anchorId: 'P1',
    source: 'upload',
    mode: 'live',
    model: 'gemini-3.5-flash',
    appVersion: '1.4.0',
    durationMs: 96000,
    usage: { calls: 6, inputTokens: 123456, outputTokens: 7890 },
    costUsd: 0.05,
    costInr: 3.97,
    width: 1200,
    height: 900,
    marks: [],
    findings: [],
    warnings: [],
    hashes: { photo: PHOTO, design: DESIGN },
    images: { photo: '/p', design: '/d' },
    view: { focalPx: 1800, atM: 19.2, eye: [4, -3], towards: [0, 1], outlineErrorCm: 16.9, codeDistanceM: 1.6415 },
    ...over,
  } as unknown as CheckRun;
}

const rows = (r: CheckRun, record: unknown, t: Say = en) => recordRows({ record, run: r, project: demoProject(), t, lang: t === en ? 'en' : 'hi' });
const labels = (r: ReturnType<typeof rows>) => r.map((row) => row.label);

describe('the JSON is the object', () => {
  it('parses back to what it was given', () => {
    const x = view();
    expect(JSON.parse(recordJson(x))).toEqual(x);
  });

  it('parses back when a string holds brackets and braces', () => {
    const x = { a: 'one [two] {three}', b: [1, 2], c: { d: 'x, y' } };
    expect(JSON.parse(recordJson(x))).toEqual(x);
    expect(recordJson(x)).toContain('"a": "one [two] {three}"');
  });

  it('puts an array of numbers on one line and an object with no strings on one line', () => {
    const text = recordJson(view());
    expect(text).toContain('"region": [0.554, 0.309, 0.571, 0.361]');
    expect(text).toContain('"fields": ["section", "grade", "reinforcement"]');
    expect(text).toContain('"confidence": null');
    expect(recordJson({ decision: { at: 1, note: null } })).toBe('{\n "decision": { "at": 1, "note": null }\n}');
  });

  it('keeps an object with a number-only body on one line, and one with sentences over several', () => {
    const text = recordJson({ placement: { code_mm: 160, at_m: 19 }, handoff: { reason: 'A column is missing.', ask: 'Look at B3.' } });
    expect(text).toContain('"placement": { "code_mm": 160, "at_m": 19 }');
    expect(text).toContain('"handoff": {\n');
    expect(text).toContain('  "reason": "A column is missing."');
  });

  it('leaves nothing out and renames nothing', () => {
    const x = view();
    const keys = Object.keys(JSON.parse(recordJson(x)) as object);
    expect(keys).toEqual(Object.keys(x));
  });
});

describe('sources', () => {
  it('gives the photo and the schedule of a finding view', () => {
    expect(sourcesOf(view())).toEqual({
      photo: { region: [0.554, 0.309, 0.571, 0.361], sha256: PHOTO },
      schedule: { projectId: 'shanti-a', elementId: 'C-B3-2', grid: 'B-3', fields: ['section', 'grade', 'reinforcement'] },
    });
  });

  it('gives nothing for an empty record, a source list that is not a list, or a field of the wrong type', () => {
    expect(sourcesOf({})).toEqual({});
    expect(sourcesOf(undefined)).toEqual({});
    expect(sourcesOf({ sources: 5 })).toEqual({});
    const bad = view();
    bad.sources = [
      { type: 'site_photo', check_id: 'x', image: '/p', region: null, sha256: 7 as unknown as string },
      { type: 'drawing_schedule', project_id: 'shanti-a', element_id: 'C-B3-2', grid: 4 as unknown as string, fields: [] },
    ] as typeof bad.sources;
    expect(sourcesOf(bad)).toEqual({});
  });

  it('keeps a null region', () => {
    const v = view();
    (v.sources[0] as { region: unknown }).region = null;
    expect(sourcesOf(v).photo).toEqual({ region: null, sha256: PHOTO });
  });
});

describe('rows', () => {
  const r = rows(run(), view());
  const value = (label: string) => r.find((row) => row.label === label)?.value;

  it('gives fifteen rows in order', () => {
    expect(r).toHaveLength(15);
    expect(labels(r)).toEqual([
      'Check id',
      'Project record, element',
      'Grid reference',
      'Schedule fields used',
      'Photo region',
      'Photo SHA-256',
      'Design picture SHA-256',
      'Model',
      'Model calls',
      'Tokens',
      'Time',
      'Cost',
      'App version',
      'Repairs code made',
      'Placement',
    ]);
  });

  it('writes each value as the plan says', () => {
    expect(value('Check id')).toBe('x');
    expect(value('Project record, element')).toBe('shanti-a, C-B3-2');
    expect(value('Grid reference')).toBe('B-3');
    expect(value('Schedule fields used')).toBe('section, grade, reinforcement');
    expect(value('Photo region')).toBe('x 0.554 to 0.571, y 0.309 to 0.361');
    expect(value('Photo SHA-256')).toBe(PHOTO);
    expect(String(value('Photo SHA-256'))).toHaveLength(64);
    expect(value('Design picture SHA-256')).toBe(DESIGN);
    expect(value('Model calls')).toBe('6');
    expect(value('Tokens')).toBe('1,23,456 in, 7,890 out');
    expect(value('Time')).toBe('96 s');
    expect(value('Cost')).toBe('₹3.97');
    expect(value('App version')).toBe('1.4.0');
    expect(value('Repairs code made')).toBe('None');
    expect(value('Placement')).toBe('One 160 mm code seen from 1.6 m. Outlines about 17 cm off at 19 m.');
  });

  it('puts each repair sentence on its own line, marked English, in Hindi too', () => {
    const rr = rows(run({ warnings: ['Moved a box inside the picture.', 'Dropped a duplicate.'] }), view(), hi);
    const row = rr.find((x) => x.label === 'कोड ने जो सुधारा');
    expect(row).toEqual({ label: 'कोड ने जो सुधारा', value: ['Moved a box inside the picture.', 'Dropped a duplicate.'], lang: 'en' });
  });
});

describe('what is not known is not shown', () => {
  it('has no basis row for a not-assessed finding, whose record holds no basis', () => {
    const v = { ...view(), status: 'not_assessed', status_label: 'Not assessed', basis: null, basis_text: null };
    const l = labels(rows(run(), v));
    expect(l.filter((x) => /basis|seen by eye/i.test(x))).toEqual([]);
    expect(recordJson(v)).toContain('"basis": null');
  });

  it('has no placement row when the check stored no view', () => {
    expect(labels(rows(run({ view: undefined }), view()))).not.toContain('Placement');
    expect(labels(rows(run({ view: { focalPx: 1, atM: 5, eye: [0, 0], towards: [0, 1] } }), view()))).not.toContain('Placement');
  });

  it('has no placement row when the project has no such anchor', () => {
    expect(labels(rows(run({ anchorId: 'Z9' }), view()))).not.toContain('Placement');
    expect(labels(recordRows({ record: view(), run: run(), t: en, lang: 'en' }))).not.toContain('Placement');
  });

  it('leaves out the three rows of the schedule when the record has no drawing_schedule source', () => {
    const v = view();
    v.sources = v.sources.slice(0, 1);
    const l = labels(rows(run(), v));
    expect(l).not.toContain('Project record, element');
    expect(l).not.toContain('Grid reference');
    expect(l).not.toContain('Schedule fields used');
    expect(l).toHaveLength(12);
  });

  it('has only the stored check\'s rows before the record has come', () => {
    const l = labels(rows(run(), undefined));
    expect(l).toEqual(['Check id', 'Design picture SHA-256', 'Model', 'Model calls', 'Tokens', 'Time', 'Cost', 'App version', 'Repairs code made', 'Placement']);
  });

  it('has no region row on the virtual site and calls the hash the picture\'s', () => {
    const l = rows(run({ source: 'virtual', view: undefined }), view());
    expect(labels(l)).not.toContain('Photo region');
    expect(labels(l)).not.toContain('Photo SHA-256');
    expect(l.find((row) => row.label === 'Picture, SHA-256')?.value).toBe(PHOTO);
  });
});

describe('in Hindi', () => {
  it('uses the Hindi labels of the table', () => {
    expect(labels(rows(run(), view(), hi))).toEqual([
      'जाँच आईडी',
      'प्रोजेक्ट रिकॉर्ड, एलिमेंट',
      'ग्रिड रेफ़रेंस',
      'शेड्यूल के फ़ील्ड',
      'फ़ोटो का हिस्सा',
      'फ़ोटो SHA-256',
      'डिज़ाइन तस्वीर SHA-256',
      'मॉडल',
      'मॉडल कॉल',
      'टोकन',
      'समय',
      'ख़र्च',
      'ऐप संस्करण',
      'कोड ने जो सुधारा',
      'जगह का अनुमान',
    ]);
  });
});
