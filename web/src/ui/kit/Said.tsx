import type { ReactNode } from 'react';
import { WORDS } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { cx } from './cx';

/** A sentence with its speaker in front. With `quote` the words are inside quotation marks. */
export function Said(props: { who: ReactNode; quote?: boolean; lang?: string; className?: string; children: ReactNode }) {
  const { who, quote, lang, className, children } = props;
  return (
    <p className={cx('said', className)}>
      <span className="said-who">{who}</span>
      {quote ? <q lang={lang}>{children}</q> : <span lang={lang}>{children}</span>}
    </p>
  );
}

/** The model's words, always quoted and always after "{model} saw:". Plain text, never HTML. */
export function SaidByModel(props: { model: string; lang?: string; tight?: boolean; className?: string; children: string }) {
  const { model, lang, tight, className, children } = props;
  const { w } = useT();
  return (
    <Said who={w(WORDS.saidModel, { model })} quote lang={lang} className={cx(tight && 'said--tight', className)}>
      {children}
    </Said>
  );
}

/** Severity, reason and standard, always after "From the rule table:". The caller passes the severity sentence. */
export function SaidByTable(props: { severity?: ReactNode; why?: ReactNode; standard?: ReactNode; lang?: string; tight?: boolean; className?: string }) {
  const { severity, why, standard, lang, tight, className } = props;
  const { w } = useT();
  if (tight) {
    return (
      <p className={cx('said', 'said--tight', className)}>
        <span className="said-who said-inline">{w(WORDS.saidTable)}</span> <b>{severity}</b>
        {why ? <span className="said-why">{why}</span> : null}
        {standard ? <span className="said-std">{standard}</span> : null}
      </p>
    );
  }
  return (
    <Said who={w(WORDS.saidTable)} lang={lang} className={className}>
      <b>{severity}</b> {why} {standard}
    </Said>
  );
}
