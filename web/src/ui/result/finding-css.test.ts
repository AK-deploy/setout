import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { REPAIR_WORDS } from '../unit/repair/words';

const finding = readFileSync(new URL('./finding.css', import.meta.url), 'utf8');
const system = readFileSync(new URL('../../styles/legacy.css', import.meta.url), 'utf8');
const body = readFileSync(new URL('./FindingBody.tsx', import.meta.url), 'utf8');
const phone = readFileSync(new URL('./FindingPhone.tsx', import.meta.url), 'utf8');

/** The declarations of the first rule whose selector list holds `selector`, comments taken out. */
function rule(css: string, selector: string): string | undefined {
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of plain.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if ((m[1] ?? '').split(',').some((s) => s.trim() === selector)) return (m[2] ?? '').trim();
  }
  return undefined;
}

/** Ids, classes and elements of a selector, as CSS counts them. */
function specificity(selector: string): [number, number, number] {
  const ids = (selector.match(/#[\w-]+/g) ?? []).length;
  const classes = (selector.match(/\.[\w-]+|\[[^\]]+\]|:(?!:)[\w-]+/g) ?? []).length;
  const elements = (selector.replace(/[#.][\w-]+|\[[^\]]+\]|:{1,2}[\w-]+(\([^)]*\))?/g, ' ').match(/[a-zA-Z][\w-]*/g) ?? []).length;
  return [ids, classes, elements];
}
const beats = (a: string, b: string): boolean => {
  const [x, y] = [specificity(a), specificity(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return (x[i] as number) > (y[i] as number);
  return false;
};

describe('the confidence line of a finding stays clear of the key plan', () => {
  it('the shared element block keeps a confidence line on one line, which lets a long one run under the plan', () => {
    expect(rule(system, '.elem .conf')).toMatch(/white-space:\s*nowrap/);
    // The block is a grid of the text and the plan: the text column is what the plan leaves.
    expect(rule(system, '.elem')).toMatch(/grid-template-columns:\s*1fr auto/);
    expect(rule(system, '.elem > :first-child')).toMatch(/min-width:\s*0/);
  });

  it('on the finding the line breaks inside its own column instead', () => {
    const own = rule(finding, '.elem.f-top .conf');
    expect(own, 'finding.css has the rule .elem.f-top .conf').toBeDefined();
    expect(own).toMatch(/white-space:\s*normal/);
    expect(own).toMatch(/text-wrap:\s*balance/);
  });

  it('that rule wins over the shared one whatever the order the two files load in', () => {
    expect(beats('.elem.f-top .conf', '.elem .conf')).toBe(true);
    // A check of the helper itself: equal selectors do not beat each other, and a class beats an element.
    expect(beats('.elem .conf', '.elem .conf')).toBe(false);
    expect(beats('.a', 'p')).toBe(true);
  });

  it('the finding draws the block the rule names, and loads its own styles', () => {
    expect(body).toMatch(/className="elem f-top gut"/);
    expect(`${body}\n${phone}`).toMatch(/import '\.\/finding\.css';/);
  });

  it('the line it is for is longer than the reference’s sample, in both languages', () => {
    // The reference screen wrote "Confidence high" (15 characters); 188 px beside a 128 px plan at 360 px holds about 22.
    const en = REPAIR_WORDS.confSeen.en.replace('{band}', 'medium');
    expect(en).toBe('Confidence medium: seen by eye.');
    expect(en.length).toBeGreaterThan('Confidence high'.length);
    expect(REPAIR_WORDS.confSeen.hi).toContain('{band}');
  });
});
