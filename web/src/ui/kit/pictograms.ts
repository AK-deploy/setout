/**
 * The pictogram family: one 32 by 32 field, a 2.5 px ink line with square ends and mitred joins. Each entry is the list of
 * shapes of one pictogram, copied from the design (final/redesign/final/build/pictos.mjs). The classes on a shape:
 * s a filled mass, t a thin construction line, p paper inside an outline, r the red pen, rs a red mass, h a heavy line
 * (a tick), rh a heavy red line (a cross), pc a paper casing under a strike. No colour is written here: the classes
 * take them from the sheet (.pg in system.css).
 */
export type PictogramShape =
  | { readonly t: 'path'; readonly d: string; readonly c?: PictogramClass; readonly dash?: string }
  | { readonly t: 'circle'; readonly cx: number; readonly cy: number; readonly r: number; readonly c?: PictogramClass };
export type PictogramClass = 's' | 't' | 'p' | 'r' | 'rs' | 'h' | 'rh' | 'pc';

export const PICTOGRAMS = {
  mark: [
    { t: 'circle', cx: 16, cy: 16, r: 9.5 },
    { t: 'path', c: 's', d: 'M16 6.500A9.500 9.500 0 0 1 25.500 16H16zM16 25.500A9.500 9.500 0 0 1 6.500 16H16z' },
    { t: 'path', d: 'M16 1.500v29M1.500 16h29' },
  ],
  back: [
    { t: 'path', d: 'M13 16h16' },
    { t: 'path', c: 's', d: 'M2.500 16L14 10.500v11z' },
  ],
  next: [
    { t: 'path', d: 'M3 16h16' },
    { t: 'path', c: 's', d: 'M29.500 16L18 10.500v11z' },
  ],
  camera: [
    { t: 'path', d: 'M3 9.500h6L11.500 5h9L23 9.500h6V26H3z' },
    { t: 'circle', cx: 16, cy: 17.5, r: 5 },
    { t: 'circle', c: 's', cx: 16, cy: 17.5, r: 1.7 },
  ],
  retake: [
    { t: 'path', d: 'M22 9.500h7V26H3V9.500h6L11.500 5H16' },
    { t: 'circle', cx: 16, cy: 17.5, r: 5 },
    { t: 'path', d: 'M20 2.500l3.500 3.500L20 9.500' },
    { t: 'path', d: 'M23 6h-4' },
  ],
  print: [
    { t: 'path', d: 'M9 11V4h14v7' },
    { t: 'path', d: 'M9 22H3V11h26v11h-6' },
    { t: 'path', c: 'p', d: 'M9 17h14v11H9z' },
    { t: 'path', c: 't', d: 'M12.500 21.500h7M12.500 24.500h7' },
  ],
  station: [
    { t: 'path', d: 'M16 4l13 23H3z' },
    { t: 'circle', c: 's', cx: 16, cy: 19.5, r: 2.5 },
  ],
  site: [
    { t: 'path', d: 'M1.500 28h29' },
    { t: 'path', d: 'M7 28V5M16 28V8M25 28V5' },
    { t: 'path', d: 'M5 12.500h22M5 20.500h22' },
  ],
  'sheet-new': [
    { t: 'path', d: 'M3 5h26v22H3z' },
    { t: 'path', d: 'M19 27v-7h10' },
    { t: 'path', d: 'M11 9.500v9M6.500 14h9' },
  ],
  read: [
    { t: 'path', d: 'M5 3h15l7 7v19H5z' },
    { t: 'path', d: 'M20 3v7h7' },
    { t: 'path', c: 'r', d: 'M1.500 19h29' },
  ],
  sample: [
    { t: 'path', d: 'M5 3h15l7 7v19H5z' },
    { t: 'path', d: 'M20 3v7h7' },
    { t: 'path', d: 'M16 13v6' },
    { t: 'path', c: 's', d: 'M16 25l-5-7h10z' },
  ],
  eye: [
    { t: 'path', d: 'M2 16c3.600-6 8.400-9 14-9s10.400 3 14 9c-3.600 6-8.400 9-14 9S5.600 22 2 16z' },
    { t: 'circle', c: 's', cx: 16, cy: 16, r: 4.2 },
  ],
  'no-rule': [
    { t: 'path', d: 'M2 11h28v10H2z' },
    { t: 'path', c: 't', d: 'M7 11v4M12 11v5.500M17 11v4M22 11v5.500M27 11v4' },
    { t: 'path', c: 'pc', d: 'M4.500 28L27.500 4' },
    { t: 'path', c: 'h', d: 'M4.500 28L27.500 4' },
  ],
  tick: [
    { t: 'path', c: 'h', d: 'M4 17l7.500 9L28 5' },
  ],
  cross: [
    { t: 'path', c: 'rh', d: 'M6 6l20 20M26 6L6 26' },
  ],
  level: [
    { t: 'path', d: 'M2 24h28' },
    { t: 'path', c: 's', d: 'M16 24L9 11h14z' },
  ],
  plumb: [
    { t: 'path', c: 't', d: 'M16 1.500V9' },
    { t: 'path', c: 's', d: 'M13.500 9h5v3.500l3 2.500v3L16 29 10.500 18v-3l3-2.500z' },
    { t: 'path', d: 'M5 31h22' },
    { t: 'path', c: 't', d: 'M12.500 30h7' },
  ],
  phone: [
    { t: 'path', d: 'M9 2h14v28H9z' },
    { t: 'path', c: 't', d: 'M9 6.500h14M9 24.500h14' },
  ],
  plus: [
    { t: 'path', d: 'M16 6v20M6 16h20' },
  ],
  minus: [
    { t: 'path', d: 'M6 16h20' },
  ],
  record: [
    { t: 'path', d: 'M5 3h22v26H5z' },
    { t: 'path', c: 't', d: 'M5 10h22M5 16.500h22M5 23h22M12 10v19' },
  ],
  undo: [
    { t: 'path', d: 'M11 12h9a7 7 0 0 1 0 14h-8' },
    { t: 'path', c: 's', d: 'M2.500 12l9.500-5.500v11z' },
  ],
  plate: [
    { t: 'path', d: 'M3 8h26v16H3z' },
    { t: 'path', d: 'M8 13.500h16' },
    { t: 'path', c: 't', d: 'M8 18.500h10' },
  ],
  order: [
    { t: 'path', d: 'M6 3h20v26H6z' },
    { t: 'path', c: 't', d: 'M10 9h12M10 22.500h12' },
    { t: 'path', c: 's', d: 'M9.500 13h13v5.500h-13z' },
  ],
  unit: [
    { t: 'path', c: 't', d: 'M2 27h28' },
    { t: 'path', d: 'M6 9h20v18H6z' },
    { t: 'path', d: 'M11 13.500h10v4.500H11z' },
  ],
  query: [
    { t: 'path', d: 'M3 3h26v18H3z' },
    { t: 'path', d: 'M9 21l-4 8 10-8' },
    { t: 'path', c: 't', d: 'M12.500 9.500a3.500 3.500 0 1 1 5.300 3c-1.100.7-1.800 1.300-1.800 2.500' },
    { t: 'circle', c: 's', cx: 16, cy: 18, r: 1.3 },
  ],
  turn: [
    { t: 'path', d: 'M6 21a12 9 0 0 1 20 0' },
    { t: 'path', c: 's', d: 'M2 14.500l1.500 10 7.500-6zM30 14.500l-1.500 10-7.500-6z' },
  ],
  qrsheet: [
    { t: 'path', d: 'M7 3h18v18H7z' },
    { t: 'path', c: 's', d: 'M10 6h5v5h-5zM17 6h5v5h-5zM10 13h5v5h-5zM18.500 14.500h2v2h-2z' },
    { t: 'path', d: 'M16 21v8M10 29h12' },
  ],
  checks: [
    { t: 'circle', cx: 14, cy: 15.5, r: 11 },
    { t: 'path', c: 'p', d: 'M16 17h14v11H16z' },
    { t: 'path', d: 'M19.500 22.500l2.500 2.500 5-5.500' },
  ],
  model: [
    { t: 'path', d: 'M6 28V11.500M16 31V14.500M26 28V11.500' },
    { t: 'path', d: 'M6 11.500l10 3 10-3-10-3.500z' },
    { t: 'path', c: 't', d: 'M6 28l10 3 10-3' },
  ],
  pad: [
    { t: 'path', d: 'M3 5h26v22H3z' },
    { t: 'path', c: 't', d: 'M7 9h10v6H7zM7 18.500h12v5H7zM21 9h4.500v8H21z' },
  ],
  plan: [
    { t: 'path', d: 'M3 5h26v22H3z' },
    { t: 'path', c: 't', d: 'M3 16h26M12 5v22M21 5v22' },
  ],
  here: [
    { t: 'path', d: 'M3 5h26v22H3z' },
    { t: 'path', c: 's', d: 'M10 12h12v8H10z' },
  ],
  planned: [
    { t: 'path', d: 'M3 5h26v22H3z' },
    { t: 'path', d: 'M10 12h12v8H10z', dash: '3.500 3' },
  ],
  need: [
    { t: 'path', d: 'M4 6h24v22H4z' },
    { t: 'path', d: 'M4 12.500h24' },
    { t: 'path', d: 'M9 3v6M23 3v6' },
    { t: 'path', c: 's', d: 'M17 18h6v6h-6z' },
  ],
  doc: [
    { t: 'path', d: 'M6 3h15l6 6v20H6z' },
    { t: 'path', d: 'M21 3v6h6' },
    { t: 'path', c: 't', d: 'M10 15h13M10 20h13M10 25h8' },
  ],
  settings: [
    { t: 'path', d: 'M3 10h26M3 22h26' },
    { t: 'path', c: 'p', d: 'M8 5h7v10H8zM17 17h7v10h-7z' },
  ],
} as const satisfies Record<string, readonly PictogramShape[]>;

export type PictogramName = keyof typeof PICTOGRAMS;
export const PICTOGRAM_NAMES = Object.keys(PICTOGRAMS) as PictogramName[];
