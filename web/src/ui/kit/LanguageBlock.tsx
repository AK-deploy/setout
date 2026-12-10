import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { useT, type UiLanguage } from '../../lib/i18n';
import { cx } from './cx';
import { Pictogram } from './Pictogram';
import { useWide } from './Sheet';

/** The two names, each in its own script. Not passed through t(). */
const LANGUAGES: readonly { code: UiLanguage; name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'hi', name: 'हिन्दी' },
];

/** The inked word has been seen: the block starts to drop (the drop itself is the 240 ms transition of .s0-block). */
export const S0_HOLD_MS = 260;

/** The block has dropped away (at 500): the page behind is freed and its own motion may start. */
export const S0_GO_MS = 560;

/** Where the block stands on a laptop: the title block's own rectangle, so that it shares its rules. On a phone, or with no title block on the page, the stylesheet places it (an empty style). */
export function blockBox(rect: { left: number; top: number; width: number; height: number } | null, wide: boolean): CSSProperties {
  if (!wide || !rect || rect.width === 0) return {};
  return { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px`, right: 'auto', bottom: 'auto' };
}

/** Where the focus goes inside the block for an arrow key. `index` is the focused word, or -1 when the block itself has the focus: from the block, ArrowRight goes to the first word and ArrowLeft to the last; from a word, to the next or the one before, round the ends. Undefined for any other key. */
export function s0Step(index: number, count: number, key: string): number | undefined {
  if (key !== 'ArrowRight' && key !== 'ArrowLeft') return undefined;
  if (index < 0) return key === 'ArrowRight' ? 0 : count - 1;
  return (index + (key === 'ArrowRight' ? 1 : -1) + count) % count;
}

/**
 * The first landing's two words (SPEC S0): risen over the foot of whatever page the person came to. The press is one
 * sequence: at 0 ms the word inks and the page behind changes language; at 260 ms the block drops away; at 560 ms
 * `onDone` is called and the page's own motion may start. App decides when the block shows (F-21).
 */
export function LanguageBlock(props: { onDone: () => void }) {
  const { setLang } = useT();
  const wide = useWide();
  const [picked, setPicked] = useState<UiLanguage | undefined>(undefined);
  const [gone, setGone] = useState(false);
  const [box, setBox] = useState<CSSProperties>({});
  const blockRef = useRef<HTMLDivElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const id of pending) clearTimeout(id);
    };
  }, []);

  // The block itself takes the focus, never a word: both words stand bare and equal until Tab or an arrow key.
  useEffect(() => {
    blockRef.current?.focus({ preventScroll: true });
  }, []);

  useLayoutEffect(() => {
    // The title block may be swapped or grow after mount (the Loading sheet's one-row block, then the page's own): measure again when the page changes or the current one resizes.
    let watched: Element | null = null;
    const sizes = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(() => place());
    const place = () => {
      const tb = document.querySelector('.tb');
      if (tb !== watched) {
        if (watched) sizes?.unobserve(watched);
        watched = tb;
        if (tb) sizes?.observe(tb);
      }
      setBox(blockBox(tb?.getBoundingClientRect() ?? null, wide));
    };
    let alive = true;
    const placeIfAlive = () => {
      if (alive) place();
    };
    place();
    void document.fonts?.ready.then(placeIfAlive);
    window.addEventListener('resize', place);
    const mutations = new MutationObserver(place);
    mutations.observe(document.body, { childList: true, subtree: true });
    return () => {
      alive = false;
      window.removeEventListener('resize', place);
      mutations.disconnect();
      sizes?.disconnect();
    };
  }, [wide]);

  function pick(code: UiLanguage) {
    if (picked) return;
    setPicked(code);
    setLang(code);
    timers.current.push(setTimeout(() => setGone(true), S0_HOLD_MS));
    timers.current.push(setTimeout(() => props.onDone(), S0_GO_MS));
  }

  function onKeys(e: KeyboardEvent<HTMLDivElement>) {
    const words = [...(blockRef.current?.querySelectorAll<HTMLElement>('button') ?? [])];
    const next = s0Step(words.indexOf(document.activeElement as HTMLElement), words.length, e.key);
    if (next === undefined) return;
    e.preventDefault();
    words[next]?.focus();
  }

  return (
    <>
      <div className="s0-veil" />
      <div
        className={cx('s0-block', gone && 'is-gone')}
        role="dialog"
        aria-modal="true"
        aria-label="Language, भाषा"
        tabIndex={-1}
        style={box}
        ref={blockRef}
        onKeyDown={onKeys}
      >
        {LANGUAGES.map(({ code, name }) => (
          <button key={code} type="button" className={cx('key', picked === code && 'is-on')} lang={code} aria-current={picked === code ? 'true' : undefined} onClick={() => pick(code)}>
            <Pictogram name="tick" />
            <span>{name}</span>
          </button>
        ))}
      </div>
    </>
  );
}
