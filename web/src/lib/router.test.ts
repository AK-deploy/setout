/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../design-md';

const code = (file: string) => readFileSync(resolve(ROOT, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('router', () => {
  it('the design preview has a route only in development', () => {
    const router = readFileSync(resolve(ROOT, 'web/src/lib/router.tsx'), 'utf8');
    expect(router).toMatch(/import\.meta\.env\.DEV && a === 'design'/);
    const app = readFileSync(resolve(ROOT, 'web/src/App.tsx'), 'utf8');
    expect(app).toMatch(/import\.meta\.env\.DEV \? lazy\(\(\) => import\('\.\/ui\/Design'\)/);
    // The nav does not link to it.
    expect(code('web/src/ui/TopBar.tsx')).not.toMatch(/\/design/);
  });
});
