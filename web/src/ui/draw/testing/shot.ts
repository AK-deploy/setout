// Test help only: nothing of the product imports this file.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const TOKENS = 'file:///Users/akashkumar/pramaan-best-design/final/redesign/final/tokens.css';

/** When DRAW_SHOT_DIR is set, writes `<name>.html`: the markup in a page of the given width, with the tokens and the given styles, to be looked at. */
export function shotPage(
  name: string,
  markup: string,
  css: readonly string[],
  opt: { lang?: 'en' | 'hi'; width?: number } = {},
): void {
  const dir = process.env.DRAW_SHOT_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  const style = css.map((p) => readFileSync(resolve(process.cwd(), p), 'utf8')).join('\n');
  const html =
    `<!doctype html><html lang="${opt.lang ?? 'en'}"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<link rel="stylesheet" href="${TOKENS}"><style>${style}</style></head>` +
    `<body><div style="width:${opt.width ?? 360}px">${markup}</div></body></html>`;
  writeFileSync(join(dir, `${name}.html`), html);
}
