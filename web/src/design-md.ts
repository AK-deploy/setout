/// <reference types="node" />
/**
 * Reads docs/DESIGN.md and the sheets (tokens.css, system.css, legacy.css and the screen areas' own) for the design tests. Not imported by the app, so it is not bundled.
 *
 * The front matter of DESIGN.md is a small, regular subset of YAML (nested maps, block lists, inline `{}` and `[]`,
 * quoted strings). It is parsed here by hand because the repository takes no YAML dependency.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const DESIGN_MD = resolve(ROOT, 'docs/DESIGN.md');
export const TOKENS_CSS = resolve(ROOT, 'web/src/styles/tokens.css');
export const SYSTEM_CSS = resolve(ROOT, 'web/src/styles/system.css');
export const LEGACY_CSS = resolve(ROOT, 'web/src/styles/legacy.css');
/** The start of the first line of a sheet that is still drawn in the old look. */
export const OLD_MARK = '/* old-look:';

export type YamlValue = string | number | YamlValue[] | { [key: string]: YamlValue };
type YamlMap = { [key: string]: YamlValue };

function scalar(raw: string): string | number {
  const text = raw.trim();
  if ((text.startsWith('"') && text.endsWith('"') && text.length >= 2) || (text.startsWith("'") && text.endsWith("'") && text.length >= 2)) {
    return text.slice(1, -1);
  }
  if (/^-?\d+(\.\d+)?$/.test(text)) return Number(text);
  return text;
}

/** Split on commas that are not inside quotes, brackets or braces. */
function splitTop(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote = '';
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) {
      if (ch === quote) quote = '';
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '{' || ch === '[') depth += 1;
    else if (ch === '}' || ch === ']') depth -= 1;
    else if (ch === ',' && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts.map((p) => p.trim()).filter((p) => p.length > 0);
}

/** Index of the first `:` outside quotes that is followed by a space or the end (a key separator). */
function keyColon(text: string): number {
  let quote = '';
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) {
      if (ch === quote) quote = '';
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === ':' && (i === text.length - 1 || text[i + 1] === ' ')) return i;
  }
  return -1;
}

function parseFlow(text: string): YamlValue {
  const t = text.trim();
  if (t.startsWith('{') && t.endsWith('}')) {
    const out: YamlMap = {};
    for (const part of splitTop(t.slice(1, -1))) {
      const at = keyColon(part);
      if (at < 0) throw new Error(`front matter: no key in "${part}"`);
      out[String(scalar(part.slice(0, at)))] = parseFlow(part.slice(at + 1));
    }
    return out;
  }
  if (t.startsWith('[') && t.endsWith(']')) return splitTop(t.slice(1, -1)).map(parseFlow);
  return scalar(t);
}

interface Line {
  indent: number;
  text: string;
}

function parseBlock(lines: Line[], from: number, indent: number): [YamlValue, number] {
  const first = lines[from];
  if (first && first.text.startsWith('- ')) {
    const list: YamlValue[] = [];
    let i = from;
    while (i < lines.length) {
      const line = lines[i];
      if (!line || line.indent !== indent || !line.text.startsWith('- ')) break;
      list.push(parseFlow(line.text.slice(2)));
      i += 1;
    }
    return [list, i];
  }
  const map: YamlMap = {};
  let i = from;
  while (i < lines.length) {
    const line = lines[i];
    if (!line || line.indent < indent) break;
    if (line.indent > indent) throw new Error(`front matter: unexpected indent at "${line.text}"`);
    const at = keyColon(line.text);
    if (at < 0) throw new Error(`front matter: no key in "${line.text}"`);
    const key = String(scalar(line.text.slice(0, at)));
    const rest = line.text.slice(at + 1).trim();
    i += 1;
    if (rest) {
      map[key] = parseFlow(rest);
    } else {
      const next = lines[i];
      if (next && next.indent > indent) {
        const [child, end] = parseBlock(lines, i, next.indent);
        map[key] = child;
        i = end;
      } else {
        map[key] = '';
      }
    }
  }
  return [map, i];
}

/** The line without its comment: a `#` outside quotes that is the first character or follows white space ends the line. */
function stripComment(line: string): string {
  let quote = '';
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quote) {
      if (ch === quote) quote = '';
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '#' && (i === 0 || /\s/.test(line[i - 1]!))) return line.slice(0, i);
  }
  return line;
}

export function parseFrontMatter(markdown: string): YamlMap {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(markdown);
  if (!match || match[1] === undefined) throw new Error('docs/DESIGN.md has no YAML front matter');
  const lines: Line[] = [];
  for (const full of match[1].split('\n')) {
    const raw = stripComment(full).trimEnd();
    if (!raw.trim()) continue;
    lines.push({ indent: raw.length - raw.trimStart().length, text: raw.trim() });
  }
  const [value] = parseBlock(lines, 0, 0);
  return value as YamlMap;
}

export interface DesignTypeRole {
  fontFamily: string;
  fontSize: string;
  fontWeight: number;
  lineHeight: number;
  fontFeature?: string;
}

export interface DesignFrontMatter {
  name: string;
  colors: Record<string, string>;
  typography: Record<string, DesignTypeRole>;
  lines: Record<string, string>;
  rounded: Record<string, string>;
  spacing: Record<string, string>;
  components: Record<string, Record<string, string>>;
}

export function readDesign(): DesignFrontMatter {
  return parseFrontMatter(readFileSync(DESIGN_MD, 'utf8')) as unknown as DesignFrontMatter;
}

/** The declarations of every `:root { ... }` block, later ones winning, comments removed. Values keep their text. */
export function rootTokens(css: string): Record<string, string> {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const blocks = [...clean.matchAll(/:root\s*\{([^}]*)\}/g)].map((m) => m[1] ?? '');
  if (blocks.length === 0) throw new Error(':root block not found');
  const out: Record<string, string> = {};
  for (const decl of blocks.join(';').split(';')) {
    const at = decl.indexOf(':');
    if (at < 0) continue;
    const name = decl.slice(0, at).trim();
    if (name.startsWith('--')) out[name.slice(2)] = decl.slice(at + 1).trim().replace(/\s+/g, ' ');
  }
  return out;
}

/** The value of every custom property in every `:root` block of web/src/styles/tokens.css, by name without the dashes. */
export function readTokens(): Record<string, string> {
  return rootTokens(readFileSync(TOKENS_CSS, 'utf8'));
}

/**
 * Every `.css` file under web/src (absolute paths), found by walking the folders.
 * tokens.css comes first, system.css second, legacy.css third, the rest in path order.
 */
export function cssFiles(): string[] {
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = resolve(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && entry.name.endsWith('.css')) found.push(full);
    }
  };
  walk(resolve(ROOT, 'web/src'));
  const rest = found.filter((f) => f !== TOKENS_CSS && f !== SYSTEM_CSS && f !== LEGACY_CSS).sort();
  return [TOKENS_CSS, SYSTEM_CSS, LEGACY_CSS, ...rest].filter((f) => found.includes(f));
}

/** WCAG 2.x relative luminance of a `#rrggbb` colour. */
export function luminance(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m || m[1] === undefined) throw new Error(`not a #rrggbb colour: ${hex}`);
  const channel = (offset: number) => {
    const c = parseInt(m[1]!.slice(offset, offset + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
}

export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
