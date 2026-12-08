/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../design-md';
import { parseRoute, paths, withQuery } from './router';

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

  it('parses every route', () => {
    expect(parseRoute('/')).toEqual({ page: 'home' });
    expect(parseRoute('/site')).toEqual({ page: 'site' });
    expect(parseRoute('/a/shanti-a/P1')).toEqual({ page: 'live', project: 'shanti-a', anchor: 'P1' });
    expect(parseRoute('/model/shanti-a')).toEqual({ page: 'model', project: 'shanti-a' });
    expect(parseRoute('/checks')).toEqual({ page: 'checks' });
    expect(parseRoute('/checks/k3f9a2c7')).toEqual({ page: 'check', id: 'k3f9a2c7' });
    expect(parseRoute('/new')).toEqual({ page: 'new' });
    expect(parseRoute('/sheets/shanti-a')).toEqual({ page: 'sheets', project: 'shanti-a' });
    expect(parseRoute('/privacy')).toEqual({ page: 'privacy' });
    expect(parseRoute('/units/plant-sample/F3')).toEqual({ page: 'units', project: 'plant-sample', anchor: 'F3' });
    expect(parseRoute('/unit/u_12ab')).toEqual({ page: 'unit', id: 'u_12ab' });
    expect(parseRoute('/records/plant-sample')).toEqual({ page: 'records', project: 'plant-sample' });
    expect(parseRoute('/scoreboard')).toEqual({ page: 'scoreboard' });
  });

  it('refuses what is not a route', () => {
    for (const path of ['/units/plant-sample', '/unit', '/unit/a/b', '/records', '/scoreboard/x', '/unit/has%20space', '/nope']) {
      expect(parseRoute(path), path).toEqual({ page: 'lost' });
    }
  });

  it('paths and parseRoute agree', () => {
    expect(parseRoute(paths.home)).toEqual({ page: 'home' });
    expect(parseRoute(paths.site)).toEqual({ page: 'site' });
    expect(parseRoute(paths.live('shanti-a', 'P1'))).toEqual({ page: 'live', project: 'shanti-a', anchor: 'P1' });
    expect(parseRoute(paths.model('shanti-a'))).toEqual({ page: 'model', project: 'shanti-a' });
    expect(parseRoute(paths.checks)).toEqual({ page: 'checks' });
    expect(parseRoute(paths.check('k3f9a2c7'))).toEqual({ page: 'check', id: 'k3f9a2c7' });
    expect(parseRoute(paths.newProject)).toEqual({ page: 'new' });
    expect(parseRoute(paths.sheets('shanti-a'))).toEqual({ page: 'sheets', project: 'shanti-a' });
    expect(parseRoute(paths.settings)).toEqual({ page: 'privacy' });
    expect(parseRoute(paths.units('plant-sample', 'F3'))).toEqual({ page: 'units', project: 'plant-sample', anchor: 'F3' });
    expect(parseRoute(paths.unit('u_12ab'))).toEqual({ page: 'unit', id: 'u_12ab' });
    expect(parseRoute(paths.records('plant-sample'))).toEqual({ page: 'records', project: 'plant-sample' });
    expect(parseRoute(paths.scoreboard)).toEqual({ page: 'scoreboard' });
    // A builder never lets an argument add a path part.
    expect(paths.unit('a/b')).toBe('/unit/a%2Fb');
  });

  it('withQuery', () => {
    expect(withQuery('/checks/k1', { n: 19, issue: undefined })).toBe('/checks/k1?n=19');
    expect(withQuery('/checks/k1', { issue: undefined })).toBe('/checks/k1');
    expect(withQuery('/checks/k1', {})).toBe('/checks/k1');
  });

  it('every route of the router has a page in App', () => {
    // Pages whose screens do not exist yet; F15, F16 and F17 shorten this list.
    const NOT_WIRED = ['units', 'unit', 'records', 'scoreboard'];
    const router = readFileSync(resolve(ROOT, 'web/src/lib/router.tsx'), 'utf8');
    const union = /export type Route =([\s\S]*?)\n\nconst SLUG/.exec(router)?.[1] ?? '';
    const pages = [...union.matchAll(/page: '([a-z]+)'/g)].map((m) => m[1] as string);
    expect(pages).toContain('scoreboard');
    const app = readFileSync(resolve(ROOT, 'web/src/App.tsx'), 'utf8');
    for (const page of pages) {
      if (page === 'lost' || NOT_WIRED.includes(page)) continue;
      expect(app, page).toContain(`case '${page}'`);
    }
  });

  it('the shell shows the old chrome only in the old look', () => {
    const app = code('web/src/App.tsx');
    expect(app).toContain("look === 'old' ? <TopBar />");
    expect(app).not.toMatch(/from '\.\/ui\/States'/);
  });
});
