import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { MODEL_OUTCOMES } from '../../../../shared/api';
import type { Place } from '../../../../shared/place/place';
import { SAMPLE_JOB } from '../../../../shared/place/sample';
import { plannedAtPad } from '../../../../shared/records';
import { decideUnit } from '../../../../shared/unit/compare';
import { readPlate } from '../../../../shared/unit/plate';
import { type PlateReply, REPLY_CH01, REPLY_CH02, REPLY_DEVICE, REPLY_GLARE, REPLY_HIDDEN, REPLY_NO_PLATE, REPLY_SIZE } from '../../../../shared/unit/replies';
import { CANNOT_READ_REASONS, NOT_ASSESSED_REASONS, PLATE_STATUSES, type PlatePart, type PlateStatus, type UnitCheck } from '../../../../shared/unit/types';
import { CANNOT_READ } from '../../../../shared/unit/words';
import { UNIT_ANSWER } from '../../../../shared/words';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { Reading, UnitScreen } from './UnitCheck';
import { UnitRoom } from './UnitRoom';
import { screenOf, showsPlate } from './state';

vi.mock('../draw/useRunImage', () => ({ useRunImage: () => ({ state: 'ready', url: 'blob:picture' }) }));

const { records, equipment, spec } = SAMPLE_JOB;
const AT = '2026-12-09T09:00:00.000Z';

const placedAt = (padId: string, level: number): Place => ({ status: 'placed', basis: 'placed_by_geometry', sheet: 'F3', level, aimAt: 'unit', pad: { id: padId, level } });
const PLACES: { name: string; place: Place; pad?: string }[] = [
  { name: 'placed at pad P-1', place: placedAt('P-1', 3), pad: 'P-1' },
  { name: 'no sheet in view', place: { status: 'cannot_place', reason: 'no_sheet_in_view' } },
  { name: 'between two pads', place: { status: 'cannot_place', reason: 'between_two_pads', sheet: 'F3', level: 3, pads: ['P-1', 'P-3'] } },
];

const read = (reply: PlateReply): PlatePart => readPlate(reply, REPLY_SIZE);
const failure = (outcome: (typeof MODEL_OUTCOMES)[number]) => ({ outcome, message: 'The model gave no answer that can be used.' });

/**
 * Every plate part the server writes, by status. The keys are the server's own list of statuses (a new status
 * does not compile until it has a line here), and the reasons inside come from the server's own lists.
 *  - 'reading' and 'not_asked', 'not_assessed' with 'no_model', 'server_error' and each model outcome: server/unit/check.ts
 *  - 'not_assessed' with 'timeout' for a read that hung: `settled` of server/unit/check.ts
 *  - 'not_assessed' with 'incomplete' and no failure, 'cannot_read' and 'read': `readPlate` of shared/unit/plate.ts
 */
const WRITTEN: Record<PlateStatus, () => PlatePart[]> = {
  reading: () => [{ status: 'reading' }],
  not_asked: () => [{ status: 'not_asked' }],
  not_assessed: () =>
    NOT_ASSESSED_REASONS.flatMap((reason): PlatePart[] => {
      if (reason === 'no_model') return [{ status: 'not_assessed', reason }];
      if (reason === 'server_error') return [{ status: 'not_assessed', reason, failure: { outcome: 'invalid', message: 'Something went wrong on our side. Try again.' } }];
      // A model outcome: with the provider's failure, and (for a reply that is not usable) with none.
      return [{ status: 'not_assessed', reason, failure: failure(reason) }, { status: 'not_assessed', reason }];
    }),
  cannot_read: () => [
    // The model says the plate is legible but names no model line: the reader writes 'no plate found', with nothing read.
    read({ ...REPLY_CH02, model: null, serial: null }),
    ...CANNOT_READ_REASONS.flatMap((reason): PlatePart[] => [
      // The model says so and lines stand: something read so far, a box, and for hidden characters which part.
      read({ ...REPLY_HIDDEN, cannot_read: reason, hidden: reason === 'characters_hidden' ? 'first' : 'none' }),
      read({ ...REPLY_HIDDEN, cannot_read: reason, hidden: reason === 'characters_hidden' ? 'last' : 'none' }),
      read({ ...REPLY_GLARE, cannot_read: reason }),
      // Lines stand but neither the model nor the serial does: read so far is empty.
      read({ ...REPLY_GLARE, cannot_read: reason, model: null, serial: null }),
      // The same with no box for the plate.
      read({ ...REPLY_GLARE, cannot_read: reason, model: null, serial: null, plate_box: null }),
      // No plate, or no line at all: the part holds a reason and nothing else. This is the record that crashed the page.
      read({ ...REPLY_NO_PLATE, cannot_read: reason }),
      read({ ...REPLY_GLARE, cannot_read: reason, lines: [], model: null, serial: null }),
    ]),
  ],
  read: () => [read(REPLY_CH01), read(REPLY_CH02), read(REPLY_DEVICE), read({ ...REPLY_CH02, serial: null }), read({ ...REPLY_CH02, plate_box: null })],
};

