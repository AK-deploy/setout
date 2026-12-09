import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, rmdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { CheckRun, Issue, ProjectCreate } from '../shared/api.js';
import type { Decision } from '../shared/findings.js';
import type { UnitCheck } from '../shared/unit/types.js';

/** The two pictures of one check: the site photo, and the design drawn from the same position. */
export interface RunImages {
  photo: Buffer;
  design: Buffer;
}

/** The only names a stored picture can have. */
export const IMAGE_NAME = /^(photo|design)$/;

/** The pictures of one unit check: the site photo, and the crop of the plate when one was read. */
export interface UnitImages {
  photo: Buffer;
  plate?: Buffer;
}

/** The only names a stored unit-check picture can have. */
export const UNIT_IMAGE_NAME = /^(photo|plate)$/;

function unitEntries(images: UnitImages): [string, Buffer][] {
  const list: [string, Buffer][] = [['photo', images.photo]];
  if (images.plate) list.push(['plate', images.plate]);
  return list;
}

function entries(images: RunImages): [string, Buffer][] {
  return [['photo', images.photo], ['design', images.design]];
}

export interface StoredProject extends ProjectCreate {
  id: string;
  createdAt: string;
  /**
   * When the newest check made with this project was made, as the last purge or an erase noted it. Absent until
   * one of them has seen a check of it. A project is kept for the retention after this time, or after `createdAt`
   * when it is absent; nothing else reads it.
   */
  usedAt?: string;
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
  /** A unit check with its photograph and, when one was read, the crop of its plate. Kept under the session that made it. */
  saveUnitCheck(session: string, check: UnitCheck, images: UnitImages): Promise<void>;
  getUnitCheck(session: string, id: string): Promise<UnitCheck | undefined>;
  /** The session's unit checks, newest first. */
  listUnitChecks(session: string): Promise<UnitCheck[]>;
  getUnitImage(session: string, id: string, name: 'photo' | 'plate'): Promise<Buffer | undefined>;
  /** Change one unit check, one writer at a time. The check as it now stands, or undefined when there is none. A plate picture given here is stored with it. */
  updateUnitCheck(session: string, id: string, change: (check: UnitCheck) => UnitCheck, images?: { plate?: Buffer }): Promise<UnitCheck | undefined>;
  saveIssue(session: string, issue: Issue): Promise<void>;
  listIssues(session: string): Promise<Issue[]>;
  saveProject(project: StoredProject): Promise<void>;
  getProject(id: string): Promise<StoredProject | undefined>;
  /** Every stored project, newest first. The built-in demo is not stored, so it is not listed here. */
  listProjects(): Promise<StoredProject[]>;
  /** Count one use against a daily cap. False when the cap is already reached. */
  take(counter: string, day: string, limit: number): Promise<boolean>;
  used(counter: string, day: string): Promise<number>;
  /**
   * Erase everything a session owns. `checks` and `issues` are how many of each went (a unit check is a check); `erased` is their sum.
   * Projects stay: each project the erased checks were made with is noted as used at the time of its newest such check, so it is
   * kept for the retention after that.
   */
  eraseSession(session: string): Promise<{ erased: number; checks: number; issues: number }>;
  /**
   * Delete runs, unit checks, photos and issues made before the cut-off, and each stored project that was made before
   * it and has had no check made with it since. The built-in projects are not stored, so they are never touched.
   * How many records went. `now` is the time old temporary files are measured against.
   */
  purge(olderThan: Date, now?: Date): Promise<number>;
}

const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** The ending of a file that is being written. A record's file ends in `.json`, a picture's in `.jpg`. */
const TMP = '.tmp';

/** A temporary file older than this was left by a write that was cut off: no write takes a day. */
const TMP_KEPT_MS = 24 * 60 * 60 * 1000;

/** Notes that a project had a check made at `at`, keeping the newest time. */
function noteUse(uses: Map<string, string>, projectId: unknown, at: unknown): void {
  if (typeof projectId !== 'string' || typeof at !== 'string') return;
  const held = uses.get(projectId);
  if (held === undefined || at > held) uses.set(projectId, at);
}

/** The time a project is kept from: its newest check that a purge or an erase noted, else when it was made. */
function keptFrom(project: Pick<StoredProject, 'createdAt' | 'usedAt'>): string {
  return project.usedAt !== undefined && project.usedAt > project.createdAt ? project.usedAt : project.createdAt;
}

