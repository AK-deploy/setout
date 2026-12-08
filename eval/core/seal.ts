// What eval/seal.json holds (measurement.md, section 2). Pure code, safe in a browser: no `node:` import.
import { z } from 'zod';
import type { SetId } from './case.js';

export interface SealFile {
  /** The sentence that fixes the rule (SEAL_RULE). */
  rule: string;
  /** When the split was made, as an ISO time. */
  sealedAt: string;
  /** SHA-256 of the text of eval/sealed-manifest.sha256. */
  manifestSha256: string;
  /** How many cases of each set are sealed. */
  sealed: Record<SetId, number>;
  /** How many cases of each set are open. */
  open: Record<SetId, number>;
}

const Count = z.number().int().nonnegative();
const Counts = z.strictObject({ S1: Count, S2: Count, S3: Count });

export const SealFileSchema = z.strictObject({
  rule: z.string().min(1),
  sealedAt: z.string().min(1),
  manifestSha256: z.string().regex(/^[0-9a-f]{64}$/),
  sealed: Counts,
  open: Counts,
});
