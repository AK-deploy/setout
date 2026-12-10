import { useEffect } from 'react';
import type { FieldKey } from '../../../shared/reading';
import { ApiFailure } from '../lib/api';
import { useT } from '../lib/i18n';
import { navigate, paths, useQuery, withQuery } from '../lib/router';
import { Key, Notice, Pictogram, Sheet, TextField, TitleBlock, cx } from './kit';
import { DrawingField, DrawingPanel } from './setup/DrawingStep';
import { ReadKeys } from './setup/ReadKeys';
import { SheetsField, SheetsPanel } from './setup/SheetsStep';
import { StepsString } from './setup/StepsString';
import { figId, keyOfFig } from './setup/figures';
import { gridEnds } from './setup/reader';
import { S8_WORDS } from './setup/s8-words';
import { useNewProject } from './setup/useNewProject';
import { NEW_WORDS, PLAN_WORDS, fieldLabel } from './setup/words';
import './setup/new-project.css';

/** Make a project from the numbers of a column layout plan: the drawing is the form. Read a drawing or write the figures on it, place the QR sheets, say what stands today, save. */
export function NewProject() {
  const { t } = useT();
  const p = useNewProject();
  const { form } = p;
  const asked = useQuery().get('step') === 'sheets';
  const ready = p.drawingGap === undefined && p.grid !== undefined;
  const step = asked && ready ? 'sheets' : 'values';
  useEffect(() => {
    if (asked && !ready) navigate(paths.newProject, true);
  }, [asked, ready]);
  if (p.saveFailure !== undefined && !(p.saveFailure instanceof ApiFailure)) throw p.saveFailure;

  // A hatched key that is pressed takes the person to the first thing that is missing.
  const focusOn = (id: string | undefined) => {
    if (!id) return;
    const el = document.getElementById(id);
    if (!el) return;
    const target = el.matches('input, select, button') ? el : el.querySelector<HTMLElement>('[tabindex="0"], input, select, button');
    target?.focus();
  };

  // What a screen reader hears on a hatched key.
  const ends = gridEnds(form.baysX, form.baysZ);
  const drawingWords = p.drawingGap ? t(...fieldLabel(keyOfFig(p.drawingGap) as FieldKey, ends)) : '';
  const saveGap = ((): { id?: string; words: string } => {
    switch (p.block?.key) {
      case 'name':
        return { id: 'np-name', words: t(...NEW_WORDS.name) };
      case 'castStoreys':
        return { id: figId('castStoreys'), words: t(...PLAN_WORDS.cast) };
      case 'brickworkStoreys':
        return { id: figId('brickworkStoreys'), words: t(...PLAN_WORDS.brick) };
      case 'edgeProtection':
        return { id: figId('edgeProtection'), words: t(...PLAN_WORDS.edge) };
      case 'scaffold':
        return { id: figId('scaffold'), words: t(...PLAN_WORDS.scaffold) };
      case 'anchors':
        return { id: 'col-A1', words: t(...NEW_WORDS.sheets) };
      case 'problem':
        return { words: t(...NEW_WORDS.notBuilding) };
      default:
        return { words: '' };
    }
  })();

  const head = (
    <div className="np-top">
      <div className="np-name">
        <Pictogram name="sheet-new" />
        <TextField id="np-name" label={t(...NEW_WORDS.name)} placeholder={t(...NEW_WORDS.name)} value={form.name} maxLength={80} onChange={(name) => p.update({ name })} />
      </div>
      {step === 'values' ? <ReadKeys noModel={p.noModel} busy={p.busy} failure={p.failure} onFile={p.onFile} onSample={p.onSample} sampleFailed={p.sampleFailed} /> : null}
      <StepsString current={step === 'values' ? 1 : 2} />
      <span className="sr" id="np-gap">
        {step === 'values' ? drawingWords : saveGap.words}
      </span>
    </div>
  );

  // What the reader said of the sheet as a whole stands at the foot of the drawing's field, so the head and the plan do not move when a reading lands.
  const units = p.read?.reading.units;
  const fixedNote = /^(The drawing is in feet and inches|The drawing does not say what|No units on the sheet)/;
  const notes = (p.read?.reading.notes ?? []).map((note) => {
    if (fixedNote.test(note) && units === 'ft-in') return { text: t('The drawing is in feet and inches. Every length was converted to millimetres.', 'ड्रॉइंग फ़ुट और इंच में है। हर नाप मिलीमीटर में बदली गई।'), en: false };
    if (fixedNote.test(note) && units === 'unknown') return { text: t('No units on the sheet. Read as millimetres.', 'शीट पर इकाई नहीं लिखी। मिलीमीटर मानकर पढ़ा।'), en: false };
    return { text: note, en: true };
  });
  const field =
    step === 'values' ? (
      <>
        <DrawingField p={p} />
        {notes.length > 0 ? (
          <div className="np-notes" style={{ gridColumn: '1 / -1', margin: '0 var(--gut) 12px' }}>
            {notes.map((note, i) => (
              <Notice key={i}>{note.en ? <span lang="en">{note.text}</span> : note.text}</Notice>
            ))}
          </div>
        ) : null}
      </>
    ) : (
      <SheetsField p={p} />
    );
  const panel = step === 'values' ? <DrawingPanel p={p} /> : <SheetsPanel p={p} />;

  const foot = (
    <TitleBlock back={step === 'values' ? '/' : paths.newProject} title={t(...NEW_WORDS.title)} mark="mm" markName={t(...S8_WORDS.mm)}>
      {step === 'values' ? (
        <Key kind="ink" pictogram="qrsheet" to={withQuery(paths.newProject, { step: 'sheets' })} disabled={!ready} describedBy={ready ? undefined : 'np-gap'} onBlocked={() => focusOn(p.drawingGap)}>
          {t(...S8_WORDS.place)}
        </Key>
      ) : (
        <Key kind="ink" pictogram="tick" onClick={p.save} disabled={p.saving || p.block !== undefined} describedBy={p.block ? 'np-gap' : undefined} onBlocked={() => focusOn(saveGap.id)}>
          {t(...S8_WORDS.save)}
        </Key>
      )}
    </TitleBlock>
  );

  return <Sheet title={step === 'values' ? t(...NEW_WORDS.title) : t(...NEW_WORDS.sheets)} h1={t(...NEW_WORDS.title)} className={cx('s8', step === 'sheets' && 'is-step2', p.reveal && 'is-read')} head={head} field={field} panel={panel} foot={foot} />;
}
