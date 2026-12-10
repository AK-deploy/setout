import { LOOK_STATUSES } from '../../shared/repair.js';

/** The shape of a model's answer, written once. `toGemini` and `toAnthropic` turn it into each provider's own form. */
export type Schema =
  | { type: 'object'; properties: Record<string, Schema>; required: readonly string[]; nullable?: true; ordered?: true }
  | { type: 'array'; items: Schema; nullable?: true }
  | { type: 'string'; enum?: readonly string[]; nullable?: true }
  | { type: 'number' | 'integer' | 'boolean'; nullable?: true };

const FINDING_SCHEMA: Schema = {
  type: 'object',
  properties: {
    mark: { type: 'integer' },
    design_shows: { type: 'string' },
    site_shows: { type: 'string' },
    status: { type: 'string', enum: [...LOOK_STATUSES] },
    confidence: { type: 'number' },
  },
  required: ['mark', 'design_shows', 'site_shows', 'status', 'confidence'],
  ordered: true,
};

export const FINDINGS_SCHEMA: Schema = {
  type: 'object',
  properties: { findings: { type: 'array', items: FINDING_SCHEMA } },
  required: ['findings'],
};

const LENGTH: Schema = {
  type: 'object',
  properties: { value: { type: 'number' }, read_as: { type: 'string' }, confidence: { type: 'number' } },
  required: ['value', 'read_as', 'confidence'],
};
const WORDS: Schema = {
  type: 'object',
  properties: { value: { type: 'string' }, read_as: { type: 'string' }, confidence: { type: 'number' } },
  required: ['value', 'read_as', 'confidence'],
};
const BAY: Schema = {
  type: 'object',
  properties: { between: { type: 'string' }, value: { type: 'number' }, read_as: { type: 'string' }, confidence: { type: 'number' } },
  required: ['between', 'value', 'read_as', 'confidence'],
};

/**
 * Every field is required and none is a choice with null: a structured-output schema is compiled into a
 * grammar, each optional field roughly doubles it and each union adds more, and the API refuses a schema
 * that grows too large (the drawing schema with 13 optional, nullable values was refused). A value that is
 * not on the sheet comes back with an empty "read_as", which code reads as not read.
 */
const DRAWING_SCHEMA: Schema = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    units: { type: 'string', enum: ['mm', 'm', 'cm', 'ft-in', 'unknown'] },
    bays_along_numbers: { type: 'array', items: BAY },
    bays_along_letters: { type: 'array', items: BAY },
    overall_along_numbers: LENGTH,
    overall_along_letters: LENGTH,
    storeys: LENGTH,
    storey_height: LENGTH,
    plinth: LENGTH,
    column_width: LENGTH,
    column_depth: LENGTH,
    beam_width: LENGTH,
    beam_depth: LENGTH,
    slab_thickness: LENGTH,
    concrete_grade: WORDS,
    steel_grade: WORDS,
    column_bars: WORDS,
    could_not_read: { type: 'array', items: { type: 'string' } },
  },
  required: [
    'title',
    'units',
    'bays_along_numbers',
    'bays_along_letters',
    'overall_along_numbers',
    'overall_along_letters',
    'storeys',
    'storey_height',
    'plinth',
    'column_width',
    'column_depth',
    'beam_width',
    'beam_depth',
    'slab_thickness',
    'concrete_grade',
    'steel_grade',
    'column_bars',
    'could_not_read',
  ],
};

export const TEXT_SCHEMAS = {
  issue: {
    type: 'object',
    properties: {
      title: { type: 'string' },
      location: { type: 'string' },
      description: { type: 'string' },
      action: { type: 'string' },
    },
    required: ['title', 'location', 'description', 'action'],
  },
  report: {
    type: 'object',
    properties: {
      headline: { type: 'string' },
      safety: { type: 'array', items: { type: 'string' } },
      deviations: { type: 'array', items: { type: 'string' } },
      progress: { type: 'array', items: { type: 'string' } },
      actions: { type: 'array', items: { type: 'string' } },
    },
    required: ['headline', 'safety', 'deviations', 'progress', 'actions'],
  },
  drawing: DRAWING_SCHEMA,
  answer: {
    type: 'object',
    properties: {
      answer: { type: 'string' },
      cited: { type: 'array', items: { type: 'string' } },
      unknown: { type: 'boolean' },
    },
    required: ['answer', 'cited', 'unknown'],
  },
} satisfies Record<string, Schema>;

const GEMINI_TYPES = { object: 'OBJECT', array: 'ARRAY', string: 'STRING', number: 'NUMBER', integer: 'INTEGER', boolean: 'BOOLEAN' } as const;

/** The schema as the Gemini SDK takes it: capital type names, `nullable` kept, `propertyOrdering` where `ordered` is set. */
export function toGemini(schema: Schema): unknown {
  const out: Record<string, unknown> = { type: GEMINI_TYPES[schema.type] };
  if (schema.type === 'object') {
    out.properties = Object.fromEntries(Object.entries(schema.properties).map(([key, child]) => [key, toGemini(child)]));
    out.required = [...schema.required];
    if (schema.ordered) out.propertyOrdering = Object.keys(schema.properties);
  } else if (schema.type === 'array') {
    out.items = toGemini(schema.items);
  } else if (schema.type === 'string' && schema.enum) {
    out.enum = [...schema.enum];
  }
  if (schema.nullable) out.nullable = true;
  return out;
}

/** The schema as Claude's structured output takes it: strict objects, and a nullable value as a choice with null. */
export function toAnthropic(schema: Schema): Record<string, unknown> {
  const out: Record<string, unknown> = { type: schema.type };
  if (schema.type === 'object') {
    out.properties = Object.fromEntries(Object.entries(schema.properties).map(([key, child]) => [key, toAnthropic(child)]));
    out.required = [...schema.required];
    out.additionalProperties = false;
  } else if (schema.type === 'array') {
    out.items = toAnthropic(schema.items);
  } else if (schema.type === 'string' && schema.enum) {
    out.enum = [...schema.enum];
  }
  return schema.nullable ? { anyOf: [out, { type: 'null' }] } : out;
}
