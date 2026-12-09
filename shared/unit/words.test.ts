import { describe, expect, it } from 'vitest';
import { TWO_PHOTO_PLACE } from '../place/carry.js';
import type { Place } from '../place/place.js';
import { SAMPLE_JOB } from '../place/sample.js';
import { plannedAtPad } from '../records.js';
import { UNIT_ANSWER, WORDS } from '../words.js';
import { decideUnit } from './compare.js';
import { readPlate } from './plate.js';
import { type PlateReply, REPLY_CH01, REPLY_CH02, REPLY_DEVICE, REPLY_G01, REPLY_HIDDEN, REPLY_SIZE } from './replies.js';
import type { PlatePart, Proposal, UnitCheck } from './types.js';
import { CANNOT_READ, HIDDEN, UNIT_BASIS, UNIT_WORDS, basisOf, clock, idHi, ordinal, sideAnswer, tableNotice, unitSentences } from './words.js';

const { records, equipment, spec } = SAMPLE_JOB;

const placedAt = (padId: string, level: number): Place => ({ status: 'placed', basis: 'placed_by_geometry', sheet: 'floor-3', level, aimAt: 'unit', pad: { id: padId, level } });
const noSheet: Place = { status: 'cannot_place', reason: 'no_sheet_in_view' };
const AT = '2026-12-09T09:00:00.000Z';

/** A stored check made the way the server makes it: the plate read, the one answer decided, the rest as the record holds it. */
function checkOf(reply: PlateReply | PlatePart, place: Place, padId?: string, over: Partial<UnitCheck> = {}): UnitCheck {
  const plate = 'plate_found' in reply ? readPlate(reply, REPLY_SIZE) : reply;
  const planned = padId !== undefined ? plannedAtPad(equipment, records, padId) : undefined;
  const d = decideUnit({ place, plate, planned, records, equipment, spec });
  if (d.outcome !== null && d.compared.length > 0) plate.basis = 'text_matched_exactly';
  return {
    id: 'u1',
    createdAt: AT,
    projectId: 'plant-sample',
    projectName: 'Plant building',
    sample: true,
    aim: [0.5, 0.5],
    aimAt: 'unit',
    outcome: d.outcome,
    place,
    plate,
    candidates: d.candidates,
    compared: d.compared,
    nearest: d.nearest,
    proposals: [],
    withdrew: [],
    recordsFrom: 'sample_job',
    mode: 'live',
    model: 'gemini-3.5-flash',
    usage: { calls: 1, inputTokens: 0, outputTokens: 0, cachedTokens: 0 } as UnitCheck['usage'],
    durationMs: 100,
    appVersion: 'test',
    width: 2000,
    height: 1500,
    hashes: { photo: 'h' },
    images: { photo: 'p' },
    ...(planned ? { planned } : {}),
    ...(d.why ? { why: d.why } : {}),
    ...(d.unit ? { unit: d.unit } : {}),
    ...(d.unitRecords ? { unitRecords: d.unitRecords } : {}),
    ...(d.submittalApproved !== undefined ? { submittalApproved: d.submittalApproved } : {}),
    ...over,
  };
}

const issue = (delivery: string): Proposal => ({ kind: 'delivery_issue', delivery, issue: 'wrong_location' });
const DEVANAGARI = /[ऀ-ॿ]/;

describe('ordinals and the clock', () => {
  it('ordinals', () => {
    const want: Record<number, string> = { 1: '1st', 2: '2nd', 3: '3rd', 4: '4th', 11: '11th', 12: '12th', 13: '13th', 21: '21st', 22: '22nd', 23: '23rd', 101: '101st', 111: '111th' };
    for (const [n, text] of Object.entries(want)) expect(ordinal(Number(n), 'en')).toBe(text);
    expect(ordinal(4, 'hi')).toBe('4वें');
  });

  it('the local time of a stamp, in the form of the reference screens', () => {
    expect(clock('2026-12-12T10:22:00.000Z')).toBe('3:52 pm');
    expect(clock('2026-12-12T03:35:00.000Z')).toBe('9:05 am');
  });

  it('is Indian time whatever zone the machine is in', () => {
    expect(clock('2026-12-09T00:47:00.000Z')).toBe('6:17 am');
  });

  it('the Hindi form of an order-line id', () => {
    expect(idHi('PO 1045 line 2')).toBe('PO 1045 लाइन 2');
    expect(idHi('PO 1045')).toBe('PO 1045');
  });
});

