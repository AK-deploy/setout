---
name: Pramaan Field Ledger
mode: light only, plus Sun mode (data-contrast="high")
colors:
  paper: "#f3efe6"
  paper-2: "#ebe5d8"
  card: "#fbf9f4"
  ink: "#14213d"
  ink-2: "#2c3854"
  ink-3: "#3c4863"
  accent: "#a8370a"
  accent-press: "#8f2d08"
  accent-soft: "#fde7d6"
  edge: "#6f6958"
  rule: "#8f8872"
  ok-ink: "#14532d"
  ok-bg: "#dcf1e2"
  bad-ink: "#8a1717"
  bad-bg: "#fbe1df"
  warn-ink: "#6b4200"
  warn-bg: "#fbefc9"
  diff-ink: "#1e3a8a"
  diff-bg: "#e3e9f5"
  amber: "#f2b01e"
  white: "#ffffff"
  black: "#000000"
type:
  display: "'IBM Plex Sans', 'IBM Plex Sans Devanagari', system-ui, sans-serif"
  body: 17/1.55
  claim: 19/1.35
  label: 14/1.4
  floor: 14
fs-body: 17
target: {min: 48, primary: 56, gap: 8}
radius: {row: 0, status: 0, control: 4, disc: "50%"}
# Copy rules the lint reads (4.18). `hard` rules fail the build for any string not in the baseline list in
# web/src/copy-lint.test.ts; `soft` rules only list the string as a warning. The existing exact strings of section 2
# are in that baseline and are never edited.
copy:
  hard: [colour-word, middle-dot, dash-label, no-hindi]
  soft: [trailing-arrow, caps-label]
  colour-words:
    en: [red, green, orange, blue]
    hi: [लाल, हरा, हरी, हरे, नारंगी, नीला, नीली, नीले]
# Every allowed text, edge and fill pair. design-tokens.test.ts computes each ratio,
# fails under `min`, and fails if :root in styles.css differs from `colors`.
pairs:
  - {fg: ink,       bg: [paper, card, paper-2, accent-soft, white], min: 7}
  - {fg: ink-2,     bg: [paper, card, paper-2], min: 7}
  - {fg: ink-3,     bg: [paper, card, paper-2], min: 7}
  - {fg: ok-ink,    bg: [ok-bg, card, paper], min: 7}
  - {fg: bad-ink,   bg: [bad-bg, card, paper], min: 7}
  - {fg: warn-ink,  bg: [warn-bg, card, paper], min: 7}
  - {fg: diff-ink,  bg: [diff-bg, card, paper], min: 7}
  - {fg: white,     bg: [accent, accent-press, bad-ink, ink], min: 6}
  - {fg: amber,     bg: [ink], min: 7}
  - {fg: paper,     bg: [ink], min: 7}
  - {fg: white,     bg: [black, ok-ink], min: 7, kind: "camera ground and the one green action"}
  - {fg: black,     bg: [white], min: 7, kind: "print sheet only"}
  - {fg: edge,      bg: [paper, card, paper-2], min: 3, kind: control edge}
  - {fg: rule,      bg: [paper, card], min: 3, kind: row divider}
  - {fg: accent,    bg: [paper, card, paper-2], min: 4.5, kind: "ring, fill and underline only, never text"}
---

# Pramaan UI design contract

Read this before you change `web/src/styles.css` or any component in `web/src/ui/`. It says what the interface looks like, why, and what you may not do. If a change needs to break a rule here, change this file in the same commit and say why in the message. The block of values at the top of this file is read by the tests; a colour is changed there and in `:root` together, or the test fails.

The rules are written for one situation: a site engineer outdoors, in sun and dust, one hand free, often reading Hindi, looking at a phone that tells them whether a column is where the drawing says. A second user sets up a project on a laptop. Everything below follows from those two.

## 1. Character

The interface is a field ledger on a drawing sheet. Paper ground, ink-blue linework, one burnt-orange action colour. Structure comes from rules (lines of different weights), numbered rows and boxed labels, the same way a structural drawing set does it. There are no cards with shadows, no pale pills, no gradients.

Status is carried by a word, a shape and a colour, in that order of importance. Remove the colour and the screen must still read. Test this with a greyscale screenshot. It is not a formality: the four status text colours (green, red, brown, blue) sit within 0.02 of each other in luminance, and so do their tints, so in greyscale they are the same grey. The glyph and the word are the signal; the hue is a hint.

Every rule weight, number and run of monospace has to carry data. A 2 px rule says "structure", a 4 px left rule says "high severity", a number on a disc says "this picture mark is that row", mono says "copied from the data". If you cannot say what it encodes, delete it.

Uncertainty is drawn. A value the check is unsure of is hatched or outlined, never filled solid. "Not checked" and "can't judge" must never look like "fine".

## 2. Honesty labels (must be preserved)

These are the product's promise. Restyle them as the rules below allow. Never hide, collapse, shorten, reword, dim, make dismissible or move them behind a click. If a screen shows the thing the label qualifies, the label is on that screen in the normal flow, not only as an overlay.

| Label | English (exact) | Hindi (exact) | Source of the string | Rendered as |
|---|---|---|---|---|
| Simulated site | `Simulated site · not a photo` | `नक़ली साइट · असली फ़ोटो नहीं` | `VirtualSite.tsx` | Full-width stamp above the canvas, a smaller plate inside the canvas corner, and burned into the exported PNG |
| Offline stand-in, general | `No AI model is connected to this server. Checks return placeholder answers from an offline stand-in.` | `इस सर्वर से कोई AI मॉडल नहीं जुड़ा है। जाँच के उत्तर सिर्फ़ नमूने होंगे।` | `Home.tsx` | Stamp at the top of Home and in the footer line, in reserved space so it never pops in |
| Offline stand-in, on a result | `No AI model is connected to this server, so these answers are placeholders from an offline stand-in. Nothing looked at the photo.` | `इस सर्वर से कोई AI मॉडल नहीं जुड़ा है, इसलिए ये उत्तर सिर्फ़ नमूने हैं। फ़ोटो को किसी ने नहीं देखा।` | `RunSummary.tsx` | Stamp above every result block and in the check header |
| Confidence band | `High · 0.91`, `Medium · 0.70`, `Low · 0.42 — take a closer look` | same numbers, band words as in `confidenceText` | `shared/findings.ts` | Band word, meter with a tick at 0.5, value |
| Cannot judge | `Can’t judge from this photo` | `इस फ़ोटो से तय नहीं` | `STATUS_LABEL`, `STATUS_HI` | Status stamp with the dashed-circle glyph |
| Handoff | `For a person:` followed by the ask | `इंसान के लिए:` | `Findings.tsx` | The one inverted ink block on the screen |
| Second look | `Two looks agree`, `The two looks disagree`, `Settled on the second look`, `Raised on the second look` | `दोनों जाँच सहमत`, `दोनों जाँच सहमत नहीं`, `दूसरी जाँच में तय हुआ`, `दूसरी जाँच में मिला` | `Findings.tsx` | Outlined box with a two-square glyph |
| Severity | `High severity`, `Medium severity`, `Low severity` | `गंभीर गंभीरता`, `मध्यम गंभीरता`, `कम गंभीरता` | `SEVERITY_TEXT`, from the code table in `shared/` | Word box with 3, 2 or 1 filled squares |
| Not a survey | `Visual check, not a survey. Confirm on site before acting.` | `यह फ़ोटो से की गई जाँच है, सर्वे नहीं। कार्रवाई से पहले साइट पर पुष्टि करें।` | `Findings.tsx` | 14 px line directly under the findings and as the last row of the check facts panel |

The strings come from the components that own them. A visual change never edits a string. `e2e/honesty.e2e.ts` asserts that each label is visible on its screen at 360 px in English and Hindi.

Labels added by the redesign (`Offline stand-in`, `Sample`, `FIG. 1`, the not-to-scale caption, the band legend) are additive. They never replace a sentence above. No label is ever delivered as a toast, a snackbar or a tooltip.

## 3. Tokens

All values live in `:root` in `web/src/styles.css`. No hex colour appears anywhere else in the CSS. The only exception is `STATUS_SCENE` in `bits.tsx`, the colours painted on 3D elements (section 9).

### 3.1 Colour

Ratios are WCAG relative-luminance contrast, computed, not estimated. "Text" needs 4.5:1 minimum (the target is 7:1 for anything a person reads outdoors); a control edge needs 3:1.

