// Scores a plate close-up by exact comparison with what the shooter typed (measurement.md, section 1, "Plates").
// Pure code: no `node:` import. Nothing is normalised: no case change, no trimming, O and 0 stay different.
import { z } from 'zod';
import { ON_NO_ORDER } from './case.js';

/**
 * The part of the answer of check_unit_here that the score reads, and nothing more.
 * The tool returns every key and writes an unknown value as null, so each field is nullish; null is absent.
 * `plate.status` is one of 'read', 'cannot_read', 'not_assessed', 'not_asked', 'reading'.
 */
export const PlateAnswerSchema = z
  .object({
    outcome: z.string().nullish(),
    plate: z
      .object({
        status: z.string(),
        model_text: z.string().nullish(),
        serial_text: z.string().nullish(),
        reason: z.string().nullish(),
      })
      .passthrough()
      .nullish(),
    unit: z.object({ tag: z.string() }).passthrough().nullish(),
    records: z.object({ order_line: z.string().nullish() }).passthrough().nullish(),
    model: z.string().nullish(),
    model_calls: z.number().nullish(),
    cost_inr: z.number().nullish(),
  })
  .passthrough();
export type PlateAnswer = z.infer<typeof PlateAnswerSchema>;

/** Every plate ends in exactly one of four counts. Printed and household plates are two rows, never added. */
export type PlateCount = 'right' | 'wrong' | 'refused' | 'no_answer';

/**
 * The record the answer matched the plate to: "PO 1045 line 3, CH-02", the form of `true_record`, or
 * ON_NO_ORDER when the plate was read and neither an order line nor a unit came with it.
 * A close-up has no floor sheet in it, so `outcome` is not read here; the plate part is what counts.
 */
export function matchedRecord(a: PlateAnswer): string | undefined {
  if (a.plate?.status !== 'read') return undefined;
  const line = a.records?.order_line;
  const tag = a.unit?.tag;
  if (line && tag) return `${line}, ${tag}`;
  if (!line && !tag) return ON_NO_ORDER;
  // Only one of the two came back: not a record, and not "on no order" either.
  return `${line ?? ''}, ${tag ?? ''}`;
}

/** The characters the answer shows from the plate: model text then serial text, those present and not empty. */
export function shownCharacters(a: PlateAnswer): string[] {
  return [a.plate?.model_text, a.plate?.serial_text].filter((s): s is string => typeof s === 'string' && s !== '');
}

export function countPlate(
  truth: { text: readonly string[]; true_record: string },
  a: PlateAnswer | undefined,
): PlateCount {
  if (!a || !a.plate || a.plate.status === 'not_assessed') return 'no_answer';
  if (a.plate.status === 'cannot_read') return 'refused';
  if (matchedRecord(a) !== truth.true_record) return 'wrong';
  const shown = shownCharacters(a);
  if (shown.length === 0) return 'wrong';
  // Right only when every string shown is a whole line of the plate: a part of a line is not a read.
  return shown.every((s) => truth.text.includes(s)) ? 'right' : 'wrong';
}
