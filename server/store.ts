import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { CheckRun, Issue, ProjectCreate } from '../shared/api.js';
import type { Decision } from '../shared/findings.js';

/** The two pictures of one check: the site photo, and the design drawn from the same position. */
export interface RunImages {
  photo: Buffer;
  design: Buffer;
}

/** The only names a stored picture can have. */
export const IMAGE_NAME = /^(photo|design)$/;

function entries(images: RunImages): [string, Buffer][] {
  return [['photo', images.photo], ['design', images.design]];
}

export interface StoredProject extends ProjectCreate {
  id: string;
  createdAt: string;
}

/**
 * Everything a browser session owns is keyed by its session id, and no call can reach another
 * session's data. Projects are the exception: a printed QR sheet must open on any phone.
 */
export interface Store {
  readonly kind: string;
  saveRun(session: string, run: CheckRun, images: RunImages): Promise<void>;
  getRun(session: string, id: string): Promise<CheckRun | undefined>;
  listRuns(session: string): Promise<CheckRun[]>;
  getImage(session: string, id: string, name: string): Promise<Buffer | undefined>;
  setDecision(session: string, id: string, n: number, decision: Decision): Promise<CheckRun | undefined>;
  /** Take a person's decision off a finding. The check as it now stands, or undefined when there is no such finding. A finding with no decision is left as it is. */
  clearDecision(session: string, id: string, n: number): Promise<CheckRun | undefined>;
  saveIssue(session: string, issue: Issue): Promise<void>;
  listIssues(session: string): Promise<Issue[]>;
  saveProject(project: StoredProject): Promise<void>;
  getProject(id: string): Promise<StoredProject | undefined>;
  /** Every stored project, newest first. The built-in demo is not stored, so it is not listed here. */
  listProjects(): Promise<StoredProject[]>;
  /** Count one use against a daily cap. False when the cap is already reached. */
  take(counter: string, day: string, limit: number): Promise<boolean>;
  used(counter: string, day: string): Promise<number>;
  /** Erase everything a session owns. `checks` and `issues` are how many of each went; `erased` is their sum. */
  eraseSession(session: string): Promise<{ erased: number; checks: number; issues: number }>;
  /** Delete runs, photos and issues older than the cut-off. */
  purge(olderThan: Date): Promise<number>;
}

const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;

export function safeId(id: string): string {
  if (!SAFE_ID.test(id)) throw new Error('Unsafe id');
  return id;
}

export class MemoryStore implements Store {
  readonly kind = 'memory';
  private runs = new Map<string, Map<string, CheckRun>>();
  private images = new Map<string, Map<string, Buffer>>();
  private issues = new Map<string, Issue[]>();
  private projects = new Map<string, StoredProject>();
  private counters = new Map<string, number>();

