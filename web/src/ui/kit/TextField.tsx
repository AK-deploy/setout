import { cx } from './cx';

/** True when a placeholder is the field's name in at most two words (SPEC 6.8). */
export function placeholderOk(placeholder: string | undefined): boolean {
  if (placeholder === undefined || placeholder === '') return true;
  const text = placeholder.trim();
  if (/[.।?!…]$/.test(text)) return false;
  return text.split(/\s+/).length <= 2;
}

/**
 * A field: paper with a writing rule. The name is always there for a screen reader and is seen
 * only with `shown` (the design shows a field's name as its placeholder or as a pictogram).
 */
export function TextField(props: {
  label: string;
  shown?: boolean;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: 'text' | 'email' | 'tel' | 'url' | 'search';
  inputMode?: 'text' | 'numeric' | 'decimal' | 'tel' | 'email' | 'url' | 'search';
  enterKeyHint?: 'enter' | 'done' | 'go' | 'next' | 'search' | 'send';
  autoComplete?: string;
  maxLength?: number;
  required?: boolean;
  lang?: string;
  id?: string;
  name?: string;
  onEnter?: () => void;
  className?: string;
}) {
  const { label, shown, value, onChange, placeholder, type, inputMode, enterKeyHint, autoComplete, maxLength, required, lang, id, name, onEnter, className } = props;
  return (
    <label className={cx('fldl', className)}>
      <span className={shown ? 'lab' : 'sr'}>{label}</span>
      <input
        className="fld"
        id={id}
        name={name}
        type={type ?? 'text'}
        inputMode={inputMode}
        enterKeyHint={enterKeyHint}
        autoComplete={autoComplete ?? 'off'}
        maxLength={maxLength}
        required={required}
        lang={lang}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onEnter ? (e) => { if (e.key === 'Enter') { e.preventDefault(); onEnter(); } } : undefined}
      />
    </label>
  );
}
