import type { DocumentTask, LookItem, ModelReply, Provider, TextTask } from './provider.js';

const NO_MODEL = 'No AI model is connected.';

/**
 * The provider used when no model is connected. It answers nothing: each call throws. Every
 * caller checks `provider.mode` first and says "no model" itself, so a throw here is a
 * mistake in the code, and it reaches the person as an error, never as an answer.
 */
export class StandInProvider implements Provider {
  readonly mode = 'standin' as const;
  readonly model = 'none';

  async look(_items: LookItem[]): Promise<ModelReply> {
    throw new Error(NO_MODEL);
  }

  async text(_task: TextTask): Promise<ModelReply> {
    throw new Error(NO_MODEL);
  }

  async read(_task: DocumentTask): Promise<ModelReply> {
    throw new Error(NO_MODEL);
  }
}
