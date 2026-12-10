/**
 * A revision cloud round a box w by h: uneven pen scallops, each a little over a half circle, bulging outward. The path starts at the
 * box's top left corner and is closed. A port of `cloud` in the design's S3 generator.
 */
export function cloudPath(w: number, h: number): string {
  const f = (v: number) => Math.round(v * 10) / 10;
  const side = (len: number, seed: number): number[] => {
    const n = Math.max(2, Math.round(len / 14));
    const ws = Array.from({ length: n }, (_, i) => 1 + 0.38 * Math.sin(i * 2.4 + seed));
    const total = ws.reduce((a, b) => a + b, 0);
    return ws.map((x) => (x / total) * len);
  };
  const arc = (l: number, dx: number, dy: number) => `a${f(l * 0.6)} ${f(l * 0.6)} 0 0 1 ${f(dx)} ${f(dy)}`;
  let d = 'M0 0';
  for (const l of side(w, 0.4)) d += arc(l, l, 0);
  for (const l of side(h, 1.7)) d += arc(l, 0, l);
  for (const l of side(w, 2.9)) d += arc(l, -l, 0);
  for (const l of side(h, 4.1)) d += arc(l, 0, -l);
  return `${d}Z`;
}