describe('the headline case, word for word', () => {
  const check = checkOf(REPLY_CH02, placedAt('P-1', 3), 'P-1', {
    proposals: [issue('D-014')],
  });
  const s = unitSentences(check);

  it('the outcome, the sentence after it and the need', () => {
    expect(s.outcome).toEqual({ en: 'Right model, planned elsewhere', hi: 'सही मॉडल, प्लान में दूसरी जगह' });
    expect(s.sentence).toEqual({
      en: 'You are at pad P-1, Level 3. CH-02 is planned for pad P-2, Level 4.',
      hi: 'आप पैड P-1, लेवल 3 पर हैं। CH-02 का प्लान पैड P-2, लेवल 4 पर है।',
    });
    expect(s.needed?.en).toBe('Needed by: Set chillers, Level 4, 14 Dec');
    expect(s.needed?.hi).toBe('इसकी ज़रूरत: Set chillers, Level 4, 14 दिसंबर');
  });

  it('the first proposal', () => {
    expect(s.proposals[0]?.lines[0]?.en).toBe('Proposed for Amber: delivery issue on D-014, wrong location. Waiting for a person.');
    expect(s.proposals[0]?.lines[0]?.hi).toBe('Amber के लिए प्रस्ताव: डिलीवरी D-014 पर इश्यू, ग़लत लोकेशन। इंसान का इंतज़ार।');
  });

  it('the place line of a placed answer, and what is planned where the person is', () => {
    expect(s.placeLine?.en).toBe('Place: pad P-1, Level 3');
    expect(s.plannedList.map((r) => r.label.en)).toEqual(['Unit', 'Order', 'Delivery', 'Submittal']);
    expect(s.plannedList[0]?.value).toEqual({ en: 'CH-01, chiller', hi: 'CH-01, चिलर' });
    expect(s.plannedList[1]?.value.en).toBe('PO 1045 line 2');
    expect(s.plannedList[2]?.value.en).toBe('D-013, booked 12 Dec');
  });

  it('the basis lines, in order', () => {
    expect(s.basis.map((b) => b.en)).toEqual(['Plate read by gemini-3.5-flash', 'Compared in code, character for character', 'Place from the sheet’s code']);
  });
});

describe('plain success', () => {
  it('CH-01 on pad P-1', () => {
    const s = unitSentences(checkOf(REPLY_CH01, placedAt('P-1', 3), 'P-1', { proposals: [{ kind: 'drop_off_confirmed', delivery: 'D-013' }] }));
    expect(s.outcome).toEqual(UNIT_ANSWER.right);
    expect(s.sentence?.en).toBe('CH-01 on pad P-1, Level 3, as planned.');
    expect(s.sentence?.hi).toBe('CH-01 पैड P-1 पर, लेवल 3, प्लान के अनुसार।');
    expect(s.proposals[0]?.lines.map((l) => l.en)).toEqual(['Delivery D-013: drop-off location confirmed.', 'Waiting for a person.']);
  });
});

