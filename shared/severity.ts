import { type ElementKind, type EquipmentKind, type StructureKind, isEquipmentKind } from './types.js';
import { type FindingStatus, type Severity, isDeviation } from './findings.js';

/**
 * How much a deviation on each kind of element matters. This table, not the model, sets the
 * severity shown to the engineer. References name the Indian Standard that governs the element;
 * they point the reader to the right document and are not a clause-by-clause compliance check.
 */
export interface Rule {
  severity: Severity;
  reference: string;
  why: Partial<Record<FindingStatus, string>> & { default: string };
}

export const RULES: Record<StructureKind, Rule> = {
  column: {
    severity: 'high',
    reference: 'IS 456:2000 (plain and reinforced concrete); IS 13920:2016 (ductile detailing)',
    why: {
      missing: 'A column that is not there leaves the beams and slab above it without their support. Stop loading that bay until the structural engineer has seen it.',
      shifted: 'A column off its grid line loads the footing and the beams off-centre, and the column above may not sit on it. The structural engineer must check it before the next lift.',
      different: 'A column cast to a different size changes how much load it can carry.',
      default: 'Columns carry the building. Any doubt about one goes to the structural engineer.',
    },
  },
  beam: {
    severity: 'high',
    reference: 'IS 456:2000 (plain and reinforced concrete); IS 13920:2016 (ductile detailing)',
    why: {
      missing: 'A missing beam leaves the slab edge unsupported and breaks the frame.',
      shifted: 'A beam off its line no longer frames into the column as designed.',
      different: 'Beam depth sets its strength and stiffness. A shallower beam carries less and deflects more.',
      default: 'Beams carry the slab to the columns. Have the structural engineer check any deviation.',
    },
  },
  plinth_beam: {
    severity: 'high',
    reference: 'IS 456:2000 (plain and reinforced concrete)',
    why: {
      missing: 'Plinth beams tie the columns together at ground level and carry the ground-floor walls.',
      default: 'Plinth beams tie the columns together and carry the walls above them.',
    },
  },
  slab: {
    severity: 'high',
    reference: 'IS 456:2000 (plain and reinforced concrete)',
    why: {
      missing: 'An uncast bay is a floor opening people can fall through, and a cold joint when it is cast later. Barricade it now.',
      different: 'Slab thickness and level set its strength and the finished floor level.',
      default: 'The slab is the working floor. Deviations affect both strength and safety on that level.',
    },
  },
  starter_bars: {
    severity: 'high',
    reference: 'IS 456:2000 (laps and development length); IS 13920:2016 (lap locations)',
    why: {
      missing: 'Without starter bars of the right length, the next lift of the column cannot be lapped to this one.',
      different: 'Starter bars that are too short or bent out of line weaken the column joint above.',
      default: 'Starter bars are the connection to the next lift of the column.',
    },
  },
  guardrail: {
    severity: 'high',
    reference: 'IS 4912:1978 (floor and wall openings, railings and toe boards); BOCW Central Rules, 1998',
    why: {
      missing: 'An open slab edge with no guardrail is a fall from height. Stop work near that edge until it is protected.',
      different: 'A guardrail without a mid rail or toe board lets people and material through.',
      default: 'Edge protection keeps people from falling off the working slab.',
    },
  },
  scaffold: {
    severity: 'high',
    reference: 'IS 3696 (Part 1):1987 (safety code for scaffolds); BOCW Central Rules, 1998',
    why: {
      missing: 'Work on this face needs a safe access scaffold. Do not work from ladders or the slab edge in its place.',
      different: 'A scaffold with missing platforms, ties or bracing can fail under the people on it.',
      default: 'People work at height from this scaffold. It must be complete and tied to the structure.',
    },
  },
  props: {
    severity: 'high',
    reference: 'IS 14687:1999 (falsework for concrete structures)',
    why: {
      missing: 'Without props under it, shuttering cannot take the weight of wet concrete. Do not pour.',
      different: 'Props that are spaced too far apart or left unbraced can buckle during the pour.',
      default: 'Props and shuttering hold the wet concrete until it can carry itself.',
    },
  },
  wall: {
    severity: 'medium',
    reference: 'IS 2212:1991 (brickwork); IS 1905:1987 (unreinforced masonry)',
    why: {
      missing: 'This panel is on the programme as built. Services, plaster and windows that follow it are held up.',
      different: 'An opening in the wrong place or of the wrong size means breaking and rebuilding the brickwork.',
      default: 'Brick infill sets the openings for doors, windows and services.',
    },
  },
  chajja: {
    severity: 'medium',
    reference: 'IS 456:2000 (plain and reinforced concrete)',
    why: {
      missing: 'A chajja is a cantilever cast with the lintel. Adding it later needs bars drilled and grouted in.',
      default: 'The chajja keeps rain and sun off the window below it.',
    },
  },
};

export interface Assessment {
  severity: Severity;
  why: string;
  reference: string;
}

/** Severity, the reason it matters and the governing standard, for one finding. */
export function assess(kind: ElementKind | EquipmentKind, status: FindingStatus): Assessment {
  // Equipment gets no severity, reason or standard: none is written for it.
  if (isEquipmentKind(kind)) return { severity: 'none', why: '', reference: '' };
  const rule = RULES[kind];
  if (status === 'as_designed') return { severity: 'none', why: '', reference: '' };
  if (status === 'not_assessed') {
    return { severity: 'none', why: 'The model gave no answer for this element. Check it by eye.', reference: '' };
  }
  if (status === 'cannot_judge') {
    // An unsure answer on a critical element still deserves a look, one level down.
    const severity: Severity = rule.severity === 'high' ? 'medium' : 'low';
    return { severity, why: `${rule.why.default} The photo did not show it clearly enough to judge.`, reference: rule.reference };
  }
  const why = (isDeviation(status) && rule.why[status]) || rule.why.default;
  return { severity: rule.severity, why, reference: rule.reference };
}

/** Kinds that are checked first when there are more visible elements than marks. */
export const PRIORITY: Record<ElementKind | EquipmentKind, number> = {
  guardrail: 0,
  column: 1,
  beam: 2,
  slab: 3,
  starter_bars: 4,
  props: 5,
  scaffold: 6,
  plinth_beam: 7,
  chajja: 8,
  wall: 9,
  pad: 10,
  unit: 11,
};

export const KIND_LABEL: Record<ElementKind | EquipmentKind, string> = {
  column: 'Column',
  beam: 'Beam',
  plinth_beam: 'Plinth beam',
  slab: 'Slab',
  wall: 'Brick wall',
  chajja: 'Chajja',
  starter_bars: 'Starter bars',
  guardrail: 'Edge guardrail',
  scaffold: 'Scaffold',
  props: 'Props and shuttering',
  pad: 'Equipment pad',
  unit: 'Unit',
};
