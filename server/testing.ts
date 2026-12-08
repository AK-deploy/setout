import sharp from 'sharp';
import type { MarkedElement } from '../shared/repair.js';
import type { DocumentTask, LookItem, ModelReply, Provider, TextTask } from './ai/provider.js';
import { loadConfig } from './config.js';

/** Test helpers. Not part of the running server. */

export function testConfig(overrides: Record<string, string> = {}) {
  return loadConfig({ WEB_DIR: '/nonexistent', DATA_DIR: '/nonexistent', ...overrides });
}

export async function jpeg(width = 640, height = 480, colour = '#7a8a99'): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: colour } }).jpeg().toBuffer();
}

/** A provider whose answers a test writes out. Records what it was asked. */
export class ScriptedProvider implements Provider {
  readonly mode = 'live' as const;
  readonly model = 'scripted';
  /** The mark numbers of every look, in the order the calls were made. */
  looks: number[][] = [];
  strips: Buffer[] = [];
  texts: TextTask[] = [];
  documents: DocumentTask[] = [];

  constructor(
    private readonly script: {
      /** Answer for one look. `again` is true when these marks have been asked about before. */
      look: (targets: MarkedElement[], again: boolean) => unknown;
      text?: (task: TextTask) => unknown;
      read?: (task: DocumentTask) => unknown;
    },
  ) {}

  async look(items: LookItem[]): Promise<ModelReply> {
    const ns = items.map((i) => i.target.mark.n);
    const again = this.looks.some((earlier) => earlier.some((n) => ns.includes(n)));
    this.looks.push(ns);
    this.strips.push(...items.map((i) => i.strip));
    const raw = this.script.look(items.map((i) => i.target), again);
    if (raw instanceof Error) throw raw;
    return { raw, usage: { calls: 1, inputTokens: 1000 * items.length, outputTokens: 100 * items.length }, model: this.model };
  }

  async read(task: DocumentTask): Promise<ModelReply> {
    this.documents.push(task);
    if (!this.script.read) throw new Error('no document reading scripted');
    const raw = this.script.read(task);
    if (raw instanceof Error) throw raw;
    return { raw, usage: { calls: 1, inputTokens: 2000, outputTokens: 400 }, model: this.model };
  }

  async text(task: TextTask): Promise<ModelReply> {
    this.texts.push(task);
    if (!this.script.text) throw new Error('no text scripted');
    const raw = this.script.text(task);
    if (raw instanceof Error) throw raw;
    return { raw, usage: { calls: 1, inputTokens: 400, outputTokens: 120 }, model: this.model };
  }
}