describe('drop-off not free', () => {
  const proposal: Proposal = { kind: 'drop_off_not_free', delivery: 'D-013', pad: 'P-1', standingUnit: 'G-01', bookedUnit: 'CH-01', bookedDate: '2026-12-12' };
  const check = checkOf(REPLY_G01, placedAt('P-1', 3), 'P-1', { proposals: [proposal] });

  it('the line and the proposal', () => {
    const [p] = unitSentences(check).proposals;
    expect(p?.head).toEqual({ en: 'Drop-off not free', hi: 'ड्रॉप-ऑफ़ खाली नहीं' });
    expect(p?.lines[0]?.en).toBe('G-01 stands on pad P-1. Pad P-1 is booked for delivery D-013 (CH-01) on 12 Dec.');
    expect(p?.lines[0]?.hi).toBe('G-01 पैड P-1 पर रखा है। पैड P-1 12 दिसंबर को डिलीवरी D-013 (CH-01) के लिए बुक है।');
    expect(p?.lines[1]?.en).toBe('Proposed for Amber: move delivery D-013 or clear pad P-1. Waiting for a person.');
  });

  it('with no booked unit the line leaves the brackets out', () => {
    const { bookedUnit: _drop, ...bare } = proposal;
    const [p] = unitSentences({ ...check, proposals: [bare] }).proposals;
    expect(p?.lines[0]?.en).toBe('G-01 stands on pad P-1. Pad P-1 is booked for delivery D-013 on 12 Dec.');
  });

  it('a withdrawn proposal says when, and that it was not sent', () => {
    const at = '2026-12-12T10:22:00.000Z';
    const sent = '2026-12-12T10:00:00.000Z';
    const withdrawn: Proposal = { ...proposal, withdrawn: { at, by: 'u2' } };
    const s = unitSentences({ ...check, createdAt: sent, proposals: [withdrawn] });
    expect(s.proposals[0]?.withdrawn).toBe(true);
    expect(s.proposals[0]?.lines.map((l) => l.en)).toEqual(['Withdrawn 3:52 pm: pad P-1 is free again.', 'The proposal of 3:30 pm was not sent.']);
    expect(s.proposals[0]?.lines[0]?.hi).toBe('3:52 pm पर वापस लिया: पैड P-1 फिर खाली है।');
  });

  it('what the later check withdrew', () => {
    const at = '2026-12-12T10:22:00.000Z';
    const s = unitSentences({ ...check, proposals: [], withdrew: [{ check: 'u0', pad: 'P-1', at }] });
    expect(s.withdrew.map((w) => w.en)).toEqual(['Withdrawn 3:52 pm: pad P-1 is free again.']);
  });

  it('a withdrawn proposal with no pad is a failure, not a guess', () => {
    const { pad: _drop, ...noPad } = proposal;
    expect(() => unitSentences({ ...check, proposals: [{ ...noPad, withdrawn: { at: AT, by: 'u2' } }] })).toThrow(/pad/);
  });
});

describe('plate hidden', () => {
  it('the answer, the reason and the next step, and the place with what is planned', () => {
    const s = unitSentences(checkOf(REPLY_HIDDEN, placedAt('P-1', 3), 'P-1'));
    expect(s.outcome).toEqual(UNIT_ANSWER.cannotRead);
    expect(s.sentence?.en).toBe('Last characters hidden. Nothing was matched.');
    expect(s.sentence?.hi).toBe('आख़िरी अक्षर ढके हैं। कुछ भी मिलाया नहीं गया।');
    expect(s.nextStep?.en).toBe('Move what covers the plate. Take the photo again.');
    expect(s.placeLine?.en).toBe('Place: pad P-1, Level 3');
    expect(s.plannedList[0]?.value.en).toBe('CH-01, chiller');
  });
});

describe('no sheet', () => {
  it('Cannot place, its reason, and the plate half still answered', () => {
    const s = unitSentences(checkOf(REPLY_CH02, noSheet));
    expect(s.outcome).toEqual({ en: 'Cannot place', hi: 'जगह तय नहीं हो सकी' });
    expect(s.reason?.en).toBe('No floor sheet is in this photo.');
    expect(s.sentence).toEqual(s.reason);
    expect(s.plateLine?.en).toBe('Plate: CH-02, matches PO 1045 line 3. CH-02 is planned for pad P-2, Level 4.');
    expect(s.plateLine?.hi).toBe('प्लेट: CH-02, PO 1045 लाइन 3 से मेल खाती है। CH-02 का प्लान पैड P-2, लेवल 4 पर है।');
    expect(s.nextStep?.en).toBe('Bring the printed floor sheet into the photo. Take the photo again.');
    // No pose exists, so no place came from a code.
    expect(s.basis.map((b) => b.en)).toEqual(['Plate read by gemini-3.5-flash', 'Compared in code, character for character']);
  });

  it('"take two photos" only when the place carried between photos is built', () => {
    expect(TWO_PHOTO_PLACE).toBe(false);
  });
});

