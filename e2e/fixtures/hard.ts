/**
 * Test answers, composed in the design kit for a view that covers every state. Not a recording of a model. They are written into
 * the test server's stored record under the model name e2e-fixture.
 */
import type { Answer, AnswerSet } from '../seed';

const NOT_ASSESSED: Answer = { status: 'not_assessed', confidence: 0, note: '', secondLook: 'none' };

/** The 39 elements the three failed first-look calls left without an answer. */
const NO_ANSWER = [
  'GRD-S1-B1-C1',
  'GRD-S1-C2-C3',
  'GRD-S1-A1-B1',
  'GRD-S1-A2-A3',
  'GRD-S1-A3-A4',
  'COL-S2-C1',
  'COL-S1-C2',
  'COL-S0-C2',
  'COL-S2-C3',
  'COL-S2-B2',
  'COL-S2-A1',
  'COL-S0-C4',
  'COL-S2-A3',
  'COL-S0-B4',
  'COL-S1-B4',
  'COL-S2-A4',
  'BM-S1-C1-C2',
  'BM-S0-C1-C2',
  'BM-S0-C3-C4',
  'BM-S0-B4-C4',
  'BM-S1-B4-C4',
  'SLB-S0-B1',
  'SLB-S1-B1',
  'SLB-S0-B2',
  'SLB-S1-B3',
  'SLB-S1-A2',
  'SLB-S0-A3',
  'STB-S2-C2',
  'STB-S2-C3',
  'STB-S2-C4',
  'STB-S2-B4',
  'STB-S2-A4',
  'PRP-S2-A1',
  'PB-C1-C2',
  'PB-C2-C3',
  'PB-A4-B4',
  'CHJ-S0-C3-C4',
  'WAL-S0-C2-C3',
  'WAL-S0-C3-C4',
] as const;

/**
 * The hard case on view P4: seven elements that differ, three that cannot be judged, one pass at low confidence and 39 not
 * assessed, because three of five first-look calls got no answer. Every other element in view is a plain pass.
 */
