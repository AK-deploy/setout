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

  it('does not export the language block, and still exports the old kit', () => {
    expect('LanguageBlock' in kit).toBe(false);
    expect(typeof kit.PhonePage).toBe('function');
    expect(typeof kit.FootBand).toBe('function');
    expect(typeof kit.Button).toBe('function');
    expect(typeof kit.Switch).toBe('function');
  });
});