/** A stored check made the way the server makes it: the one answer decided by the server's own code from the plate part and the place. */
function checkOf(plate: PlatePart, at: (typeof PLACES)[number]): UnitCheck {
  const planned = at.pad !== undefined ? plannedAtPad(equipment, records, at.pad) : undefined;
  const asked = plate.status === 'read' || plate.status === 'cannot_read' || plate.status === 'not_assessed';
  const d = asked ? decideUnit({ place: at.place, plate, planned, records, equipment, spec }) : { outcome: null, candidates: [], compared: [], nearest: [] };
  const stored: PlatePart = d.compared.length > 0 ? { ...plate, basis: 'text_matched_exactly' } : plate;
  return {
    id: 'u1',
    createdAt: AT,
    projectId: 'plant-sample',
    projectName: 'Plant building',
    sample: true,
    aim: [0.5, 0.5],
    aimAt: plate.status === 'not_asked' ? 'pad' : 'unit',
    anchorId: 'F3',
    outcome: d.outcome,
    place: at.place,
    plate: stored,
    candidates: d.candidates,
    compared: d.compared,
    nearest: d.nearest,
    proposals: [],
    withdrew: [],
    recordsFrom: 'sample_job',
    mode: plate.reason === 'no_model' ? 'standin' : 'live',
    model: plate.reason === 'no_model' ? 'none' : 'claude-opus-5-5',
    usage: { calls: 1, inputTokens: 0, outputTokens: 0 },
    durationMs: 4587,
    appVersion: 'test',
    width: REPLY_SIZE.width,
    height: REPLY_SIZE.height,
    hashes: { photo: 'h' },
    images: { photo: '/api/unit-checks/u1/image/photo', ...(stored.box ? { plate: '/api/unit-checks/u1/image/plate' } : {}) },
    ...(planned ? { planned } : {}),
    ...('why' in d && d.why ? { why: d.why } : {}),
    ...('unit' in d && d.unit ? { unit: d.unit } : {}),
    ...('unitRecords' in d && d.unitRecords ? { unitRecords: d.unitRecords } : {}),
    ...('submittalApproved' in d && d.submittalApproved !== undefined ? { submittalApproved: d.submittalApproved } : {}),
  };
}

const phone = (check: UnitCheck, lang: UiLanguage): string => renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: h(UnitScreen, { check, onChange: () => undefined }) }));
const wide = (check: UnitCheck, lang: UiLanguage): string =>
  renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: screenOf(check) === 'reading' ? h(Reading, { check, frame: 'wide' }) : h(UnitRoom, { check }) }));

describe('every plate part the server writes has a screen', () => {
  it('the lists of this test are the server’s own', () => {
    expect(Object.keys(WRITTEN).sort()).toEqual([...PLATE_STATUSES].sort());
    // Every typed failure of a model call is a reason a plate was not assessed, with the two reasons that are no model call.
    expect([...NOT_ASSESSED_REASONS].sort()).toEqual([...MODEL_OUTCOMES, 'no_model', 'server_error'].sort());
    // Every reason a plate cannot be read has its sentence and its next step.
    expect(Object.keys(CANNOT_READ).sort()).toEqual([...CANNOT_READ_REASONS].sort());
    for (const status of PLATE_STATUSES) expect(WRITTEN[status]().length, status).toBeGreaterThan(0);
  });

  for (const status of PLATE_STATUSES) {
    it(`'${status}': each part draws on the phone and in the room view, in English and in Hindi, at every kind of place`, () => {
      const parts = WRITTEN[status]();
      for (const part of parts) {
        expect(part.status, JSON.stringify(part)).toBe(status);
        for (const at of PLACES) {
          const check = checkOf(structuredClone(part), at);
          const label = `${JSON.stringify(check.plate)} ${at.name}`;
          for (const lang of ['en', 'hi'] as const) {
            expect(() => phone(check, lang), `phone ${lang}: ${label}`).not.toThrow();
            expect(() => wide(check, lang), `room ${lang}: ${label}`).not.toThrow();
            expect(phone(check, lang), `phone ${lang}: ${label}`).toContain('<h1');
            expect(wide(check, lang), `room ${lang}: ${label}`).toContain('<h1');
          }
        }
      }
    });
  }

  it('every reason a plate cannot be read is one the reader can write with nothing read', () => {
    for (const reason of CANNOT_READ_REASONS) {
      const bare = WRITTEN.cannot_read().filter((p) => p.reason === reason && p.readSoFar === undefined);
      const empty = WRITTEN.cannot_read().filter((p) => p.reason === reason && p.readSoFar !== undefined && p.readSoFar.model === undefined && p.readSoFar.serial === undefined);
      const some = WRITTEN.cannot_read().filter((p) => p.reason === reason && (p.readSoFar?.model !== undefined || p.readSoFar?.serial !== undefined));
      if (reason === 'no_plate_found') expect(bare.length, reason).toBeGreaterThan(0);
      expect(empty.length + bare.length, reason).toBeGreaterThan(0);
      expect(some.length, reason).toBeGreaterThan(0);
    }
  });
});

