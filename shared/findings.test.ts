import { describe, expect, it } from 'vitest';
import { STATUS_LABEL } from './findings';

describe('STATUS_LABEL', () => {
  it('holds the six outcome words exactly', () => {
    expect(STATUS_LABEL).toEqual({
      as_designed: 'No difference seen',
      missing: 'Not built',
      shifted: 'Out of position',
      different: 'Differs from the drawing',
      cannot_judge: 'Cannot judge',
      not_assessed: 'Not assessed',
    });
  });

  it('never calls a pass a match and holds no apostrophe', () => {
    for (const label of Object.values(STATUS_LABEL)) {
      expect(label).not.toMatch(/match/i);
      expect(label).not.toMatch(/['’]/);
    }
  });
});