| Token | Value | Use | Contrast |
|---|---|---|---|
| `--paper` | `#f3efe6` | Page ground | ink on it 13.92 |
| `--paper-2` | `#ebe5d8` | Recessed ground: readouts, disabled, "can't judge" | ink 12.73, ink-3 6.15 |
| `--card` | `#fbf9f4` | Raised ground for rows, panels, bars. Name kept from the old file | ink 15.18 |
| `--ink` | `#14213d` | Text, rules, section edges | 13.92 on paper |
| `--ink-2` | `#2c3854` | Secondary text | 10.16 paper, 11.08 card |
| `--ink-3` | `#3c4863` | Provenance, captions, unsure text | 7.96 paper, 8.68 card, 7.28 paper-2 (the old `#5d6880` was 4.87) |
| `--accent` | `#a8370a` | Primary button fill, active-nav underline, focus ring, "you are here" | white on it 6.53; on paper 5.69; on card 6.21 |
| `--accent-press` | `#8f2d08` | Pressed and hover fill | white on it 8.25 |
| `--accent-soft` | `#fde7d6` | Quote highlight ground | ink 13.4, accent 5.47 |
| `--edge` | `#6f6958` | 2 px border of every input, select, secondary button | 4.77 paper, 5.20 card, 4.36 paper-2 (needs 3.0) |
| `--rule` | `#8f8872` | 1 px row dividers, on paper and card only | 3.08 paper, 3.36 card; 2.82 on paper-2, so never ruled there |
| `--ok-ink` / `--ok-bg` | `#14532d` / `#dcf1e2` | Matches the drawing | 7.69 on tint, 8.66 on card |
| `--bad-ink` / `--bad-bg` | `#8a1717` / `#fbe1df` | Not built, errors, danger fill | 7.64 on tint, 9.01 on card; white on `--bad-ink` 9.48 |
| `--warn-ink` / `--warn-bg` | `#6b4200` / `#fbefc9` | Out of position, warnings | 7.61 on tint, 8.30 on card |
| `--diff-ink` / `--diff-bg` | `#1e3a8a` / `#e3e9f5` | Differs from the drawing | 8.50 on tint, 9.84 on card |
| `--unsure` | `--ink-3` on `--paper-2` | Can't judge, not assessed | 7.28 |
| On-ink text | `#ffffff`, `#f3efe6` | Inside the handoff block and canvas plate | 15.97, 13.92 on ink |
| `--white`, `--black` | `#ffffff`, `#000000` | White: marker disc fill, QR ground, the print sheet ground, text on ink. Black: the camera ground on `/live` and text on the print sheet. Nothing else is black | 21 |
| `--amber` | `#f2b01e` | Top edge of the handoff block, focus ring on ink | 8.37 on ink; never text on paper |
| Focus ring | `--accent` on paper, card, paper-2; `--amber` on ink; on a picture, 3 px ink with a 2 px white line outside it | The only focus mark, 3 px | 5.69, 6.21, 5.20; 8.37; the white line keeps the ink visible on any picture |

Rules for colour:

- Orange (`--accent`) marks the one thing to do now. It is used for the primary button, the active nav underline, the focus ring and nothing else. Not for text eyebrows, icons or decoration. Keep it away from the terracotta that template sites use (`#d97757` and near); ours is darker and browner on purpose.
- Each status colour has two slots, `-ink` (text, glyph, border) and `-bg` (the tint under the word), and they are only ever used as that pair. A fill that is a solid status colour exists once, the danger button (`--bad-ink` with white text).
- A colour is never named in copy. Strings do not say "the red ones" or "green means"; they say the status word. The lint checks English and Hindi strings for colour words.
- Red, amber, green and blue appear only with a glyph and a word beside them.
- No text on a hatch or pattern. Patterns sit in glyphs, left bars and meter fills; text sits on a solid ground.
- No opacity-based greys. A grey is a token.
- Light only. No dark theme. The single dark areas are the handoff block and the plate on the simulated canvas.
- Text colours are always one of the pairs in the front matter. Nothing is dimmed with opacity to look secondary.

### 3.2 Type

Fonts are self-hosted from `@fontsource` packages and imported in `web/src/main.tsx`. No runtime CDN.

| Role | Face | Weights |
|---|---|---|
| Display (h1, h2, wordmark, readout numerals, step numerals) | IBM Plex Sans (Latin) and IBM Plex Sans Devanagari | 700 |
| Text, buttons, labels | IBM Plex Sans (Latin) and IBM Plex Sans Devanagari | Latin 400, 500, 600, 700; Devanagari 500, 600, 700 |
| Mono (ids, offsets in cm, provenance, quotes, spot ids) | IBM Plex Mono, Latin | 500, 600 |

`--display: 'IBM Plex Sans', 'IBM Plex Sans Devanagari', system-ui, sans-serif;`

There is no second display face. The sun test (K43, section 3.2.1) compared Khand with Plex Sans Devanagari 700 and chose Plex.

| Style | Size / line-height | Weight | Notes |
|---|---|---|---|
| h1 | `clamp(30px, 5vw + 10px, 44px)` / 1.15 | Plex 700 | Hindi: line-height 1.3 |
| h2 | 24 / 1.2 | Plex 700 | Hindi: 1.35. Section top rule 2 px ink above it |
| h3 | 18 / 1.3 | Plex 600 | |
| Body | 17 / 1.55 | Plex 400 | Hindi: 17 / 1.7, weight 500. One token, `--fs-body`, so the sun test can change it |
| Claim line | 19 / 1.35 | Plex 600 | Finding title, first line of the handoff, summary heading. Hindi: 1.5 |
| Button | 17 / 1.2 | Plex 700 | |
| Label | 14 / 1.4 | Plex 600 | Sentence case. Never uppercase, never tracked |
| Fine, caption, provenance | 14 / 1.45 | Plex 400; mono 500 around data only | **14 px is the floor.** Nothing on screen is smaller. Print sheets may use 9 pt |
| Readout numeral | 40 phone, 48 laptop / 1 | Plex 700, tabular-nums | Unit or label at 14 px under it |

Letter-spacing is 0 everywhere, and exactly 0 under `:lang(hi)`. Text is never `text-transform: uppercase`.

Mono is for a value copied from the data: ids, offsets, numbers, a quoted string from the drawing. The label and the words around it stay in Plex, so a Hindi line is never half monospace. Mono is not a label style. Numbered discs are only for an element in a picture paired with a row, and for the real steps of a procedure; they are not section decoration. Links are always underlined, in ink or accent, never colour alone.

Imports are by subset (`latin`, `devanagari`) so the browser's `unicode-range` loads only what a page uses. The Devanagari subset keeps U+200C and U+200D, which conjuncts need. Plex Sans Devanagari is about 79 KB a weight; the lint reports total font bytes and fails over 500 KB.

Devanagari rules (the app sets `<html lang>` from the toggle): body weight 500, line-height 1.7, headings 1.3 to 1.35 so matras are not clipped, no tracking, no forced caps, no `text-overflow: ellipsis` on any label, `hyphens: none`. Buttons, stamps and segmented cells use `min-height` and `min-width`, never fixed height or width, and allow two lines. Numerals that are measurements (mm, cm) stay Latin digits in mono.

#### 3.2.1 Sun test result (K43)

Decided on 2026-12-08 by a proxy test, not on a phone in sun. A throwaway page (outside the repo) set the same headlines in Khand 600/700 and in IBM Plex Sans Devanagari 700 with the matched Latin, and body copy at 17, 18 and 19 px (Hindi 500, English 400) on the paper ground, rendered at 390 px wide at 2x and 1x. A glare filter (`brightness(1.25) contrast(0.7)`) was put over the page and the screenshots were compared. A person still has to repeat this outdoors on a real phone; `--fs-body` and `--display` are single tokens so the result is a one-line change.

- Khand: the Latin and the Devanagari are one hand, both condensed, so the pair matches. The Hindi did not hold up. At h2 size (24 px, 600) the conjuncts and matras are tight and the counters small, and under glare the line reads as a dark band; Plex Sans Devanagari 700 is wider, taller and more open, and every matra stays separate. The rule was that Khand's Hindi had to be at least as legible as Plex Devanagari 700 under glare; it was not. Decision: no Khand. `--display` is Plex Sans at 700, and `@fontsource/khand` is not installed.
- Body: 17, 18 and 19 px were all readable under glare once Hindi was set at weight 500 with line-height 1.7; going up gave no new separation of matras or conjuncts, and 19 px added a line to the Hindi sample at 390 px (3 lines against 2). Decision: 17 px, `--fs-body: 17px`. The page can raise it to 18 if the outdoor test on a real phone says so.
- Plex Sans Devanagari 700 headlines wrap to two lines at 390 px (the Hindi "नक़ली साइट · असली फ़ोटो नहीं" at 30 px). Headings are therefore never one-line boxes.

### 3.3 Lines, shape, shadow