describe('no plate was found', () => {
  const at = PLACES[0]!;
  const check = checkOf(read(REPLY_NO_PLATE), at);

  it('is the record the reader writes: a reason and nothing read', () => {
    expect(check.plate).toEqual({ status: 'cannot_read', reason: 'no_plate_found' });
    expect(check.outcome).toBe('cannot_read_plate');
    expect(screenOf(check)).toBe('cannotRead');
    expect(showsPlate(check)).toBe(false);
  });

  it('on the phone: the outcome, the reason, that nothing was matched, the next step, Retake, the place; no table and no picture named "Plate"', () => {
    const en = phone(check, 'en');
    expect(en).toContain(UNIT_ANSWER.cannotRead.en);
    expect(en).toContain('No plate was found in the photo.');
    expect(en).toContain('Nothing was matched.');
    expect(en).toContain('Aim the centre mark at the plate. Take the photo again.');
    expect(en).toContain('Retake');
    expect(en).toContain('href="/units/plant-sample/F3"');
    expect(en).toContain('Planned here');
    expect(en).not.toContain('data-status="cannot_read"');
    expect(en).not.toContain('Model read');
    expect(en).not.toContain('Serial read');
    expect(en).not.toContain('un-chars');
    expect(en).not.toMatch(/aria-label="Plate"|alt="Plate"/);
    const hi = phone(check, 'hi');
    expect(hi).toContain(UNIT_ANSWER.cannotRead.hi);
    expect(hi).toContain('फ़ोटो में कोई प्लेट नहीं मिली।');
    expect(hi).toContain('कुछ भी मिलाया नहीं गया।');
    expect(hi).toContain('बीच का निशान प्लेट पर रखें। फ़ोटो फिर से लें।');
  });

  it('in the room view: the same words, no rows', () => {
    const en = wide(check, 'en');
    expect(en).toContain(UNIT_ANSWER.cannotRead.en);
    expect(en).toContain('No plate was found in the photo. Nothing was matched.');
    expect(en).toContain('Aim the centre mark at the plate. Take the photo again.');
    expect(en).not.toContain('class="un-rows"');
    expect(en).not.toContain('un-chars');
    expect(wide(check, 'hi')).toContain('फ़ोटो में कोई प्लेट नहीं मिली।');
  });

  it('a plate that was found and partly read keeps its table and its crop', () => {
    const hidden = checkOf(read(REPLY_HIDDEN), at);
    expect(showsPlate(hidden)).toBe(true);
    const en = phone(hidden, 'en');
    expect(en).toContain('data-status="cannot_read"');
    expect(en).toContain('Serial read');
    expect(en).toContain('Last characters hidden.');
    expect(wide(hidden, 'en')).toContain('class="un-rows"');
  });

  it('the check stored on 9 Dec 2026, when a real model found no plate, draws', () => {
    const stored = JSON.parse(readFileSync(new URL('./no-plate-found.fixture.json', import.meta.url), 'utf8')) as UnitCheck;
    expect(stored.plate).toEqual({ status: 'cannot_read', reason: 'no_plate_found' });
    for (const lang of ['en', 'hi'] as const) {
      expect(() => phone(stored, lang)).not.toThrow();
      expect(() => wide(stored, lang)).not.toThrow();
    }
    const en = phone(stored, 'en');
    expect(en).toContain('Cannot read the plate');
    expect(en).toContain('No plate was found in the photo.');
    expect(en).toContain('href="/units/plant-sample/F3"');
    expect(en).toContain('CH-01');
  });
});
