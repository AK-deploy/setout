import type { Box } from '../../../../shared/findings';
import type { UnitCheck } from '../../../../shared/unit/types';
import { AimMark, DesignLines, PictureFrame, Rings, useRunImage, type Box4, type PicWindow, type Pt, type RingItem } from '../draw';
import { cropBox, cropSize, inCrop } from './geometry';
import './answer.css';

/** The pixel box of a hull, for a ring: left, top, right, bottom in the picture as drawn. */
function boxOfHull(hull: readonly Pt[], imgW: number, imgH: number): [number, number, number, number] {
  const xs = hull.map((p) => p[0] * imgW);
  const ys = hull.map((p) => p[1] * imgH);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/**
 * The plate: its crop from the photograph (or the photograph itself when no crop was cut), with one box
 * round the model line and one round the serial line where the model gave them. No box round single characters.
 */
export function PlateCrop({ check, alt }: { check: UnitCheck; alt: string }) {
  const cropPath = check.images.plate;
  const image = useRunImage(cropPath ?? check.images.photo);
  const picture = cropPath ? cropSize(check) : { width: check.width, height: check.height };
  // The model's boxes are fractions of the photograph; in the crop they are fractions of the crop.
  const crop = cropPath && check.plate.box ? cropBox(check.plate.box) : undefined;
  const boxes: Box[] = [check.plate.model?.box, check.plate.serial?.box]
    .filter((b): b is Box => b !== undefined)
    .flatMap((b) => (cropPath ? (crop ? [inCrop(b, crop)] : []) : [b]));
  return (
    <figure>
      <PictureFrame
        src={image.state === 'ready' ? image.url : undefined}
        picture={picture}
        alt={alt}
        className="u-pic"
        {...(image.state === 'failed' ? { failed: image.message } : {})}
      >
        {(win) => (
          <>
            {boxes.map((b, i) => {
              const rect = { x: b[0] * win.imgW, y: b[1] * win.imgH, width: (b[2] - b[0]) * win.imgW, height: (b[3] - b[1]) * win.imgH };
              return (
                <g key={i}>
                  <rect className="un-box un-box-ink" {...rect} />
                  <rect className="un-box un-box-paper" {...rect} />
                </g>
              );
            })}
          </>
        )}
      </PictureFrame>
    </figure>
  );
}

/** What a ring on the picture says: the text on its plate, or the same on a dashed plate for a place that cannot be judged. */
export type SceneRing = string | { plate: string; cannot: true };

/**
 * The photograph that was taken, with the planned pads and units projected over it as the design line, an optional
 * ring on the pad that was asked about, and the aim cross. With no scene (no sheet was found) only the photograph and the cross.
 */
export function ScenePicture({ check, ring, maxH, alt }: { check: UnitCheck; ring?: SceneRing; maxH?: number | 'css'; alt: string }) {
  const image = useRunImage(check.images.photo);
  const scene = check.scene;
  const ringHull = ring !== undefined ? scene?.padHull : undefined;
  const marks = scene?.outlines.map((o, i) => ({ n: i + 1, kind: o.kind, hull: o.hull, depth: o.depth })) ?? [];
  const around: Pt[][] = [ringHull ?? [check.aim]];
  const plate = typeof ring === 'string' ? ring : ring?.plate;
  const draw = (win: PicWindow & { avoid: Box4[] }) => {
    const item: RingItem | undefined =
      ringHull !== undefined && plate !== undefined
        ? { n: 1, hull: ringHull, box: boxOfHull(ringHull, win.imgW, win.imgH), cannot: typeof ring === 'object', label: plate, plate }
        : undefined;
    return (
      <>
        {marks.length > 0 ? <DesignLines marks={marks} imgW={win.imgW} imgH={win.imgH} /> : null}
        {item ? (
          <Rings
            items={[item]}
            imgW={win.imgW}
            imgH={win.imgH}
            growPx={0}
            bounds={{ left: win.left, top: win.top, right: win.left + win.w, bottom: win.top + win.height }}
            avoid={win.avoid}
            onPick={() => undefined}
          />
        ) : null}
        <AimMark at={{ x: check.aim[0] * win.imgW, y: check.aim[1] * win.imgH }} imgW={win.imgW} imgH={win.imgH} />
      </>
    );
  };
  return (
    <figure>
      <PictureFrame
        src={image.state === 'ready' ? image.url : undefined}
        picture={{ width: check.width, height: check.height }}
        alt={alt}
        focus={around}
        {...(maxH !== undefined ? { maxH } : {})}
        {...(image.state === 'failed' ? { failed: image.message } : {})}
      >
        {draw}
      </PictureFrame>
    </figure>
  );
}
