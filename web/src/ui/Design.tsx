import { Header, PhonePage } from './kit';
import './setup/parts.css';

// The parts page (development only: the route exists when `import.meta.env.DEV`). Emptied for the redesign, so that no screen's change can break it: the specimen sheet of the new kit takes its place.
export function Design() {
  return (
    <PhonePage title="Parts" header={<Header />} className="pt-page" mainClassName="pt-main">
      <h1 className="answer gut">Parts</h1>
    </PhonePage>
  );
}
