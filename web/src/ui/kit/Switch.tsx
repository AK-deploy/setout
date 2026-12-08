import type { ReactNode } from 'react';
import { cx } from './cx';

export interface SwitchOption<V extends string> {
  value: V;
  label: ReactNode;
  lang?: string;
}

/** Two choices, one chosen: "Site" and "Drawing", or the language pair on the settings screen. */
export function Switch<V extends string>(props: { label: string; options: readonly [SwitchOption<V>, SwitchOption<V>]; value: V; onChange: (value: V) => void; className?: string }) {
  const { label, options, value, onChange, className } = props;
  return (
    <div className={cx('switch', className)} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" lang={o.lang} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
