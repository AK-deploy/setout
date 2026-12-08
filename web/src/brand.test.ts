import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BRAND } from '../../shared/brand';

const webDir = resolve(__dirname, '..');
const read = (path: string) => readFileSync(resolve(webDir, path), 'utf8');

const indexHtml = read('index.html');
const manifestText = read('public/manifest.webmanifest');
const manifest = JSON.parse(manifestText) as Record<string, string | undefined>;
const favicon = read('public/favicon.svg');
const tokens = read('src/styles/tokens.css');

/** The value of a custom property declared in tokens.css, lower-cased. */
function token(name: string): string {
  const match = tokens.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{3,8})\\s*;`));
  if (!match) throw new Error(`--${name} is not declared in tokens.css`);
  return (match[1] ?? '').toLowerCase();
}

describe('the static shell', () => {
  it('the static title is the name and its line', () => {
    const title = indexHtml.match(/<title>([^<]*)<\/title>/)?.[1];
    expect(title).toBe(`${BRAND.name}: ${BRAND.line.en}`);
  });

  it('the manifest carries the constant', () => {
    expect(manifest.name).toBe(BRAND.name);
    expect(manifest.short_name).toBe(BRAND.name);
  });

  it('install colours are paper', () => {
    const paper = token('paper');
    const themeColor = indexHtml.match(/<meta name="theme-color" content="([^"]*)"/)?.[1];
    expect(themeColor?.toLowerCase()).toBe(paper);
    expect(manifest.background_color?.toLowerCase()).toBe(paper);
    expect(manifest.theme_color?.toLowerCase()).toBe(paper);
  });

  it('the tab icon uses ink and paper only', () => {
    const allowed = new Set([token('ink'), token('paper')]);
    const colours = (favicon.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).map((c) => c.toLowerCase());
    expect(colours.length).toBeGreaterThan(0);
    for (const colour of colours) expect(allowed.has(colour)).toBe(true);
  });

  it('the static shell has left the old words behind', () => {
    for (const text of [indexHtml, manifestText]) {
      expect(text).not.toContain('·');
      expect(text).not.toMatch(/pramaan/i);
      expect(text).not.toMatch(/true scale/i);
    }
  });
});
