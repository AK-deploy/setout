---
version: alpha
name: Setout
description: Interface for a site check that draws the design over a picture and says which elements need a person. Every screen is a sheet of one drawing set, from a 360 px phone in daylight to a laptop.
colors:
  paper: "#ffffff"            # the sheet
  ink: "#111111"              # every line, every word, a filled key. 18.9:1 on paper
  red-pen: "#a50e1a"          # what a person must look at; the instrument (its sight line, the reticle on the model, the reading line). 7.8:1 on paper, 6.2:1 on the board
  drawing-magenta: "#e6007e"  # the drawing laid over the building. Lines only, never text; on a picture always inside an ink casing
  board: "#e8e4da"            # what is not the sheet: the table a floor sheet lies on, the desk round a laptop sheet
  primary: "{colors.ink}"     # ink again, under the name that tools read as the key colour. Not a sixth colour.
typography:
  answer:    { fontFamily: Khand,         fontSize: 38px,  fontWeight: 700, lineHeight: 1.04 }
  answer-hi: { fontFamily: Khand,         fontSize: 38px,  fontWeight: 700, lineHeight: 1.26 }
  sub:       { fontFamily: Khand,         fontSize: 28px,  fontWeight: 600, lineHeight: 1.1 }
  title:     { fontFamily: Khand,         fontSize: 22px,  fontWeight: 600, lineHeight: 1.14 }
  title-hi:  { fontFamily: Khand,         fontSize: 22px,  fontWeight: 600, lineHeight: 1.3 }
  label:     { fontFamily: Hind,          fontSize: 17px,  fontWeight: 500, lineHeight: 1.38 }
  label-hi:  { fontFamily: Hind,          fontSize: 17px,  fontWeight: 500, lineHeight: 1.56 }
  min:       { fontFamily: Hind,          fontSize: 16px,  fontWeight: 500, lineHeight: 1.3 }
  figure:    { fontFamily: National Park, fontSize: 17px,  fontWeight: 600, lineHeight: 1 }
  plate:     { fontFamily: National Park, fontSize: 22px,  fontWeight: 700, lineHeight: 1 }
  mark:      { fontFamily: National Park, fontSize: 112px, fontWeight: 700, lineHeight: 0.8 }
lines:
  thin: 1.5px                 # chain lines, hatch, dimension lines, rules between rows
  medium: 2.5px               # the outline of an object, the edge of a key, cell rules of the title block
  heavy: 4px                  # the sheet's border, the title block's top rule, the thing pointed at
rounded:
  none: 0px                   # no radius except true rounds: a grid bubble, a ring, the vial, the reticle
spacing:
  module: 4px
  gutter: 16px                # side margin of a phone sheet
  tap: 48px                   # smallest target
  row: 56px                   # the title row and a ruled row
  key: 64px                   # the action row of the title block
  strip: 420px                # the right-hand strip of a laptop sheet