describe('on no order and the nearest lines', () => {
  it('the sentence and the two nearest lines', () => {
    const s = unitSentences(checkOf(REPLY_DEVICE, placedAt('P-1', 3), 'P-1'));
    expect(s.outcome).toEqual(UNIT_ANSWER.noOrder);
    expect(s.sentence).toEqual(UNIT_WORDS.noLine);
    expect(s.nearest).toHaveLength(2);
    expect(s.nearest[0]?.line.en).toMatch(/^PO 1045 line \d: model differs at the 8th character$/);
  });

  it('a nearest line in both forms', () => {
    const check = checkOf(REPLY_DEVICE, placedAt('P-1', 3), 'P-1', {
      nearest: [{ id: 'PO 1045 line 3', field: 'serial', recordText: 'K24-07731', plateText: 'K24-O7731', differsAt: 5 }],
    });
    const [n] = unitSentences(check).nearest;
    expect(n?.line).toEqual({ en: 'PO 1045 line 3: serial differs at the 5th character', hi: 'PO 1045 लाइन 3: सीरियल 5वें अक्षर पर अलग है' });
    expect(n?.row).toEqual({ en: 'Serial differs at the 5th character', hi: 'सीरियल 5वें अक्षर पर अलग है' });
    const m = unitSentences({ ...check, nearest: [{ id: 'PO 1045 line 3', field: 'model', recordText: 'WC-350-A', plateText: 'WC-350-B', differsAt: 4 }] }).nearest[0];
    expect(m?.line.en).toBe('PO 1045 line 3: model differs at the 4th character');
    expect(m?.line.hi).toBe('PO 1045 लाइन 3: मॉडल 4वें अक्षर पर अलग है');
  });
});

describe('not assessed', () => {
  const notAssessed = (reason: NonNullable<PlatePart['reason']>, failure?: PlatePart['failure']): UnitCheck =>
    checkOf({ status: 'not_assessed', reason, ...(failure ? { failure } : {}) }, placedAt('P-1', 3), 'P-1');

  it('no model: the heading and its reason, in both languages', () => {
    const s = unitSentences(notAssessed('no_model'));
    expect(s.outcome).toEqual({ en: 'Not assessed', hi: 'जाँचे नहीं गए' });
    expect(s.notAssessed?.lead.en).toBe('Not assessed');
    expect(s.notAssessed?.why).toEqual(WORDS.noModelHead);
    expect(s.notAssessed?.why?.englishOnly).toBeUndefined();
    expect(s.basis.map((b) => b.en)).toEqual(['Place from the sheet’s code']);
  });

  it('a timeout: the provider’s own sentence, marked English only', () => {
    const message = 'The model did not answer in 25 seconds.';
    const s = unitSentences(notAssessed('timeout', { outcome: 'timeout', message }));
    expect(s.notAssessed?.why).toEqual({ en: message, hi: message, englishOnly: true });
  });

  it('no sentence is made up when the provider gave none', () => {
    expect(unitSentences(notAssessed('server_error')).notAssessed).toEqual({ lead: { en: 'Not assessed', hi: 'जाँचे नहीं गए' } });
  });

  it('a plate not yet read, or not asked for, has no outcome', () => {
    expect(unitSentences(checkOf({ status: 'reading' }, placedAt('P-1', 3))).outcome).toBeUndefined();
    expect(unitSentences(checkOf({ status: 'not_asked' }, placedAt('P-1', 3))).outcome).toBeUndefined();
  });
});

describe('side answers', () => {
  it('four English sentences, each flagged', () => {
    const plate = (serial?: string): PlatePart => ({ status: 'read', model: { text: 'WC-350-A' }, ...(serial ? { serial: { text: serial } } : {}) });
    const base = checkOf(plate('K24-07731'), placedAt('P-1', 3), 'P-1');
    const model = (why: UnitCheck['why'], aimedAt: string | undefined): UnitCheck => ({
      ...base,
      outcome: 'model_only',
      why,
      candidates: [{ tag: 'CH-01' }],
      ...(aimedAt ? { planned: plannedAtPad(equipment, records, aimedAt) } : { planned: undefined }),
    });
    expect(sideAnswer(model('no_serial_on_record', 'P-1'))).toEqual({ en: 'Right model at this pad. The records hold no serial to tell units apart.', hi: 'Right model at this pad. The records hold no serial to tell units apart.', englishOnly: true });
    expect(sideAnswer(model('no_serial_on_record', 'P-2'))?.en).toBe('This model is on an order line. The records hold no serial to tell units apart.');
    expect(sideAnswer(model('no_serial_on_plate', 'P-1'))?.en).toBe('This model is on an order line. The plate shows no serial to tell units apart.');
    const none: UnitCheck = { ...base, outcome: 'no_planned_pad', unit: { tag: 'TX-09' }, compared: [{ record: 'order_line', id: 'PO 1088 line 1', field: 'model', recordText: 'a', plateText: 'a', match: true }] };
    expect(sideAnswer(none)?.en).toBe('TX-09 is on PO 1088 line 1. The records give it no planned pad.');
    expect(sideAnswer(none)?.englishOnly).toBe(true);
    expect(unitSentences({ ...base, outcome: 'no_planned_pad' }).outcome).toBeUndefined();
    expect(sideAnswer(base)).toBeUndefined();
  });
});

