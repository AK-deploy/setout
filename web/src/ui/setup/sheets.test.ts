import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isLocalHost } from './sheet';

describe('helpers', () => {
  it('knows this computer', () => {
    expect(isLocalHost('127.0.0.1:8913')).toBe(true);
    expect(isLocalHost('localhost:5173')).toBe(true);
    expect(isLocalHost('[::1]:80')).toBe(true);
    expect(isLocalHost('setout.example')).toBe(false);
  });
});

describe('nothing old', () => {
  it('imports no old part and keeps no old words', () => {
    const source = readFileSync(new URL('../Sheets.tsx', import.meta.url), 'utf8');
    expect(source).not.toMatch(/from '\.\/(Stamp|bits)'/);
    for (const old of ['THIS WAY UP', '▲', 'no-print']) expect(source).not.toContain(old);
  });
});