components:
  sheet:              { backgroundColor: "{colors.paper}",           textColor: "{colors.ink}",     typography: "{typography.label}", rounded: "{rounded.none}" }
  board:              { backgroundColor: "{colors.board}",           textColor: "{colors.ink}",     typography: "{typography.label}" }
  title-block:        { backgroundColor: "{colors.paper}",           textColor: "{colors.ink}",     typography: "{typography.title}", rounded: "{rounded.none}", height: 56px }
  key:                { backgroundColor: "{colors.paper}",           textColor: "{colors.ink}",     typography: "{typography.title}", rounded: "{rounded.none}", height: 56px }
  key-ink:            { backgroundColor: "{colors.ink}",             textColor: "{colors.paper}",   typography: "{typography.title}", rounded: "{rounded.none}", height: 56px }
  key-action:         { backgroundColor: "{colors.ink}",             textColor: "{colors.paper}",   typography: "{typography.title}", rounded: "{rounded.none}", height: 64px }
  cut-cell:           { backgroundColor: "{colors.paper}",           textColor: "{colors.ink}",     typography: "{typography.title}", height: 48px }
  cut-cell-chosen:    { backgroundColor: "{colors.ink}",             textColor: "{colors.paper}",   typography: "{typography.title}", height: 48px }
  staff-cell:         { backgroundColor: "{colors.paper}",           textColor: "{colors.ink}",     typography: "{typography.plate}", height: 48px }
  staff-cell-chosen:  { backgroundColor: "{colors.ink}",             textColor: "{colors.paper}",   typography: "{typography.plate}", height: 48px }
  field:              { backgroundColor: "{colors.paper}",           textColor: "{colors.ink}",     typography: "{typography.title}", rounded: "{rounded.none}", height: 48px }
  figure-field:       { backgroundColor: "{colors.paper}",           textColor: "{colors.ink}",     typography: "{typography.figure}", height: 48px }
  plate-not-built:    { backgroundColor: "{colors.red-pen}",         textColor: "{colors.paper}",   typography: "{typography.plate}", rounded: "{rounded.none}", height: 38px }
  plate-cannot-judge: { backgroundColor: "{colors.paper}",           textColor: "{colors.red-pen}", typography: "{typography.plate}", rounded: "{rounded.none}", height: 38px }
  plate-seen-built:   { backgroundColor: "{colors.paper}",           textColor: "{colors.ink}",     typography: "{typography.plate}", rounded: "{rounded.none}", height: 38px }
  tag:                { backgroundColor: "{colors.paper}",           textColor: "{colors.ink}",     typography: "{typography.figure}", height: 30px }
  stamp:              { backgroundColor: "{colors.paper}",           textColor: "{colors.red-pen}", typography: "{typography.title}" }
  design-line:        { backgroundColor: "{colors.drawing-magenta}" }
---

# Setout

## Overview

Setout is for a site engineer outdoors, in daylight, with one hand free, often reading Hindi.

Every screen is a sheet of one drawing set: the drawing, and a title block at the foot that names the sheet and carries the action. Values stand where a drawing carries them: a figure on its dimension string, a mark in its bubble, a number on its plate. On a laptop the sheet lies on a board, with a border, centring marks and zones.

Where the product says where something is, or whether numbers add up, it draws the answer as a sheet does. A key plan has grid bubbles. A dimension chain closes or stands open. Every other word is black on white.

## Colors

Five colours, one job each.

- **Paper** is the sheet.
- **Ink** is every line and every word, and a filled key.
- **Red pen** is what a person must look at, and the instrument: its sight line, the reticle on the model, the reading line. It never fills a key or carries a sentence.
- **Drawing magenta** is the drawing laid over the building. Lines only, never text; on a picture always inside an ink casing. It is never a status.
- **Board** is what is not the sheet: the table a floor sheet lies on, the desk round a laptop sheet. Only ink is set on it.

No green. Nothing is separated by grey: a thing is quieter because its line is thinner or its lettering smaller. The contrast figures are the comments in the front matter.

## Typography

Three voices, all served by the product (`web/src/fonts`, with their licence texts, SIL Open Font Licence 1.1).

- **Khand** 600 and 700: answers, names and keys.
- **Hind** 500 and 600: labels and reason lines.
- **National Park** 600 and 700: every figure, mark, level and serial, which is what a drawing letters. It has no Devanagari, so a Hindi word inside a figure is Hind 600 at the figure's size.

The scale: 16 px is the floor, 17 for labels and figures, 22 for names and keys, 28, 38 for the answer, 112 for a sheet mark or a count. Sizes are in rem, so a larger text size set in the browser reaches every label. Hindi is set in the same faces at the same sizes and weights; only the line height changes (1.56 and 1.26, against 1.38 and 1.04). No capitals as a style, no letter spacing, no italics, no grey text. Tabular figures on every number.

## Layout

The module is 4 px. The side margin is 16, the smallest target 48, a row 56, a key 64.

**Phone, 360 x 800.** The screen is the sheet, and pictures run edge to edge. The foot is the title block: a 4 px top rule and a row of cells, which are the way back, the sheet's name and its job, and its mark. Under it are the keys, the main one inked and on the right. A screen with no action has the row of cells only.

**Laptop, from 960 px, and on a short landscape screen.** The sheet lies on the board with a 4 px border, centring marks and zones. The drawing is on the left. On the right is a strip of 420 px that holds the heading, the schedule and, at its foot, the title block.

One markup serves both.

## Shapes

