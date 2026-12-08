import { Type } from '@google/genai';
import { describe, expect, it } from 'vitest';
import { DIRECTIONS, MODEL_STATUSES } from '../../shared/findings.js';
import { FINDINGS_SCHEMA, TEXT_SCHEMAS, toAnthropic, toGemini, type Schema } from './schemas.js';

// Today's Gemini objects, as they were before the neutral form.
const FINDING_BEFORE = {
  type: Type.OBJECT,
  properties: {
    mark: { type: Type.INTEGER },
    design_shows: { type: Type.STRING },
    site_shows: { type: Type.STRING },
    status: { type: Type.STRING, enum: [...MODEL_STATUSES] },
    confidence: { type: Type.NUMBER },
    offset_cm: { type: Type.NUMBER },
    direction: { type: Type.STRING, enum: [...DIRECTIONS] },
  },
  required: ['mark', 'design_shows', 'site_shows', 'status', 'confidence'],
  propertyOrdering: ['mark', 'design_shows', 'site_shows', 'status', 'confidence', 'offset_cm', 'direction'],
};

const FINDINGS_BEFORE = {
  type: Type.OBJECT,
  properties: { findings: { type: Type.ARRAY, items: FINDING_BEFORE } },
  required: ['findings'],
};

const TEXT_BEFORE = {
  issue: {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING },
      location: { type: Type.STRING },
      description: { type: Type.STRING },
      action: { type: Type.STRING },
    },
    required: ['title', 'location', 'description', 'action'],
  },
  report: {
    type: Type.OBJECT,
    properties: {
      headline: { type: Type.STRING },
      safety: { type: Type.ARRAY, items: { type: Type.STRING } },
      deviations: { type: Type.ARRAY, items: { type: Type.STRING } },
      progress: { type: Type.ARRAY, items: { type: Type.STRING } },
      actions: { type: Type.ARRAY, items: { type: Type.STRING } },
    },
    required: ['headline', 'safety', 'deviations', 'progress', 'actions'],
  },
  drawing: (() => {
    const length = { type: Type.OBJECT, properties: { value: { type: Type.NUMBER }, read_as: { type: Type.STRING }, confidence: { type: Type.NUMBER } }, required: ['value', 'read_as', 'confidence'] };
    const words = { type: Type.OBJECT, properties: { value: { type: Type.STRING }, read_as: { type: Type.STRING }, confidence: { type: Type.NUMBER } }, required: ['value', 'read_as', 'confidence'] };
    const bay = { type: Type.OBJECT, properties: { between: { type: Type.STRING }, value: { type: Type.NUMBER }, read_as: { type: Type.STRING }, confidence: { type: Type.NUMBER } }, required: ['between', 'value', 'read_as', 'confidence'] };
    return {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        units: { type: Type.STRING, enum: ['mm', 'm', 'cm', 'ft-in', 'unknown'] },
        bays_along_numbers: { type: Type.ARRAY, items: bay },
        bays_along_letters: { type: Type.ARRAY, items: bay },
        overall_along_numbers: { ...length, nullable: true },
        overall_along_letters: { ...length, nullable: true },
        storeys: { ...length, nullable: true },
        storey_height: { ...length, nullable: true },
        plinth: { ...length, nullable: true },
        column_width: { ...length, nullable: true },
        column_depth: { ...length, nullable: true },
        beam_width: { ...length, nullable: true },
        beam_depth: { ...length, nullable: true },
        slab_thickness: { ...length, nullable: true },
        concrete_grade: { ...words, nullable: true },
        steel_grade: { ...words, nullable: true },
        column_bars: { ...words, nullable: true },
        could_not_read: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ['title', 'units', 'bays_along_numbers', 'bays_along_letters', 'could_not_read'],
    };
  })(),
  answer: {
    type: Type.OBJECT,
    properties: {
      drawing: (() => {
    const length = { type: Type.OBJECT, properties: { value: { type: Type.NUMBER }, read_as: { type: Type.STRING }, confidence: { type: Type.NUMBER } }, required: ['value', 'read_as', 'confidence'] };
    const words = { type: Type.OBJECT, properties: { value: { type: Type.STRING }, read_as: { type: Type.STRING }, confidence: { type: Type.NUMBER } }, required: ['value', 'read_as', 'confidence'] };
    const bay = { type: Type.OBJECT, properties: { between: { type: Type.STRING }, value: { type: Type.NUMBER }, read_as: { type: Type.STRING }, confidence: { type: Type.NUMBER } }, required: ['between', 'value', 'read_as', 'confidence'] };
    return {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        units: { type: Type.STRING, enum: ['mm', 'm', 'cm', 'ft-in', 'unknown'] },
        bays_along_numbers: { type: Type.ARRAY, items: bay },
        bays_along_letters: { type: Type.ARRAY, items: bay },
        overall_along_numbers: { ...length, nullable: true },
        overall_along_letters: { ...length, nullable: true },
        storeys: { ...length, nullable: true },
        storey_height: { ...length, nullable: true },
        plinth: { ...length, nullable: true },
        column_width: { ...length, nullable: true },
        column_depth: { ...length, nullable: true },
        beam_width: { ...length, nullable: true },
        beam_depth: { ...length, nullable: true },
        slab_thickness: { ...length, nullable: true },
        concrete_grade: { ...words, nullable: true },
        steel_grade: { ...words, nullable: true },
        column_bars: { ...words, nullable: true },
        could_not_read: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ['title', 'units', 'bays_along_numbers', 'bays_along_letters', 'could_not_read'],
    };
  })(),
  answer: { type: Type.STRING },
      cited: { type: Type.ARRAY, items: { type: Type.STRING } },
      unknown: { type: Type.BOOLEAN },
    },
    required: ['answer', 'cited', 'unknown'],
  },
};

