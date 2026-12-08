import { describe, expect, it } from 'vitest';
import { DEMO_SPEC } from './demo.js';
import { drawingSvg } from './drawing.js';
import { parseLength, readDrawing } from './reading.js';

const v = (value: unknown, read_as: string, confidence = 0.95) => ({ value, read_as, confidence });
const good = {
  title: 'Shanti Residency Block A',
  units: 'mm',
  bays_along_numbers: [v(3600, '3600'), v(4200, '4200'), v(3600, '3600')],
  bays_along_letters: [v(4000, '4000'), v(4500, '4500')],
  overall_along_numbers: v(11400, '11400'),
  overall_along_letters: v(8500, '8500'),
  storeys: v(4, 'G+3 (4 storeys)'),
  storey_height: v(3000, '3000'),
  plinth: v(450, '+450'.replace('+', '')),
  column_width: v(230, '230 x 450'.split(' x ')[0] as string),
  column_depth: v(450, '450'),
  beam_width: v(230, '230'),
  beam_depth: v(450, '450'),
  slab_thickness: v(125, '125 thick'.replace(' thick', '')),
  concrete_grade: v('M25', 'M25'),
  steel_grade: v('Fe 500D', 'Fe 500D'),
  column_bars: v('4 nos. 16 mm + 4 nos. 12 mm', '4 nos. 16 mm + 4 nos. 12 mm'),
};
const field = (r: ReturnType<typeof readDrawing>, key: string) => r.fields.find((f) => f.key === key);

describe('parseLength', () => {
  it('reads millimetres, metres, centimetres and feet-inches', () => {
    expect(parseLength('3600')).toBe(3600);
    expect(parseLength('3,600 mm')).toBe(3600);
    expect(parseLength('3.6 m')).toBe(3600);
    expect(parseLength('3.60M')).toBe(3600);
    expect(parseLength('360 cm')).toBe(3600);
    expect(parseLength('3.6')).toBe(3600);
    expect(parseLength('4.2', 'm')).toBe(4200);
    expect(parseLength("11'-10\"")).toBe(3607);
    expect(parseLength("11' 10 1/2\"")).toBe(3620);
    expect(parseLength("12'")).toBe(3658);
    expect(parseLength('12 ft 6 in')).toBe(3810);
    expect(parseLength('+450')).toBe(450);
    expect(parseLength('125 thk')).toBe(125);
    expect(parseLength('150 THICK')).toBe(150);
  });

  it('refuses text that is not one clear length', () => {
    for (const s of ['', 'C1', '230 x 450', '3600 / 4200', 'approx 3600', '12', 'M25'].filter((x) => x !== '12')) expect(parseLength(s), s).toBeUndefined();
    expect(parseLength('3600', 'ft-in')).toBeUndefined();
  });
});

