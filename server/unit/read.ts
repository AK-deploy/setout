import type { Usage } from '../../shared/api.js';
import type { PlatePart, Pt } from '../../shared/unit/types.js';
import { readPlate } from '../../shared/unit/plate.js';
import type { Provider } from '../ai/provider.js';
import { PLATE_SYSTEM, plateQuestion } from '../prompts.js';
import { PLATE_SCHEMA } from './schema.js';
import type { Still } from './still.js';

export interface PlateRead {
  plate: PlatePart;
  model: string;
  usage: Usage;
  seconds: number;
}

/**
 * One call on the whole still. The reply is untrusted: code decides what to believe (readPlate).
 * A failed call is not caught here; the caller types it.
 */
export async function readPlateFromStill(provider: Provider, still: Still, aim: Pt, signal: AbortSignal): Promise<PlateRead> {
  const started = Date.now();
  const reply = await provider.read(
    {
      system: PLATE_SYSTEM,
      user: plateQuestion(still.width, still.height, aim),
      schema: PLATE_SCHEMA,
      purpose: 'plate_read',
      file: { mimeType: 'image/jpeg', data: still.jpeg },
    },
    signal,
  );
  return { plate: readPlate(reply.raw, still), model: reply.model, usage: reply.usage, seconds: (Date.now() - started) / 1000 };
}
