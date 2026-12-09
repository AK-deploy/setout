/**
 * Test answers, composed in the design kit after the one measured run. Not a recording of a model. They are written into the
 * test server's stored record under the model name e2e-fixture.
 */
import type { AnswerSet } from '../seed';

/** The same answer for every element a fixture does not name: seen built, inside the outline. */
const PLAIN_PASS = { status: 'as_designed', confidence: 0.9, note: 'inside the outline', secondLook: 'none' } as const;

/** The measured run on view P1: five planted defects caught, three passed wrongly at 0.95, no false alarm. */
export const MEASURED: AnswerSet = {
  name: 'measured, P1',
  photo: 'P1',
  other: PLAIN_PASS,
  named: {
    'SLB-S1-B2': { status: 'missing', confidence: 0.9, note: 'beams on all four sides with open space between them, no slab', secondLook: 'agreed' },
    'GRD-S1-C1-C2': { status: 'missing', confidence: 0.93, note: 'open slab edge here, no posts or rails', secondLook: 'agreed' },
    'STB-S2-B3': { status: 'missing', confidence: 0.95, note: 'empty space above the guardrail, no starter bars', secondLook: 'agreed' },
    'COL-S2-B3': { status: 'missing', confidence: 0.96, note: 'no column inside the outline, sky and the far guardrail show through', secondLook: 'agreed' },
    'CHJ-S0-C2-C3': { status: 'missing', confidence: 0.88, note: 'plain brickwork above the window, nothing projecting', secondLook: 'agreed' },
    'COL-S0-C2': { status: 'as_designed', confidence: 0.95, note: 'inside the outline', secondLook: 'none' },
    'BM-S1-C2-C3': { status: 'as_designed', confidence: 0.95, note: 'inside the outline', secondLook: 'none' },
    'COL-S1-A4': { status: 'as_designed', confidence: 0.95, note: 'inside the outline', secondLook: 'none' },
  },
  table: {
    'slab/missing': {
      severity: 'high',
      why: 'An uncast bay is a floor opening people can fall through, and a cold joint when it is cast later. Barricade it now.',
      reference: 'IS 456:2000 (plain and reinforced concrete)',
    },
    'guardrail/missing': {
      severity: 'high',
      why: 'An open slab edge with no guardrail is a fall from height. Stop work near that edge until it is protected.',
      reference: 'IS 4912:1978 (floor and wall openings, railings and toe boards); BOCW Central Rules, 1998',
    },
    'starter_bars/missing': {
      severity: 'high',
      why: 'Without starter bars of the right length, the next lift of the column cannot be lapped to this one.',
      reference: 'IS 456:2000 (laps and development length); IS 13920:2016 (lap locations)',
    },
    'column/missing': {
      severity: 'high',
      why: 'A column that is not there leaves the beams and slab above it without their support. Stop loading that bay until the structural engineer has seen it.',
      reference: 'IS 456:2000 (plain and reinforced concrete); IS 13920:2016 (ductile detailing)',
    },
    'chajja/missing': {
      severity: 'medium',
      why: 'A chajja is a cantilever cast with the lintel. Adding it later needs bars drilled and grouted in.',
      reference: 'IS 456:2000 (plain and reinforced concrete)',
    },
  },
};

/** The five elements that need a person, worst first (51, 2, 56, 19, 68 of the kit's measured check). */
export const REVIEW_ORDER = ['SLB-S1-B2', 'GRD-S1-C1-C2', 'STB-S2-B3', 'COL-S2-B3', 'CHJ-S0-C2-C3'] as const;

/** A check on view P2 where every element in view is passed: nothing for a person to review. */
export const ALL_PASS: AnswerSet = {
  name: 'all pass, P2',
  photo: 'P2',
  other: PLAIN_PASS,
  named: {},
  table: {},
};

/** The eleven elements of DEMO_DEFECTS (shared/demo.ts), in its order. The static check holds this list equal to it. */
export const PLANTED: readonly string[] = [
  'COL-S2-B3',
  'COL-S0-C2',
  'BM-S1-C2-C3',
  'GRD-S1-C1-C2',
  'GRD-S1-A4-B4',
  'SLB-S1-B2',
  'WAL-S0-A2-A3',
  'CHJ-S0-C2-C3',
  'STB-S2-A1',
  'COL-S1-A4',
  'STB-S2-B3',
];
