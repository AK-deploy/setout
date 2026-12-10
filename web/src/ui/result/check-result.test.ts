import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { demoProject } from '../../../../shared/demo';
import type { Finding } from '../../../../shared/findings';

let search = '';
vi.mock('../../lib/router', async (original) => ({
  ...(await original<typeof import('../../lib/router')>()),
  useQuery: () => new URLSearchParams(search),
}));
vi.mock('../../lib/project', async (original) => ({
  ...(await original<typeof import('../../lib/project')>()),
  useProject: () => ({ state: 'ready', project: demoProject() }),
}));
vi.mock('../draw/useRunImage', () => ({ useRunImage: () => ({ state: 'ready', url: 'blob:picture' }) }));

import { CheckResult } from './CheckResult';
import { eight, render, run } from './testing';

const base = '/checks/x';

function page(findings: Finding[], query: string, lang: 'en' | 'hi' = 'en', over: Parameters<typeof run>[1] = {}): string {
  search = query;
  const r = run(findings, over);
  return render(createElement(CheckResult, { run: r, onRun: () => undefined, base }), lang);
}

/** What the screen holds: the markup before the printed record. */
const screenOf = (markup: string) => markup.slice(0, markup.indexOf('class="pr-print"'));

describe('the result', () => {
  const markup = page(eight(), '');

  it('is the result sheet in the screen wrapper, followed by the printed record', () => {
    expect(markup).toContain('class="rg-screen pr-screen"');
    expect(markup).toContain('class="page s3"');
    expect(markup).toContain('class="pr-print"');
    expect(markup.indexOf('class="page s3"')).toBeLessThan(markup.indexOf('class="pr-print"'));
  });

  it('holds neither the phone nor the wide frame', () => {
    const screen = screenOf(markup);
    expect(screen).not.toContain('class="phone"');
    expect(screen).not.toContain('class="wide');
  });
});

describe('a finding', () => {
  it('is the finding sheet for its number', () => {
    const screen = screenOf(page(eight(), '?n=19'));
    expect(screen).toContain('class="page s4"');
    expect(screen).not.toContain('class="page s3"');
  });

  it('is the not-found state for a number the check does not hold', () => {
    const screen = screenOf(page(eight(), '?n=900'));
    expect(screen).toContain('Page not found');
    expect(screen).not.toContain('class="page s4"');
    expect(screen).not.toContain('class="page s3"');
  });

  it('is not read on a check made with no model', () => {
    const markup = page(eight(), '?n=19', 'en', { mode: 'standin' });
    expect(markup).toContain('Page not found');
    expect(markup).not.toContain('class="page s4"');
    expect(markup).not.toContain('class="page s3"');
  });
});

describe('the Details', () => {
  it('of the check has no quotation and goes back to the result', () => {
    const screen = screenOf(page(eight(), '?view=record'));
    expect(screen).toContain('class="page rec"');
    expect(screen).not.toContain('<q');
    expect(screen).toContain('href="/checks/x"');
  });

  it('of a finding has its plate in the title block and goes back to the finding', () => {
    const screen = screenOf(page(eight(), '?n=19&view=record'));
    expect(screen).toContain('class="page rec"');
    const foot = screen.slice(screen.indexOf('<footer'));
    expect(foot).toContain('class="plate plate--nb"');
    expect(foot).toContain('>19<');
    expect(screen).toContain('href="/checks/x?n=19"');
  });
});

describe('sending is untouched', () => {
  it('shows the issue page of the sending group, not a sheet of this group', () => {
    const screen = screenOf(page(eight(), '?n=19&issue=1'));
    expect(screen).not.toContain('class="page s3"');
    expect(screen).not.toContain('class="page s4"');
    expect(screen).not.toContain('class="page rec"');
    expect(screen.length).toBeGreaterThan(0);
  });
});

describe('one component a screen', () => {
  const source = readFileSync(resolve(process.cwd(), 'web/src/ui/result/CheckResult.tsx'), 'utf8');
  it('does not choose between a phone and a laptop', () => {
    for (const name of ['useFrame', 'ResultPhone', 'ResultWide', 'FindingPhone', 'OpenFinding', 'RecordWide']) expect(source).not.toContain(name);
  });
});
