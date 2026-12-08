import { CANNOT_READ_REASONS } from '../../shared/unit/types.js';
import type { Schema } from '../ai/schemas.js';

const INTEGERS: Schema = { type: 'array', items: { type: 'integer' } };

/** A model designation or a serial number: its text and the position of the line it stands on. */
const VALUE: Schema = {
  type: 'object',
  properties: { text: { type: 'string' }, line: { type: 'integer' } },
  required: ['text', 'line'],
  nullable: true,
};

/**
 * The shape of a plate read. No minimum, maximum or length keyword: the Claude provider's
 * structured output refuses them, so the checks on the reply are made in code (readPlate).
 */
export const PLATE_SCHEMA: Schema = {
  type: 'object',
  properties: {
    plate_found: { type: 'boolean' },
    plate_box: { ...INTEGERS, nullable: true },
    lines: {
      type: 'array',
      items: { type: 'object', properties: { text: { type: 'string' }, box: INTEGERS }, required: ['text', 'box'] },
    },
    model: VALUE,
    serial: VALUE,
    cannot_read: { type: 'string', enum: ['none', ...CANNOT_READ_REASONS] },
    hidden: { type: 'string', enum: ['none', 'first', 'last', 'some'] },
  },
  required: ['plate_found', 'plate_box', 'lines', 'model', 'serial', 'cannot_read', 'hidden'],
};
