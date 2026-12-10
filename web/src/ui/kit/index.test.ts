import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as kit from './index';

describe('kit index', () => {
  it('exports the parts of the drawing sheet', () => {
    const functions = [
      'Sheet', 'useWide', 'useGo', 'mayGo', 'HatchDefs', 'TitleBlock', 'Key', 'holdPress', 'pressedKey',
      'LevelBody', 'Cut', 'Staff', 'radioStep', 'radioKeys', 'TextField', 'placeholderOk', 'FigureField',
      'Plate', 'Tag', 'Bubble', 'Rows', 'Row', 'FoldRow', 'Cells', 'Chars', 'Compare', 'Stamp', 'Vial',
      'Confidence', 'ScaleBar', 'Pictogram', 'useK', 'kOf', 'level',
    ] as const;
    for (const name of functions) expect(typeof kit[name], name).toBe('function');
    expect(kit.HATCH.brick).toBe('url(#h-brick)');
    expect(kit.BOARD).toBe('#e8e4da');
    expect(kit.PICTOGRAM_NAMES).toHaveLength(37);
    expect(typeof kit.WIDE_QUERY).toBe('string');
    expect(kit.PRESS_HOLD_MS).toBe(140);
    expect(kit.MotionHold).toBeDefined();
  });

  it('does not export the language block', () => {
    expect('LanguageBlock' in kit).toBe(false);
  });

  it('the old kit is gone', () => {
    const dir = fileURLToPath(new URL('.', import.meta.url));
    const files = ['Header', 'LangSwitch', 'QuietLine', 'CaptionBand', 'More', 'FootBand', 'Switch', 'List', 'Button', 'Answer', 'Said', 'Strip', 'Field'];
    for (const f of files) expect(existsSync(join(dir, `${f}.tsx`)), f).toBe(false);
    const names = [
      'PhonePage', 'WidePage', 'useFrame', 'Header', 'HeaderRow', 'LangSwitch', 'FootBand', 'Button', 'TextButton', 'TextControl',
      'Answer', 'CaptionBand', 'QuietLine', 'QuietRow', 'ListHead', 'ListRow', 'Strip', 'Switch', 'Said', 'SaidByModel',
      'SaidByTable', 'Field', 'More',
    ];
    for (const name of names) expect(name in kit, name).toBe(false);

    const src = join(dir, '..', '..');
    const sources = (d: string): string[] =>
      readdirSync(d, { withFileTypes: true }).flatMap((e) => {
        const p = join(d, e.name);
        if (e.isDirectory()) return sources(p);
        return /\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
      });
    const paths = ['Header', 'LangSwitch', 'FootBand', 'Button', 'Answer', 'CaptionBand', 'QuietLine', 'List', 'Strip', 'Switch', 'Said', 'Field', 'More'].map((f) => `/${f}'`);
    const classes = ['phone', 'wide', 'hdr', 'foot', 'btn', 'btn2', 'capband', 'lang'].map((c) => `className="${c}"`);
    for (const file of sources(src)) {
      const text = readFileSync(file, 'utf8');
      for (const p of paths) expect(text.includes(`from '`) && new RegExp(`from '[^']*${p}`).test(text), `${file} imports ${p}`).toBe(false);
      if (file.endsWith('.tsx')) for (const c of classes) expect(text.includes(c), `${file} has ${c}`).toBe(false);
    }
  });
});
