/// <reference lib="webworker" />
import jsQR from 'jsqr';
import { type Correspondence, refinePatterns } from '../../../shared/pose/refine';

/** Finds a QR code in one camera frame, off the main thread. */
export interface QrRequest {
  id: number;
  width: number;
  height: number;
  pixels: ArrayBuffer;
  /** Side of the printed code in metres, for placing the refined points on it. */
  codeSize: number;
}

export interface QrReply {
  id: number;
  found?: {
    text: string;
    /** Top-left, top-right, bottom-right, bottom-left of the code as printed, in pixels. */
    corners: [[number, number], [number, number], [number, number], [number, number]];
    /**
     * The code's finder and alignment centres, found to a fraction of a pixel, each with its
     * place on the printed code. Missing when they could not be refined; use the corners then.
     */
    points?: Correspondence[];
  };
}

self.onmessage = (event: MessageEvent<QrRequest>) => {
  const { id, width, height, pixels, codeSize } = event.data;
  const reply: QrReply = { id };
  try {
    const rgba = new Uint8ClampedArray(pixels);
    const code = jsQR(rgba, width, height, { inversionAttempts: 'dontInvert' });
    if (code) {
      const l = code.location;
      const at = (p: { x: number; y: number }): [number, number] => [p.x, p.y];
      const points = refinePatterns(
        rgba,
        width,
        height,
        {
          topLeft: at(l.topLeftFinderPattern),
          topRight: at(l.topRightFinderPattern),
          bottomLeft: at(l.bottomLeftFinderPattern),
          alignment: l.bottomRightAlignmentPattern ? at(l.bottomRightAlignmentPattern) : undefined,
          modules: 17 + 4 * code.version,
        },
        codeSize,
      );
      reply.found = {
        ...(points ? { points } : {}),
        text: code.data,
        corners: [
          [l.topLeftCorner.x, l.topLeftCorner.y],
          [l.topRightCorner.x, l.topRightCorner.y],
          [l.bottomRightCorner.x, l.bottomRightCorner.y],
          [l.bottomLeftCorner.x, l.bottomLeftCorner.y],
        ],
      };
    }
  } catch {
    // A frame the decoder chokes on is the same as a frame with no code.
  }
  (self as DedicatedWorkerGlobalScope).postMessage(reply);
};
