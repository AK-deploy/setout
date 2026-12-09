import type { CheckRun } from '../../../../shared/api';
import type { Finding } from '../../../../shared/findings';
import type { Project } from '../../../../shared/types';
import { DesignLines } from './DesignLines';
import { PictureFrame } from './PictureFrame';
import { PHONE_WIDTH_SHARE } from './picture';
import { perMetre, ringGrowPx } from './rings';
import { Rings } from './RingLayer';
import { hasDepth, outlineMarks, ringItems, scaleOfRun } from './run';
import { useRunImage } from './useRunImage';
import './draw.css';

export interface RunPictureProps {
  run: CheckRun;
  /** The numbers of the findings that need a person: the only ones ringed, in this order. */
  need: readonly number[];
  /** The accessible name of a plate. */
  labelFor: (f: Finding) => string;
  alt: string;
  hrefFor?: (n: number) => string;
  onPick?: (n: number) => void;
  maxH?: number | 'css';
  /** The phone's window keeps at least this share of the picture's width. */
  phone?: boolean;
  /** 'toggle' (the default): the design is drawn when `shown` is true; the control is the caller's. 'on': always drawn. 'off': never. */
  design?: 'toggle' | 'on' | 'off';
  /** With design 'toggle', whether the design is drawn. */
  shown?: boolean;
  /** The project's elements: the kind of a mark with no finding (a check made with no model) comes from here. */
  project?: Pick<Project, 'elements'>;
  /** The window keeps at least this height. */
  minH?: number;
  /** Added to the frame's classes. */
  className?: string;
  /** The numbers the window is cut around; absent, those of `need`. */
  focus?: readonly number[];
  /** The frame's width in pixels; absent, it is measured and followed. */
  width?: number;
}

/** A check's picture: the stored photograph in a window, the rings and plates of what needs a person, and the design when the caller says so. The caption band sits under it, from PictureCaption. */
export function RunPicture({ run, need, labelFor, alt, hrefFor, onPick, maxH, phone, design = 'toggle', shown, project, minH, className, focus, width }: RunPictureProps) {
  const image = useRunImage(run.images.photo);

  const drawable = hasDepth(run) && run.marks.length > 0;
  const designOn = drawable && (design === 'on' || (design === 'toggle' && shown === true));
  const items = ringItems(run, need, labelFor);
  const scale = scaleOfRun(run);
  const picture = { width: run.width, height: run.height };

  const around = new Set(focus ?? need);
  const focusSet = around.size > 0 ? around : new Set(run.marks.map((m) => m.n));
  const hulls = run.marks.filter((m) => focusSet.has(m.n)).map((m) => m.hull);

  return (
    <PictureFrame
      src={image.state === 'ready' ? image.url : undefined}
      picture={picture}
      alt={alt}
      focus={hulls}
      {...(maxH !== undefined ? { maxH } : {})}
      minWidthShare={phone ? PHONE_WIDTH_SHARE : 1}
      {...(minH !== undefined ? { minH } : {})}
      {...(className !== undefined ? { className } : {})}
      {...(width !== undefined ? { width } : {})}
      {...(image.state === 'failed' ? { failed: image.message } : {})}
    >
      {(win) => {
        const errorPx = scale?.errorCm !== undefined ? (scale.errorCm / 100) * perMetre(scale, run.width, win.imgW) : undefined;
        return (
          <>
            {designOn ? <DesignLines marks={outlineMarks(run, project)} imgW={win.imgW} imgH={win.imgH} /> : null}
            <Rings
              items={items}
              imgW={win.imgW}
              imgH={win.imgH}
              growPx={ringGrowPx(run.source, errorPx)}
              bounds={{ left: win.left, top: win.top, right: win.left + win.w, bottom: win.top + win.height }}
              avoid={win.avoid}
              {...(hrefFor ? { hrefFor } : {})}
              {...(onPick ? { onPick } : {})}
            />
          </>
        );
      }}
    </PictureFrame>
  );
}
