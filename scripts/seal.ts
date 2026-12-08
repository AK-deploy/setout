// Seals half of the test cases (measurement.md, section 2). Run from the top folder.
//   npx tsx scripts/seal.ts --check    prints the split plan and writes nothing
//   npx tsx scripts/seal.ts            moves the files, writes the manifest and eval/seal.json, prints what to run
//   npx tsx scripts/seal.ts --verify   proves the sealed half is the one that was hashed
// It commits nothing and mails nothing: it prints what a person runs.
import { readFile } from 'node:fs/promises';
import { SEAL_RULE, SET_IDS, setOf } from '../eval/core/case.js';
import { MANIFEST, SEAL_FILE, seal, sha256, splitPlan, verifySealed } from '../eval/io/seal.js';

const ROOT = '.';

function say(line = ''): void {
  process.stdout.write(`${line}\n`);
}

function countLines(sealed: readonly string[], open: readonly string[]): string[] {
  return SET_IDS.map((set) => {
    const s = sealed.filter((id) => setOf(id) === set).length;
    const o = open.filter((id) => setOf(id) === set).length;
    return `${set}: ${s} sealed, ${o} open`;
  });
}

async function check(): Promise<number> {
  const plan = await splitPlan(ROOT);
  for (const line of countLines(plan.sealed, plan.open)) say(line);
  for (const note of plan.notes) say(note);
  for (const problem of plan.problems) say(problem);
  if (plan.problems.length > 0) return 2;
  say('Nothing was written.');
  return 0;
}

async function doSeal(): Promise<number> {
  let done;
  try {
    done = await seal(ROOT, new Date());
  } catch (error) {
    say(error instanceof Error ? error.message : String(error));
    return 2;
  }
  const { seal: file } = done;
  const sealedIds = SET_IDS.map((set) => `${set}: ${file.sealed[set]} sealed, ${file.open[set]} open`);
  for (const line of sealedIds) say(line);
  say(`Written: ${MANIFEST}, ${SEAL_FILE}`);
  say();
  say('Run:');
  say(`  git add ${MANIFEST} ${SEAL_FILE}`);
  say(`  git commit -m "Seal half of the test cases before Round 2" -m "${SEAL_RULE}"`);
  say();
  say('Copy eval/sealed to the USB stick. Give the coder eval/cases/open only.');
  say(file.manifestSha256);
  return 0;
}

async function verify(): Promise<number> {
  const result = await verifySealed(ROOT);
  let manifest: string | undefined;
  try {
    manifest = await readFile(`${ROOT}/${MANIFEST}`, 'utf8');
  } catch {
    manifest = undefined;
  }
  if (manifest !== undefined) {
    for (const line of manifest.split('\n')) {
      const path = /^[0-9a-f]{64} {2}(.+)$/.exec(line)?.[1];
      if (path === undefined) continue;
      const failed = result.problems.some((problem) => problem.startsWith(`${path} `));
      say(`${path}: ${failed ? 'FAILED' : 'OK'}`);
    }
  }
  for (const problem of result.problems) say(problem);
  if (!result.ok || manifest === undefined) return 1;
  say(sha256(manifest));
  return 0;
}

const flags = process.argv.slice(2);
const flag = flags[0];
if (flags.length > 1 || (flag !== undefined && flag !== '--check' && flag !== '--verify')) {
  say('Use --check, --verify, or no flag.');
  process.exit(2);
}
process.exit(await (flag === '--check' ? check() : flag === '--verify' ? verify() : doSeal()));
