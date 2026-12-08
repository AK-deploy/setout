/**
 * The smoke script: a real call, by hand, with a real key. It SPENDS MONEY (the default mode makes
 * one small call; `--count` makes none that generate). No test, no module and no package script
 * imports it.
 *
 *   One real call:
 *     MODEL_PROVIDER=anthropic ANTHROPIC_API_KEY=... MODEL_SPEND_CAP_USD=1 DATA_DIR=./data npx tsx server/ai/smoke.ts
 *   Count the input tokens of the product's real requests (Claude only; nothing is generated):
 *     MODEL_PROVIDER=anthropic ANTHROPIC_API_KEY=... MODEL_SPEND_CAP_USD=1 DATA_DIR=./data npx tsx server/ai/smoke.ts --count
 *
 * The key is never printed. Run the default mode once.
 */
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import sharp from 'sharp';
import type { Mark } from '../../shared/api.js';
import { demoProject } from '../../shared/demo.js';
import type { MarkedElement } from '../../shared/repair.js';
import { loadConfig } from '../config.js';
import { prepareDrawing } from '../drawing.js';
import { type Picture, strip } from '../images.js';
import { ASK_SYSTEM, DRAWING_SYSTEM, ISSUE_SYSTEM, LOOK_SYSTEM, REPORT_SYSTEM } from '../prompts.js';
import { cropRegion } from '../verify.js';
import { AnthropicProvider } from './anthropic.js';
import { type ModelCall, ModelCallError, failureOf } from './provider.js';
import { toInr } from './prices.js';
import { TEXT_SCHEMAS, type Schema } from './schemas.js';
import { createProvider } from './select.js';

/** The least that can be cached on the models this product uses. */
const CACHE_MINIMUM = 512;

const out = (line: string): void => {
  process.stdout.write(`${line}\n`);
};

function fail(line: string): never {
  process.stderr.write(`${line}\n`);
  process.exit(1);
}

/** One real call through the whole stack: select, meter, ledger, provider. */
async function oneCall(): Promise<void> {
  const config = loadConfig();
  if (config.provider !== 'anthropic' && config.provider !== 'gemini') {
    fail('Set MODEL_PROVIDER to anthropic or gemini (with its key and MODEL_SPEND_CAP_USD) to run the smoke call.');
  }
  const provider = await createProvider(config);
  const started = Date.now();
  try {
    const reply = await provider.text(
      {
        system: 'Answer in JSON.',
        user: 'Reply with the word ready.',
        schema: { type: 'object', properties: { word: { type: 'string' } }, required: ['word'] },
        purpose: 'smoke',
      },
      AbortSignal.timeout(60_000),
    );
    const { usage } = reply;
    const costUsd = usage.costUsd ?? 0;
    const spend = provider.spend?.();
    out(`answer: ${JSON.stringify(reply.raw)}`);
    out(`model: ${reply.model}`);
    out(`seconds: ${((Date.now() - started) / 1000).toFixed(1)}`);
    out(`tokens in: ${usage.inputTokens}`);
    out(`tokens out: ${usage.outputTokens}`);
    out(`cache read: ${usage.cacheReadTokens ?? 0}`);
    out(`cache written: ${usage.cacheWriteTokens ?? 0}`);
    out(`thinking: ${usage.thinkingTokens ?? 0}`);
    out(`cost USD: ${costUsd.toFixed(6)}`);
    out(`cost INR: ${toInr(costUsd, config.usdInr)}`);
    out(`ledger: ${config.ledgerFile}`);
    if (spend) {
      out(`ledger total USD: ${spend.spentUsd.toFixed(6)}`);
      out(`left under the cap USD: ${spend.leftUsd.toFixed(6)} of ${spend.capUsd}`);
    }
  } catch (err) {
    const failure = failureOf(err);
    if (failure) fail(`The call failed: ${JSON.stringify(failure)}`);
    throw err;
  }
}

/** A plain picture of the given size, as the product holds a picture. */
async function plain(width: number, height: number, background: string): Promise<Picture> {
  const jpeg = await sharp({ create: { width, height, channels: 3, background } }).jpeg({ quality: 86 }).toBuffer();
  return { jpeg, width, height, sha256: createHash('sha256').update(jpeg).digest('hex') };
}

interface Row {
  name: string;
  counted: number;
  bound: number;
}

/** Count what the API says a call takes in, and what the meter will think it takes at most. */
async function measure(provider: AnthropicProvider, name: string, call: ModelCall, rows: Row[]): Promise<number> {
  const signal = AbortSignal.timeout(60_000);
  const counted = await provider.countInput(call, signal);
  const { inputTokens } = await provider.bound(call, signal);
  rows.push({ name, counted, bound: inputTokens });
  return counted;
}