| Token | Value | Use |
|---|---|---|
| `--w-1` | 1 px `--rule` | Row dividers inside a group |
| `--w-2` | 2 px `--ink` | Section top rule, panel edge, stamp edge, bar edge |
| `--w-2e` | 2 px `--edge` | Every input, select, chip and secondary-button edge |
| `--w-3` | 3 px | Focus ring, the active finding's left rule |
| `--w-4` | 4 px | High-severity left rule on a finding row |
| `--r-0` | 0 | Rows, stat cells, panels, status marks, stamps, bands, tables |
| `--r-4` | 4 px | Buttons, inputs, selects, segmented control outer edge, dialogs. Things a finger presses |
| `--r-disc` | 50% | The numbered marker disc and step disc only |

No 999 px pills. No other radius value. No `box-shadow`. The only exceptions are press feedback (`transform: translateY(1px)`, no shadow) and the focus ring (`outline: 3px solid var(--focus); outline-offset: 2px;` where `--focus` is `--accent`, set to `--amber` inside ink panels, and on pictures an ink outline with a 2 px white `border` outside it).

Line weight carries meaning: 4 px high severity, 3 px selected or focused, 2 px structure and controls, 1 px rows. A row's left rule is drawn in a gutter that is 4 px wide in every state (a `::before` of width 4, 2 or 1), so selecting a row never moves its text. Hover rules live in `@media (hover: hover)`; every pressable thing has a pressed state because a phone has no hover. Dashed and hatched lines are allowed inside a drawing (dimension lines, the unsure hatch), never as the border of a control or a box.

Hatch is one token, `--hatch`, defined once as a 135° two-colour stripe, 1.5 px ink, 4 px gap. It is the only gradient allowed in the stylesheet, with one exception: `--scale-bar`, the alternating black and white 10 mm blocks of the 100 mm bar on the print sheet (4.17). A measuring device needs the blocks, and it is declared once in `:root` like the hatch.

### 3.4 Spacing and layout

Scale: 4, 8, 12, 16, 24, 32, 48.

- Page gutter 16 px on phone (12 px at 380 px and below), 32 px on laptop. Content column maximum 1180 px; reading text maximum 62 ch.
- Row padding 12 px 16 px. Gap between two tap targets: 8 px minimum.
- Laptop grids: 7fr / 5fr with the 3D view sticky at top 16 px.
- Breakpoints: 640 px (phone layout ends), 1024 px (two-column).
- On phone, `--bar-h` is 72 px (8 + 56 + 8, plus the safe-area inset). A page with a primary action bar adds `padding-bottom: var(--bar-h)`.

### 3.5 Targets

Every control is at least 48 px high and 48 px wide. The primary button is 56 px high. A dense inline link may be 44 px if it has at least 16 px of invisible padding to the next target. A focused element is never hidden behind the fixed bar: `scroll-padding-bottom: var(--bar-h)` on the page, and an e2e test tabs through each screen to prove it. A status mark is not a target and is 32 px high on purpose; that difference from a 48 px button is part of how it reads as a label. Spot cells are 25% width and at least 64 px high. Markers are 32 px discs with a 44 px hit area.

### 3.6 Motion

Only `--dur-1: 120ms` for colour and translate on press and hover, and `--dur-2: 200ms` for the dimension line drawing in on selection. Nothing pulses, shimmers, bounces, fades in on scroll or auto-plays. Loading is static ruled placeholder rows with the word `Loading` (and its Hindi), never a spinner or a shimmer; an empty state says how to fill it; an error is a full-width outlined notice with the fix. Under `prefers-reduced-motion: reduce` every transition and animation is 0 ms, and the Home model does not rotate until the user presses play.

## 4. Components

### 4.1 Button

`.btn`: min-height 48, padding 0 20, 2 px border, radius 4, Plex 17/700, text may wrap to two lines.

- Primary: fill `--accent`, white text, 2 px border `--accent`. No trailing arrow: the label is the verb ("Compare with the design"), not "Next" or "Go". Pressed: `--accent-press`, translateY(1px). `.btn.big` is 56 px. One primary per screen; a secondary exists only beside a primary; everything else is a ruled text row or a link.
- Secondary: fill `--card`, 2 px `--edge` border, ink text.
- Danger: fill `--bad-ink`, white text, square-X glyph. Used only for destructive actions the app has. "Dismiss as false alarm" is secondary, not danger.
- On ink: transparent, 2 px white border, white text. The confirming action inside the handoff block is white fill with ink text.
- Disabled: fill `--paper-2`, text `--ink-3`, 2 px `--edge` border, and the reason as a visible line under the button, linked with `aria-describedby`. It is `aria-disabled="true"`, not the native attribute, so it still takes focus and a screen reader reads the reason; the click handler returns early. Never "lighter orange". Where the input can simply be checked on press (a form), do not disable at all: leave it live and show the error inline.
- Small buttons do not exist on phone.

States, for every control: default; hover (fine pointers only); pressed (translateY(1px), darker fill); focus (ring above); selected (ink fill, word, triangle, never orange alone); disabled (as above). Borders keep their width in every state, so nothing shifts.

### 4.2 Segmented control

Shared 2 px ink outer edge, 1 px internal dividers, cells share borders, radius 4 on the outer edge only. Selected cell: ink fill, white text and a filled 8 px triangle at its bottom edge, so selection survives greyscale. Used for the EN / हिं toggle (two cells, 56 x 48, 18 px/700, `aria-pressed`), the P1 to P4 spot selector (four cells, 25% each), and the Checks filter (All, Open, For a person, Done, each with a count).

The spot selector shows `P1` in mono 18/700 and the spot name at 14 px, allowed two lines. At 360 px nothing clips. The full name of the selected spot also sits in the figure caption under the view.

### 4.3 Surfaces: sections, rows, panels

No cards. A section is a 2 px ink top rule, an h2, then content. Rows inside are separated by 1 px `--rule`. A panel (facts panel, reader table) is a 2 px ink border, radius 0. Nested boxes exist only for an honesty label or the handoff block. Disclosure rows (`<details>`) have a 56 px summary and a 24 px square plus or minus glyph; honesty text is open by default, long technical detail is closed.

### 4.4 Status stamp

The `Status` component in `web/src/ui/`. It replaces `.chip.status-*`.

Structure: a 20 px inline SVG glyph (2 px stroke, `aria-hidden`), then the status word at 15/700, in a box with a 2 px border in the status `-ink` colour, radius 0, `-bg` tint ground, min-height 32. It is a label, not a control: no hover, pressed or focus state, no pointer cursor, no chevron, and its corners and height differ from a button on purpose. The component takes a closed `kind` (the six below) and a size; the word and glyph are required props, so a status without them does not type-check. The text starts with the status word itself.

A matched element inside a list of results is drawn quiet: the tick glyph and the word, no box, no tint. It is still drawn, because an unmarked row would read as "not checked". Groups show the worst member: a check run on the Checks list carries the status of its highest-attention finding by `reviewOrder()`.

| Status | Word (existing) | Glyph | Colour pair |
|---|---|---|---|
| `as_designed` | Matches the drawing | Tick in a filled circle | ok-ink on ok-bg |
| `missing` | Not built | X in a square | bad-ink on bad-bg |
| `shifted` | Out of position | Double-headed horizontal arrow on a bar | warn-ink on warn-bg |
| `different` | Differs from the drawing | Diamond with a bar | diff-ink on diff-bg |
| `cannot_judge` | Can’t judge from this photo | Dashed circle with a question mark | ink-3 on paper-2 |
| `not_assessed` | Not assessed | Empty dashed square | ink-3 on paper-2 |

Words come from `STATUS_LABEL` and `STATUS_HI`. Six distinct silhouettes, one meaning each, and no seventh kind is added without removing one. A greyscale screenshot still reads; `e2e/greyscale.e2e.ts` renders the six at 360 px with saturation removed and fails if two glyph bitmaps are identical or any has no word.

Severity is a second box beside it (it does not take a hue; it is a status mark in ink): the word from `SEVERITY_TEXT` (e.g. `High severity`) and 3, 2 or 1 filled squares out of 3. Severity never takes a hue of its own.

### 4.5 Finding row

The `.finding` list item. No card, radius 0, background `--paper`; the active row is `--card`.

Order inside the row is fixed, the same on `/site`, `/checks/:id` and `/live`:

1. Head (whole row is a 56 px+ tap target): 32 px numbered disc (2 px ink border, mono 15/700), title 19/600, chevron in a 48 px hit area. At 360 px the chevron cell is 40 px.
2. Status stamp and severity box on one line, wrapping.
3. Offset in plain size (existing wording), then "where to look" as a mono 14 px provenance line.
4. Two-looks box, then the confidence meter.
5. Evidence lines (`note`, `why`, `reference`) as provenance lines. A fact is stated once in a row; if the offset is in the title it is not repeated in the evidence.
6. The handoff block (4.8), then actions. A finding row holds one alternative reading only if the response carries one; the app does not have that field today, so nothing is drawn.

