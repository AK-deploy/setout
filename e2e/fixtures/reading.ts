/**
 * Readings made by the product's reader code on two sample sheets, served to the page by a test. The model name is e2e-fixture;
 * seconds and cost are 0 because no call was made.
 *
 * The readings are `drawingReading.mixed` and `drawingReading.clean` of the design kit's data.json. Two fields the reader's code
 * also sets are added from the same data, where the kit's own note says them: `overallMm` on a bay field (the overall figure
 * printed on the sheet: 11400 on the numbered grid, and 8500 on the lettered grid of the clean sheet, whose notes say so; the mixed
 * sheet gives no overall on the lettered grid) and `said` on the floor height of the mixed sheet (the note says the model reported 3300).
 */
import type { DrawingReading } from '../../shared/reading';
import { FIXTURE_MODEL } from '../env';

/** The body of a reply of `POST /api/drawings/read`. */
export interface ReadReply {
  reading: DrawingReading;
  model: string;
  seconds: number;
  costInr: number;
}

/** A sheet with values to check: a chain of bays that does not add up, a floor height the model and its quote disagree on, a steel grade, and a slab thickness that could not be read. */
export const MIXED: ReadReply = {
  reading: {
    title: 'Shanti Residency · Block A',
    units: 'unknown',
    fields: [
      {
        key: 'baysX',
        label: 'Bay widths along the numbered grid',
        value: '3600, 4200',
        readAs: '3600 · 4200',
        trust: 'unsure',
        note: 'The bays add up to 7800 mm but the drawing gives 11400 mm overall. A bay was misread or missed.',
        overallMm: 11400,
      },
      {
        key: 'baysZ',
        label: 'Bay widths along the lettered grid',
        value: '4000, 4500',
        readAs: '4000 · 4500',
        trust: 'read',
        note: 'No overall dimension was found to check the bays against.',
      },
      {
        key: 'storeyHeight',
        label: 'Floor to floor height',
        value: '3000',
        readAs: '3000',
        trust: 'unsure',
        note: 'The model reported 3300 but the text it read says 3000. The text is used; check it.',
        said: 3300,
      },
      {
        key: 'plinth',
        label: 'Plinth height',
        value: '450',
        readAs: '+450',
        trust: 'read',
      },
      {
        key: 'columnX',
        label: 'Column size along the numbered grid',
        value: '230',
        readAs: '230',
        trust: 'read',
      },
      {
        key: 'columnZ',
        label: 'Column size along the lettered grid',
        value: '450',
        readAs: '450',
        trust: 'read',
      },
      {
        key: 'beamWidth',
        label: 'Beam width',
        value: '230',
        readAs: '230',
        trust: 'read',
      },
      {
        key: 'beamDepth',
        label: 'Beam depth',
        value: '450',
        readAs: '450',
        trust: 'read',
      },
      {
        key: 'storeys',
        label: 'Number of storeys',
        value: '4',
        readAs: 'G+3 (4 storeys)',
        trust: 'read',
      },
      {
        key: 'concreteGrade',
        label: 'Concrete grade',
        value: 'M25',
        readAs: 'M25',
        trust: 'read',
      },
      {
        key: 'steelGrade',
        label: 'Steel grade',
        value: 'Fe 500',
        readAs: 'Fe 500D',
        trust: 'unsure',
        note: 'Check this against the schedule on the drawing.',
      },
      {
        key: 'columnBars',
        label: 'Column main bars',
        value: '4 nos. 16 mm + 4 nos. 12 mm',
        readAs: '4 nos. 16 mm + 4 nos. 12 mm',
        trust: 'read',
      },
    ],
    missing: [
      'slab',
    ],
    notes: [
      'The drawing does not say what its units are. Lengths were read as millimetres unless written otherwise.',
      'The model could not read: slab thickness is smudged',
    ],
    needsReview: true,
  },
  model: FIXTURE_MODEL,
  seconds: 0,
  costInr: 0,
};

/** A sheet read cleanly: thirteen values, nothing unsure, both chains of bays closed against the overall on the sheet. */
export const CLEAN: ReadReply = {
  reading: {
    title: 'Shanti Residency · Block A',
    units: 'mm',
    fields: [
      {
        key: 'baysX',
        label: 'Bay widths along the numbered grid',
        value: '3600, 4200, 3600',
        readAs: '3600 · 4200 · 3600',
        trust: 'checked',
        note: 'The bays add up to the overall 11400 mm printed on the drawing.',
        overallMm: 11400,
      },
      {
        key: 'baysZ',
        label: 'Bay widths along the lettered grid',
        value: '4000, 4500',
        readAs: '4000 · 4500',
        trust: 'checked',
        note: 'The bays add up to the overall 8500 mm printed on the drawing.',
        overallMm: 8500,
      },
      {
        key: 'storeyHeight',
        label: 'Floor to floor height',
        value: '3000',
        readAs: '3000',
        trust: 'read',
      },
      {
        key: 'plinth',
        label: 'Plinth height',
        value: '450',
        readAs: '+450',
        trust: 'read',
      },
      {
        key: 'columnX',
        label: 'Column size along the numbered grid',
        value: '230',
        readAs: '230',
        trust: 'read',
      },
      {
        key: 'columnZ',
        label: 'Column size along the lettered grid',
        value: '450',
        readAs: '450',
        trust: 'read',
      },
      {
        key: 'beamWidth',
        label: 'Beam width',
        value: '230',
        readAs: '230',
        trust: 'read',
      },
      {
        key: 'beamDepth',
        label: 'Beam depth',
        value: '450',
        readAs: '450',
        trust: 'read',
      },
      {
        key: 'slab',
        label: 'Slab thickness',
        value: '125',
        readAs: '125 thick',
        trust: 'read',
      },
      {
        key: 'storeys',
        label: 'Number of storeys',
        value: '4',
        readAs: 'G+3 (4 storeys)',
        trust: 'read',
      },
      {
        key: 'concreteGrade',
        label: 'Concrete grade',
        value: 'M25',
        readAs: 'M25',
        trust: 'read',
      },
      {
        key: 'steelGrade',
        label: 'Steel grade',
        value: 'Fe 500D',
        readAs: 'Fe 500D',
        trust: 'read',
      },
      {
        key: 'columnBars',
        label: 'Column main bars',
        value: '4 nos. 16 mm + 4 nos. 12 mm',
        readAs: '4 nos. 16 mm + 4 nos. 12 mm',
        trust: 'read',
      },
    ],
    missing: [],
    notes: [],
    needsReview: false,
  },
  model: FIXTURE_MODEL,
  seconds: 0,
  costInr: 0,
};
