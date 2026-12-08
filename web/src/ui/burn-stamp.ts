/**
 * Burns an honesty sentence into a 28 px opaque ink band along the bottom of a canvas (docs/DESIGN.md 4.9), so a
 * picture that leaves the app, such as "Save this view as a photo", still says what it is. The caller passes the
 * sentence in the current language. The band is solid: nothing is drawn over a pattern or the picture.
 */
export function burnStamp(canvas: HTMLCanvasElement, text: string, band = 28): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const h = Math.min(band, canvas.height);
  const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || 'black';
  const white = getComputedStyle(document.documentElement).getPropertyValue('--white').trim() || 'white';
  ctx.fillStyle = ink;
  ctx.fillRect(0, canvas.height - h, canvas.width, h);
  ctx.fillStyle = white;
  ctx.font = `700 ${Math.round(h * 0.5)}px 'IBM Plex Sans', 'IBM Plex Sans Devanagari', system-ui, sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, Math.round(h * 0.4), canvas.height - h / 2, canvas.width - h * 0.8);
}