Three line weights: 1.5 px (chain lines, hatch, dimension lines, rules between rows), 2.5 px (the outline of an object, the edge of a key, the cell rules of the title block) and 4 px (the sheet's border, the title block's top rule, the thing pointed at).

No radius except true rounds: a grid bubble, a ring, the vial, the reticle. No shadow, no gradient that is not a hatch, no blur. A box is a field, a key, a cell or a plate; groups are separated by rules and space.

On a picture the design line is magenta inside an ink casing. A flagged element gets a ring. A ring is never coloured by status.

## Components

- **Sheet and title block.** The frame of every screen. The title block names the sheet and its job, holds its mark, and carries the keys.
- **Key.** The one control that acts: paper with a 2.5 px ink edge, or inked. Pressed, ink and paper swap in one step. Disabled, it is hatched.
- **Cut switch and staff.** Radio groups. A cut switch is one strip of cells with the chosen cell inked. The staff is the floor switch, a levelling staff whose cells carry true levels.
- **Field and figure field.** A field is paper with a writing rule. A figure field is a box on a dimension string; a heavy box while it is written, a red-pen box when the reader was unsure.
- **Plate.** The number that ties the picture, the list and the strip. Solid red is Not built, a broken red edge is Cannot judge, an ink edge is Seen built. It holds a number, never a word.
- **Tag, bubble, ruled rows and cells.** A tag is a mark lettered in a box. A bubble is a grid mark. Rows are ruled lines, never boxes. Cells are a ruled strip of equal cells.
- **Serial cells.** A serial is one cell a character, with the comparator ticks under it: a tick where the two serials agree, a red cross where they differ, a broken tick where a character was hidden.
- **Ring with its plate on a leader.** A ring marks the element on a picture. Its plate stands off it on a leader, placed so that two plates never cover each other.
- **Key plan.** A small plan of grid bubbles with the element's cell marked.
- **Evidence pair.** The site in colour and the drawing in ink lines with the element in magenta, side by side, with the ring on both.
- **Stamp.** A decision set down in red pen: Confirmed.
- **Spirit level.** The answer mark of a unit: its bubble sits where the unit stands, centred, off to one end, or crossed when the product cannot tell.
- **Scale bar.** A drawn graphic scale.
- **Pictograms.** One family of 37, drawn inline so that each takes the colour of its key. Each has a name for a screen reader.
- **Language block.** The first landing's two words, each in its own script. The press inks the word, the page behind changes language, and the block drops away. Nothing on the page moves under it.
- **The wait.** A plumb bob on a timing string that runs on real time: it inks as long as the check takes.
- **Details sheet.** The one place that holds the model, the time, the cost, the model's words and the confidence. It is one press from a finding or a unit answer.
- **Measured page.** The one place where sentences about limits and about what is kept stand.
- **Message block.** A drafted message is a field: the text a person edits has a field's edge; the text to be read has no frame.
- **Notice.** A fact stated once, never a toast.

## Do's and Don'ts

- Do keep words out of the interface. A heading is at most four words, a label one to three, and no sentence says how the product works or what it is not.
- Do show meaning by more than colour: solid, broken and ink-edged plates; a revision cloud, a double underline and a single underline for severity; a tick and a cross.
- Do write a pass as "Seen built", with an eye whose name for a screen reader says that position and size were not checked. Never "Matches the drawing".
- Do make motion finite. It ends on a readable frame and stops for reduced motion.
- Do not add a sixth colour, a card, a pill, a badge or a progress ring.

## Where it lives

- `web/src/styles/tokens.css` holds the five colours, the three line weights, the module, the three voices, the sizes and the motion times, as custom properties on `:root`, with the Hindi override.
- `web/src/styles/system.css` holds the shared classes, in families: the sheet and the title block; the key, the cut switch and the staff; the field and the figure field; the plate and the tag; rows, cells and serial characters; the stamp; and the motion classes.
- Each screen area has one sheet beside its component. Every selector in it carries a class of its own, so it cannot restyle a shared part.

## The kit

`web/src/ui/kit` holds the parts. A screen imports from `web/src/ui/kit` and writes no colour.

