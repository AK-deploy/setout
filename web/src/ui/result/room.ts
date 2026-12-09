import { useLayoutEffect, useState } from 'react';

/** The height the phone's picture takes: all the room that is left, never under `min` or over `max`. */
export function pictureHeight(room: number, min = 250, max = 400): number {
  return Math.floor(Math.max(min, Math.min(max, room)));
}

/**
 * The height of the phone's picture: the room that still leaves two whole rows of the list above the foot band. It
 * starts at 250 and is measured after the first paint, again on resize, when the fonts are ready and when `deps` change.
 * The end is the second `a.row[data-n]` of the page (the only one when there is one), or, with no row, the element
 * marked `data-room-end`. With neither the height stays 250.
 */
export function useTallPicture(deps: readonly unknown[]): number {
  const [height, setHeight] = useState(250);
  useLayoutEffect(() => {
    const measure = () => {
      const main = document.getElementById('main');
      const foot = document.querySelector('.foot');
      const pic = main?.querySelector('.pic');
      if (!main || !foot || !pic) return;
      const rows = main.querySelectorAll('a.row[data-n]');
      const last = rows[Math.min(1, rows.length - 1)] ?? main.querySelector('[data-room-end]');
      if (!last) {
        setHeight(250);
        return;
      }
      const end = last.getBoundingClientRect().bottom + window.scrollY;
      const room = window.innerHeight - foot.getBoundingClientRect().height - (end - pic.getBoundingClientRect().height);
      setHeight(pictureHeight(room));
    };
    measure();
    window.addEventListener('resize', measure);
    let alive = true;
    void document.fonts?.ready.then(() => {
      if (alive) measure();
    });
    return () => {
      alive = false;
      window.removeEventListener('resize', measure);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return height;
}
