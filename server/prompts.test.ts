import { describe, expect, it } from 'vitest';
import { ISSUE_SYSTEM, REPORT_SYSTEM } from './prompts.js';

describe('draft prompts', () => {
  it('never say a result matches the drawing', () => {
    expect(ISSUE_SYSTEM).not.toMatch(/match(es)? the drawing/i);
    expect(REPORT_SYSTEM).not.toMatch(/match(es)? the drawing/i);
  });

  it('ask the model for what was seen and leave severity, standard and caution to code', () => {
    expect(ISSUE_SYSTEM).toContain('No severity, no standard and no caution');
  });

  it('leave the counts to code', () => {
    expect(REPORT_SYSTEM).toContain('Code writes the counts.');
    expect(REPORT_SYSTEM).toContain('Code replaces it with the counts.');
  });
});
