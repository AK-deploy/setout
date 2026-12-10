import { BRAND } from '../../../../shared/brand';
import './wordmark.css';

/** The product's name with the survey control point drawn as its o. As `h1` it is the start page's one heading; as `p` (the default) it is a named picture. */
export function Wordmark({ as = 'p' }: { as?: 'h1' | 'p' }) {
  const Tag = as;
  const [head, tail] = BRAND.name.split('o');
  return (
    <Tag className="wm" aria-label={BRAND.name} role={as === 'p' ? 'img' : undefined}>
      <span aria-hidden="true">{head}</span>
      <svg className="wm-o" viewBox="0 0 29 29" aria-hidden="true" focusable="false">
        <circle cx="14.5" cy="14.5" r="8.8" />
        <path className="wm-s" d="M14.5 5.7A8.8 8.8 0 0 1 23.3 14.5H14.5zM14.5 23.3A8.8 8.8 0 0 1 5.7 14.5H14.5z" />
        <path className="wm-x" d="M14.5 2.5v24M2.5 14.5h24" />
      </svg>
      <span aria-hidden="true">{tail}</span>
    </Tag>
  );
}
