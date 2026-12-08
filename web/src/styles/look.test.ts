import { afterEach, describe, expect, it, vi } from 'vitest';
import { claimNewLook, getLook, mountLooks, subscribeLook } from './look';

describe('look gate', () => {
  it('starts old', () => {
    expect(getLook()).toBe('old');
  });

  it('a claim makes it new, its release makes it old again', () => {
    const release = claimNewLook();
    expect(getLook()).toBe('new');
    release();
    expect(getLook()).toBe('old');
  });

  it('two claims need two releases', () => {
    const a = claimNewLook();
    const b = claimNewLook();
    a();
    expect(getLook()).toBe('new');
    b();
    expect(getLook()).toBe('old');
  });

  it('a release counts once', () => {
    const a = claimNewLook();
    a();
    a();
    const b = claimNewLook();
    expect(getLook()).toBe('new');
    b();
    expect(getLook()).toBe('old');
  });

  it('listeners hear every change', () => {
    const heard = vi.fn();
    const unsubscribe = subscribeLook(heard);
    const release = claimNewLook();
    expect(heard).toHaveBeenCalledTimes(1);
    release();
    expect(heard).toHaveBeenCalledTimes(2);
    unsubscribe();
    const again = claimNewLook();
    again();
    expect(heard).toHaveBeenCalledTimes(2);
  });
});

type FakeEl = { tagName: string; dataset: Record<string, string>; textContent: string; media: string };

describe('the two sheets go first', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('puts the old and the new style elements before everything already in the head', () => {
    const link = { tagName: 'LINK', dataset: {}, textContent: '', media: '' } as FakeEl;
    const children: FakeEl[] = [link];
    const documentElement = { dataset: {} as Record<string, string> };
    vi.stubGlobal('document', {
      head: { prepend: (...nodes: FakeEl[]) => children.unshift(...nodes) },
      documentElement,
      createElement: (tagName: string): FakeEl => ({ tagName: tagName.toUpperCase(), dataset: {}, textContent: '', media: '' }),
    });
    mountLooks({ old: 'a{}', next: 'b{}' });
    expect(children.map((c) => c.dataset.look ?? c.tagName)).toEqual(['old', 'new', 'LINK']);
    expect(children[0]?.textContent).toBe('a{}');
    expect(children[0]?.media).toBe('all');
    expect(children[1]?.media).toBe('not all');
    expect(documentElement.dataset.look).toBe('old');
  });
});