const FIVE: [string, Schema][] = [
  ['findings', FINDINGS_SCHEMA],
  ['issue', TEXT_SCHEMAS.issue],
  ['report', TEXT_SCHEMAS.report],
  ['drawing', TEXT_SCHEMAS.drawing],
  ['answer', TEXT_SCHEMAS.answer],
];

describe('toGemini', () => {
  it('gives the same findings schema as before', () => {
    expect(toGemini(FINDINGS_SCHEMA)).toEqual(FINDINGS_BEFORE);
  });

  it.each(['issue', 'report', 'drawing'] as const)('gives the same %s schema as before', (name) => {
    expect(toGemini(TEXT_SCHEMAS[name])).toEqual(TEXT_BEFORE[name]);
  });

  it('gives the answer schema as before without the stray drawing property', () => {
    const { drawing: _drawing, ...properties } = TEXT_BEFORE.answer.properties;
    expect(toGemini(TEXT_SCHEMAS.answer)).toEqual({ ...TEXT_BEFORE.answer, properties });
  });
});

type Json = Record<string, unknown>;

/** Every node of a converted schema, as a list. */
function walk(node: unknown, found: Json[] = []): Json[] {
  if (Array.isArray(node)) node.forEach((child) => walk(child, found));
  else if (node && typeof node === 'object') {
    found.push(node as Json);
    Object.values(node).forEach((child) => walk(child, found));
  }
  return found;
}

describe('toAnthropic', () => {
  it.each(FIVE)('writes %s as strict JSON Schema', (_name, schema) => {
    const nodes = walk(toAnthropic(schema));
    for (const node of nodes) {
      if (node.type === 'object') expect(node.additionalProperties).toBe(false);
      expect(node).not.toHaveProperty('nullable');
      expect(node).not.toHaveProperty('ordered');
      expect(node).not.toHaveProperty('propertyOrdering');
      if (typeof node.type === 'string') expect(node.type).toBe(node.type.toLowerCase());
    }
  });

  it('writes a nullable value as a choice with null', () => {
    const plinth = (toAnthropic(TEXT_SCHEMAS.drawing).properties as Json).plinth as { anyOf: Json[] };
    expect(plinth.anyOf).toHaveLength(2);
    expect(plinth.anyOf[0]).toMatchObject({ type: 'object', additionalProperties: false, required: ['value', 'read_as', 'confidence'] });
    expect(plinth.anyOf[1]).toEqual({ type: 'null' });
  });

  it('keeps the finding required list and statuses', () => {
    const findings = (toAnthropic(FINDINGS_SCHEMA).properties as Json).findings as { items: { required: string[]; properties: Json } };
    expect(findings.items.required).toEqual(['mark', 'design_shows', 'site_shows', 'status', 'confidence']);
    expect((findings.items.properties.status as Json).enum).toEqual([...MODEL_STATUSES]);
    expect((findings.items.properties.direction as Json).enum).toEqual([...DIRECTIONS]);
  });

  it.each(FIVE)('is the same on two calls for %s', (_name, schema) => {
    expect(JSON.stringify(toAnthropic(schema))).toBe(JSON.stringify(toAnthropic(schema)));
  });
});
