import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { REPLY_CH02, REPLY_INVENTED } from '../../shared/unit/replies.js';
import { ModelCallError } from '../ai/provider.js';
import { toAnthropic, toGemini } from '../ai/schemas.js';
import { resizedSize, visualTokens } from '../ai/tokens.js';
import { ImageError } from '../images.js';
import { PLATE_SYSTEM, plateQuestion } from '../prompts.js';
import { ScriptedProvider, jpeg } from '../testing.js';
import { readPlateFromStill } from './read.js';
import { PLATE_SCHEMA } from './schema.js';
import { cropPlate, prepareStill } from './still.js';

const signal = new AbortController().signal;
const NO_LOOK = () => {
  throw new Error('no look expected');
};

describe('the plate read', () => {
  it('sends one picture at the size the model sees', async () => {
    const still = await prepareStill(await jpeg(3000, 2250));
    expect([still.width, still.height]).toEqual(resizedSize(3000, 2250));
    expect(visualTokens(still.width, still.height)).toBeLessThanOrEqual(4784);
    const meta = await sharp(still.jpeg).metadata();
    expect([meta.width, meta.height]).toEqual([still.width, still.height]);
    expect([still.originalWidth, still.originalHeight]).toEqual([3000, 2250]);
    expect(still.sha256).toMatch(/^[0-9a-f]{64}$/);

    const small = await prepareStill(await jpeg(1600, 1200));
    expect([small.width, small.height]).toEqual([1600, 1200]);
  });

  it('a file that is not a picture is an image error', async () => {
    await expect(prepareStill(Buffer.from('not a picture'))).rejects.toThrow(ImageError);
  });

  it('asks once, with the size and the aim point in pixels', async () => {
    const provider = new ScriptedProvider({ look: NO_LOOK, read: () => REPLY_CH02 });
    const still = await prepareStill(await jpeg(3000, 2250));
    await readPlateFromStill(provider, still, [0.5, 0.5], signal);
    expect(provider.documents).toHaveLength(1);
    expect(provider.looks).toHaveLength(0);
    expect(provider.texts).toHaveLength(0);
    const [task] = provider.documents;
    expect(task.file.mimeType).toBe('image/jpeg');
    const sent = await sharp(task.file.data).metadata();
    expect([sent.width, sent.height]).toEqual([still.width, still.height]);
    expect(task.user).toContain(`${still.width} by ${still.height}`);
    expect(task.user).toContain(`x ${Math.round(0.5 * still.width)}, y ${Math.round(0.5 * still.height)}`);
    expect(task.user).toBe(plateQuestion(still.width, still.height, [0.5, 0.5]));
    expect(task.system).toBe(PLATE_SYSTEM);
    expect(task.schema).toBe(PLATE_SCHEMA);
    expect(task.purpose).toBe('plate_read');
  });

  it('the reply goes through readPlate', async () => {
    const still = await prepareStill(await jpeg(2000, 1500));
    const read = await readPlateFromStill(new ScriptedProvider({ look: NO_LOOK, read: () => REPLY_CH02 }), still, [0.5, 0.5], signal);
    expect(read.plate.status).toBe('read');
    expect(read.plate.model?.text).toBe('WC-350-A');
    expect(read.plate.serial?.text).toBe('K24-07731');
    expect(read.model).toBe('scripted');

    const bad = await readPlateFromStill(new ScriptedProvider({ look: NO_LOOK, read: () => REPLY_INVENTED }), still, [0.5, 0.5], signal);
    expect(bad.plate).toMatchObject({ status: 'not_assessed', reason: 'incomplete' });
  });

  it("a failure of the call is the caller's to type", async () => {
    const error = new ModelCallError('timeout', 'The model did not answer in time.', { seconds: 25 });
    const still = await prepareStill(await jpeg(800, 600));
    await expect(readPlateFromStill(new ScriptedProvider({ look: NO_LOOK, read: () => error }), still, [0.5, 0.5], signal)).rejects.toBe(error);
  });

  it('the schema compiles for both providers', () => {
    const claude = toAnthropic(PLATE_SCHEMA) as any;
    const objects: any[] = [];
    const walk = (node: any): void => {
      if (!node || typeof node !== 'object') return;
      if (node.type === 'object') objects.push(node);
      Object.values(node.properties ?? {}).forEach(walk);
      walk(node.items);
      (node.anyOf ?? []).forEach(walk);
    };
    walk(claude);
    expect(objects.length).toBeGreaterThanOrEqual(3);
    for (const o of objects) expect(o.additionalProperties).toBe(false);
    for (const key of ['plate_box', 'model', 'serial']) {
      expect(claude.properties[key].anyOf).toHaveLength(2);
      expect(claude.properties[key].anyOf[1]).toEqual({ type: 'null' });
    }
    expect(JSON.stringify(claude)).not.toMatch(/minimum|maximum|minLength|maxLength|minItems|maxItems/);

    const gemini = toGemini(PLATE_SCHEMA) as any;
    for (const key of ['plate_box', 'model', 'serial']) expect(gemini.properties[key].nullable).toBe(true);
    expect(gemini.properties.lines.nullable).toBeUndefined();
  });

  it('crops the plate from the full picture', async () => {
    const still = await prepareStill(await jpeg(4000, 3000));
    const crop = await sharp(await cropPlate(still, [0.4, 0.4, 0.6, 0.5])).metadata();
    expect([crop.width, crop.height]).toEqual([1040, 390]);
    const edge = await sharp(await cropPlate(still, [0, 0, 1, 1])).metadata();
    expect(Math.max(edge.width ?? 0, edge.height ?? 0)).toBe(1600);
  });

  it('the instructions ask for characters and nothing else', () => {
    expect(PLATE_SYSTEM).toContain('O and the digit 0 are different characters');
    expect(PLATE_SYSTEM).toContain('Only the characters.');
    for (const word of ['right unit', 'pad', 'order']) expect(PLATE_SYSTEM).not.toContain(word);
  });
});
