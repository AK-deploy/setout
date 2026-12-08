import { BRAND } from '../../../../shared/brand';
import { plain } from '../../../../shared/words';
import { Link } from '../../lib/router';
import { cx } from './cx';
import { LangSwitch } from './LangSwitch';

/**
 * The page header: the project (or the product's name), the place being looked at, and the language switch. The
 * place line stays when empty, so the header keeps its height.
 */
export function Header(props: { project?: string; place?: string; className?: string }) {
  const { project, place, className } = props;
  return (
    <header className={cx('hdr', className)}>
      <p className="hdr-proj">
        <Link to="/">{project ? plain(project) : BRAND.name}</Link>
      </p>
      <p className="hdr-place">{place ? plain(place) : ''}</p>
      <LangSwitch />
    </header>
  );
}
