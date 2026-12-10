import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8');

describe('App shell (F-21)', () => {
  it('the shell marks script from the first byte, with no inline script', () => {
    expect(html).toContain('<html lang="en" class="js">');
    expect(html.match(/<script/g)).toHaveLength(1);
    expect(html).toMatch(/<script[^>]*type="module"[^>]*src="\/src\/main\.tsx"|<script[^>]*src="\/src\/main\.tsx"[^>]*type="module"/);
    expect(html).not.toContain('<style');
    expect(html).not.toMatch(/\son[a-z]+=/);
  });

  it('App asks for the language once, over an inert page', () => {
    expect(app).toContain('LanguageBlock');
    expect(app).toContain('inert={asking}');
    expect(app).toContain('useState(() => !chosen)');
    expect(app).toContain('onDone={() => setAsking(false)}');
    const wrapperEnd = app.indexOf('</div>', app.indexOf('<ErrorBoundary'));
    expect(wrapperEnd).toBeGreaterThan(0);
    expect(app.indexOf('<LanguageBlock')).toBeGreaterThan(wrapperEnd);
  });

  it('the page behind the block is held still, and its title block shows from the press on', () => {
    expect(app).toContain('<MotionHold.Provider value={asking}>');
    expect(app.indexOf('</MotionHold.Provider>')).toBeGreaterThan(app.indexOf('<LanguageBlock'));
    expect(app).toContain("chosen ? 'has-s0 s0-set' : 'has-s0'");
    expect(app).not.toContain("'go'");
    expect(app).not.toContain('"go"');
  });

  it('a pressed key holds its look', () => {
    expect(app).toContain('useEffect(() => holdPress(), [])');
  });

  it('the skip link names the sheet', () => {
    expect(app).toContain("t('Skip to sheet', 'सीधे शीट पर')");
    expect(app).not.toContain('Skip to content');
    expect(app).toContain('className="skip" href="#main"');
  });
});