Left rule by severity: 4 px ink high, 2 px ink medium, 1 px `--rule` low, none for matches, always inside the 4 px gutter. Active row: 3 px ink rule, ink-filled disc, and `--card` ground; the three together, never the ground alone. Each row has a visible pressed state and shows its chevron without hover. The same wording appears in the row and in the summary link that leads to it (4.10). Sub-lines wrap with `overflow-wrap: anywhere`; nothing truncates. Order uses `reviewOrder()` from `shared/findings.ts`; do not re-sort in the UI.

### 4.6 Confidence meter

Band word (15/700, from `confidenceText`) at left; an 8 px bar with a 2 px ink outline on a `--paper-2` track; fill is solid ink up to the value; a 2 px by 16 px tick at 0.5. Below 0.5 the fill is `--hatch`, and the low-band sentence ("take a closer look") is shown in full. Value in mono 14 px at right. 120 px wide on phone, 180 px on laptop; the text wraps below at 360 px. The meter does not invent an error margin: it draws the number the model gave. It adds no percentage and no range. What each band means and what to do about it is said once, in the Home legend of how to read a finding (High: reads clearly, still confirm on site; Medium: confirm before acting; Low: the sentence on the row), not repeated on every row. Directly labelled: the value and band sit beside the bar, never behind a key.

### 4.7 Callout marker

The same number appears in three places: on the image, in the list row and in the legend line "Numbers match the list below".

On an image: a 32 px disc (white fill, 2.5 px ink border, mono 15/700, 2 px white halo) joined by a 2 px ink leader line to a corner-tick frame around the element (four L-shaped ticks, 12 px legs, 3 px ink stroke with a 1.5 px white outline so it survives any background). Selecting the marker or the row thickens the frame to 4 px and fills the disc ink. A tap on a marker expands its row. No colour carries the number. Draw only what the finding has: the frame needs `box`, the dimension line needs `offsetCm`. If the field is missing, draw nothing.

### 4.8 Handoff block (`For a person`)

The one inverted block on a screen. Fill `--ink`, text white, 3 px `--amber` top edge, radius 0, padding 16. Title row `For a person:` (existing wording) at 20/700 with a square marker; the next step is the first line at 19 px; then who, then where and how. It answers three things in that order: what was found (the row above it), what to do next, and how to do it. If several findings need a person, show one block counting them and listing each by its disc number. Buttons inside are 48 px, white outline, with the confirming one white fill. A decided finding shows the recorded verdict and time (`f.decision`), nothing invented. No other element on a screen may be inverted. The in-canvas plate (4.9) is an overlay on a picture, not a screen block.

### 4.9 Honesty stamp family

`.stamp`: ground `--card`, 2 px ink border, radius 0, an 8 px left strip, 14/600 sentence-case text in Plex (Devanagari in Hindi), min-height 44, a 12 px square marker. The strip is solid ink for "simulated", `--hatch` for "stand-in", empty for "sample".

- Above the simulated canvas, full width, in normal flow, so a crop of the canvas cannot lose it. When more than one label applies (simulated, stand-in, not a survey), they share one 2 px ink box, one ruled row per label, each row with its own strip and its full sentence, in that fixed order. One box, never a stack of banners and never one merged sentence.
- On the canvas, a corner plate: ink fill, white 14/700, opaque, so it holds over sky or brick.
- Under the canvas, a figure caption repeats it in words.
- In the exported "Save this view as a photo" PNG, the same text is burned into a 28 px band along the bottom.
- A stamp is not pressable: no hover, no pressed state, no chevron.
- The stand-in stamp is at the top of Home, above every result block, in the check header and in the footer line. Its space is reserved from first paint.

### 4.10 Stat strip and facts panel

Stat strip: 4 cells, shared 2 px ink outer border, 1 px dividers, radius 0. Each cell: 14/600 label with a 20 px status glyph, the numeral (Plex 700, 40 or 48), a 14 px unit line. 2 by 2 at 360 px. The first cell is a pair read as one number, `6 of 9`, with the line `match the drawing`; the others are single counts. The numerals are direct labels: no legend is needed because each cell names itself. A zero shows `0` and an empty-outline glyph; zeros are never hidden. A mono provenance line under it says what was compared, with a `Sample` tag when the data is simulated.

Summary block (`/checks/:id`, above the findings): the first thing after the title. One box, 2 px ink border with a 4 px left rule, heading from a fixed pattern that states the result (`3 to look at`, or `No differences found in what was checked`; never "all clear"), then one link per finding that needs a person or a look, in `reviewOrder()`, wording identical to the row and jumping to it. When a result arrives, focus moves to this block, and the document title is prefixed with the state (`3 to look at`). It is shown even for a single finding. It is not inverted and not red; the handoff stays the loudest block.

Facts panel (`/checks/:id`): 2 px ink border; title row; label-left / bold-value-right rows with a glyph; 2 px rule between groups, 1 px within; last row `Not covered` with the not-a-survey sentence. Where the response carries a time for the photo, a `Photographed` row shows it next to the place; with no time field, no row.

### 4.11 Provenance and figure caption

`Provenance`: 14 px, `--ink-3`, an 8 px square marker, with the data token alone in mono, sentence case, built only from fields in the response ("look at: …", "read from: …", "model-reported, not a measurement"). If there is no field, there is no line. `Figure`: wraps an image or canvas; caption `FIG. n` plus one sentence saying what it is, including whether it is simulated. A perspective view (`/site`, `/model`, the design picture on a check) adds `Perspective view, not to scale. Read sizes from the numbers.` with its Hindi line; a view that is not to scale never carries a scale of its own.

### 4.12 Action bar

On phone, `/site`, `/new` and the check page have one fixed bar: `--card` ground, 2 px ink top border, padding 8 16 plus the safe-area inset, one 56 px full-width primary button. Secondary actions stay in the page flow as 48 px outlined buttons. `/live` has its own bottom sheet (4.14) in place of the bar. There is no bottom tab bar; navigation stays at the top.

### 4.13 Top bar, nav, footer

Top bar: 56 px phone, 64 px laptop, `--card` ground, 2 px ink bottom rule. Wordmark in Plex 700 with `प्रमाण` under it on laptop. Navigation on phone is a four-cell row under the bar, each cell 48 px high, two lines allowed, active cell has a 3 px accent underline and `aria-current`. On laptop the same links sit inline. Footer: 2 px ink top rule, three cells: mode line with the stand-in stamp, privacy link, nothing else.

### 4.14 Live view

Capture control: 72 px ring (2 px ink inside a 2 px white ring) bottom centre. Result as a bottom sheet rising to 45% of the viewport: `--card`, 2 px ink top border, 48 x 6 grab handle, opaque. The sheet is non-modal: the camera keeps running and the person can aim at the next element; only the confirmation dialog for a person's decision is modal. Results and errors are never toasts. Persistent top band with the simulated or live provenance and the distance readout in mono. No translucent glass over the camera. Errors and permission states are full-width outlined notices with a 56 px retry button.

### 4.15 Forms

Inputs and selects: 48 px high, 2 px `--edge`, radius 4, 17 px text, label above at 14/600, `inputmode="numeric"` on numbers, units as a mono suffix inside the right edge. No fieldsets with a legend floating on the border: use an h3 over a 2 px ruled group. Number inputs and selects never clip their value at 360 px. A select is at least 16 px so iOS does not zoom. Errors say what happened and what to do, sit directly under the field linked with `aria-describedby`, and have a 4 px left rule and a leading word (`Fix this:`) so they are not colour alone. On submit, focus goes to the first error and a summary block above the form lists them as links. Fields set `autocomplete` and `inputmode` where they apply, and accept spaces and units a person types (`300 mm`, `300`).

### 4.16 Reader table (New project)

It is a real table underneath (`<table>` with a caption, `th scope`), laid out as stacked ledger rows on a phone; a table that scrolls sideways is not allowed, and any scroll region that remains is focusable. Two-line ledger rows: field name 14/600, value input 48 px mono, trust stamp at right. A value the reader could not read shows the literal `Not read` in the input's place and the row is marked `Check this`; it is never blank and never guessed. Each row has a `Correct` button whose accessible name names the row ("Correct column width"), and returns to the same row afterwards. Directly under it, the "read from" quote as a mono 14 px line with a bracketed footnote number and a 3 px `--rule` left bar. The matching text is wrapped in `<mark>` styled with `--accent-soft` ground and a 2 px ink underline. Arithmetic badges are status stamps: `adds up` (tick), `does not add up` (square-X), `not checked` (empty square), existing wording. A value the reader was unsure of gets the 4 px amber left bar plus the words `Check this` in a stamp; the bar is never the only signal. A corrected value shows the superseded one struck through next to it. Before saving, step 2 is a review page titled by the action (`Check the values`), states that nothing is saved until the person presses the Save button, and the Save button is named for what it does.

