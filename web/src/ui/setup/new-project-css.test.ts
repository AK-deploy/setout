import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./new-project.css', import.meta.url), 'utf8');

describe('the sheet of the new project', () => {
  it('writes no colour, no radius, no shadow', () => {
    expect(css).not.toContain('#');
    expect(css).not.toContain('rgb');
    expect(css).not.toContain('border-radius');
    const shadows = [...css.matchAll(/box-shadow\s*:\s*([^;}]*)/g)].map((m) => m[1]!.trim());
    for (const value of shadows) expect(value).toBe('none');
    expect(css).not.toContain('opacity');
    expect(css).not.toContain('infinite');
    expect(css).not.toContain('transition');
  });

  it('holds the parts of the page', () => {
    for (const part of [
      '.np-top',
      '.np-name',
      '.np-keys',
      '.steps',
      '.steps-bar',
      '.dw',
      '.dw > .dwg',
      '.dw .figf',
      '.bayb, .colb',
      '.vt',
      '.mems',
      '.bars',
      '.grades',
      '.gr',
      '.uq',
      '.uq.uq--key',
      '.scan',
      '.sched',
      '.today',
      '.np-tick',
      '.np-chains',
    ]) {
      expect(css, part).toContain(part);
    }
  });

  it('the reading line moves by transform and visibility only', () => {
    expect(css).toContain('@keyframes scan ');
    expect(css).toContain('@keyframes scan-wait');
    const start = css.indexOf('@keyframes scan ');
    const open = css.indexOf('{', start);
    let depth = 0;
    let end = open;
    for (let i = open; i < css.length; i += 1) {
      if (css[i] === '{') depth += 1;
      if (css[i] === '}') depth -= 1;
      if (depth === 0) {
        end = i;
        break;
      }
    }
    const body = css.slice(open + 1, end);
    const props = [...body.matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]);
    expect(props.length).toBeGreaterThan(0);
    for (const prop of props) expect(['visibility', 'transform']).toContain(prop);
    expect(css).toContain('animation: scan 1100ms linear 150ms both');
    expect(css).toContain('animation: scan-wait 4000ms linear 0ms both');
    for (const m of css.matchAll(/(\d+)ms/g)) expect(Number(m[1])).toBeLessThanOrEqual(4000);
  });

  it('uses the one laptop query', () => {
    expect(css).toContain('@media (min-width: 960px), (orientation: landscape) and (max-height: 540px)');
    expect(css).toContain('@media (min-width: 1200px)');
  });

  it('carries no old-look mark and no old class', () => {
    for (const old of ['old-look', '.rd-', '.pj-', '.wide', 'var(--side)', 'var(--fs-', 'var(--ink2)', 'var(--radius)']) {
      expect(css, old).not.toContain(old);
    }
  });
});
