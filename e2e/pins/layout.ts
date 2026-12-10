import type { Pin } from '../words';

/**
 * What only the two layout files need (layout.e2e.ts, reflow.e2e.ts): the keys of the title block that the settled points name.
 * The shell, the sheet and the title block itself (`SEL.sheet`, `SEL.panel`, `SEL.titleBlock`, `SEL.tbAct`, `SEL.key`) are in
 * e2e/selectors.ts. No word is new here: the layout tests read no sentence, they measure.
 */
export const W = {} as const satisfies Record<string, Pin>;

export const S = {
  /** The main key of the title block: the inked one, last of the action row and on the right, where the thumb is (web/src/ui/kit/TitleBlock.tsx, Key.tsx, system.css `.tb-act`). */
  mainKey: 'footer.tb .tb-act .key.key--ink',
  /** The key of the action row that is not inked: on the left of the main key when the two stand side by side. */
  otherKey: 'footer.tb .tb-act .key:not(.key--ink)',
  /** The three ruled rows of Settings, which stand in the panel directly above the title block (web/src/ui/Privacy.tsx, ui/start/settings.css). */
  settingsRows: 'ul.rows.set > li',
} as const;