async function countMode(): Promise<void> {
  const config = loadConfig();
  if (config.provider !== 'anthropic' || !config.anthropicApiKey) {
    fail('--count is for Claude: set MODEL_PROVIDER=anthropic with ANTHROPIC_API_KEY (and MODEL_SPEND_CAP_USD).');
  }
  const provider = new AnthropicProvider(config.anthropicApiKey, config.anthropicModel, { effort: config.anthropicEffort });
  const rows: Row[] = [];

  // (a) A look of 8 strips: the first 8 elements of the built-in project, in the middle of the frame.
  const [photo, design] = await Promise.all([plain(1600, 1200, '#bdbdbd'), plain(1600, 1200, '#e6e6e6')]);
  const mark = (n: number, elementId: string): Mark => ({
    n,
    elementId,
    box: [0.4, 0.4, 0.5, 0.6],
    area: 0.02,
    hull: [[0.4, 0.4], [0.5, 0.4], [0.5, 0.6], [0.4, 0.6]],
  });
  const marked: MarkedElement[] = demoProject()
    .elements.slice(0, 8)
    .map((element, i) => ({ mark: mark(i + 1, element.id), element }));
  const items = await Promise.all(
    marked.map(async (target) => ({ target, strip: await strip(photo, design, cropRegion(target.mark.box, 'close'), target.mark.hull) })),
  );
  await measure(provider, `look of ${items.length} strips`, { kind: 'look', items }, rows);

  // (b) A drawing read of the sample drawing.
  const file = await prepareDrawing(await readFile(path.resolve('examples/column-layout-shanti-a.png')));
  await measure(
    provider,
    'drawing read',
    {
      kind: 'read',
      task: {
        system: DRAWING_SYSTEM,
        user: 'Read this drawing and report the column grid, the sizes and the grades, each with the text you read it from.',
        schema: TEXT_SCHEMAS.drawing,
        file,
      },
    },
    rows,
  );

  // (c) One text call each for the issue, the day report and a question.
  const text = (system: string, user: string, schema: Schema): ModelCall => ({ kind: 'text', task: { system, user, schema } });
  await measure(provider, 'issue draft', text(ISSUE_SYSTEM, 'Column C3 on the second floor stands 3 cm off its place.', TEXT_SCHEMAS.issue), rows);
  await measure(provider, 'day report', text(REPORT_SYSTEM, 'Checked 8 elements on the second floor; 1 needs a person.', TEXT_SCHEMAS.report), rows);
  await measure(provider, 'question', text(ASK_SYSTEM, 'Which way is it off?', TEXT_SCHEMAS.answer), rows);

  out('input tokens, counted by the API against the most the meter allows');
  for (const r of rows) out(`${r.name}: counted ${r.counted}, bound ${r.bound}${r.counted > r.bound ? '  ABOVE THE BOUND' : ''}`);

  // The instructions alone: a text call with a one-word user text, then the same call with a
  // one-word system text; the difference is what the instructions add.
  const word: Schema = { type: 'object', properties: { word: { type: 'string' } }, required: ['word'] };
  const baseline = await provider.countInput(text('ok', 'ok', word), AbortSignal.timeout(60_000));
  const alone: Row[] = [];
  out(`cache minimum: ${CACHE_MINIMUM} tokens; a call with one-word instructions counts ${baseline}`);
  for (const [name, system] of [['LOOK_SYSTEM', LOOK_SYSTEM], ['DRAWING_SYSTEM', DRAWING_SYSTEM]] as const) {
    const call = text(system, 'ok', word);
    const signal = AbortSignal.timeout(60_000);
    const counted = await provider.countInput(call, signal);
    const { inputTokens } = await provider.bound(call, signal);
    alone.push({ name, counted, bound: inputTokens });
    const instructions = counted - baseline;
    out(`${name}: call counts ${counted} (bound ${inputTokens}${counted > inputTokens ? ', ABOVE THE BOUND' : ''}); instructions about ${instructions}; ${instructions >= CACHE_MINIMUM ? 'at or above' : 'below'} ${CACHE_MINIMUM}`);
  }

  if ([...rows, ...alone].some((r) => r.counted > r.bound)) process.exit(1);
}

async function main(): Promise<void> {
  if (process.argv.includes('--count')) await countMode();
  else await oneCall();
}

main().catch((err: unknown) => {
  if (err instanceof ModelCallError) fail(`The call failed: ${JSON.stringify(failureOf(err))}`);
  fail(err instanceof Error ? err.message : String(err));
});