export function safeId(id: string): string {
  if (!SAFE_ID.test(id)) throw new Error('Unsafe id');
  return id;
}

export class MemoryStore implements Store {
  readonly kind = 'memory';
  private runs = new Map<string, Map<string, CheckRun>>();
  private images = new Map<string, Map<string, Buffer>>();
  private units = new Map<string, Map<string, UnitCheck>>();
  private unitImages = new Map<string, Map<string, Buffer>>();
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
  async saveUnitCheck(session: string, check: UnitCheck, images: UnitImages) {
    if (!this.units.has(session)) this.units.set(session, new Map());
    this.units.get(session)?.set(check.id, structuredClone(check));
    this.unitImages.set(`${session}/${check.id}`, new Map(unitEntries(images)));
  }
  async getUnitCheck(session: string, id: string) {
    const check = this.units.get(session)?.get(id);
    return check ? structuredClone(check) : undefined;
  }
  async listUnitChecks(session: string) {
    return [...(this.units.get(session)?.values() ?? [])].map((c) => structuredClone(c)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async getUnitImage(session: string, id: string, name: 'photo' | 'plate') {
    if (!UNIT_IMAGE_NAME.test(name)) return undefined;
    return this.unitImages.get(`${session}/${id}`)?.get(name);
  }
  async updateUnitCheck(session: string, id: string, change: (check: UnitCheck) => UnitCheck, images?: { plate?: Buffer }) {
    const current = this.units.get(session)?.get(id);
    if (!current) return undefined;
    const next = structuredClone(change(structuredClone(current)));
    this.units.get(session)?.set(id, next);
    if (images?.plate) this.unitImages.get(`${session}/${id}`)?.set('plate', images.plate);
    return structuredClone(next);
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
    const checks = (this.runs.get(session)?.size ?? 0) + (this.units.get(session)?.size ?? 0);
    const issues = this.issues.get(session)?.length ?? 0;
    const uses = new Map<string, string>();
    for (const run of this.runs.get(session)?.values() ?? []) noteUse(uses, run.projectId, run.createdAt);
    for (const check of this.units.get(session)?.values() ?? []) noteUse(uses, check.projectId, check.createdAt);
    for (const [id, at] of uses) {
      const project = this.projects.get(id);
      if (project && at > keptFrom(project)) project.usedAt = at;
    }
    for (const id of this.runs.get(session)?.keys() ?? []) this.images.delete(`${session}/${id}`);
    for (const id of this.units.get(session)?.keys() ?? []) this.unitImages.delete(`${session}/${id}`);
    this.runs.delete(session);
    this.units.delete(session);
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
    for (const [session, units] of this.units) {
      for (const [id, check] of units) {
        if (check.createdAt < cut) {
          units.delete(id);
          this.unitImages.delete(`${session}/${id}`);
          n++;
        }
      }
    }
    for (const [session, issues] of this.issues) {
      const kept = issues.filter((i) => i.createdAt >= cut);
      n += issues.length - kept.length;
      this.issues.set(session, kept);
    }
    // A project goes when it was made before the cut-off and no check has been made with it since.
    const uses = new Map<string, string>();
    for (const runs of this.runs.values()) for (const run of runs.values()) noteUse(uses, run.projectId, run.createdAt);
    for (const units of this.units.values()) for (const check of units.values()) noteUse(uses, check.projectId, check.createdAt);
    for (const [id, project] of this.projects) {
      const seen = uses.get(id);
      if (seen !== undefined && seen > keptFrom(project)) project.usedAt = seen;
      if (keptFrom(project) < cut) {
        this.projects.delete(id);
        n++;
      }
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

  /**
   * The name a file is written under before it takes its own. Random, never the process id: in a
   * container every instance has the same process id, and two instances that write one record at
   * the same moment would then share one temporary file.
   */
  private tmpName(file: string): string {
    return `${file}.${randomUUID()}${TMP}`;
  }

  private async writeJson(file: string, value: unknown) {
    await mkdir(path.dirname(file), { recursive: true });
    const tmp = this.tmpName(file);
    await writeFile(tmp, JSON.stringify(value));
    await rename(tmp, file);
  }

  private async writeBytes(file: string, bytes: Buffer) {
    await mkdir(path.dirname(file), { recursive: true });
    const tmp = this.tmpName(file);
    await writeFile(tmp, bytes);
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

  /** The names in a folder; none when the folder is not there, or the name is a file and not a folder. */
  private async list(dir: string): Promise<string[]> {
    try {
      return await readdir(dir);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === 'ENOENT' || code === 'ENOTDIR') return [];
      throw err;
    }
  }

  /** When a file was last written, as an ISO time; undefined when it is no longer there. */
  private async writtenAt(file: string): Promise<string | undefined> {
    try {
      return (await stat(file)).mtime.toISOString();
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
      throw err;
    }
  }

  /**
   * When a stored record was made, and the project it names. A file that cannot be read as a record (cut off while
   * it was written) is aged by its own date, so it cannot stay for ever. Undefined when the file is gone.
   */
  private async madeAt(file: string): Promise<{ createdAt: string; projectId?: string } | undefined> {
    let record: { createdAt?: unknown; projectId?: unknown } | undefined;
    try {
      record = await this.readJson<{ createdAt?: unknown; projectId?: unknown }>(file);
      if (record === undefined) return undefined;
    } catch (err) {
      if (!(err instanceof SyntaxError)) throw err;
      record = undefined;
    }
    if (record && typeof record.createdAt === 'string') {
      return { createdAt: record.createdAt, ...(typeof record.projectId === 'string' ? { projectId: record.projectId } : {}) };
    }
    const written = await this.writtenAt(file);
    return written === undefined ? undefined : { createdAt: written };
  }

  /** Notes on a stored project that a check was made with it at `at`. Called under the write queue. A project that is not stored (a built-in one, or one that is gone) is left alone. */
  private async markUsed(id: string, at: string): Promise<void> {
    if (!SAFE_ID.test(id)) return;
    const file = path.join(this.dir('projects'), `${id}.json`);
    const project = await this.readJson<StoredProject>(file).catch((err: unknown) => {
      if (err instanceof SyntaxError) return undefined;
      throw err;
    });
    if (project && typeof project.createdAt === 'string' && at > keptFrom(project)) await this.writeJson(file, { ...project, usedAt: at });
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

  saveUnitCheck(session: string, check: UnitCheck, images: UnitImages) {
    return this.serial(async () => {
      const dir = this.dir('units', session);
      await mkdir(dir, { recursive: true });
      for (const [name, bytes] of unitEntries(images)) await this.writeBytes(path.join(dir, `${safeId(check.id)}-${name}.jpg`), bytes);
      await this.writeJson(path.join(dir, `${safeId(check.id)}.json`), check);
    });
  }

  getUnitCheck(session: string, id: string) {
    return this.readJson<UnitCheck>(path.join(this.dir('units', session), `${safeId(id)}.json`));
  }

  async listUnitChecks(session: string) {
    const dir = this.dir('units', session);
    const checks: UnitCheck[] = [];
    for (const name of await this.list(dir)) {
      if (!name.endsWith('.json')) continue;
      const check = await this.readJson<UnitCheck>(path.join(dir, name));
      if (check) checks.push(check);
    }
    return checks.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getUnitImage(session: string, id: string, name: 'photo' | 'plate') {
    if (!UNIT_IMAGE_NAME.test(name)) return undefined;
    try {
      return await readFile(path.join(this.dir('units', session), `${safeId(id)}-${name}.jpg`));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
      throw err;
    }
  }

  updateUnitCheck(session: string, id: string, change: (check: UnitCheck) => UnitCheck, images?: { plate?: Buffer }) {
    return this.serial(async () => {
      const dir = this.dir('units', session);
      const file = path.join(dir, `${safeId(id)}.json`);
      const current = await this.readJson<UnitCheck>(file);
      if (!current) return undefined;
      const next = change(current);
      if (images?.plate) await this.writeBytes(path.join(dir, `${safeId(id)}-plate.jpg`), images.plate);
      await this.writeJson(file, next);
      return next;
    });
  }

  saveIssue(session: string, issue: Issue) {
    return this.serial(() => this.writeJson(path.join(this.dir('issues', session), `${safeId(issue.id)}.json`), issue));
  }

  async listIssues(session: string) {
    const dir = this.dir('issues', session);
    const issues: Issue[] = [];
    for (const name of await this.list(dir)) {
      // Only finished records: a write in progress, or one that was cut off, has a `.tmp` name.
      if (!name.endsWith('.json')) continue;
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
      const counts = { runs: 0, units: 0, issues: 0 };
      const uses = new Map<string, string>();
      for (const kind of ['runs', 'units', 'issues'] as const) {
        const dir = this.dir(kind, session);
        const records = (await this.list(dir)).filter((f) => f.endsWith('.json'));
        counts[kind] = records.length;
        if (kind !== 'issues') {
          for (const name of records) {
            const made = await this.madeAt(path.join(dir, name));
            if (made) noteUse(uses, made.projectId, made.createdAt);
          }
        }
        await rm(dir, { recursive: true, force: true });
      }
      // Projects stay. One whose checks were just erased is kept for the retention after its newest check.
      for (const [id, at] of uses) await this.markUsed(id, at);
      const checks = counts.runs + counts.units;
      return { erased: checks + counts.issues, checks, issues: counts.issues };
    });
  }

  /**
   * The walk reads without the write queue and takes the queue for each deletion on its own, so a save waits for one
   * deletion at most, never for the whole walk. A record is read whole or not at all (it is written under another
   * name and renamed), and its age is the time in it, which a later decision does not change.
   */
  async purge(olderThan: Date, now: Date = new Date()): Promise<number> {
    let n = 0;
    const cut = olderThan.toISOString();
    const staleTmp = new Date(now.getTime() - TMP_KEPT_MS).toISOString();
    /** The newest check that is kept, for each project. */
    const uses = new Map<string, string>();
    const drop = (file: string) => this.serial(() => rm(file, { force: true }));
    /** A temporary file left by a write that was cut off goes after a day. True when the name is a temporary one. */
    const leftover = async (dir: string, name: string): Promise<boolean> => {
      if (!name.endsWith(TMP)) return false;
      const written = await this.writtenAt(path.join(dir, name));
      if (written !== undefined && written < staleTmp) await drop(path.join(dir, name));
      return true;
    };

    for (const kind of ['runs', 'units', 'issues'] as const) {
      const base = path.join(this.root, kind);
      for (const session of await this.list(base)) {
        const dir = path.join(base, session);
        const names = await this.list(dir);
        const kept = new Set<string>();
        for (const name of names) {
          if ((await leftover(dir, name)) || !name.endsWith('.json')) continue;
          const stem = name.slice(0, -5);
          const made = await this.madeAt(path.join(dir, name));
          if (!made) continue;
          if (made.createdAt >= cut) {
            kept.add(stem);
            if (kind !== 'issues') noteUse(uses, made.projectId, made.createdAt);
            continue;
          }
          const pictures = names.filter((f) => f.startsWith(`${stem}-`) && f.endsWith('.jpg'));
          await this.serial(async () => {
            await rm(path.join(dir, name), { force: true });
            for (const picture of pictures) await rm(path.join(dir, picture), { force: true });
          });
          n++;
        }
        // A picture whose record never arrived (the save was cut off between the two) goes by its own date.
        for (const name of names) {
          if (!name.endsWith('.jpg') || kept.has(name.slice(0, name.lastIndexOf('-')))) continue;
          const written = await this.writtenAt(path.join(dir, name));
          if (written !== undefined && written < cut) await drop(path.join(dir, name));
        }
        // A session with nothing left has no folder. Under the queue, so a save that has just made the folder is not caught between.
        await this.serial(async () => {
          if ((await this.list(dir)).length > 0) return;
          await rmdir(dir).catch((err: unknown) => {
            const code = (err as NodeJS.ErrnoException).code;
            if (code !== 'ENOENT' && code !== 'ENOTEMPTY' && code !== 'ENOTDIR') throw err;
          });
        });
      }
    }

    // A project goes when it was made before the cut-off and no check has been made with it since.
    const projects = path.join(this.root, 'projects');
    for (const name of await this.list(projects)) {
      if ((await leftover(projects, name)) || !name.endsWith('.json')) continue;
      const id = name.slice(0, -5);
      const file = path.join(projects, name);
      const made = await this.madeAt(file);
      if (!made) continue;
      const stored = await this.readJson<StoredProject>(file).catch(() => undefined);
      const seen = uses.get(id);
      const from = [made.createdAt, stored?.usedAt ?? '', seen ?? ''].sort().at(-1) as string;
      if (from < cut) {
        await drop(file);
        n++;
      } else if (seen !== undefined) {
        await this.serial(() => this.markUsed(id, seen));
      }
    }
    for (const name of await this.list(path.join(this.root, 'counters'))) await leftover(path.join(this.root, 'counters'), name);
    return n;
  }
}
