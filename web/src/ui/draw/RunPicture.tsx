import { useRef, useState, type MutableRefObject } from 'react';
import type { CheckRun } from '../../../../shared/api';
import type { Finding } from '../../../../shared/findings';
import { WORDS } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { DesignLines } from './DesignLines';
import { PictureFrame } from './PictureFrame';
import { PHONE_WIDTH_SHARE, type PicWindow } from './picture';
import { perMetre, ringGrowPx } from './rings';
import { Rings } from './RingLayer';
import { hasDepth, outlineMarks, ringItems, scaleOfRun } from './run';
import { ScaleBar } from './ScaleBarView';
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
  /** 'toggle' (the default): the design is one tap away, off at first. 'on': drawn, no button. 'off': neither. */
  design?: 'toggle' | 'on' | 'off';
  /** False leaves the scale bar out. */
  scaleBar?: boolean;
  /** The numbers the window is cut around; absent, those of `need`. */
  focus?: readonly number[];
  /** The frame's width in pixels; absent, it is measured and followed. */
  width?: number;
}

/** The scale bar, laid over the frame. The frame hands its window to its drawing; the bar reads it from the ref, which the same render has just filled. */
function ScaleBarOver({ run, winRef }: { run: CheckRun; winRef: MutableRefObject<PicWindow | undefined> }) {
  const scale = scaleOfRun(run);
  const win = winRef.current;
  if (!scale || !win) return null;
  return <ScaleBar scale={scale} pictureWidth={run.width} imgW={win.imgW} frameW={win.w} />;
}

/** A check's picture: the stored photograph in a window, the rings and plates of what needs a person, the scale bar, and the design one tap away. The caption band sits under it, from PictureCaption. */
export function RunPicture({ run, need, labelFor, alt, hrefFor, onPick, maxH, phone, design = 'toggle', scaleBar, focus, width }: RunPictureProps) {
  const { w } = useT();
  const image = useRunImage(run.images.photo);
  const [shown, setShown] = useState(false);
  const winRef = useRef<PicWindow | undefined>(undefined);

  const drawable = hasDepth(run) && run.marks.length > 0;
  const designOn = drawable && (design === 'on' || (design === 'toggle' && shown));
  const items = ringItems(run, need, labelFor);
  const scale = scaleOfRun(run);
  const picture = { width: run.width, height: run.height };

  const around = new Set(focus ?? need);
  const focusSet = around.size > 0 ? around : new Set(run.marks.map((m) => m.n));
  const hulls = run.marks.filter((m) => focusSet.has(m.n)).map((m) => m.hull);

  const toggle =
    design === 'toggle' && drawable ? (
      <button className="pic-toggle" type="button" aria-pressed={shown} data-avoid onClick={() => setShown((v) => !v)}>
        <span>{w(shown ? WORDS.hideDrawing : WORDS.showDrawing)}</span>
      </button>
    ) : null;

  return (
    <PictureFrame
      src={image.state === 'ready' ? image.url : undefined}
      picture={picture}
      alt={alt}
      focus={hulls}
      {...(maxH !== undefined ? { maxH } : {})}
      minWidthShare={phone ? PHONE_WIDTH_SHARE : 1}
      {...(width !== undefined ? { width } : {})}
      {...(image.state === 'failed' ? { failed: image.message } : {})}
      over={
        <>
          {scaleBar !== false && scale ? <ScaleBarOver run={run} winRef={winRef} /> : null}
          {toggle}
        </>
      }
    >
      {(win) => {
        winRef.current = win;
        const errorPx = scale?.errorCm !== undefined ? (scale.errorCm / 100) * perMetre(scale, run.width, win.imgW) : undefined;
        return (
          <>
            {designOn ? <DesignLines marks={outlineMarks(run)} imgW={win.imgW} imgH={win.imgH} /> : null}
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
