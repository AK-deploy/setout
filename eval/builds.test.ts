import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { PASS_WORDS_THEN } from './core/builds.js';
import { commitOf } from './io/git.js';

const run = promisify(execFile);
const round1 = await commitOf('round1');

async function show(path: string): Promise<string> {
  return (await run('git', ['show', `round1:${path}`], { maxBuffer: 16 * 1024 * 1024 })).stdout;
}

describe('the builds', () => {
  it.skipIf(round1 === undefined)(
    'the quoted Round 1 words are the words of the tag (skipped: this copy has no tag round1)',
    async () => {
      const words = PASS_WORDS_THEN.round1;
      expect(words).toBeDefined();
      expect(await show('shared/findings.ts')).toContain(`as_designed: '${words?.en}'`);
      expect(await show('web/src/ui/status-words.ts')).toContain(`as_designed: '${words?.hi}'`);
    },
  );
});