- `Sheet.tsx`: Sheet. `TitleBlock.tsx`: TitleBlock.
- `Key.tsx`: Key. `Cut.tsx`: Cut. `Staff.tsx`: Staff.
- `TextField.tsx`: TextField. `FigureField.tsx`: FigureField.
- `Plate.tsx`: Plate. `Tag.tsx`: Tag. `Bubble.tsx`: Bubble.
- `Rows.tsx`: Rows, Row, FoldRow. `Cells.tsx`: Cells. `Chars.tsx`: Chars, Compare.
- `Stamp.tsx`: Stamp. `Vial.tsx`: Vial. `Confidence.tsx`: Confidence. `ScaleBar.tsx`: ScaleBar.
- `Pictogram.tsx`: Pictogram, with the family in `pictograms.ts`.
- `LanguageBlock.tsx`: LanguageBlock.
- `State.tsx`: StateMessage and the states (loading, not found, offline, server, failure). `ErrorBoundary.tsx`.
- `Notice.tsx`: Notice. `Message.tsx`: Message.

## Words

- The name is `BRAND.name` in `shared/brand.ts`. It is written nowhere else.
- The fixed words are in four files: `shared/words.ts` (said with `w()`), `shared/findings.ts`, `web/src/ui/status-words.ts` and `shared/unit/words.ts`.
- Every other string is `t(english, hindi)`. The messages the product sends keep their 12 languages.
- The language is chosen once, on a first landing, and changed in Settings. A `?lang` in a link sets it silently.
- The copy lint holds every string to these rules, one line each:
  - both languages are present;
  - Latin digits only;
  - no middle dot;
  - no arrow;
  - no spaced dash;
  - no word in capitals, except JSON;
  - no colour named by word;
  - no retired word;
  - no emoji.

## What the tests enforce

- `design-tokens.test.ts`: this document names the product by its constant, and has the five colours and the one alias.
- `design-tokens.test.ts`: `tokens.css` carries the same five and no other, the three line weights, the size scale in rem, the three voices and the Hindi line heights, and each equals this document's.
- `design-tokens.test.ts`: every pair that carries text or a line holds its contrast, and every component here refers to a colour, a type role and a radius that exist.
- `design-lint.test.ts`: colour is written only as the five tokens, and a component writes no colour.
- `design-lint.test.ts`: no shadow but the focus ring, no radius but a true round, no gradient that is not a hatch, no tint by opacity.
- `design-lint.test.ts`: rules use the three line weights.
- `design-lint.test.ts`: type is in the three voices at weights 500, 600 and 700, and nothing is under 16 px.
- `design-lint.test.ts`: no capitals as a style, no letter spacing, no italics.
- `design-lint.test.ts`: motion never loops, and moves only transform, clip-path, stroke offsets, paint and visibility. A press is a step. A transition lasts at most 400 ms and an animation at most 4 s, with the wait's string as the one exception. Under reduced motion everything stands at its last frame. Nothing runs while the language block shows.
- `design-lint.test.ts`: every control is at least 48 px, a screen area's sheet stays inside its own classes, and the keyboard focus is the sheet's.
- `design-lint.test.ts`: the ten font files are the product's own, 420 KB at most, with their licence texts; nothing is requested from another host and no icon library comes in.
- `hindi-line-height.test.ts`: no rule written for Hindi sets a line height under 1.2, and the two running Hindi line heights are the tokens.
- `copy-lint.test.ts`: the fixed words and every string of a screen pass the copy rules above, and no screen source holds a dot or an arrow.
- `web/src/rules/screen-rules.test.ts`: the text rules, tried on samples: seen words, budgets, headings, labels, sentences, the inside, retired shapes, placeholders, Latin on a Hindi screen, names of pictures.
- `web/src/rules/screens-start.test.ts`, `screens-check.test.ts` and `screens-new-project.test.ts`: for each screen in both languages, the word budget, one heading of at most four words, labels of at most three words, no sentence outside its places, nothing retired, nothing about the inside, placeholders, no English left on a Hindi screen, and every picture named or hidden. The start screens also hold that no language switch stands on a screen and that the first landing is two words.
- `brand.test.ts`: the static title, the manifest and the tab icon use the name and the paper and ink colours, and the name is written once.
- `shared/words.test.ts`: every fixed word has both languages and the same placeholders, with the words that never change kept as written, no retired word, and the name equal to the constant.
