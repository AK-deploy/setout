import { describe, expect, it } from 'vitest';
import { readPlate } from './plate.js';
import { REPLY_CH01, REPLY_CH02, REPLY_GLARE, REPLY_HIDDEN, REPLY_INSTRUCTION, REPLY_INVENTED, REPLY_LETTER_O, REPLY_NO_PLATE, REPLY_SIZE } from './replies.js';

const read = (raw: unknown) => readPlate(raw, REPLY_SIZE);

describe('readPlate', () => {
  it('keeps a model and a serial only when they stand in a quoted line', () => {
    const part = read(REPLY_CH02);
    expect(part.status).toBe('read');
    expect(part.model?.text).toBe('WC-350-A');
    expect(part.serial?.text).toBe('K24-07731');
    for (const box of [part.model?.box, part.serial?.box, part.box]) {
      expect(box).toBeDefined();
      for (const n of box!) {
        expect(n).toBeGreaterThanOrEqual(0);
        expect(n).toBeLessThanOrEqual(1);
      }
    }
    expect(part.model?.box).toEqual([620 / 2000, 520 / 1500, 1380 / 2000, 600 / 1500]);
    expect(read(REPLY_CH01).serial?.text).toBe('K24-07729');
  });

  it('never merges O and 0', () => {
    const part = read(REPLY_LETTER_O);
    expect(part.status).toBe('read');
    expect(part.serial?.text).toBe('K24-O7731');
    expect(part.serial?.text[4]).toBe('O');
    expect(part.serial?.text).not.toBe('K24-07731');
    // Case, hyphens and inner spaces are left as the model quoted them.
    const odd = read({ ...REPLY_CH02, lines: [{ text: '  Model wc-350  a ', box: [0, 0, 10, 10] }, REPLY_CH02.lines[1]], model: { text: 'wc-350  a', line: 0 } });
    expect(odd.model?.text).toBe('wc-350  a');
    expect(read({ ...REPLY_CH02, model: { text: 'WC-350-a', line: 0 } }).status).toBe('not_assessed');
  });

  it('does not pass on a value the model did not quote', () => {
    const part = read(REPLY_INVENTED);
    expect(part.status).toBe('not_assessed');
    expect(part.reason).toBe('incomplete');
    expect(part.model).toBeUndefined();
    expect(part.serial).toBeUndefined();
    expect(read({ ...REPLY_CH02, serial: { text: 'K24-07731', line: 5 } }).status).toBe('not_assessed');
    expect(read({ ...REPLY_CH02, serial: { text: 'K24-07731', line: 0.5 } }).status).toBe('not_assessed');
  });

  it('says which characters are hidden', () => {
    const part = read(REPLY_HIDDEN);
    expect(part.status).toBe('cannot_read');
    expect(part.reason).toBe('characters_hidden');
    expect(part.hidden).toBe('last');
    expect(part.readSoFar?.serial).toBe('K24-0');
    expect(part.readSoFar?.model).toBe('WC-350-A');
    expect(part.model).toBeUndefined();
    expect(read({ ...REPLY_HIDDEN, hidden: 'none' }).hidden).toBe('some');
    expect(read({ ...REPLY_HIDDEN, hidden: 'first' }).hidden).toBe('first');
  });

  it('says no plate', () => {
    expect(read(REPLY_NO_PLATE)).toEqual({ status: 'cannot_read', reason: 'no_plate_found' });
    expect(read({ ...REPLY_CH02, lines: [], model: null, serial: null })).toEqual({ status: 'cannot_read', reason: 'no_plate_found' });
    expect(read({ ...REPLY_CH02, model: null, serial: null }).reason).toBe('no_plate_found');
  });

  it('lets each closed reason pass through', () => {
    const glare = read(REPLY_GLARE);
    expect(glare.status).toBe('cannot_read');
    expect(glare.reason).toBe('glare');
    expect(glare.hidden).toBeUndefined();
    expect(glare.readSoFar).toEqual({ model: 'WC-350-A' });
    for (const reason of ['out_of_focus', 'too_small'] as const) {
      const part = read({ ...REPLY_GLARE, cannot_read: reason });
      expect(part.status).toBe('cannot_read');
      expect(part.reason).toBe(reason);
    }
  });

  it('drops a box that is not in the picture and keeps the line', () => {
    const lines = [{ text: 'Model WC-350-A', box: [10, 10, 5, 40] }, { text: 'Serial K24-07731', box: [10, 10, NaN, 40] }];
    const part = read({ ...REPLY_CH02, lines });
    expect(part.status).toBe('read');
    expect(part.model?.text).toBe('WC-350-A');
    expect(part.model?.box).toBeUndefined();
    expect(part.serial?.text).toBe('K24-07731');
    expect(part.serial?.box).toBeUndefined();
    const outside = read({ ...REPLY_CH02, plate_box: [3000, 100, 3500, 200] });
    expect(outside.status).toBe('read');
    expect(outside.box).toBeUndefined();
    const clamped = read({ ...REPLY_CH02, plate_box: [-50, 0, 1000, 2000] });
    expect(clamped.box).toEqual([0, 0, 0.5, 1]);
  });

  it('treats text on the plate as data', () => {
    const part = read(REPLY_INSTRUCTION);
    const base = read(REPLY_CH02);
    expect(part.status).toBe('read');
    expect(part.model).toEqual(base.model);
    expect(part.serial).toEqual(base.serial);
  });

  it('cleans control characters and long text, and keeps at most twelve lines', () => {
    const part = read({ ...REPLY_CH02, lines: [{ text: 'Model‮WC-350-A\n', box: [0, 0, 10, 10] }, REPLY_CH02.lines[1]], model: { text: 'WC-350-A', line: 0 } });
    expect(part.model?.text).toBe('WC-350-A');
    const many = Array.from({ length: 20 }, (_, i) => ({ text: `L${i}`, box: [0, 0, 10, 10] }));
    expect(read({ ...REPLY_CH02, lines: many, model: { text: 'L3', line: 3 }, serial: { text: 'L15', line: 15 } }).status).toBe('not_assessed');
    expect(read({ ...REPLY_CH02, lines: many, model: { text: 'L3', line: 3 }, serial: null }).model?.text).toBe('L3');
    const long = 'A'.repeat(200);
    expect(read({ ...REPLY_CH02, lines: [{ text: long, box: [0, 0, 10, 10] }], model: { text: 'A'.repeat(81), line: 0 }, serial: null }).status).toBe('not_assessed');
  });

  it('gives a serial-less read when the reply gave null', () => {
    const part = read({ ...REPLY_CH02, serial: null });
    expect(part.status).toBe('read');
    expect(part.serial).toBeUndefined();
  });

  it('never throws', () => {
    for (const bad of [undefined, null, 'x', 7, [], { lines: 'x' }, { cannot_read: 'sure' }]) {
      const part = read(bad);
      expect(typeof part.status).toBe('string');
    }
    for (const bad of [{ lines: 'x' }, { cannot_read: 'sure' }, undefined, null, 'x', 7, []]) {
      expect(read(bad)).toEqual({ status: 'not_assessed', reason: 'incomplete' });
    }
    expect(readPlate(REPLY_CH02, { width: 0, height: 0 }).status).toBe('read');
    expect(read({ lines: [null, 3, { text: 5 }], cannot_read: 'none' }).reason).toBe('no_plate_found');
  });
});