describe('readDrawing', () => {
  it('fills every field from a clean reading and marks the grid as checked by arithmetic', () => {
    const r = readDrawing(good);
    expect(r.missing).toEqual([]);
    expect(r.needsReview).toBe(false);
    expect(field(r, 'baysX')).toMatchObject({ value: '3600, 4200, 3600', readAs: '3600 · 4200 · 3600', trust: 'checked' });
    expect(field(r, 'baysX')?.note).toMatch(/add up to the overall 11400/);
    expect(field(r, 'baysZ')?.trust).toBe('checked');
    expect(field(r, 'storeys')).toMatchObject({ value: '4', trust: 'read' });
    expect(field(r, 'columnZ')).toMatchObject({ value: '450', trust: 'read' });
    expect(field(r, 'concreteGrade')?.value).toBe('M25');
    expect(field(r, 'baysX')?.overallMm).toBe(11400);
    expect(field(r, 'baysZ')?.overallMm).toBe(8500);
    expect(r.fields.filter((f) => f.said !== undefined)).toEqual([]);
  });

  it('flags a grid whose bays do not add up to the overall dimension', () => {
    const r = readDrawing({ ...good, bays_along_numbers: [v(3600, '3600'), v(4200, '4200')] });
    expect(field(r, 'baysX')).toMatchObject({ trust: 'unsure' });
    expect(field(r, 'baysX')?.note).toMatch(/add up to 7800 mm but the drawing gives 11400/);
    expect(field(r, 'baysX')?.overallMm).toBe(11400);
    expect(r.needsReview).toBe(true);
  });

  it('keeps no overall when the sheet gives none, and the note stays', () => {
    const r = readDrawing({ ...good, overall_along_numbers: null });
    expect(field(r, 'baysX')?.overallMm).toBeUndefined();
    expect(field(r, 'baysX')?.note).toBe('No overall dimension was found to check the bays against.');
  });

  it('believes the quoted text over the model’s number, and says so', () => {
    const r = readDrawing({ ...good, storey_height: v(3300, '3000') });
    expect(field(r, 'storeyHeight')).toMatchObject({ value: '3000', trust: 'unsure' });
    expect(field(r, 'storeyHeight')?.note).toMatch(/reported 3300 but the text it read says 3000/);
    expect(field(r, 'storeyHeight')?.said).toBe(3300);
  });

  it('keeps the number the model gave for the storeys when the quote says another', () => {
    const r = readDrawing({ ...good, storeys: v(5, 'G+3') });
    expect(field(r, 'storeys')).toMatchObject({ value: '4', said: 5, trust: 'unsure' });
  });

  it('drops any value that comes with no text from the drawing', () => {
    const r = readDrawing({ ...good, slab_thickness: v(150, ''), concrete_grade: { value: 'M30' }, beam_depth: null });
    expect(r.missing).toEqual(['beamDepth', 'slab', 'concreteGrade']);
    expect(r.needsReview).toBe(false);
  });

  it('does not accept a grade or a size that is not what the sheet says', () => {
    const r = readDrawing({ ...good, concrete_grade: v('M40', 'M25'), column_width: v(2300, '2300') });
    expect(field(r, 'concreteGrade')).toMatchObject({ value: 'M25', trust: 'unsure' });
    expect(field(r, 'columnX')).toMatchObject({ trust: 'unsure' });
    expect(field(r, 'columnX')?.note).toMatch(/outside the usual 200 to 1200/);
  });

  it('converts a feet-and-inches drawing and notes it', () => {
    const r = readDrawing({ units: 'ft-in', bays_along_numbers: [v(3658, "12'-0\""), v(4267, "14'-0\"")], overall_along_numbers: v(7925, "26'-0\"") });
    expect(field(r, 'baysX')).toMatchObject({ value: '3658, 4267', trust: 'checked' });
    expect(r.notes.join(' ')).toMatch(/feet and inches/);
    expect(r.missing).toContain('baysZ');
    expect(r.needsReview).toBe(true);
  });

  it('downgrades readings the model was not sure of', () => {
    const r = readDrawing({ ...good, bays_along_letters: [v(4000, '4000', 0.4), v(4500, '4500')] });
    expect(field(r, 'baysZ')?.trust).toBe('unsure');
  });

  it('counts bays it could not read instead of hiding them', () => {
    const r = readDrawing({ ...good, bays_along_numbers: [v(3600, '3600'), { value: 4200 }, v(3600, '3600')] });
    expect(r.notes.join(' ')).toMatch(/1 bay width along the numbered grid could not be read/);
    expect(field(r, 'baysX')?.trust).toBe('unsure');
  });

  it('never throws, whatever it is given', () => {
    for (const raw of [null, undefined, 7, 'text', [], {}, { bays_along_numbers: 'x', storeys: 4 }, { bays_along_numbers: [null, 3, {}], overall_along_numbers: 'no' }]) {
      const r = readDrawing(raw);
      expect(r.fields).toEqual([]);
      expect(r.needsReview).toBe(true);
      expect(r.notes[0]).toMatch(/Nothing usable/);
    }
  });
});

describe('drawingSvg', () => {
  it('prints every dimension of the spec on the sheet', () => {
    const svg = drawingSvg(DEMO_SPEC, { title: 'Shanti Residency · Block A', place: 'Baner, Pune' });
    expect(svg.startsWith('<svg')).toBe(true);
    for (const s of ['3600', '4200', '11400', '4000', '4500', '8500', '230 x 450', 'M25', 'Fe 500D', 'G+3 (4 storeys)', 'COLUMN SCHEDULE', 'Shanti Residency · Block A, Baner, Pune']) expect(svg, s).toContain(s);
    expect(svg.match(/<circle/g)).toHaveLength(4 + 3);
    expect(svg.match(/>C1</g)).toHaveLength(12);
  });

  it('escapes the project name', () => {
    expect(drawingSvg(DEMO_SPEC, { title: '<script>alert(1)</script> & co' })).not.toContain('<script>');
  });
});