  async saveRun(session: string, run: CheckRun, images: RunImages) {
    if (!this.runs.has(session)) this.runs.set(session, new Map());
    this.runs.get(session)?.set(run.id, structuredClone(run));
    this.images.set(`${session}/${run.id}`, new Map(entries(images)));
  }
  async getRun(session: string, id: string) {
    const run = this.runs.get(session)?.get(id);
    return run ? structuredClone(run) : undefined;
  }
  async listRuns(session: string) {
    return [...(this.runs.get(session)?.values() ?? [])].map((r) => structuredClone(r)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async getImage(session: string, id: string, name: string) {
    return this.images.get(`${session}/${id}`)?.get(name);
  }
  async setDecision(session: string, id: string, n: number, decision: Decision) {
    const run = this.runs.get(session)?.get(id);
    const finding = run?.findings.find((f) => f.n === n);
    if (!run || !finding) return undefined;
    finding.decision = decision;
    return structuredClone(run);
  }
  async clearDecision(session: string, id: string, n: number) {
    const run = this.runs.get(session)?.get(id);
    const finding = run?.findings.find((f) => f.n === n);
    if (!run || !finding) return undefined;
    delete finding.decision;
    return structuredClone(run);
  }
  async saveIssue(session: string, issue: Issue) {
    this.issues.set(session, [issue, ...(this.issues.get(session) ?? [])]);
  }
  async listIssues(session: string) {
    return [...(this.issues.get(session) ?? [])];
  }
  async saveProject(project: StoredProject) {
    this.projects.set(project.id, structuredClone(project));
  }
  async getProject(id: string) {
    const p = this.projects.get(id);
    return p ? structuredClone(p) : undefined;
  }
  async listProjects() {
    return [...this.projects.values()].map((p) => structuredClone(p)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async take(counter: string, day: string, limit: number) {
    const key = `${counter}/${day}`;
    const n = this.counters.get(key) ?? 0;
    if (n >= limit) return false;
    this.counters.set(key, n + 1);
    return true;
  }
  async used(counter: string, day: string) {
    return this.counters.get(`${counter}/${day}`) ?? 0;
  }
  async eraseSession(session: string) {
    const checks = this.runs.get(session)?.size ?? 0;
    const issues = this.issues.get(session)?.length ?? 0;
    for (const id of this.runs.get(session)?.keys() ?? []) this.images.delete(`${session}/${id}`);
    this.runs.delete(session);
    this.issues.delete(session);
    return { erased: checks + issues, checks, issues };
  }
  async purge(olderThan: Date) {
    let n = 0;
    const cut = olderThan.toISOString();
    for (const [session, runs] of this.runs) {
      for (const [id, run] of runs) {
        if (run.createdAt < cut) {
          runs.delete(id);
          this.images.delete(`${session}/${id}`);
          n++;
        }
      }
    }
    for (const [session, issues] of this.issues) {
      const kept = issues.filter((i) => i.createdAt >= cut);
      n += issues.length - kept.length;
      this.issues.set(session, kept);
    }
    return n;
  }
}

/** Plain files under one directory. Good for one instance with a mounted volume. */
export class FileStore implements Store {
  readonly kind = 'files';
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly root: string) {}

  private dir(...parts: string[]) {
    return path.join(this.root, ...parts.map(safeId));
  }

  /** One writer at a time, so a decision and a counter cannot interleave half-written files. */
  private serial<T>(task: () => Promise<T>): Promise<T> {
    const next = this.queue.then(task, task);
    this.queue = next.catch(() => undefined);
    return next;
  }

  private async writeJson(file: string, value: unknown) {
    await mkdir(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify(value));
    await rename(tmp, file);
  }

  private async readJson<T>(file: string): Promise<T | undefined> {
    try {
      return JSON.parse(await readFile(file, 'utf8')) as T;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
      throw err;
    }
  }

  private async list(dir: string): Promise<string[]> {
    try {
      return await readdir(dir);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw err;
    }
  }

  saveRun(session: string, run: CheckRun, images: RunImages) {
    return this.serial(async () => {
      const dir = this.dir('runs', session);
      await mkdir(dir, { recursive: true });
      for (const [name, bytes] of entries(images)) {
        await writeFile(path.join(dir, `${safeId(run.id)}-${name}.jpg`), bytes);
      }
      await this.writeJson(path.join(dir, `${safeId(run.id)}.json`), run);
    });
  }

  getRun(session: string, id: string) {
    return this.readJson<CheckRun>(path.join(this.dir('runs', session), `${safeId(id)}.json`));
  }

  async listRuns(session: string) {
    const dir = this.dir('runs', session);
    const runs: CheckRun[] = [];
    for (const name of await this.list(dir)) {
      if (!name.endsWith('.json')) continue;
      const run = await this.readJson<CheckRun>(path.join(dir, name));
      if (run) runs.push(run);
    }
    return runs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getImage(session: string, id: string, name: string) {
    if (!IMAGE_NAME.test(name)) return undefined;
    try {
      return await readFile(path.join(this.dir('runs', session), `${safeId(id)}-${name}.jpg`));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
      throw err;
    }
  }

  setDecision(session: string, id: string, n: number, decision: Decision) {
    return this.serial(async () => {
      const file = path.join(this.dir('runs', session), `${safeId(id)}.json`);
      const run = await this.readJson<CheckRun>(file);
      const finding = run?.findings.find((f) => f.n === n);
      if (!run || !finding) return undefined;
      finding.decision = decision;
      await this.writeJson(file, run);
      return run;
    });
  }

  clearDecision(session: string, id: string, n: number) {
    return this.serial(async () => {
      const file = path.join(this.dir('runs', session), `${safeId(id)}.json`);
      const run = await this.readJson<CheckRun>(file);
      const finding = run?.findings.find((f) => f.n === n);
      if (!run || !finding) return undefined;
      delete finding.decision;
      await this.writeJson(file, run);
      return run;
    });
  }

  saveIssue(session: string, issue: Issue) {
    return this.serial(() => this.writeJson(path.join(this.dir('issues', session), `${safeId(issue.id)}.json`), issue));
  }

  async listIssues(session: string) {
    const dir = this.dir('issues', session);
    const issues: Issue[] = [];
    for (const name of await this.list(dir)) {
      const issue = await this.readJson<Issue>(path.join(dir, name));
      if (issue) issues.push(issue);
    }
    return issues.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  saveProject(project: StoredProject) {
    return this.serial(() => this.writeJson(path.join(this.dir('projects'), `${safeId(project.id)}.json`), project));
  }

  getProject(id: string) {
    if (!SAFE_ID.test(id)) return Promise.resolve(undefined);
    return this.readJson<StoredProject>(path.join(this.dir('projects'), `${id}.json`));
  }

  async listProjects() {
    const dir = this.dir('projects');
    const projects: StoredProject[] = [];
    for (const name of await this.list(dir)) {
      // Only finished records: a write in progress has a `.tmp` name.
      if (!name.endsWith('.json')) continue;
      const project = await this.readJson<StoredProject>(path.join(dir, name));
      if (project) projects.push(project);
    }
    return projects.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  take(counter: string, day: string, limit: number) {
    return this.serial(async () => {
      const file = path.join(this.dir('counters'), `${safeId(counter)}-${safeId(day)}.json`);
      const n = (await this.readJson<{ n: number }>(file))?.n ?? 0;
      if (n >= limit) return false;
      await this.writeJson(file, { n: n + 1 });
      return true;
    });
  }

  async used(counter: string, day: string) {
    const file = path.join(this.dir('counters'), `${safeId(counter)}-${safeId(day)}.json`);
    return (await this.readJson<{ n: number }>(file))?.n ?? 0;
  }

  eraseSession(session: string) {
    return this.serial(async () => {
      const counts = { runs: 0, issues: 0 };
      for (const kind of ['runs', 'issues'] as const) {
        const dir = this.dir(kind, session);
        counts[kind] = (await this.list(dir)).filter((f) => f.endsWith('.json')).length;
        await rm(dir, { recursive: true, force: true });
      }
      return { erased: counts.runs + counts.issues, checks: counts.runs, issues: counts.issues };
    });
  }

  purge(olderThan: Date) {
    return this.serial(async () => {
      let n = 0;
      const cut = olderThan.toISOString();
      for (const kind of ['runs', 'issues']) {
        const base = path.join(this.root, kind);
        for (const session of await this.list(base)) {
          const dir = path.join(base, session);
          for (const name of await this.list(dir)) {
            if (!name.endsWith('.json')) continue;
            // Age comes from the record itself: a late review decision rewrites the file.
            const record = await this.readJson<{ id: string; createdAt: string }>(path.join(dir, name));
            if (!record || record.createdAt >= cut) continue;
            await rm(path.join(dir, name), { force: true });
            if (kind === 'runs') {
              const stem = `${name.slice(0, -5)}-`;
              for (const file of await this.list(dir)) {
                if (file.startsWith(stem) && file.endsWith('.jpg')) await rm(path.join(dir, file), { force: true });
              }
            }
            n++;
          }
        }
      }
      return n;
    });
  }
}