### 4.17 Print sheet

Print stylesheet is black on white, no tint. A4 sheet: double frame (0.6 mm outer, 0.25 mm inner, 2 mm apart), big mark, QR at its existing size with a 10 mm quiet zone, title block bottom right with Project, Sheet id, Column and face, Height above plinth, Date, and a blank `Checked by` line for a person to sign. Fix, How and Use rows keep their wording with the Hindi line under each. The 100 mm scale bar stays. Hint line: `Print at 100%, not fit to page`.

The check page has a print view in the same black on white: facts panel, FIG. 1 and FIG. 2 with their captions, the findings as ruled rows with status words, every honesty label that is on the screen, and the check's own id so a printed copy can be traced. It is what a person forwards or saves as PDF. It says what happens next in plain words (a person confirms on site) and invents no signature or approval.

### 4.18 Voice

Words are part of the interface and are checked like colours.

- One verb per action across the app: the same action has the same word on the button, in the dialog title and in the confirmation. Buttons are named by what they do.
- An error states what happened and what to do next, in the person's words, in English and Hindi. It never blames and never over-explains.
- A missing value is the literal `Not read` or `Not assessed`, not blank, dash or zero.
- No middle-dot meta strings and no "WORD — fragment" labels in new copy. The existing exact strings in section 2 are not touched.
- No colour words (`red`, `green`, `orange`, `blue` and `लाल`, `हरा`, `नारंगी`, `नीला`) in any string; the lint checks.
- Plain sentences say what the app does not do (no account, no photo leaves the phone unless the person sends it) wherever the claim is true and the Privacy page backs it.

## 5. Screen rules

- `/` Home on phone, in this order: h1 and one sentence; primary and secondary buttons stacked; stand-in stamp; hero view with its caption; "What it is, and what it is not" as four ruled rows; four numbered steps; "Start here" as five 56 px arrow rows. Phone scroll target: under 1,900 px; not met, see section 11.
- `/site` on phone: one disclosure box (simulated, then stand-in when a result exists), spot selector, canvas at 4:3, figure caption, options row ("What to check", "Floor", collapsed to a one-line summary and a Change button), stat strip, findings, primary in the action bar.
- `/checks/:id`: summary block, facts panel, FIG. 1 photo and FIG. 2 design, findings, handoff block, decision log (only if decisions exist). One disclosure box above the findings. The page says what happens next in a line under the handoff and keeps its check id as visible text.
- `/new`: three steps (Read the drawing, Check the values, QR sheets), the second being a review before anything is saved, as a rail on laptop, a three-cell strip on phone; the 3D view stays sticky on laptop; one sticky save bar.
- `/model`: label-left, mono-value-right inspector rows; bottom sheet on phone so the model keeps 55% of the screen.
- `/privacy`: numbered ruled disclosure rows, first one open.

## 6. Accessibility rules

1. WCAG 2.2 AA is the floor and the axe tests (`e2e/a11y.e2e.ts`) must stay green in English and Hindi. Structural text targets 7:1.
2. Every control edge is at least 3:1 against its ground (`--edge`).
3. Status, severity, confidence and selection are never colour alone: word plus glyph plus colour.
4. Nothing under 14 px on screen; an e2e test fails on any rendered text node smaller than that at 390 px. The same test overrides text spacing (line 1.5, paragraph 2x, letter 0.12em, word 0.16em) and fails on clipped or overlapping text, at 360 px and at 320 px, English and Hindi. No fixed-height text boxes.
5. Targets are 48 px, the primary 56 px, 8 px between neighbours.
6. Layout holds at 360 px, and reflows without horizontal scroll or lost content at 320 px (a 200% zoom of a phone), in English and Hindi. Line-height under `:lang(hi)` is at least 1.6.
7. Focus is always visible (3 px ring, 2 px offset, colour set per ground as in section 3.1) and never hidden behind the fixed bar. Dialogs use the native element and keep their focus trap. Links are always underlined.
8. `prefers-reduced-motion` is honoured. `prefers-contrast: more` shows a suggestion to switch on Sun mode; it never switches by itself, and nothing reads ambient light.
9. Sun mode (`data-contrast="high"` on `<html>`, stored locally) is a block that overrides token values only, with the same names: paper and card become white, `--ink-2` and `--ink-3` become ink, `--rule` and `--edge` collapse into one ink value, control edges 3 px, body weight 500 (600 in Hindi), status tints removed in favour of white ground with a 2 px status border and the word. Axe runs in both modes.

## 7. Do not

- Gradients (except `--hatch`), glow, blur, glass, text shadow, gradient text.
- A trailing arrow on a button. A chevron is for a row that opens or expands.
- A toast, snackbar or tooltip as the only carrier of a result, an error or an honesty label.
- A status mark that looks or behaves like a button, or a button that looks like a label.
- Native `disabled` on the fixed bar or any action whose reason matters.
- Monospace as a label style; numbered discs as section decoration; middle-dot meta strings; "WORD — fragment" labels; colour words in copy.
- A flat colour fill as the way to show which element a finding is about; the corner frame and number do that.
- Hover as the only place an action or a row's affordance appears.
- Box-shadow of any kind. Hard offset shadows included.
- Emoji or sparkle badges as labels or icons. Icons are stroked SVG with a visible word beside them.
- Serif display faces, handwritten faces, a second display face.
- Dark or neon page skins. Pastel fills.
- Pale pill chips, 999 px radii, radius above 4 px except the disc.
- Uppercase or tracked labels. Negative letter-spacing. Text under 14 px on screen.
- Targets under 48 px.
- Colour as the only difference between two states. Orange used for text, eyebrows or decoration.
- Dashed 1 px borders, opacity-based greys, 1 px warm hairlines as the only edge of a control.
- Text over a pattern or a picture without an opaque plate.
- Pulsing, shimmer, parallax, count-up numbers, auto-playing motion, marketing-scale type, stock photos, testimonial or pricing blocks.
- Invented evidence: no made-up scale, grid reference, hash, signature, count or "checked by". If the field is missing, leave the element out.
- Weakening, shortening, hiding or rewording a label in section 2.
- Copying any paid DesignPrompts prompt, `DESIGN.md` or kit code. Take publicly visible principles only.

## 8. Checks the repository enforces

- `web/src/design-lint.test.ts` (run by `npm test`) fails on: a hex colour in `styles.css` outside `:root`, an `rgb()` or `hsl()` colour outside `:root`, a font-size under 14 px outside `@media print`, `min-height` under 48 px on `.btn`, input, select, tab or segmented cells, `text-transform: uppercase`, `letter-spacing` other than 0 on non-print rules, `box-shadow`, `border-radius` other than `0`, `4px`, `50%` and the tokens, any `gradient` other than `--hatch` and `--scale-bar`, a dashed or dotted border, an opacity below 1, an endless animation, a runtime CDN, a missing honesty string of section 2 in the sources, and total font bytes over 500 KB. (The check is a test and not `scripts/design-lint.mjs`, because the repository has no scripts folder and `npm test` already runs vitest.)
- `web/src/copy-lint.test.ts` reads every string passed to `t()` in `web/src/**/*.tsx` and applies the `copy` block of the front matter: a colour word in English or Hindi, a middle dot, a "WORD — fragment" label, or an English string whose Hindi has no Devanagari fails for any string not in the recorded baseline; a trailing arrow or an all-caps label is listed as a warning.
- `web/src/design-tokens.test.ts` reads the front matter at the top of this file, computes the contrast of every listed pair, fails under its `min`, and fails if `:root` in `styles.css` has a colour the front matter lacks or a different value.
- `e2e/honesty.e2e.ts`: each label in section 2 is visible on its screen at 360 px, English and Hindi, after reload.
- `e2e/layout.e2e.ts`: no horizontal overflow at 360, 390 and 1366 px; no text node under 14 px; Hindi line-height at least 1.6.
- `e2e/greyscale.e2e.ts`: the six statuses with saturation removed are pairwise different and each has a word. `e2e/focus.e2e.ts`: tabbing through every screen never leaves the focused element under the fixed bar, and the ring is visible on paper, ink and a picture.
- `/design` (development only, not in the nav): every token, component and state on one page, in English, Hindi, light and Sun mode. Axe and the proof screenshots run against it.
- `e2e/proof.e2e.ts` writes the named screenshots to the folder in `PROOF_DIR` (section 9). They are for review and are not committed.

