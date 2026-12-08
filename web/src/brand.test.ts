import { readdirSync, readFileSync, statSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BRAND } from '../../shared/brand';

const webDir = resolve(__dirname, '..');
const root = resolve(webDir, '..');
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

/** Every `.ts` and `.tsx` file under a folder of the repository, tests and test support left out. */
function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = resolve(dir, name);
    if (statSync(full).isDirectory()) {
      if (name !== 'node_modules') sources(full, out);
    } else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && name !== 'testing.ts') out.push(full);
  }
  return out;
}

/** Every file under a folder, whatever it is. */
function everyFile(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = resolve(dir, name);
    if (statSync(full).isDirectory()) everyFile(full, out);
    else out.push(full);
  }
  return out;
}

const rel = (file: string) => relative(root, file);
const SOURCES = ['web/src', 'shared', 'server'].flatMap((dir) => sources(resolve(root, dir)));

/**
 * Files of other workstreams that still hold the old name, by path, when this check was written. Never grown. Each entry
 * is deleted by the task that takes the name out of its file.
 */
const OLD_NAME_BASELINE: string[] = [
  'web/src/ui/Checks.tsx',
  'web/src/ui/IssueDialog.tsx',
  'web/src/ui/ReportDialog.tsx',
  'server/index.ts',
  'server/mcp/stdio.ts',
  'server/mcp/tools.ts',
  'docs/DESIGN.md',
  'package.json',
];

/** The old name, in either script. */
const OLD_NAME = /pramaan|\u092A\u094D\u0930\u092E\u093E\u0923/i;

describe('the name is kept to its one constant', () => {
  it('the name is written once', () => {
    const writers = SOURCES.filter((file) => readFileSync(file, 'utf8').includes('Setout')).map(rel);
    expect(writers, 'the name comes from BRAND (shared/brand.ts), not from a string').toEqual(['shared/brand.ts']);
  });

  it('the old name is nowhere a person or an agent reads', () => {
    const files = [
      ...SOURCES,
      resolve(root, 'web/index.html'),
      ...everyFile(resolve(root, 'web/public')),
      resolve(root, 'docs/DESIGN.md'),
      resolve(root, 'package.json'),
    ];
    const holding = files
      .filter((file) => {
        let text = readFileSync(file, 'utf8');
        // The one line that names the old storage prefix, so a browser's old values can be moved once.
        if (rel(file) === 'web/src/lib/session.ts') text = text.split('\n').filter((line) => !/^const OLD_PREFIX = /.test(line)).join('\n');
        return OLD_NAME.test(text);
      })
      .map(rel)
      .filter((path) => !OLD_NAME_BASELINE.includes(path));
    expect(holding, 'the old name is written in these files').toEqual([]);
  });

  it('lists baseline files that no longer hold the old name', () => {
    const gone = OLD_NAME_BASELINE.filter((path) => !OLD_NAME.test(readFileSync(resolve(root, path), 'utf8')));
    if (gone.length) console.warn(`old-name baseline files that no longer hold it (delete them):\n  ${gone.join('\n  ')}`);
    expect(Array.isArray(gone)).toBe(true);
  });
});
