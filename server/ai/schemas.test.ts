import { Type } from '@google/genai';
import { describe, expect, it } from 'vitest';
import { LOOK_STATUSES } from '../../shared/repair.js';
import { FINDINGS_SCHEMA, TEXT_SCHEMAS, toAnthropic, toGemini, type Schema } from './schemas.js';

// Today's Gemini objects, as they were before the neutral form.
const FINDING_BEFORE = {
  type: Type.OBJECT,
  properties: {
    mark: { type: Type.INTEGER },
    design_shows: { type: Type.STRING },
    site_shows: { type: Type.STRING },
    status: { type: Type.STRING, enum: [...LOOK_STATUSES] },
    confidence: { type: Type.NUMBER },
  },
  required: ['mark', 'design_shows', 'site_shows', 'status', 'confidence'],
  propertyOrdering: ['mark', 'design_shows', 'site_shows', 'status', 'confidence'],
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
        overall_along_numbers: length,
        overall_along_letters: length,
        storeys: length,
        storey_height: length,
        plinth: length,
        column_width: length,
        column_depth: length,
        beam_width: length,
        beam_depth: length,
        slab_thickness: length,
        concrete_grade: words,
        steel_grade: words,
        column_bars: words,
        could_not_read: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ['title', 'units', 'bays_along_numbers', 'bays_along_letters', 'overall_along_numbers', 'overall_along_letters', 'storeys', 'storey_height', 'plinth', 'column_width', 'column_depth', 'beam_width', 'beam_depth', 'slab_thickness', 'concrete_grade', 'steel_grade', 'column_bars', 'could_not_read'],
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
        overall_along_numbers: length,
        overall_along_letters: length,
        storeys: length,
        storey_height: length,
        plinth: length,
        column_width: length,
        column_depth: length,
        beam_width: length,
        beam_depth: length,
        slab_thickness: length,
        concrete_grade: words,
        steel_grade: words,
        column_bars: words,
        could_not_read: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ['title', 'units', 'bays_along_numbers', 'bays_along_letters', 'overall_along_numbers', 'overall_along_letters', 'storeys', 'storey_height', 'plinth', 'column_width', 'column_depth', 'beam_width', 'beam_depth', 'slab_thickness', 'concrete_grade', 'steel_grade', 'column_bars', 'could_not_read'],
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
    const schema: Schema = { type: 'object', properties: { plinth: { type: 'number', nullable: true } }, required: ['plinth'] };
    const plinth = (toAnthropic(schema).properties as Json).plinth as { anyOf: Json[] };
    expect(plinth.anyOf).toEqual([{ type: 'number' }, { type: 'null' }]);
  });

  // The API compiles a structured-output schema into a grammar and refuses one that is too large:
  // at most 24 optional fields and 16 fields with a union across one request, and less when they
  // meet in one object. Every schema the product sends keeps both at zero.
  it.each(FIVE)('asks for %s with no optional field and no union', (_name, schema) => {
    const nodes = walk(toAnthropic(schema));
    for (const node of nodes) {
      expect(node).not.toHaveProperty('anyOf');
      if (node.type === 'object') expect([...(node.required as string[])].sort()).toEqual(Object.keys(node.properties as Json).sort());
    }
  });

  it('keeps the finding required list and statuses', () => {
    const findings = (toAnthropic(FINDINGS_SCHEMA).properties as Json).findings as { items: { required: string[]; properties: Json } };
    expect(findings.items.required).toEqual(['mark', 'design_shows', 'site_shows', 'status', 'confidence']);
    expect((findings.items.properties.status as Json).enum).toEqual([...LOOK_STATUSES]);
    expect(findings.items.properties).not.toHaveProperty('offset_cm');
    expect(findings.items.properties).not.toHaveProperty('direction');
  });

  it.each(FIVE)('is the same on two calls for %s', (_name, schema) => {
    expect(JSON.stringify(toAnthropic(schema))).toBe(JSON.stringify(toAnthropic(schema)));
  });
});