## 9. Reference screens and scenes

Reference screens for judging a change: `/site` on phone with findings, `/checks/:id` in Hindi on phone, `/new` on laptop, `/sheets/:id` in print preview. `e2e/proof.e2e.ts` writes them at 360 x 740 and 1366 x 900 in English and Hindi to the folder in `PROOF_DIR`; they are not kept in the repository, so a reviewer runs the test to get them.

The 3D scenes (geometry, materials, lighting, the Home model, the virtual block) are not part of this design. Do not restyle them. The colours painted onto elements when a finding is shown come from `STATUS_SCENE` in `bits.tsx`, kept separate from the UI tokens. `different` moves from magenta to `#1e3a8a`; check it on the grey virtual site before merging, because the numbered marker and corner frame are what carry the signal, not the paint.

## 10. Where each decision came from

Only publicly visible principles and general values were taken; no paid prompt text was copied. "Adopted" means the idea was taken nearly whole; "adapted" means reworked for a safety tool.

### 10.1 Decisions and their sources

| Decision | Source | Status |
|---|---|---|
| Numbered markers on the image keyed to list rows, with a legend | Proofmark, Loam & Ledger, Plainsum | adopted |
| Status as a word plus a distinct glyph, six silhouettes | Proofmark, Terminal (text tags), Playful Geometric (shape plus colour) | adapted |
| Confidence as a bar with a tick at the floor and an honest empty outline; hatch for the unsure part | Keepstone, Proofmark | adopted |
| Provenance line under every number, finding and quote | Keepstone, Kerf & Grain | adopted |
| `Sample` tag and mono provenance footer | Proofmark, Umber, Plainsum, Keepstone | adapted |
| Facts panel with a `Not covered` row | Firstflight | adopted |
| Stat strip with numeral, label and unit line | Swiss Minimalist, Newsprint, Professional, Web3 (KPI cell), Sonde, Halfword | adapted |
| `FIG. n` captions and dimension lines for offsets | Kerf & Grain, Rowsource, Umber, Keepframe | adopted |
| Corner-tick frame around the highlighted element | Keepframe | adopted |
| Ruled ledger rows, no cards | Swiss Minimalist, Newsprint, Bauhaus (shared heavy borders), Modern Dark, Luxury, Monochrome, Site Builder (ledger and boundary levers) | adapted |
| Thick left rule plus a text tag on a row | Bauhaus, Terminal | adapted |
| Four-cell segmented spot selector with a counter | Keepframe, Kerf & Grain, Kilnroll, Industrial | adapted |
| One inverted block for the item needing a person | Luxury, Monochrome, Organic, Kinetic, Newsprint | adapted |
| Full-width buttons (the trailing arrow was dropped, section 11); 2 px outline secondary | Swiss Minimalist, Professional, Monochrome, Kinetic | adapted |
| Press feedback by translate, not shadow | Playful Geometric, Neo Brutalism (shadow itself rejected) | adapted |
| Result bottom sheet over the camera; label/value rows | Panewright, Keepframe, Sonde | adapted |
| Inspector rows: label left, mono value right | Keepframe, Evenkeel, Keepstone | adopted |
| Numbered steps with a rule between them; stepper with `Now` | Modern Dark, Web3, SaaS, Kilnroll, Art Deco, Neo Brutalism | adapted |
| Reader table: quote under the value, footnote marks, matched text marked, superseded value struck through | Halfword, Firstflight, Proofmark | adopted |
| Ruled disclosure rows with a square plus or minus | Swiss Minimalist, Web3, Neo Brutalism, Bauhaus | adapted |
| Segmented filter with counts; segmented tally | Fivefold, Keepstone | adapted |
| Double inset frame and title block on the printed sheet | Art Deco, Kerf & Grain, Keepframe | adapted |
| Heading row carries the section action; sharp 2 to 4 px corners | Site Builder | adapted |
| Structure and skin split by tokens; token lint | LandingKit, DesignPrompts method posts | adapted |
| This file: reasons, owning files, a Forbidden list, honesty inventory, rendered proof | DesignPrompts method posts, Bellgarth (chaptered rules and Forbidden list), Panewright (Voice and Forbidden) | adopted |
| Display type in Plex Sans and Plex Sans Devanagari 700 (Khand tried and dropped) | Sun test K43, section 3.2.1. Fontsource shows Plex Sans Devanagari 600/700 holds up large | adopted after test |
| This file's front matter, pair list, colour jobs, state table, token Do/Don't, agent guide | awesome-design-md, getdesign.md, shadcn registry, Radix Themes and Colors, Primer, USWDS tokens | adapted |
| Status slots `-ink` and `-bg` used only as a pair; ink-3, bad and warn darkened to 7:1 | Radix Themes, Radix Colors, shadcn, Blade, That Open, USWDS tokens (found the 6.72 gap) | adapted |
| Status mark does not look like a button: radius 0, no state, 32 px; text starts with the word; closed component | GOV.UK design system, USWDS, 21st.dev, Carbon status indicators | adapted |
| Quiet matched status, group shows the worst, no seventh kind | Carbon status indicators (changed: matched is kept, quiet) | adapted |
| Focus ring chosen per ground, two-colour on pictures | GOV.UK design system, Primer | adapted |
| Disabled is `aria-disabled` with a linked reason; avoid disabling where a press can validate | USWDS, GOV.UK, UI UX Pro Max | adapted |
| Summary block above the findings, same wording as the row, focus moves to it, state in the page title | GOV.UK error summary, GOV.UK patterns | adapted |
| Review before save, `Not read`, `Correct` per row naming the row, table semantics | GOV.UK patterns, USWDS, Refero (its digest only), Procore | adapted |
| Perspective views carry a not-to-scale caption; line weight tied to meaning; hatch explained in the legend | Technical drawing conventions, Carbon data visualisation | adapted |
| Link underline always, no colour words, greyscale test | WCAG use of colour | adopted |
| Non-modal result sheet, no toast for honesty or errors, buttons named by action | Mobbin, GOV.UK | adopted |
| Mono only around data, numbers only for pairs and real steps, no arrows on buttons, no middle-dot labels, voice rules | Anthropic frontend-design skill | adapted |
| 19 px claim line, body size held behind one token pending a sun test | GOV.UK design system and patterns | adapted |
| Sun mode as a token-override layer with the border tiers collapsed | Primer, Radix Themes, That Open | adopted |
| Stable border widths so states do not shift layout; hover gated to fine pointers; pressed state on touch | Primer, Carbon | adopted |
| Reflow at 320 px and text-spacing test, focus-not-obscured test | UI UX Pro Max | adopted |
| Printable check report in the same ruled style | Raken | adapted |
| Confidence bands explained once with their action, no percentages added | Google PAIR guidebook | adapted |
| Twin readout `6 of 9` | Buildots | adapted |
| One disclosure box when several labels apply | GOV.UK design system, USWDS | adapted |
| Skeleton rows while loading, static, with the word `Loading` | Carbon design system | adapted |

### 10.2 The 77 sources studied

Every source looked at while the design was made, with what came of it: 15 adopted, 54 adapted, 7 rejected, 1 not read. "Rejected" means nothing was taken from the source that other sources did not give better, not that the source is bad. Refero was not opened: only a digest of it was used, and the notes in this table that rest on it say so. The reading notes for each source are in the research folder of the design work, one file per source; the design brief holds the resolved conflicts.

