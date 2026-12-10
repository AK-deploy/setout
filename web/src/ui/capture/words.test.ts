import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEMO_DEFECTS, demoAnchors } from '../../../../shared/demo';
import { SCOPES } from '../../../../shared/check/marks';
import { pairOf, WORDS } from '../../../../shared/words';
import type { CheckProblem } from '../../check/problem';
import {
  CAMERA_NO_PICTURE,
  CAP,
  STORY,
  cameraWords,
  floorName,
  problemMain,
  problemWords,
  scopeName,
  sheetLine,
  showsChecks,
  storyLine,
  tell,
  type P,
  type T,
} from './words';

const en: T = (a) => a;
const hi: T = (_, b) => b;
const names = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const anchor = (id: string) => {
  const found = demoAnchors().find((a) => a.id === id);
  if (!found) throw new Error('No demo sheet ' + id);
  return found;
};

describe('the words of the capture screens', () => {
  it('every pair has both languages and the same placeholders', () => {
    const all: [string, P][] = [...Object.entries(CAP), ...Object.entries(STORY)];
    expect(all.length).toBeGreaterThan(40);
    for (const [key, p] of all) {
      expect(p[0], key).not.toBe('');
      expect(p[1], key).not.toBe('');
      expect(names(p[0]), key).toEqual(names(p[1]));
    }
  });

  it('holds none of the words the old start column and camera band said', () => {
    const gone = ['stand', 'standDesk', 'firstTime', 'photoInstead', 'printSheet', 'measureAgain', 'demoHere', 'laptopHead', 'laptopDo', 'qrLabel', 'search', 'locked', 'held', 'turn', 'lost', 'lockFirst', 'stop', 'cameraAlt', 'cameraAltDesign'];
    for (const key of gone) expect(Object.keys(CAP), key).not.toContain(key);
  });

  it('the words that never change', () => {
    expect(CAP.refusedHead[0]).toBe('No QR sheet was found in this photo.');
  });

  it('sheet line', () => {
    expect(sheetLine(anchor('P1'), 'en')).toBe('P1 front, left corner');
    expect(sheetLine(anchor('P1'), 'hi')).toBe('P1 सामने, बायाँ कोना');
    expect(sheetLine({ label: 'Desk' }, 'en')).toBe('Desk');
    expect(sheetLine({ label: 'F3, Level 3 plant room' }, 'en')).toBe('F3, Level 3 plant room');
    expect(sheetLine({ label: 'F3, Level 3 plant room' }, 'hi')).toBe('F3, लेवल 3 प्लांट रूम');
    expect(sheetLine({ label: 'F2, Level 2' }, 'hi')).toBe('F2, Level 2');
    for (const a of demoAnchors()) {
      expect(sheetLine(a, 'en')).not.toContain('·');
      expect(sheetLine(a, 'hi')).not.toContain('·');
    }
  });

  it('every scope has words', () => {
    for (const s of SCOPES) {
      expect(scopeName(s, en)).toBe(s.label);
      expect(scopeName(s, hi)).not.toBe(s.label);
    }
    expect(floorName(2, 'hi', hi)).toBe('दूसरी मंज़िल');
    expect(() => scopeName({ id: 'plumbing', label: 'Plumbing', kinds: [] }, en)).toThrow('No words for the scope plumbing');
  });

  it('a refused photo', () => {
    const noCode: CheckProblem = { kind: 'refused', code: 'no_code', message: '…' };
    expect(problemWords(noCode, 'photo')).toEqual({ head: { pair: CAP.refusedHead }, todo: [{ pair: CAP.refusedDo }] });
    const other: CheckProblem = {
      kind: 'refused',
      code: 'other_project',
      message: 'The QR sheet in the photo belongs to another project. Choose a photo of one of this project’s sheets.',
    };
    expect(problemWords(other, 'photo')).toEqual({
      head: { en: 'The QR sheet in the photo belongs to another project.' },
      todo: [{ en: 'Choose a photo of one of this project’s sheets.' }],
    });
    expect(problemMain(noCode, 'photo')).toBe('another');
    expect(problemMain(other, 'photo')).toBe('another');
    expect(problemMain(other, 'live')).toBe('back');
  });

  it('stopped and lost say the check may still finish', () => {
    const stopped = problemWords({ kind: 'stopped' }, 'live');
    expect(stopped).toEqual({ head: { pair: CAP.stopped }, todo: [{ pair: CAP.mayFinish }] });
    const lost = problemWords({ kind: 'lost' }, 'live');
    expect(lost).toEqual({ head: { pair: pairOf(WORDS.offline) }, todo: [{ pair: CAP.mayFinish }, { pair: pairOf(WORDS.offlineDo) }] });
    expect(showsChecks({ kind: 'stopped' })).toBe(true);
    expect(showsChecks({ kind: 'lost' })).toBe(true);
    expect(showsChecks({ kind: 'limit', code: 'rate_limited', message: 'Too many checks.' })).toBe(false);
    expect(JSON.stringify([stopped, lost])).not.toContain('Nothing was sent');
    expect(problemMain({ kind: 'stopped' }, 'live')).toBe('again');
    expect(problemMain({ kind: 'lost' }, 'live')).toBe('again');
  });

  it('nothing in view is said for the place', () => {
    const p: CheckProblem = { kind: 'unsent', reason: 'nothing_in_view' };
    expect(problemWords(p, 'site').head).toEqual({ pair: CAP.nothingSite });
    expect(problemWords(p, 'live').head).toEqual({ pair: CAP.nothing });
    expect(problemWords(p, 'photo').todo).toEqual([{ pair: CAP.nothingDo }]);
    expect(problemWords({ kind: 'unsent', reason: 'not_locked' }, 'live')).toEqual({ head: { pair: CAP.notLocked }, todo: [{ pair: CAP.notLockedDo }] });
    expect(problemWords({ kind: 'unsent', reason: 'cannot_encode' }, 'live')).toEqual({ head: { en: 'This browser could not encode the picture.' }, todo: [] });
    expect(problemMain(p, 'live')).toBe('again');
  });

  it('limit, model and server say the server’s sentence', () => {
    const model: CheckProblem = { kind: 'model', code: 'budget_reached', message: 'The spending limit for the AI model is reached.' };
    expect(problemWords(model, 'live')).toEqual({ head: { en: 'The spending limit for the AI model is reached.' }, todo: [] });
    expect(problemMain(model, 'live')).toBe('back');
    expect(problemMain({ kind: 'limit', code: 'x', message: 'Wait.' }, 'live')).toBe('back');
    expect(problemMain({ kind: 'server', status: 500, message: 'Broken.' }, 'live')).toBe('back');
  });

  it('a failed check says its own sentence when it has one', () => {
    expect(problemWords({ kind: 'failed' }, 'live')).toEqual({ head: { pair: CAP.failed }, todo: [] });
    expect(problemWords({ kind: 'failed', message: 'Boom.' }, 'live')).toEqual({ head: { pair: CAP.failed }, todo: [{ en: 'Boom.' }] });
  });

  it('camera', () => {
    expect(cameraWords('not_allowed')).toEqual({ head: { pair: CAP.camNotAllowed }, todo: { pair: CAP.camNotAllowedDo } });
    expect(cameraWords('unsupported')).toEqual({ head: { pair: CAP.camUnsupported }, todo: { pair: CAP.camUnsupportedDo } });
    expect(cameraWords('no_picture')).toEqual({ head: { en: 'The camera gave no picture.' } });
    expect(CAMERA_NO_PICTURE).toBe('The camera gave no picture.');
    expect(cameraWords('no_camera')).toEqual({ head: { pair: CAP.camNone } });
    expect(cameraWords('failed')).toEqual({ head: { pair: CAP.camFailed } });
  });

  it('stories', () => {
    for (const id of Object.keys(STORY)) {
      const defect = DEMO_DEFECTS.find((d) => d.elementId === id);
      expect(defect, id).toBeDefined();
      expect(STORY[id]![0]).toBe(defect!.story);
      expect(storyLine(defect!, 'en')).toEqual({ text: defect!.story });
      expect(storyLine(defect!, 'hi')).toEqual({ text: STORY[id]![1] });
    }
    const rail = DEMO_DEFECTS.find((d) => d.elementId === 'GRD-S1-A4-B4')!;
    expect(storyLine(rail, 'hi')).toEqual({ text: rail.story, lang: 'en' });
  });

  it('the retired sentences are gone', () => {
    const source = readFileSync(new URL('./words.ts', import.meta.url), 'utf8');
    for (const old of ['Drag to look around', 'Stop waiting', 'One measured check', 'planted on purpose', 'Save this view', 'second time at what it flags']) expect(source, old).not.toContain(old);
  });

  it('nothing runs for ever', () => {
    const file = new URL('./capture.css', import.meta.url);
    if (existsSync(file)) {
      const css = readFileSync(file, 'utf8');
      for (const bad of ['infinite', 'cap-run', 'old-look']) expect(css, bad).not.toContain(bad);
    } else {
      const found = readdirSync(new URL('../../', import.meta.url), { recursive: true, encoding: 'utf8' }).filter((f) => /\.(tsx?|css)$/.test(f) && !f.endsWith('.test.ts'));
      for (const f of found) expect(readFileSync(new URL('../../' + f, import.meta.url), 'utf8'), f).not.toMatch(/capture\.css/);
    }
  });
});
