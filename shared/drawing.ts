import { type FrameSpec, frameGrids } from './frame.js';
import { gridLetter } from './types.js';

/**
 * A column layout plan drawn from a frame spec, as an SVG string: grid bubbles, dimension
 * chains, the columns, a column schedule and general notes. It is what a small structural
 * drawing set gives a site, so it serves two purposes: a sheet to print for a project made
 * here, and a known drawing to test the drawing reader against.
 */

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const mm = (m: number) => Math.round(m * 1000);

export interface DrawingOptions {
  title: string;
  place?: string;
}

export function drawingSvg(spec: FrameSpec, options: DrawingOptions): string {
  const W = 1600;
  const H = 1130;
  const { gridX, gridZ } = frameGrids(spec);
  const width = gridX[gridX.length - 1] ?? 1;
  const depth = gridZ[gridZ.length - 1] ?? 1;
  // The plan sits in the left two thirds; schedule and notes on the right.
  const area = { x: 240, y: 270, w: 720, h: 620 };
  const k = Math.min(area.w / width, area.h / depth);
  const ox = area.x + (area.w - width * k) / 2;
  const oy = area.y + (area.h - depth * k) / 2;
  const X = (m: number) => ox + m * k;
  const Y = (m: number) => oy + m * k;
  const out: string[] = [];
  const text = (x: number, y: number, s: string, size = 18, anchor = 'middle', weight = 400) =>
    out.push(`<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${size}" text-anchor="${anchor}" font-weight="${weight}" dominant-baseline="central">${esc(s)}</text>`);
  const line = (x1: number, y1: number, x2: number, y2: number, w = 1.2, dash = '') =>
    out.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#111" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`);
  const tick = (x: number, y: number) => line(x - 6, y + 6, x + 6, y - 6, 1.6);

  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Helvetica, Arial, sans-serif" fill="#111">`);
  out.push(`<rect width="${W}" height="${H}" fill="#fff"/>`);
  out.push(`<rect x="20" y="20" width="${W - 40}" height="${H - 40}" fill="none" stroke="#111" stroke-width="2.5"/>`);

  // Grid lines and bubbles: numbers along the top, letters down the left.
  const top = oy - 185;
  const left = ox - 185;
  gridX.forEach((gx, i) => {
    line(X(gx), top + 44, X(gx), Y(depth) + 40, 0.9, '14 5 3 5');
    out.push(`<circle cx="${X(gx).toFixed(1)}" cy="${(top + 22).toFixed(1)}" r="22" fill="#fff" stroke="#111" stroke-width="1.6"/>`);
    text(X(gx), top + 22, String(i + 1), 22, 'middle', 700);
  });
  gridZ.forEach((gz, i) => {
    line(left + 44, Y(gz), X(width) + 40, Y(gz), 0.9, '14 5 3 5');
    out.push(`<circle cx="${(left + 22).toFixed(1)}" cy="${Y(gz).toFixed(1)}" r="22" fill="#fff" stroke="#111" stroke-width="1.6"/>`);
    text(left + 22, Y(gz), gridLetter(i), 22, 'middle', 700);
  });

  // Dimension chains: bay widths, then the overall size.
  const dimY = oy - 62;
  line(X(0), dimY, X(width), dimY);
  gridX.forEach((gx, i) => {
    tick(X(gx), dimY);
    if (i > 0) text((X(gx) + X(gridX[i - 1] ?? 0)) / 2, dimY - 14, String(mm(gx - (gridX[i - 1] ?? 0))), 19);
  });
  const allY = oy - 96;
  line(X(0), allY, X(width), allY);
  tick(X(0), allY);
  tick(X(width), allY);
  text((X(0) + X(width)) / 2, allY - 14, String(mm(width)), 19);

  const dimX = ox - 62;
  line(dimX, Y(0), dimX, Y(depth));
  gridZ.forEach((gz, i) => {
    tick(dimX, Y(gz));
    if (i > 0) {
      const cy = (Y(gz) + Y(gridZ[i - 1] ?? 0)) / 2;
      out.push(`<text x="${(dimX - 14).toFixed(1)}" y="${cy.toFixed(1)}" font-size="19" text-anchor="middle" dominant-baseline="central" transform="rotate(-90 ${(dimX - 14).toFixed(1)} ${cy.toFixed(1)})">${mm(gz - (gridZ[i - 1] ?? 0))}</text>`);
    }
  });
  const allX = ox - 96;
  line(allX, Y(0), allX, Y(depth));
  tick(allX, Y(0));
  tick(allX, Y(depth));
  const cy = (Y(0) + Y(depth)) / 2;
  out.push(`<text x="${(allX - 14).toFixed(1)}" y="${cy.toFixed(1)}" font-size="19" text-anchor="middle" dominant-baseline="central" transform="rotate(-90 ${(allX - 14).toFixed(1)} ${cy.toFixed(1)})">${mm(depth)}</text>`);

  // Columns, drawn to scale and tagged.
  const cw = Math.max(7, spec.column.x * k);
  const cd = Math.max(7, spec.column.z * k);
  for (const gz of gridZ) {
    for (const gx of gridX) {
      out.push(`<rect x="${(X(gx) - cw / 2).toFixed(1)}" y="${(Y(gz) - cd / 2).toFixed(1)}" width="${cw.toFixed(1)}" height="${cd.toFixed(1)}" fill="#111"/>`);
      text(X(gx) + cw / 2 + 6, Y(gz) - cd / 2 - 10, 'C1', 15, 'start');
    }
  }
  // Beam lines between the columns.
  for (const gz of gridZ) line(X(0), Y(gz), X(width), Y(gz), 2.2);
  for (const gx of gridX) line(X(gx), Y(0), X(gx), Y(depth), 2.2);

  text(ox + (width * k) / 2, Y(depth) + 84, 'COLUMN LAYOUT PLAN', 24, 'middle', 700);
  text(ox + (width * k) / 2, Y(depth) + 112, 'ALL DIMENSIONS ARE IN MM. DO NOT SCALE THE DRAWING.', 15);

  // Column schedule.
  const tx = 1010;
  let ty = 120;
  text(tx, ty, 'COLUMN SCHEDULE', 21, 'start', 700);
  ty += 26;
  const rows: [string, string][] = [
    ['Mark', 'C1 (all columns)'],
    ['Size', `${mm(spec.column.x)} x ${mm(spec.column.z)}`],
    ['Main bars', spec.columnBars],
    ['Ties', spec.columnTies],
    ['Concrete', spec.concreteGrade],
    ['Steel', spec.steelGrade],
  ];
  const tw = 540;
  const rh = 36;
  out.push(`<rect x="${tx}" y="${ty}" width="${tw}" height="${rh * rows.length}" fill="none" stroke="#111" stroke-width="1.6"/>`);
  line(tx + 150, ty, tx + 150, ty + rh * rows.length);
  rows.forEach(([a, b], i) => {
    if (i > 0) line(tx, ty + rh * i, tx + tw, ty + rh * i, 0.8);
    text(tx + 12, ty + rh * i + rh / 2, a, 17, 'start', 700);
    text(tx + 162, ty + rh * i + rh / 2, b, 17, 'start');
  });
  ty += rh * rows.length + 52;

  // General notes.
  text(tx, ty, 'GENERAL NOTES', 21, 'start', 700);
  const storeys = spec.storeyHeights.length;
  const notes = [
    `Building: G+${storeys - 1} (${storeys} storeys), RCC framed structure.`,
    `Floor to floor height: ${mm(spec.storeyHeights[0] ?? 3)}.`,
    `Plinth level: +${mm(spec.plinth)} above ground level.`,
    `Beams: ${mm(spec.beam.width)} x ${mm(spec.beam.depth)} unless noted. ${spec.beamBars}.`,
    `Slab: ${mm(spec.slabThickness)} thick. ${spec.slabBars}.`,
    `External walls: ${mm(spec.wallThickness)} thick brick masonry.`,
    `Clear cover: columns 40, beams 25, slabs 20.`,
  ];
  notes.forEach((n, i) => text(tx, ty + 34 + i * 30, `${i + 1}. ${n}`, 16.5, 'start'));

  // Title block.
  const by = H - 150;
  out.push(`<rect x="${tx}" y="${by}" width="${tw}" height="110" fill="none" stroke="#111" stroke-width="1.6"/>`);
  line(tx, by + 55, tx + tw, by + 55, 0.8);
  text(tx + 12, by + 20, 'PROJECT', 12, 'start', 700);
  text(tx + 12, by + 40, options.title + (options.place ? `, ${options.place}` : ''), 17, 'start');
  text(tx + 12, by + 73, 'DRAWING', 12, 'start', 700);
  text(tx + 12, by + 93, 'Column layout plan and schedule · S-01', 17, 'start');
  out.push('</svg>');
  return out.join('\n');
}
