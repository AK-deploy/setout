import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('the old start column and camera band', () => {
  it('are gone: the sheet start and the camera view say what they said', () => {
    for (const file of ['./LiveStart.tsx', './LiveBand.tsx']) expect(existsSync(new URL(file, import.meta.url)), file).toBe(false);
  });
});
