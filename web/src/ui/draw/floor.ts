import QRCode from 'qrcode';
import type { FloorSheetPrint, RectMm } from '../../../../shared/place/sheet';

/** Room kept under the page for a sheet reference, in millimetres of the page. */
export const FLOOR_BAND = 72;

/** Millimetres of paper for one metre of floor at 1:50. */
const MM_PER_M = 20;

/** A printed millimetre is kept to a thousandth, as `floorSheetPrint` keeps it. */
const mm = (v: number): number => Math.round(v * 1000) / 1000;

/** Where the model point (x, z) of the floor lies on the page, in millimetres. */
export function floorPoint(print: FloorSheetPrint, x: number, z: number): [number, number] {
  return [mm(print.outline.x + x * MM_PER_M), mm(print.outline.y + z * MM_PER_M)];
}

/** A box given by its centre and its sizes in metres of the model, as a rectangle of the page. */
export function floorRect(print: FloorSheetPrint, cx: number, cz: number, sizeX: number, sizeZ: number): RectMm {
  const [x, y] = floorPoint(print, cx - sizeX / 2, cz - sizeZ / 2);
  return { x, y, width: mm(sizeX * MM_PER_M), height: mm(sizeZ * MM_PER_M) };
}

/** The view box of the drawing: the page alone; with a sheet reference in the band; or the band kept empty, the page in the middle. */
export function floorViewBox(band?: 'kept' | 'used'): string {
  if (band === 'used') return '-1 -1 299 284';
  if (band === 'kept') return '-1 -37 299 284';
  return '-1 -1 299 212';
}

/** The modules of a QR code as one path of unit squares, as web/src/ui/QrCode.tsx makes it. */
export function qrModules(text: string): { size: number; d: string } {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const n = qr.modules.size;
  let d = '';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (qr.modules.data[y * n + x]) d += `M${x} ${y}h1v1h-1z`;
    }
  }
  return { size: n, d };
}
