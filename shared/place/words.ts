import { levelName, levelNameHi } from '../types.js';
import type { CannotPlace, CannotPlaceReason, Place, Placed } from './place.js';

export interface Words {
  en: string;
  hi: string;
}

export interface PlaceWordsOptions {
  /** True only when the place carried from one photo to the next is built (`TWO_PHOTO_PLACE`). */
  twoPhotos?: boolean;
}

export interface PlaceWordSet {
  outcome?: Words;
  line?: Words;
  short?: Words;
  reason?: Words;
  nextStep?: Words;
  /** Absent where no pose exists, so nothing was placed from a code: no sheet in view, the code covered, the code too small. */
  basis?: Words;
  basisShort?: Words;
  margin?: Words;
}

/** The words of a place that was stated: both basis lines are there. */
export interface PlacedWordSet extends PlaceWordSet {
  basis: Words;
  basisShort: Words;
}

/** The reasons where no camera position exists: the sheet's code gave no pose, so the place did not come from a code. */
const NO_POSE_REASONS: readonly CannotPlaceReason[] = ['no_sheet_in_view', 'code_covered', 'code_too_small'];

/** True when the place cannot be stated and no pose exists behind it. */
export const hasNoPose = (place: CannotPlace): boolean => NO_POSE_REASONS.includes(place.reason);

const CANNOT_PLACE: Words = { en: 'Cannot place', hi: 'जगह तय नहीं हो सकी' };

const BASIS_GEOMETRY: Words = {
  en: 'Placed by geometry. The printed sheet in the photo gave the camera position. No model was used.',
  hi: 'ज्यामिति से जगह तय हुई। फ़ोटो में दिख रही छपी शीट से कैमरे की जगह निकली। कोई मॉडल इस्तेमाल नहीं हुआ।',
};
const BASIS_BEFORE: Words = {
  en: 'Placed from the photo before this one. The sheet is in that photo, not in this one.',
  hi: 'जगह पिछली फ़ोटो से तय हुई। शीट उस फ़ोटो में है, इसमें नहीं।',
};
const BASIS_BEFORE_SHORT: Words = { en: 'Placed from the photo before this one.', hi: 'जगह पिछली फ़ोटो से तय हुई।' };
const BASIS_SHORT: Words = { en: 'Place from the sheet’s code', hi: 'जगह शीट के कोड से' };
const NO_MODEL: Words = { en: 'No model call. Place from the sheet’s code.', hi: 'मॉडल कॉल नहीं हुई। जगह शीट के कोड से।' };

const NO_SHEET_NEXT: Words = { en: 'Bring the printed floor sheet into the photo. Take the photo again.', hi: 'छपी फ़्लोर शीट को फ़ोटो में लाएँ। फ़ोटो फिर से लें।' };
const NO_SHEET_NEXT_TWO: Words = {
  en: 'Step back until the sheet’s code is in the frame, or take two photos: the sheet first, then the plate.',
  hi: 'तब तक पीछे हटें जब तक शीट का कोड फ़्रेम में न आए, या दो फ़ोटो लें: पहले शीट, फिर प्लेट।',
};
const STAND_OVER: Words = { en: 'Stand over the unit and aim down at it. Take the photo again.', hi: 'यूनिट के ठीक ऊपर खड़े होकर नीचे की ओर फ़ोटो लें।' };

const STEP_ASIDE: Words = { en: 'Step to the side of the unit and aim at its middle.', hi: 'यूनिट के बगल में जाएँ और उसके बीच पर निशाना लगाएँ।' };

