import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CheckMeta, CheckRun } from '../../../shared/api';
import { ApiFailure } from '../lib/api';
import type { Capture } from './capture';
import { CheckStopped } from './problem';
import { sendCheck } from './run';

const sent: CheckMeta[] = [];

vi.mock('../lib/api', async (original) => ({
  ...(await original<typeof import('../lib/api')>()),
  api: { check: vi.fn() },
}));
vi.mock('../lib/session', () => ({ remember: vi.fn() }));

const { api } = await import('../lib/api');
const check = vi.mocked(api.check);

const canvas = () => ({ toBlob: (cb: (blob: Blob | null) => void) => cb(new Blob(['x'], { type: 'image/jpeg' })) }) as unknown as HTMLCanvasElement;

function capture(view?: Capture['view']): Capture {
  return {
    width: 1600,
    height: 1200,
    photo: canvas(),
    design: canvas(),
    marks: [
      {
        n: 1,
        element: { id: 'col-1', center: [0, 0, 0], size: [1, 1, 1] },
        box: [0.1, 0.1, 0.4, 0.5],
        area: 0.12,
        hull: [[0.1, 0.1], [0.4, 0.1], [0.4, 0.5]],
        depth: 18.25,
      },
    ],
    ...(view ? { view } : {}),
    leftOut: 0,
    hidden: 0,
    inView: ['col-1'],
  } as unknown as Capture;
}

const about = { projectId: 'p', anchorId: 'a', source: 'virtual' as const };
const run = { id: 'r1', projectId: 'p' } as unknown as CheckRun;

beforeEach(() => {
  sent.length = 0;
  check.mockReset();
  check.mockImplementation(async (meta) => {
    sent.push(meta);
    return run;
  });
});

describe('the meta carries depth and view', () => {
  it('sends the depth of each mark and the view as given', async () => {
    const view = { focalPx: 1248, atM: 20, eye: [-4.5, 21.5] as [number, number], towards: [0.5, -0.86] as [number, number] };
    await sendCheck(capture(view), about);
    expect(sent[0]?.marks[0]?.depth).toBe(18.25);
    expect(sent[0]?.view).toEqual(view);
  });

  it('sends no view key for a capture with no view', async () => {
    await sendCheck(capture(), about);
    expect('view' in (sent[0] as object)).toBe(false);
  });
});

describe('a stopped wait is not offline', () => {
  it('rejects with CheckStopped when the signal is aborted', async () => {
    const controller = new AbortController();
    check.mockImplementation(async () => {
      controller.abort();
      throw new ApiFailure('x', 0, 'offline');
    });
    await expect(sendCheck(capture(), about, controller.signal)).rejects.toBeInstanceOf(CheckStopped);
  });

  it('rejects with the ApiFailure when nothing was aborted', async () => {
    check.mockRejectedValue(new ApiFailure('x', 0, 'offline'));
    await expect(sendCheck(capture(), about)).rejects.toBeInstanceOf(ApiFailure);
  });
});