export const HARD: AnswerSet = {
  name: 'hard case, P4',
  photo: 'P4',
  other: { status: 'as_designed', confidence: 0.9, note: 'inside the outline', secondLook: 'none' },
  named: {
    'GRD-S1-C1-C2': { status: 'missing', confidence: 0.91, note: 'no guardrail between these two columns', secondLook: 'agreed' },
    'GRD-S1-A4-B4': { status: 'missing', confidence: 0.94, note: 'slab edge open along this side, no rail or posts', secondLook: 'agreed' },
    'COL-S2-B3': { status: 'missing', confidence: 0.92, note: 'no column at this position on the slab', secondLook: 'agreed' },
    'COL-S1-A4': { status: 'shifted', confidence: 0.71, note: 'column stands beside the outline, not inside it', secondLook: 'agreed', offsetCm: 40, direction: 'left' },
    'BM-S1-C2-C3': { status: 'different', confidence: 0.66, note: 'beam looks shallower than the outline', secondLook: 'agreed' },
    'SLB-S1-B2': { status: 'missing', confidence: 0.89, note: 'open bay, the floor below is visible through it', secondLook: 'agreed' },
    'WAL-S0-C1-C2': { status: 'missing', confidence: 0.62, note: 'wall panel not visible behind the scaffold', secondLook: 'agreed' },
    'STB-S2-B1': { status: 'cannot_judge', confidence: 0.5, note: 'too small in this picture to tell', secondLook: 'none' },
    'STB-S2-A1': { status: 'cannot_judge', confidence: 0.58, note: 'first look saw no bars, the wider look could not tell', secondLook: 'unsure' },
    'STB-S2-A2': { status: 'cannot_judge', confidence: 0.5, note: 'too small in this picture to tell', secondLook: 'none' },
    'STB-S2-B2': { status: 'as_designed', confidence: 0.55, note: 'partly hidden, looks present', secondLook: 'none' },
    ...Object.fromEntries(NO_ANSWER.map((id) => [id, NOT_ASSESSED])),
  },
  table: {
    'guardrail/missing': {
      severity: 'high',
      why: 'An open slab edge with no guardrail is a fall from height. Stop work near that edge until it is protected.',
      reference: 'IS 4912:1978 (floor and wall openings, railings and toe boards); BOCW Central Rules, 1998',
    },
    'column/missing': {
      severity: 'high',
      why: 'A column that is not there leaves the beams and slab above it without their support. Stop loading that bay until the structural engineer has seen it.',
      reference: 'IS 456:2000 (plain and reinforced concrete); IS 13920:2016 (ductile detailing)',
    },
    'column/shifted': {
      severity: 'high',
      why: 'A column off its grid line loads the footing and the beams off-centre, and the column above may not sit on it. The structural engineer must check it before the next lift.',
      reference: 'IS 456:2000 (plain and reinforced concrete); IS 13920:2016 (ductile detailing)',
    },
    'beam/different': {
      severity: 'high',
      why: 'Beam depth sets its strength and stiffness. A shallower beam carries less and deflects more.',
      reference: 'IS 456:2000 (plain and reinforced concrete); IS 13920:2016 (ductile detailing)',
    },
    'slab/missing': {
      severity: 'high',
      why: 'An uncast bay is a floor opening people can fall through, and a cold joint when it is cast later. Barricade it now.',
      reference: 'IS 456:2000 (plain and reinforced concrete)',
    },
    'wall/missing': {
      severity: 'medium',
      why: 'This panel is on the programme as built. Services, plaster and windows that follow it are held up.',
      reference: 'IS 2212:1991 (brickwork); IS 1905:1987 (unreinforced masonry)',
    },
    'starter_bars/cannot_judge': {
      severity: 'medium',
      why: 'Starter bars are the connection to the next lift of the column. The photo did not show it clearly enough to judge.',
      reference: 'IS 456:2000 (laps and development length); IS 13920:2016 (lap locations)',
    },
    'guardrail/not_assessed': {
      severity: 'none',
      why: 'The model gave no answer for this element. Check it by eye.',
      reference: '',
    },
    'column/not_assessed': {
      severity: 'none',
      why: 'The model gave no answer for this element. Check it by eye.',
      reference: '',
    },
    'beam/not_assessed': {
      severity: 'none',
      why: 'The model gave no answer for this element. Check it by eye.',
      reference: '',
    },
    'slab/not_assessed': {
      severity: 'none',
      why: 'The model gave no answer for this element. Check it by eye.',
      reference: '',
    },
    'starter_bars/not_assessed': {
      severity: 'none',
      why: 'The model gave no answer for this element. Check it by eye.',
      reference: '',
    },
    'props/not_assessed': {
      severity: 'none',
      why: 'The model gave no answer for this element. Check it by eye.',
      reference: '',
    },
    'plinth_beam/not_assessed': {
      severity: 'none',
      why: 'The model gave no answer for this element. Check it by eye.',
      reference: '',
    },
    'chajja/not_assessed': {
      severity: 'none',
      why: 'The model gave no answer for this element. Check it by eye.',
      reference: '',
    },
    'wall/not_assessed': {
      severity: 'none',
      why: 'The model gave no answer for this element. Check it by eye.',
      reference: '',
    },
  },
  record: {
    // what the check writes when three of five first-look calls fail (server/check.ts): two kinds of failure, 39 elements without an answer
    modelFailures: [
      { outcome: 'busy', message: 'The model is busy (503).', calls: 2, elements: 26 },
      { outcome: 'timeout', message: 'The model did not answer in time.', seconds: 120, calls: 1, elements: 13 },
    ],
    firstLooks: { calls: 5, failed: 3 },
    warnings: [
      'The model did not answer 3 of 5 calls; the elements in them are shown as “Not assessed”.',
      '39 elements were not answered and are shown as “not assessed”.',
    ],
  },
};

/** The eleven that need a person in the order the check lists them: the deviations worst first, the three that cannot be judged, the low pass last. */
export const HARD_REVIEW = [
  'BM-S1-C2-C3',
  'COL-S1-A4',
  'SLB-S1-B2',
  'GRD-S1-C1-C2',
  'COL-S2-B3',
  'GRD-S1-A4-B4',
  'WAL-S0-C1-C2',
  'STB-S2-B1',
  'STB-S2-A2',
  'STB-S2-A1',
  'STB-S2-B2',
] as const;
