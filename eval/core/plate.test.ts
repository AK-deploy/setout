import { describe, expect, it } from 'vitest';
import { PlateAnswerSchema, countPlate, matchedRecord, shownCharacters, type PlateAnswer } from './plate.js';

const headline = { text: ['WC-350-A', 'K24-07731'], true_record: 'PO 1045 line 3, CH-02' };
const household = { text: ['Model: A1234', 'Input: 100-240V'], true_record: 'On no order' };

function answer(over: Partial<PlateAnswer> = {}): PlateAnswer {
  return {
    outcome: 'cannot_place',
    plate: { status: 'read', model_text: 'WC-350-A', serial_text: 'K24-07731' },
    unit: { tag: 'CH-02' },
    records: { order_line: 'PO 1045 line 3' },
    ...over,
  };
}

describe('plate scoring', () => {
  it('the headline plate is right', () => {
    expect(countPlate(headline, answer())).toBe('right');
  });

  it('the twin is wrong', () => {
    const twin = answer({ unit: { tag: 'CH-01' }, records: { order_line: 'PO 1045 line 2' } });
    expect(countPlate(headline, twin)).toBe('wrong');
  });

  it('one character read wrongly is wrong, even when the record matches', () => {
    const a = answer({ plate: { status: 'read', model_text: 'WC-350-A', serial_text: 'K24-O7731' } });
    expect(matchedRecord(a)).toBe(headline.true_record);
    expect(countPlate(headline, a)).toBe('wrong');
  });

  it('a household plate is right when nothing matched and what is shown is on the plate', () => {
    const a: PlateAnswer = { plate: { status: 'read', model_text: 'Model: A1234' } };
    expect(countPlate(household, a)).toBe('right');
    expect(countPlate(household, { plate: { status: 'read', model_text: 'Model: A1284' } })).toBe('wrong');
  });

  it('a plate is right only when every line shown is a whole line of the plate', () => {
    const truth = { text: ['WC-350-A', 'K24-07729'], true_record: 'PO 1045 line 3, CH-02' };
    const read = (model_text?: string, serial_text?: string) =>
      answer({ plate: { status: 'read', model_text, serial_text } });
    expect(countPlate(truth, read('WC-350-A', 'K24-07729'))).toBe('right');
    expect(countPlate(truth, read('WC-350', 'K24'))).toBe('wrong');
    expect(countPlate(truth, read('A'))).toBe('wrong');
    expect(countPlate(truth, read())).toBe('wrong');
    const none: PlateAnswer = { plate: { status: 'read' } };
    expect(countPlate({ text: ['TX-630-D'], true_record: 'On no order' }, none)).toBe('wrong');
  });

  it('a household plate matched to an order line is wrong', () => {
    const a: PlateAnswer = {
      plate: { status: 'read', model_text: 'A1234' },
      unit: { tag: 'CH-01' },
      records: { order_line: 'PO 1045 line 2' },
    };
    expect(countPlate(household, a)).toBe('wrong');
  });

  it('a refusal is its own count', () => {
    expect(countPlate(headline, { plate: { status: 'cannot_read', reason: 'glare' } })).toBe('refused');
  });

  it('no answer is its own count', () => {
    expect(countPlate(headline, undefined)).toBe('no_answer');
    expect(countPlate(headline, {})).toBe('no_answer');
    expect(countPlate(headline, { plate: { status: 'not_assessed' } })).toBe('no_answer');
  });

  it('does not change case, trim or swap O for 0', () => {
    expect(countPlate(headline, answer({ plate: { status: 'read', model_text: 'wc-350-a', serial_text: 'K24-07731' } }))).toBe('wrong');
    expect(countPlate(headline, answer({ plate: { status: 'read', model_text: 'WC-350-A ', serial_text: 'K24-07731' } }))).toBe('wrong');
  });

  it('a plate not read is neither right nor a refusal', () => {
    expect(countPlate(headline, { plate: { status: 'reading' } })).toBe('wrong');
    expect(countPlate(headline, { plate: { status: 'not_asked' } })).toBe('wrong');
  });

  it('skips empty and null characters', () => {
    const a = answer({ plate: { status: 'read', model_text: 'WC-350-A', serial_text: '' } });
    expect(shownCharacters(a)).toEqual(['WC-350-A']);
    expect(shownCharacters({ plate: { status: 'read', model_text: null, serial_text: null } })).toEqual([]);
  });

  it('reads the answer of agent-surface.md', () => {
    const json = {
      outcome: 'right_model_planned_elsewhere',
      outcome_text: 'Right model, planned elsewhere',
      sentence: 'You are at pad P-1, Level 3. CH-02 is planned for pad P-2, Level 4.',
      project: 'Plant building, sample job',
      place: { status: 'placed', pad: 'P-1', level: 3, room: 'Level 3 plant room', margin_mm: 40, basis: 'placed_by_geometry', model_calls: 0 },
      plate: { status: 'read', model_text: 'WC-350-A', serial_text: 'K24-07731', box_px: [10, 20, 300, 120], basis: 'text_matched_exactly' },
      unit: { tag: 'CH-02', planned_pad: 'P-2', planned_level: 4 },
      records: { order_line: 'PO 1045 line 3', submittal: 'approved, revision B', delivery: 'D-014, booked 14 Dec', needed_by: 'Set chillers, Level 4, 14 Dec' },
      model: 'gemini-3.5-flash',
      model_calls: 1,
      seconds: 6,
      cost_inr: 2.4,
    };
    const a = PlateAnswerSchema.parse(json);
    expect(a.outcome).toBe('right_model_planned_elsewhere');
    expect(a.plate).toMatchObject({ status: 'read', model_text: 'WC-350-A', serial_text: 'K24-07731' });
    expect(a.unit?.tag).toBe('CH-02');
    expect(a.records?.order_line).toBe('PO 1045 line 3');
    expect(a.model).toBe('gemini-3.5-flash');
    expect(a.model_calls).toBe(1);
    expect(a.cost_inr).toBe(2.4);
    expect(countPlate(headline, a)).toBe('right');
  });

  it('an answer with null unit, records and serial text parses and is on no order', () => {
    const a = PlateAnswerSchema.parse({
      unit: null,
      records: null,
      plate: { status: 'read', model_text: 'TX-630-D', serial_text: null },
    });
    expect(matchedRecord(a)).toBe('On no order');
    expect(countPlate({ text: ['TX-630-D'], true_record: 'On no order' }, a)).toBe('right');
  });
});
