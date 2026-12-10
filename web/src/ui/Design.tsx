import { useState, type ReactNode } from 'react';
import { useT } from '../lib/i18n';
import {
  Bubble,
  Cells,
  Chars,
  Compare,
  Confidence,
  Cut,
  FigureField,
  FoldRow,
  Key,
  level,
  LoadingState,
  Notice,
  PICTOGRAM_NAMES,
  Pictogram,
  Plate,
  Row,
  Rows,
  ScaleBar,
  Sheet,
  Staff,
  Stamp,
  Tag,
  TextField,
  TitleBlock,
  Vial,
} from './kit';
import './setup/parts.css';
import { BRAND } from '../../../shared/brand';

// The parts page (development only: the route exists when `import.meta.env.DEV`). The specimen sheet of the shared kit: every part once, on the sample story's words, in both languages. It imports the kit and nothing else, and calls no API.
function Part(props: { name: string; children: ReactNode }) {
  return (
    <section className="pt-part">
      <h2 className="pt-name">{props.name}</h2>
      {props.children}
    </section>
  );
}

export function Design() {
  const { t } = useT();
  const [picture, setPicture] = useState<'site' | 'drawing'>('site');
  const [floor, setFloor] = useState<2 | 1 | 0 | 'all'>('all');
  const [grade, setGrade] = useState('M25');
  const [name, setName] = useState('');
  const [bay, setBay] = useState('3600');

  const field = (
    <>
      <Part name="type">
        <p className="t-answer">{t('Not built', 'नहीं बना')}</p>
        <p className="t-title">{t('Column B3', 'कॉलम B3')}</p>
        <p className="t-label">{t('second floor', 'दूसरी मंज़िल')}</p>
        <p className="t-min">{t('Ties', 'टाई')}</p>
        <p className="fig">8 mm @ 150 c/c</p>
      </Part>

      <Part name="key">
        <div className="pt-row">
          <Key>{t('Stop', 'रोकें')}</Key>
          <Key kind="ink" pictogram="camera">
            {t('Start camera', 'कैमरा शुरू करें')}
          </Key>
          <Key kind="ink" disabled pictogram="qrsheet">
            {t('Place QR sheets', 'QR शीट लगाएँ')}
          </Key>
          <Key disabled pictogram="camera">
            {t('Check', 'जाँचें')}
          </Key>
          <Key size="tool">{t('Erase', 'मिटाएँ')}</Key>
          <Key size="sq" pictogram="camera" aria-label={t('Check', 'जाँच करें')} />
          <Key kind="ink" after={<Plate n={19} kind="nb" />}>
            {t('Start with', 'शुरू करें')}
          </Key>
        </div>
      </Part>

      <Part name="cut">
        <Cut
          label={t('Picture', 'तस्वीर')}
          value={picture}
          onChange={setPicture}
          options={[
            { value: 'site', label: t('Virtual site', 'वर्चुअल साइट') },
            { value: 'drawing', label: t('Drawing', 'ड्रॉइंग') },
          ]}
        />
        <Cut fig label={t('Concrete', 'कंक्रीट')} value={grade} onChange={setGrade} options={['M20', 'M25', 'M30', 'M35'].map((g) => ({ value: g, label: g }))} />
      </Part>

      <Part name="staff">
        <Staff
          label={t('Floor', 'मंज़िल')}
          value={floor}
          onChange={setFloor}
          cells={[
            { value: 2, mark: '2', level: level(6.45), name: t('Second floor, level +6.450', 'दूसरी मंज़िल, लेवल +6.450') },
            { value: 1, mark: '1', level: level(3.45), name: t('First floor, level +3.450', 'पहली मंज़िल, लेवल +3.450') },
            { value: 0, mark: 'G', level: level(0.45), name: t('Ground floor, level +0.450', 'ग्राउंड फ़्लोर, लेवल +0.450') },
            { value: 'all', mark: t('All', 'सब'), name: t('All floors', 'सभी मंज़िलें'), word: true },
          ]}
        />
      </Part>

      <Part name="fld figf">
        <TextField label={t('Project name', 'प्रोजेक्ट का नाम')} placeholder={t('Project name', 'प्रोजेक्ट का नाम')} value={name} onChange={setName} />
        <div className="pt-row">
          <FigureField name={t('Bay 1 to 2, in millimetres', 'बे 1 से 2, मिलीमीटर में')} value={bay} onChange={setBay} />
          <FigureField state="unsure" describedBy="pt-chk" name={t('Bay B to C, in millimetres', 'बे B से C, मिलीमीटर में')} value="4500" onChange={() => undefined} />
          <FigureField state="wrong" name={t('Slab, in millimetres', 'स्लैब, मिलीमीटर में')} value="12" onChange={() => undefined} />
          <FigureField readOnly name={t('Plinth, in millimetres', 'प्लिंथ, मिलीमीटर में')} value="450" onChange={() => undefined} />
          <span id="pt-chk" className="sr">
            {t('Check this figure', 'यह आँकड़ा जाँचें')}
          </span>
        </div>
      </Part>

      <Part name="plate tag">
        <div className="pt-row">
          <Plate n={19} kind="nb" />
          <Plate n={2} kind="cj" />
          <Plate n={18} kind="ok" />
          <Plate n={19} kind="nb" size="l" />
          <Tag>P-1</Tag>
          <Tag>CH-01</Tag>
          <Bubble>B</Bubble>
          <Bubble>3</Bubble>
        </div>
      </Part>

      <Part name="rows">
        <Rows as="dl">
          <Row label={<Pictogram name="unit" />} labelName={t('Unit', 'यूनिट')} value={<Tag>CH-01</Tag>} end={<Pictogram name="tick" label={t('matches', 'मेल खाता है')} />} />
          <Row label={<Pictogram name="pad" />} labelName={t('Pad', 'पैड')} value={<Tag>P-1</Tag>} end={<Pictogram name="cross" label={t('does not match', 'मेल नहीं खाता')} />} />
        </Rows>
        <Rows>
          <Row label={t('Clear cover', 'कवर')} value="40 mm" />
          <FoldRow summary={<span className="t-title">{t('67 seen built', '67 बने दिखे')}</span>}>
            <p className="t-label">{t('Column C2', 'कॉलम C2')}</p>
          </FoldRow>
        </Rows>
      </Part>

      <Part name="cells">
        <Cells>
          <span>{t('QR sheets', 'QR शीट')}</span>
          <span>{t('Units', 'यूनिट')}</span>
          <span>{t('Records', 'रिकॉर्ड')}</span>
        </Cells>
      </Part>

      <Part name="chars cmp">
        <Chars text="WC-350-B" diff={[7]} />
        <Compare n={8} diff={[7]} />
        <Chars text="K24-09729" hidden={[7, 8]} />
      </Part>

      <Part name="stamp">
        <Stamp>{t('Confirmed', 'पुष्टि हुई')}</Stamp>
      </Part>

      <Part name="vial conf">
        <div className="pt-row">
          <Vial state="centre" name={t('Level: the unit is where it is planned', 'लेवल: यूनिट अपनी तय जगह पर है')} />
          <Vial state="off" name={t('Level: the unit is not where it is planned', 'लेवल: यूनिट अपनी तय जगह पर नहीं है')} />
          <Vial state="none" name={t('Level: no reading', 'लेवल: कोई रीडिंग नहीं')} />
          <Confidence steps={2} name={t('Two of three', 'तीन में से दो')} />
          <ScaleBar width={88} ratio="1:50" name={t('Scale 1 to 50', 'स्केल 1:50')} />
        </div>
      </Part>

      <Part name="pg">
        <div className="pt-pg">
          {PICTOGRAM_NAMES.map((n) => (
            <Pictogram key={n} name={n} label={n} />
          ))}
        </div>
      </Part>

      <Part name="state">
        <LoadingState />
        <Notice>{t('No connection', 'कनेक्शन नहीं है')}</Notice>
      </Part>
    </>
  );

  return (
    <Sheet
      title="Parts"
      h1="Parts"
      className="pt"
      field={field}
      foot={
        <TitleBlock back="/" title="Parts" sub={BRAND.name} mark={PICTOGRAM_NAMES.length} markName={t('37 pictograms', '37 पिक्टोग्राम')}>
          <Key>{t('Not right', 'सही नहीं')}</Key>
          <Key kind="ink">{t('Confirm', 'पुष्टि करें')}</Key>
        </TitleBlock>
      }
    />
  );
}
