import type { ReactNode } from 'react';
import { useT } from '../lib/i18n';

/**
 * The honesty stamp family (docs/DESIGN.md 4.9). A stamp is outlined, in the normal flow, and never pressable:
 * no hover, no pressed state, no chevron, no dismiss. Each label keeps its exact sentence.
 *
 *   StampBox   one 2 px ink box. When several labels apply they share it, one ruled row each, in this order:
 *              simulated, stand-in, not a survey. Never a stack of banners, never one merged sentence.
 *   StampRow   one label inside the box, with its own 8 px strip: solid ink for simulated, hatch for stand-in,
 *              empty for sample and for a plain label.
 *   StampPlate an opaque ink plate for over a picture (white 14/700), so the text holds over sky or brick.
 *
 * The sentences are written at the call site of t(), here, once each, so the copy lint and the honesty test read them.
 */
export type StampStrip = 'solid' | 'hatch' | 'empty';

export function StampBox({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`stamp${className ? ` ${className}` : ''}`}>{children}</div>;
}

export function StampRow({ strip, children }: { strip: StampStrip; children: ReactNode }) {
  return (
    <p className={`stamp-row strip-${strip}`}>
      <span className="stamp-strip" aria-hidden="true" />
      <span className="stamp-mark" aria-hidden="true" />
      <span className="stamp-text">{children}</span>
    </p>
  );
}

export function StampPlate({ children, corner = false }: { children: ReactNode; corner?: boolean }) {
  return <span className={`stamp-plate${corner ? ' corner' : ''}`}>{children}</span>;
}

/** Simulated site. */
export function SimulatedRow() {
  const { t } = useT();
  return <StampRow strip="solid">{t('Simulated site · not a photo', 'नक़ली साइट · असली फ़ोटो नहीं')}</StampRow>;
}

/** The plate for the corner of the simulated canvas. */
export function SimulatedPlate({ corner = true }: { corner?: boolean }) {
  const { t } = useT();
  return <StampPlate corner={corner}>{t('Simulated site · not a photo', 'नक़ली साइट · असली फ़ोटो नहीं')}</StampPlate>;
}

/** Offline stand-in on a result: above every result block and in the check header. */
export function StandInResultRow() {
  const { t } = useT();
  return (
    <StampRow strip="hatch">
      {t(
        'No AI model is connected to this server, so these answers are placeholders from an offline stand-in. Nothing looked at the photo.',
        'इस सर्वर से कोई AI मॉडल नहीं जुड़ा है, इसलिए ये उत्तर सिर्फ़ नमूने हैं। फ़ोटो को किसी ने नहीं देखा।',
      )}
    </StampRow>
  );
}

/** Offline stand-in, general: the top of Home and the footer line. */
export function StandInGeneralRow() {
  const { t } = useT();
  return (
    <StampRow strip="hatch">
      {t('No AI model is connected to this server. Checks return placeholder answers from an offline stand-in.', 'इस सर्वर से कोई AI मॉडल नहीं जुड़ा है। जाँच के उत्तर सिर्फ़ नमूने होंगे।')}
    </StampRow>
  );
}

/** Not a survey: the line that sits directly under the findings, or as the last row of a disclosure box. */
export function NotASurveyRow() {
  const { t } = useT();
  return <StampRow strip="empty">{t('Visual check, not a survey. Confirm on site before acting.', 'यह फ़ोटो से की गई जाँच है, सर्वे नहीं। कार्रवाई से पहले साइट पर पुष्टि करें।')}</StampRow>;
}

/** The result of a check can carry both: the stand-in sentence in a box of its own, ready for the page to place. */
export function StandInResultStamp() {
  return (
    <StampBox>
      <StandInResultRow />
    </StampBox>
  );
}

export function StandInGeneralStamp() {
  return (
    <StampBox>
      <StandInGeneralRow />
    </StampBox>
  );
}

export function SimulatedStamp() {
  return (
    <StampBox>
      <SimulatedRow />
    </StampBox>
  );
}

/** Sample: data that is simulated or sample, so a number is never mistaken for a measurement. */
export function SampleRow() {
  const { t } = useT();
  return <StampRow strip="empty">{t('Sample', 'नमूना')}</StampRow>;
}