| Source | Kind | Status | What was taken, and what was not |
|---|---|---|---|
| Software (SaaS) | DesignPrompts style page | adapted | Numbered step rail and big number with a small unit taken; the generic cobalt landing skin, icon tiles and soft shadows left. |
| Modern Dark | DesignPrompts style page | adapted | Ruled ledger rows with an index and a stepper joined by a line taken; the near-black skin, pill buttons and tiny mono caps rejected for glare. |
| Swiss Minimalist | DesignPrompts style page | adopted | 2 px ruled cells, stat strip, full-width arrow buttons and ruled disclosures taken; the huge tracked headlines break Devanagari and waste phone height. |
| Monochrome | DesignPrompts style page | adapted | Rule hierarchy, numbered rows and one inverted block (the handoff) taken; the serif display and broadsheet scale rejected. |
| Luxury | DesignPrompts style page | adapted | Hairline ledger rows, one inverted panel and the quote accordion taken; the serif, tracked caps and fashion mood rejected. |
| Financial (Web3) | DesignPrompts style page | adapted | KPI cell, shared-border grid, heading with trailing rule and square plus/minus rows taken; dark gold fintech skin rejected. |
| Newsprint | DesignPrompts style page | adapted | Rule hierarchy instead of cards and stat strip taken; serif masthead and red kickers rejected. |
| Bauhaus | DesignPrompts style page | adapted | Shared heavy borders, thick left bar plus a text tag, numbered badges taken; pure primaries and offset shadows rejected as toy-like and failing contrast. |
| Botanical | DesignPrompts style page | rejected | Serif, pastel sage and clay panels and pill buttons are a marketing skin; its few structural ideas (ledger rows, accordion) came from better sources. |
| Cyberpunk | DesignPrompts style page | rejected | Neon on black with mono caps reads as a toy outdoors; the indexed rows and stat strip it shows were taken from other sources. |
| Claymorphism | DesignPrompts style page | rejected | Pastel inflated shadows define edges by shadow, which vanishes in sun; the pressed-toggle idea was replaced by an ink-filled selected cell with a triangle. |
| Organic | DesignPrompts style page | adapted | Only the single inverted verdict block (as the handoff) and hairline accordion taken; blobs, grain, serif and swoops rejected. |
| Terminal | DesignPrompts style page | adapted | Ruled rows, text status tags and the self-labelled sample line taken as word-plus-glyph status and stamps; green-on-black skin and mono caps rejected. |
| Kinetic | DesignPrompts style page | adapted | Heavy outline buttons with an arrow and the single full-width inverted band taken; poster-scale uppercase type rejected. |
| Art Deco | DesignPrompts style page | adapted | Double inset frame for the printed sheet, boxed notch label and row layout taken; dark gold ornament and Roman numerals rejected. |
| Neo Brutalism | DesignPrompts style page | adapted | Thick outlines, numbered tabs, square plus/minus toggles and black disclosure strip taken; offset shadows, rotated slabs and primary colour blocks rejected. |
| Playful Geometric | DesignPrompts style page | adapted | Shape plus colour for status, 2 px outdoor outlines and press-down translate taken; mascots, candy fills and sticker shadows rejected. |
| Professional | DesignPrompts style page | adapted | Stat strip with vertical hairlines and flat arrow buttons taken; Garamond-style display rejected (no Devanagari match). |
| Sketch | DesignPrompts style page | rejected | Its identity is handwriting and wobbly lines, which a safety tool cannot use; hand-circled callouts were replaced by numbered discs with corner ticks. |
| Industrial | DesignPrompts style page | adapted | Numbered gutter, keyed step chips and the LED-plus-text state marker taken; bevels, screws, keycaps and dials rejected as toy-like skeuomorphism. |
| Retro | DesignPrompts style page | adapted | Numbered readout cells with a segmented bar and sunken disclosure strip taken as the stat strip and stamps; Win95 skin and offset shadows rejected. |
| Umber | DesignPrompts gallery demo | adapted | Sample tag, FIG. captions, glyph plus status word in rows taken; serif and dark stat band rejected. |
| Bellgarth | DesignPrompts gallery demo | adapted | Only the chaptered rules with a Forbidden list taken for DESIGN.md; the hospitality skin and food photography are irrelevant. |
| Kerf & Grain | DesignPrompts gallery demo | adopted | Dimension lines, FIG. captions, measured readouts with a plain-meaning line and the 01 / 04 counter taken; the dark Gloock serif page rejected. |
| Plainsum | DesignPrompts gallery demo | adapted | Leader-line numbered callouts, footnoted figures and the outlined Sample tag taken; engraved banknote skin and serif figures rejected. |
| Firstflight | DesignPrompts gallery demo | adopted | Facts panel with a Not covered row, footnote marks and icon plus word on every row taken whole; blush and serif skin rejected. |
| Keepframe | DesignPrompts gallery demo | adopted | Corner-tick frame, label-left mono-value-right inspector rows and mono dimension captions taken; the dark slate skin rejected. |
| Sonde | DesignPrompts gallery demo | adapted | Readout rail, left-edge selection marker and recessed viewport idea taken; dark console look rejected. |
| Halfword | DesignPrompts gallery demo | adapted | Highlight of the matched text in the reader's quote and count-labelled filters taken; dark launcher skin and mint accent rejected. |
| Rowsource | DesignPrompts gallery demo | adapted | Exhibit numbers tying a claim to its picture and evidence table with quiet rules taken; Caslon serif rejected. |
| Panewright | DesignPrompts gallery demo | adapted | Result sheet over the image, mono readout rows with a thin confidence bar and the written Forbidden list taken; serif and stock photography rejected. |
| Fivefold | DesignPrompts gallery demo | adapted | Segmented filter with counts and segmented progress dashes taken; per-person pastel colours, rounded chat look and soft stacked shadow rejected. |
| Proofmark | DesignPrompts gallery demo | adopted | Numbered markers with a legend, distinct glyph per status, tick-on-bar confidence, Sample chip and strikethrough for superseded values taken; magenta accent not used. |
| Kilnroll | DesignPrompts gallery demo | adapted | Outlined slot cells and the NOW marker on the current step taken; Gabarito black headlines, serif body and pottery personality rejected. |
| Dayclose | DesignPrompts gallery demo | rejected | Scrubber demo and dark sales wrapper do not fit a one-shot check; its stat tiles were already covered by better sources. |
| Evenkeel | DesignPrompts gallery demo | adapted | Receipt-style key/value rows taken for the inspector and check facts; dark teal fintech skin and ultra-wide display type rejected. |
| Keepstone | DesignPrompts gallery demo | adopted | Bar with a target tick and honest empty outline, mono provenance line, outlined tags, segmented tally and definition rows taken; the green sustainability skin not needed. |
| Loam & Ledger | DesignPrompts gallery demo | adopted | Circled-number keys, hatch-coded legend and ledger rows with a sub-line and right figure taken; salmon folder tabs and Besley serif rejected. |
| Builder | DesignPrompts site page | adapted | Levers 'colour for status only', ledger separation, heading row carries the action and sharp corners taken; the dark builder shell not used. |
| LandingKit | DesignPrompts site page | adapted | Structure-versus-skin split through tokens, quiet ledger tables and numbered rail taken; the paywalled kit and its dark shell not used. |
| Method posts (blog) | DesignPrompts site page | adopted | Written DESIGN.md contract with reasons and owning files, honesty labels as a preserved-behaviour inventory, token lint and rendered proof step taken whole; the blog's lavender-glow skin rejected. |
| VoltAgent/awesome-design-md | External source | adapted | Took front matter with token pairs, colour job sentences, state list, token-named Do/Don't and an agent guide (new section 11); rejected its 32-42px targets and 12px labels. |
| getdesign.md | External source | adapted | Took machine-readable tokens plus prose Do/Don't and the one-component-at-a-time iteration guide; rejected Carbon weight-300 display and dark neon skins. |
| ui-ux-pro-max skill | External source | adopted | Took focus-not-obscured test, 320px reflow and text-spacing test, inline errors with focus on first, and a pre-delivery audit; kept 48px targets, not its 24px/44pt. |
| Anthropic skills: frontend-design | External source | adapted | Took the data-bearing test, mono only around data, numbers only for real pairs/steps, no arrows on buttons or middle-dot labels, and copy rules; kept warm paper and Khand because each carries data. |
| 21st.dev | External source | adapted | Took the closed-variant Status component whose word and glyph are required props; rejected pills, alpha hairlines and 12-13px text. |
| shadcn/ui registry docs | External source | adapted | Took paired surface/ink tokens and a machine-readable token block that the test reads; rejected grey cards, muted grey text and 12-14px text. |
| Radix Themes | External source | adapted | Took role-named slots per status (-ink/-bg), token-override Sun mode and one documented pairing per job; rejected 12-step ramps, 14px body, 24-32px controls. |
| Refero | External source | not read | Not opened; only the digest was used (inline errors with aria-describedby and focus-first-error, semantic colour pairs); one-font and 11-13px advice rejected on digest alone. |
| Mobbin | External source | adopted | Took the non-modal result sheet over live camera, no toast for honesty or error content, badges never the only carrier, buttons named by action. |
| GOV.UK Design System | External source | adapted | Took status mark that must not look like a button (status radius 4 to 0), per-ground focus ring, one disclosure box, underlined links, 19px claim lines; rejected 19px body until a sun test, GDS font and skin. |
| U.S. Web Design System | External source | adapted | Took aria-disabled with a linked reason, word-first status text, static labels with no states, table caption and scope; kept stricter 17/14px, 7:1 and 48px. |
| IBM Carbon Design System | External source | adapted | Took one primary per screen, pressed states and gated hover for touch, static skeleton rows with the word Loading; rejected 14px body, 40px rows, grey layering and secondary-as-negative. |
| IBM Carbon: Status indicators pattern | External source | adapted | Took group shows worst status, one silhouette per meaning, cap at six kinds; rejected no-indicator-for-matched, replaced by a quiet matched variant so unchecked never looks fine. |
| GOV.UK Design System: Error summary | External source | adapted | Took the summary block above the findings: same wording as the row, link to the row, focus moves to it, state prefixed in the page title; rejected generic heading and single-red skin. |
| GOV.UK Design System: Patterns | External source | adapted | Took review-before-save titled by the action, literal Not read, per-row Correct naming the row, what-happens-next and a visible check id; rejected the green confirmation panel and 18px body without a test. |
| US Web Design System: Design tokens | External source | adapted | Found --ink-3 at 6.72 below the stated 7:1 aim and fixed it, plus pair-based contrast test; rejected the graded-number scale itself, Public Sans and 12-14px text. |
| GitHub Primer primitives (design tokens) | External source | adopted | Took Sun mode as a values-only override layer with rule and edge collapsed to one, written usage per token with a CI contrast test, stable borders, luminance-based colourblind check; rejected its palette, 44px target and orange/blue swap. |
| Radix Colors (12-step scales) | External source | adapted | Took naming tokens by job with a documented pairing and a pair test in code, and rule vs edge kept distinct; rejected its soft step values and full ramps. |
| Razorpay Blade design system | External source | adapted | Took semantic token names and one distinct icon silhouette per intent; rejected 36px controls, pills and inset 3D shadows. |
| Zerodha Varsity | External source | adapted | Took only plain-sentence copy that says what the app does not do, where true; rejected shadows, pills, pastel tiles and grey text. |
| IBM Carbon: Data visualization overview | External source | adapted | Took direct labels over legends, insight-stating headings and a legend that defines hatch and glyphs; rejected its alert palette and 12-14px text. |
| Wikipedia: Technical drawing | External source | adapted | Took a not-to-scale caption on perspective views, line weight tied to meaning, hatch named in the legend; rejected the revision table, grid zones and dashed UI borders. |
| WCAG 2.2: Understanding Use of Color | External source | adopted | Took greyscale proof test, always-underlined links, no colour words in copy, and the finding that the four status hues are near-identical in luminance. |
| Fontsource: IBM Plex Sans Devanagari | External source | adapted | Took subset/unicode-range imports, ZWJ/ZWNJ kept, payload budget, and a Khand-versus-Plex Devanagari test before K02; Khand now optional. |
| Procore Design System | External source | adapted | Took table rows with stable padding and inline-cell error state attached under the cell; rejected 14px text, 24/36px controls, colour-only pills and brand orange. |
| Fieldwire | External source | adopted | Confirmed marker and row sharing one number with tap-to-highlight both ways; rejected pills, shadows, yellow CTA. |
| OpenSpace | External source | adapted | Took where-and-when on evidence, only as a Photographed row when the response carries a time; rejected gradients, pills, shadows and 12px labels. |
| Buildots | External source | adapted | Took the built-versus-planned twin readout as a '6 of 9' first cell in the run summary; rejected neon over photos, outcome claims without uncertainty, grey 12px text. |
| Dalux Field | External source | rejected | Only confirmed existing floors and the numbered-marker idea already in the brief; nothing new taken. |
| SafetyCulture (iAuditor) | External source | rejected | One run-level number with a word and photo-with-row are already in the design; its ring-plus-green-chip confidence and frosted cards are refused. |
| Raken | External source | adapted | Took a printable, forwardable check report in the same ruled style (K38); rejected the thumbnail-per-row (no crop data), orange with white text, pills and carousels. |
| Doxel | External source | adapted | Took the measured gap on the dimension line and large numerals with a plain caption, both already in K19/K20; rejected dark theme, caps eyebrows, light serif display, real-imagery hero. |
| xeokit SDK | External source | adopted | Confirmed selection in 3D with detail docked in a bottom sheet, active tool as inversion plus a word, and an empty state that says how to fill the panel; rejected icon-only toolbars and flat green highlight. |
| That Open Company engine_components | External source | adapted | Took paired base/contrast status tokens defined once and a single CSS override layer for Sun mode; rejected dark UI, lime accent and 25px controls. |
| Speckle | External source | adopted | Confirmed score block (numeral plus word) and issue-pinned-to-location with a row beside it; rejected mono uppercase labels, pills, red/green tags. |
| People + AI Guidebook | External source | adapted | Took what-each-band-means-and-what-to-do stated once (legend), no added percentages or ranges, handoff as situation then next step then how; N-best alternatives noted but not drawn as the app has no such field. |