describe('basis', () => {
  it('the long lines of agent-surface.md and the two place bases from placeWords', () => {
    expect(UNIT_BASIS.seen_by_eye.en).toBe('Seen by eye. A model looked at the photo. Nothing was measured.');
    expect(UNIT_BASIS.text_matched_exactly.en).toMatch(/^Text matched exactly\. A model read the plate\./);
    expect(UNIT_BASIS.placed_by_geometry.en).toMatch(/^Placed by geometry\./);
    expect(UNIT_BASIS.placed_from_photo_before.en).toMatch(/^Placed from the photo before this one\./);
    for (const reason of ['no_sheet_in_view', 'code_covered', 'code_too_small'] as const) expect(basisOf({ place: { status: 'cannot_place', reason } })).toBeUndefined();
    expect(basisOf({ place: { status: 'cannot_place', reason: 'between_two_pads', pads: ['P-1', 'P-3'] } })?.en).toBe('No model call. Place from the sheet’s code.');
    expect(basisOf({ place: { status: 'cannot_place', reason: 'view_too_low' } })?.en).toBe('No model call. Place from the sheet’s code.');
    expect(basisOf({ place: placedAt('P-1', 3) })).toEqual(UNIT_BASIS.placed_by_geometry);
  });
});

describe('the table notice', () => {
  it('is one English sentence group that says the records are samples', () => {
    expect(tableNotice).toBe('This case runs on a table: a floor sheet at 1:50 and boxes with printed sample plates. The records are sample data. We have not photographed a real plant room.');
  });
});

describe('every pair has both languages', () => {
  const tables: Record<string, Record<string, { en: string; hi: string }>> = {
    UNIT_WORDS,
    HIDDEN,
    UNIT_BASIS,
    CANNOT_READ_REASON: Object.fromEntries(Object.entries(CANNOT_READ).map(([k, v]) => [k, v.reason])),
    CANNOT_READ_NEXT: Object.fromEntries(Object.entries(CANNOT_READ).map(([k, v]) => [k, v.nextStep])),
  };
  const names = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  const entries = Object.entries(tables).flatMap(([table, rows]) => Object.entries(rows).map(([key, pair]) => ({ table, key, pair })));

  it('Devanagari in hi, Latin digits only, the same placeholders, no middle dot, arrow or spaced dash', () => {
    expect(entries.length).toBeGreaterThan(60);
    for (const { table, key, pair } of entries) {
      const at = `${table}.${key}`;
      expect(pair.en.length, at).toBeGreaterThan(0);
      expect(pair.hi, at).toMatch(DEVANAGARI);
      expect(names(pair.hi), at).toEqual(names(pair.en));
      for (const text of [pair.en, pair.hi]) {
        expect(text, at).not.toMatch(/[०-९]/);
        expect(text, at).not.toContain('·');
        expect(text, at).not.toMatch(/[←-⇿⟰-⟿⤀-⥿]/);
        expect(text, at).not.toMatch(/\s[—–]\s/);
      }
      expect(pair.en.replace(/\{\w+\}/g, '').match(/\b[A-Z]{4,}\b/g) ?? [], at).toEqual([]);
    }
  });

  it('every CannotReadReason has an entry and characters_hidden is the generic of HIDDEN', () => {
    expect(Object.keys(CANNOT_READ).sort()).toEqual(['characters_hidden', 'glare', 'no_plate_found', 'out_of_focus', 'too_small']);
    expect(Object.keys(HIDDEN).sort()).toEqual(['first', 'last', 'some']);
  });
});