/** Reasons with one fixed sentence. `between_two_pads` and `at_pad_edge` name pads, so they are written where the pad ids are known. */
const FIXED: Partial<Record<CannotPlaceReason, { reason: Words; nextStep: (o: PlaceWordsOptions) => Words }>> = {
  no_sheet_in_view: {
    reason: { en: 'No floor sheet is in this photo.', hi: 'इस फ़ोटो में फ़्लोर शीट नहीं है।' },
    nextStep: (o) => (o.twoPhotos === true ? NO_SHEET_NEXT_TWO : NO_SHEET_NEXT),
  },
  code_covered: {
    reason: { en: 'The code on the sheet is covered.', hi: 'शीट का कोड ढका हुआ है।' },
    nextStep: () => ({ en: 'Uncover the code on the sheet. Take the photo again.', hi: 'कोड पर से हाथ या सामान हटाएँ। फ़ोटो फिर से लें।' }),
  },
  sheet_not_flat: {
    reason: { en: 'The sheet is not flat.', hi: 'शीट सपाट नहीं है।' },
    nextStep: () => ({ en: 'Lay the sheet flat. Press down the corners. Take the photo again.', hi: 'शीट को सपाट बिछाएँ, कोने दबा दें। फ़ोटो फिर से लें।' }),
  },
  code_too_small: {
    reason: { en: 'The code on the sheet is too small in the photo.', hi: 'फ़ोटो में शीट का कोड बहुत छोटा है।' },
    nextStep: () => ({ en: 'Step closer. Keep the sheet in view.', hi: 'पास जाएँ। शीट फ़ोटो में रहे।' }),
  },
  view_too_low: {
    reason: { en: 'The phone is too low over the sheet.', hi: 'फ़ोन शीट के ऊपर बहुत नीचे है।' },
    nextStep: () => STAND_OVER,
  },
  camera_not_trusted: {
    reason: { en: 'The camera position cannot be trusted from this photo.', hi: 'इस फ़ोटो से कैमरे की जगह भरोसे से नहीं निकली।' },
    nextStep: () => ({ en: 'Step closer and a little to one side of the sheet. Take the photo again.', hi: 'पास जाएँ और शीट के थोड़ा बगल में खड़े हों। फ़ोटो फिर से लें।' }),
  },
};

/** One decimal, as the margin is shown. */
const oneDecimal = (m: number): string => (Math.round(m * 10) / 10).toFixed(1);

/**
 * Every sentence a person reads about a place, in both languages. The sentences are fixed; code
 * only puts in the pad ids, the level, the room and the margin.
 */
export function placeWords(place: Placed, options?: PlaceWordsOptions): PlacedWordSet;
export function placeWords(place: Place, options?: PlaceWordsOptions): PlaceWordSet;
export function placeWords(place: Place, options: PlaceWordsOptions = {}): PlaceWordSet {
  if (place.status === 'placed') {
    const out: PlacedWordSet = {
      basis: place.basis === 'placed_from_photo_before' ? BASIS_BEFORE : BASIS_GEOMETRY,
      basisShort: place.basis === 'placed_from_photo_before' ? BASIS_BEFORE_SHORT : BASIS_SHORT,
    };
    if (place.pad) {
      const { id } = place.pad;
      out.line = { en: `You are at pad ${id}, ${levelName(place.pad.level)}.`, hi: `आप पैड ${id}, ${levelNameHi(place.pad.level)} पर हैं।` };
      out.short = { en: `Place: pad ${id}, ${levelName(place.pad.level)}`, hi: `जगह: पैड ${id}, ${levelNameHi(place.pad.level)}` };
    } else if (place.room !== undefined) {
      out.line = { en: `${place.room}, on no planned pad.`, hi: `${place.roomHi ?? place.room}, किसी तय पैड पर नहीं।` };
    } else {
      out.line = { en: 'On no planned pad.', hi: 'किसी तय पैड पर नहीं।' };
    }
    if (place.margin) out.margin = { en: `Margin from this photo: ${oneDecimal(place.margin.m)} m`, hi: `इस फ़ोटो से मार्जिन: ${oneDecimal(place.margin.m)} m` };
    return out;
  }

  const out: PlaceWordSet = { outcome: CANNOT_PLACE };
  if (!hasNoPose(place)) {
    out.basis = NO_MODEL;
    out.basisShort = BASIS_SHORT;
  }
  if (place.reason === 'between_two_pads') {
    const [a, b] = place.pads ?? [];
    if (a !== undefined && b !== undefined) {
      out.reason = { en: `The aim point is within the margin of pads ${a} and ${b}.`, hi: `निशाना पैड ${a} और ${b} दोनों के मार्जिन के भीतर है।` };
      out.nextStep = STEP_ASIDE;
    }
  } else if (place.reason === 'at_pad_edge') {
    const [pad] = place.pads ?? [];
    if (pad !== undefined) {
      // New wording, in no wording file yet: it is the approved between-pads sentence for one pad, and waits for the owner's yes before it is shown.
      out.reason = { en: `The aim point is within the margin of the edge of pad ${pad}.`, hi: `निशाना पैड ${pad} के किनारे के मार्जिन के भीतर है।` };
      out.nextStep = STEP_ASIDE;
    }
  } else {
    const fixed = FIXED[place.reason];
    if (fixed) {
      out.reason = fixed.reason;
      out.nextStep = fixed.nextStep(options);
    }
  }
  if (place.margin) out.margin = { en: `Margin from this photo: ${oneDecimal(place.margin.m)} m`, hi: `इस फ़ोटो से मार्जिन: ${oneDecimal(place.margin.m)} m` };
  return out;
}
