import { createHash } from 'node:crypto';
import type { MarkedElement } from '../../shared/repair.js';
import type { DocumentTask, LookItem, ModelReply, Provider, TextTask } from './provider.js';

/**
 * Answers when no model key is set, so the app runs offline and in tests. It never looks at
 * the pictures: each element gets a fixed answer from a hash of its id. The interface says so
 * wherever a stand-in result is shown.
 */
export class StandInProvider implements Provider {
  readonly mode = 'standin' as const;
  readonly model = 'offline-stand-in';

  private judge(me: MarkedElement) {
    const h = createHash('sha256').update(me.element.id).digest();
    const roll = (h[0] ?? 0) / 255;
    const confidence = 0.62 + ((h[1] ?? 0) / 255) * 0.36;
    const base = { mark: me.mark.n, confidence: Math.round(confidence * 100) / 100, note: 'Stand-in answer: nothing was looked at.' };
    if (roll < 0.1) return { ...base, status: 'missing' };
    if (roll < 0.16) return { ...base, status: 'shifted', offset_cm: 30, direction: 'right' };
    if (roll < 0.22) return { ...base, status: 'cannot_judge', confidence: 0.4 };
    return { ...base, status: 'as_designed' };
  }

  async look(items: LookItem[]): Promise<ModelReply> {
    return { raw: { findings: items.map((i) => this.judge(i.target)) }, usage: { calls: 1, inputTokens: 0, outputTokens: 0 }, model: this.model };
  }

  async text(task: TextTask): Promise<ModelReply> {
    return { raw: task.standin, usage: { calls: 1, inputTokens: 0, outputTokens: 0 }, model: this.model };
  }

  async read(task: DocumentTask): Promise<ModelReply> {
    return { raw: task.standin, usage: { calls: 1, inputTokens: 0, outputTokens: 0 }, model: this.model };
  }
}
