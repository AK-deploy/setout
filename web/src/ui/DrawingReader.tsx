import { DEMO_SPEC } from '../../../shared/demo';
import { drawingSvg } from '../../../shared/drawing';
import type { FrameSpec } from '../../../shared/frame';
import type { DrawingReading } from '../../../shared/reading';
import { getDemo } from '../lib/project';

/** Turn an SVG drawing into a PNG file and hand it to the browser to save. */
export async function downloadDrawing(spec: FrameSpec, title: string, place: string, filename: string): Promise<void> {
  const svg = drawingSvg(spec, { title, place });
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('The drawing could not be made.'));
      image.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = 2400;
    canvas.height = Math.round((2400 * image.height) / image.width);
    canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('The drawing could not be made.');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** What the reader returned for one drawing. */
export interface ReadResult {
  reading: DrawingReading;
  model: string;
  seconds: number;
  costInr: number;
}

/** The sample project's column layout plan, as a picture the person can save and upload. */
export function sampleDrawing(): Promise<void> {
  const demo = getDemo();
  return downloadDrawing(DEMO_SPEC, demo.name, demo.place, 'column-layout-sample.png');
}
