/**
 * The start picture's own geometry, in pixels of the picture `p1-start.jpg` (1600 by 1410: the virtual site from sheet P1, the frame
 * taller than a check's so that the QR sheet stands whole on its stand). Fixed data of one fixed picture: the outlines are the merged
 * outline of each storey of the drawing as one finished check of this view laid it over the building, the ring is that check's
 * finding 19 (column B3, second floor, not built), the pegs are the numbered grid lines projected on the ground. Nothing here is
 * computed in the browser and nothing here changes with a check a person makes.
 */
export const HERO_IMAGE = { width: 1600, height: 1410 } as const;

/** The window on a phone (the focal box: plate 19, pegs 1 and 2, the whole sheet with its ticks) and on a laptop. */
export const HERO_VIEW = { phone: [84, 160, 1062, 1144], wide: [0, 0, 1600, 1310] } as const;

/** The QR sheet on its stand: the box its four corner ticks stand round, and the length of a tick's arm. */
export const HERO_SHEET = { x0: 136, y0: 924, x1: 400, y1: 1272, arm: 44 } as const;

/** A peg of the numbered grid on the ground: its line from (x1, y1) to (x2, y2), the bubble at (x2, y2), and when it appears (ms). */
export const HERO_PEGS: readonly { n: number; x1: number; y1: number; x2: number; y2: number; at: number }[] = [
  { n: 1, x1: 572.5, y1: 979.8, x2: 668.7, y2: 1010.7, at: 500 },
  { n: 2, x1: 875.9, y1: 959.1, x2: 1006.8, y2: 982.1, at: 570 },
  { n: 3, x1: 1145.5, y1: 940.7, x2: 1294.3, y2: 957.8, at: 640 },
  { n: 4, x1: 1326.9, y1: 928.3, x2: 1481.3, y2: 942, at: 710 },
];

/** The merged outline of each storey (ground, first, second), each a list of closed paths, and when the storey starts to be drawn (ms). Every stroke of a storey takes 480 ms. */
export const HERO_STOREYS: readonly { at: number; paths: readonly string[] }[] = [
  { at: 1100, paths: [
    'M365.9 916L367.5 887.5L382.1 887.1L446.1 901.4L530.1 920.1L538.2 692.4L455 714L390.8 730.6L376.6 730.1L378.1 703L439.9 681L546.6 642.9L546.6 642.9L553.6 640.4L574.1 641.9L574.1 643.4L834.1 662L838.8 661.1L854.8 662.2L854.8 663.5L1091.6 680.5L1096.9 679.8L1109.3 680.6L1109.3 681.8L1267 693.1L1273.2 692.5L1283.3 693.2L1298.6 924.9L1288.3 925.6L1282 925L1120.1 935.5L1120.1 936.6L1107.4 937.4L1101.5 936.7L857 952.5L857 953.7L840.4 954.8L835.5 953.9L563.8 971.5L563.8 972.8L542.2 974.2L535.2 971.9L535.2 971.9L427.4 936.3Z',
    'M565.3 925L820.3 913.5L819.8 700L572.7 686.8Z',
    'M855.1 701.9L856.7 911.8L1082.6 901.5L1075.6 713.8Z',
    'M1110.8 715.7L1118.6 899.9L1261.5 893.4L1251 723.2Z',
  ] },
  { at: 1650, paths: [
    'M375.2 704.1L385.3 530L391.2 524.8L405.1 526.4L395.3 702.6L389.3 704.7Z',
    'M435.8 682.4L446.1 476.2L451.2 471.7L555.8 379.1L555.8 379.1L562.6 373.1L582.3 376.7L582.2 380.3L832.9 425.9L837.6 423.5L853 426.4L853 429.5L1083 471.4L1088.4 469.6L1100.4 471.8L1100.5 474.6L1255.1 502.7L1260.8 501.2L1270.7 503L1283.3 693.2L1259.3 695.6L1249.3 694.9L1239.3 532.5L1102 510.1L1109.3 680.6L1086.7 683.6L1074.4 682.7L1067.7 504.5L853.3 469.6L854.8 662.2L835.4 666L819.7 664.9L819.1 464L580.8 425.1L574.1 641.9L559.9 646.7L539.9 645.3L547.2 441.5L469.1 501.8L460.8 680.4L452.2 683.3Z',
  ] },
  { at: 2200, paths: [
    'M446.1 476.2L455.8 281.3L464.1 270.1L479.7 273.5L470.5 471.1L462 478.3Z',
    'M549.2 385L557.9 142.7L571.1 124.8L590 130.2L582.3 376.7L568.4 388.4Z',
    'M818.5 215.3L836.4 201L851.3 205.3L853 426.4L834.3 435.6L819 432.9Z',
    'M889.4 373.3L903.7 365.6L914.4 367.9L917.1 532.5L902.2 537.4L891.5 536Z',
    'M1059.4 282.3L1080.3 271.1L1092.1 274.5L1100.4 471.8L1078.6 479L1066.7 476.9Z',
    'M1226.8 329L1249.1 319.6L1258.8 322.5L1270.7 503L1247.6 509L1237.7 507.3Z',
  ] },
];

/** The ring where column B3 of the second floor should stand (a rounded box), and its plate's number. */
export const HERO_RING = { x: 871.4, y: 347.6, w: 63.7, h: 207.8, rx: 31.8, n: 19 } as const;

/** The times of motion M1 after the storeys (ms): the ring closes, then the plate lands. */
export const HERO_TIMES = { ticks: 200, storey: 480, ring: 2800, ringTakes: 400, plate: 3200 } as const;

/** What of the picture a box shows, in picture pixels, and how many picture pixels one screen pixel is. On a phone the window is fitted whole from its left edge (more of the site shows to the right in a wider box); on a laptop it covers the box. */
export function heroWindow(
  view: readonly [number, number, number, number],
  box: { width: number; height: number },
  wide: boolean,
): { x0: number; y0: number; x1: number; y1: number; k: number } | undefined {
  if (!(box.width > 0) || !(box.height > 0)) return undefined;
  const [vx, vy, vw, vh] = view;
  const k = wide ? Math.min(vw / box.width, vh / box.height) : Math.max(vw / box.width, vh / box.height);
  const w = box.width * k;
  const h = box.height * k;
  const { x0, y0 } = wide ? { x0: vx + (vw - w) / 2, y0: vy + (vh - h) / 2 } : { x0: vx, y0: vy + (vh - h) / 2 };
  return { x0, y0, x1: x0 + w, y1: y0 + h, k };
}

/** The pegs whose bubble stands whole in the window, with 18 screen pixels to spare; before the box is measured, pegs 1 and 2. */
export function pegsShown(win: ReturnType<typeof heroWindow>): number[] {
  if (!win) return [1, 2];
  const { x0, y0, x1, y1, k } = win;
  return HERO_PEGS.filter((p) => p.x2 - 18 * k >= x0 && p.x2 + 18 * k <= x1 && p.y2 - 18 * k >= y0 && p.y2 + 18 * k <= y1).map((p) => p.n);
}