Construction and inspection products (Procore, Fieldwire, OpenSpace, Buildots, Dalux, SafetyCulture, Raken, Doxel, xeokit, That Open, Speckle) mostly showed what to avoid: 12 to 14 px text, pill tags, soft shadows and colour-only status. Their product ideas that survived are the marker and row sharing one number, the printable report and the non-modal detail sheet.

## 11. Deviations from the first plan

The first plan was the design brief and its 43 changes (K01 to K43). Where a change's text disagrees with this file, this file wins, because it was amended after the second research pass. What the stages did differently, as found in the commit history and the code:

- **No Khand.** K01, K02, K09, K13, K19, K26 and K30 set display type and numerals in Khand. The sun test (K43, section 3.2.1) preferred Plex Sans Devanagari 700, so display type, numerals and the wordmark are Plex 700 and `@fontsource/khand` was never installed. The test was a proxy under a glare filter, not a phone in sun; it has still to be repeated outdoors.
- **No trailing arrow on buttons.** K03, K10 and the Swiss Minimalist, Professional and Kinetic notes in 10.2 call for an arrow on the primary button. Section 4.1 and the Do not list forbid it, and the primary buttons have none. An arrow remains on the "Start here" rows, which open a page.
- **The lint is tests, not a script.** K11 asked for `scripts/design-lint.mjs`. The repository has no scripts folder and `npm test` already runs vitest, so the checks are `web/src/design-lint.test.ts`, `web/src/copy-lint.test.ts` and `web/src/design-tokens.test.ts` (section 8). They check more than K11 listed: `rgb()` and `hsl()` colours, dashed borders, opacity below 1, endless animations, runtime CDN links and font bytes.
- **Two tokens the brief did not list.** `--black` (the camera ground and the print sheet) and `--scale-bar` (the alternating 10 mm blocks of the 100 mm bar on the print sheet, a second permitted gradient besides `--hatch`). Both are in the front matter or section 3.3.
- **The old token and class names are gone.** K01 and K37 kept the old colour names (`--line`, `--ok`, `--bad`, `--warn`, `--info-soft`, `--accent-ink`, `--whatsapp` and the others) as aliases for one commit. K36 removed them, with `.btn.small`, `.chip`, `.pill`, `.legend`, `.prose li` and `.viewport .hint`, which nothing used. The test now fails if an alias is added back.
- **Home is not as short as planned.** Section 5 set a phone scroll target under 1,900 px. Measured on 8 Dec 2026 at 390 px wide, the start page is 3,182 px long in English and 3,068 px in Hindi (the old English page measured 3,286 px the same way). The order of content follows section 5; the length target was not met and no test holds it.
- **Review screenshots are not kept in the repository.** K34 asked for them in `docs/proof/`. `e2e/proof.e2e.ts` writes them to `PROOF_DIR` instead, and the default for that is a scratch folder of the working session, so a new checkout needs `PROOF_DIR` set. This should be a plain relative default.
- **README and video.** K35 asked for three phone screens as FIG. 1 to 3, a "Field readability" section and a demo video in the new look. The README has a short Design section and no screenshots, because none are kept; no video was recorded, and `docs/demo-script.md` was changed only where a scene's description had gone out of date.
- **Tests that asserted the old markup were updated** and kept their purpose: the 3D view class, the record disclosure, the "N of total" stat cell, the exact Place label, and the stand-in notice, which now shows in both the page and the footer.
- **Fonts and packages.** No dependency was added. The fonts are the three Fontsource packages already installed, with Plex Sans Devanagari at 500, 600 and 700 only.

## 12. Working with this file

For anyone, human or tool, changing the interface:

1. Read sections 2, 3.1 and 7 first. The honesty strings and the Do not list decide most questions.
2. Change one component at a time, and name it by its token or class (`.finding`, `Status`, `--accent`), not by how it looks.
3. Before you finish, run the audit: every rule, number and mono run encodes data; the six statuses read in greyscale; nothing under 14 px; no target under 48 px; no label shortened; every new string exists in English and Hindi.
4. Compare the screen against the generic default (cream ground, serif, terracotta, card grid, caps eyebrows). It survives only because each rule here carries data and the type is a matched Latin and Devanagari pair. Remove anything that is there only to look designed.
5. If a rule has to bend, edit this file in the same commit and say why.
