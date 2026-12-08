// The three builds the scoreboard compares, and what is known about each before any run.
// Pure code: no `node:` import.

/** The three tags of measurement.md section 3, in column order. */
export const BUILD_IDS = ['round1', 'r2-start', 'final'] as const;
export type BuildId = (typeof BUILD_IDS)[number];

export type ResultSet = 'S1' | 'S2' | 'S3' | 'S3-plates';
export const RESULT_SETS: readonly ResultSet[] = ['S1', 'S2', 'S3', 'S3-plates'];

// r2-start is not run on the structure views, because the structure repair comes after that tag
// (measurement.md section 4).
export const NOT_PLANNED: Readonly<Record<BuildId, readonly ResultSet[]>> = {
  round1: [],
  'r2-start': ['S1'],
  final: [],
};

// What the Round 1 build printed for a pass, shown only as a quotation of that build on the repair page.
// Proof: `git show round1:shared/findings.ts | grep as_designed` and
// `git show round1:web/src/ui/status-words.ts | grep as_designed`.
// These words are in no t() call and the product says them of no present result.
export const PASS_WORDS_THEN: Readonly<Partial<Record<BuildId, { en: string; hi: string }>>> = {
  round1: { en: 'Matches the drawing', hi: 'ड्रॉइंग के अनुसार' },
};
