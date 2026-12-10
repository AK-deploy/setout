import { useT } from '../../lib/i18n';
import { Pictogram } from '../kit/Pictogram';
import { S8_WORDS } from './s8-words';
import { NEW_WORDS } from './words';

const STEPS = [
  ['read', S8_WORDS.stepDrawing],
  ['qrsheet', NEW_WORDS.sheets],
  ['tick', S8_WORDS.stepSave],
] as const;

/** The three steps of a new project as one dimension string: the drawing, the QR sheets, the save. The span being worked on carries the heavy bar; a step's name is for a screen reader only. */
export function StepsString({ current }: { current: 1 | 2 | 3 }) {
  const { t } = useT();
  return (
    <ol className="steps" aria-label={t(...S8_WORDS.steps)}>
      {STEPS.map(([name, words], i) => (
        <li key={name} aria-current={i + 1 === current ? 'step' : undefined}>
          <Pictogram name={name} />
          <span className="sr">{t(words[0], words[1])}</span>
          {i + 1 === current ? <i className="steps-bar" aria-hidden="true" /> : null}
        </li>
      ))}
    </ol>
  );
}
