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

The reference is a structural drawing sheet. Where the product says where something is, or whether numbers add up, it draws the answer as a sheet does. The design is a line drawing on the picture. A key plan has grid bubbles. A dimension chain closes or stands open. Everything else is black text on white.

A line is never a divider. It is a line of the drawing or the edge of something you press. Separate with space.

The foot of a phone screen is a solid ink band: the top is for reading, the bottom for acting. Each screen opens with one answer.

## Colors

Five colours, one job each.

- **Paper** is the ground of every reading surface.
- **Ink** is text, drawing lines, the casing of anything drawn on a picture, and the band where a person acts.
- **Second ink** is only for qualifying words: where, units, captions.
- **Red pen** means "a person must look here" and nothing else. It never fills a button or carries a sentence.
- **Drawing magenta** is only the design line on a picture and its legend swatch, always inside a solid ink casing. It is never a status.

No green. A pass is unmarked and counted.

## Typography

One family: Anek Latin with Anek Devanagari. Tabular figures on every number. No capitals as a style, no letter spacing, no second face.

Five roles: answer, element name, body, qualifier, button. A control on paper uses the body size at weight 600. In Hindi the answer, body and qualifier are one step larger. The smallest text is 17 px on the phone in English, 18 px in Hindi, 16 px on wide.

## Layout

**Phone, 360 x 800.** Header of at most 96 px: project, place, language. Then the answer, the picture, the list. On a result the picture is at least 250 px tall, cropped around the elements that need a person, and at least two whole list rows show above the foot band, in English and in Hindi. The foot band holds one 64 px button, or a sentence above two.

**Wide, 1280 x 720, recorded at 150%.** Picture on the left, 760 px. List and open finding on the right, 520 px. No foot band: the action is an ink button under the right column.

## Shapes

Pictures, bands and tables are square. Plates have 4 px corners, controls 8 px. No pills, shadows or tints.

On a picture the design line is a 1.25 px magenta core in 3 px solid ink. A flagged element gets a ring of 3 px white inside 3 px solid ink. Where the product has a placement error, the ring grows outward by it. A ring is never coloured by status.

## Components

- **Language switch.** "English" and "हिन्दी", the other one underlined. On every screen.
- **Answer line.** On a check: "5 of 75 need a person". On a unit, one of "Right unit, right place", "Right model, planned elsewhere", "On no order", "Cannot read the plate", "Cannot place".
- **Rest line.** Under the answer on every result: "70 show no difference. That is not a sign-off." "39 not assessed" stands apart, never in the count.
- **Picture frame.** After a check, draw only the elements that need a person. Only rings and number plates lie on the picture: no button, no box. No scale bar is drawn on any screen.
- **Number plate.** Red, with the product's own finding number. On the picture and on its row. Never on a pass.
- **Cannot-judge plate.** White, dashed ink edge.
- **Caption band.** The ink band of limits under the picture, one fact per line. On the virtual site: "Simulated site, drawn by code, not a photo." then "Outlines exact. On a photo: about 17 cm at 19 m." (the figures come from the view), then "Visual check, not a survey." On an uploaded photograph: "Outlines within about 17 cm at 19 m." in place of the middle line.
- **Quiet line.** Under the band, one line: the model, the seconds and the rupees on the left, wherever a model ran; "Show the drawing" on the right as a text control, in ink at weight 600, with a 48 px target.
- **List.** Header "Worst first, by severity" on the left and "Confidence" on the right. A row has the plate, the name, the place, the outcome and a key plan 56 px wide, whose marked cell is never thinner than 10 px. Passes are a count, not rows.
- **Number strip.** Tops a finding: the numbers that need a person, the current one filled.
- **Evidence.** On a finding, Site and Drawing stand side by side, edge to edge, on the phone and on wide, with the ring on both. Their names are small ink tabs in the lower left corner of each picture. There is no switch. On the virtual site the tabs are "Simulated site" and "Drawing".
- **Attributed sentence.** "gemini-3.5-flash saw:" before the model's words. "From the rule table:" before severity and standard.
- **Basis line.** First build: "Confidence high, 0.96". After the repair, no number: "Placed by geometry", "Text matched exactly" or "Seen by eye".
- **Foot band.** White button on ink: "Start with 51, the worst". On a finding it is the one ink area: the sentence for a person, "Confirm" and "False alarm", then "Either can be undone." The issue page, where sending happens, says "Nothing is sent until you send it."
- **Finding.** A one-row header: the sheet on the left, the language on the right, no project name. Under the strip, the element with its key plan, the outcome and the confidence, with "Two looks agree" under the confidence in ink. Then the evidence side by side, the model's words in full, the rule table's line (severity, the reason, the standard on its own line) and the foot. A finding takes its state from the check it belongs to, so one check never shows two figures for placing. On the virtual site the caption under the evidence is "Ring: where the drawing puts it. Exact in a simulated view."
- **Notice line.** An ink square, then the fact: no model, simulated site, no connection. Never a toast. With no model: "No AI model is connected. Nothing looked at this picture." No findings are listed. No screen says "placeholder".
- **Record.** A closed `details`: model, time, cost, hashes, repairs. Never for something a person must act on.
- **Reader table and dimension chain.** Ruled rows. Only "check this" and "not found" are loud. The chain shows its gap in red pen.
- **Message block.** The drafted text under its caption, with no frame. A draft the person edits is a field and has a field's edge.

## Do's and Don'ts

- Do write a pass as "No difference seen" in the first build. After the repair write "Seen built. Position and size not checked from this photo." Never "Matches the drawing".
- Do keep every limit on the page. Do not put one in a tooltip or a closed panel.
- Do not add a sixth colour, a card, a badge, a progress ring, or an icon without its word.

## Where it lives

- `web/src/styles/tokens.css` holds the five colours, the type sizes and the spacing, as custom properties on `:root`, with the Hindi and wide overrides.
- `web/src/styles/system.css` holds the shared parts. The class names are those of the reference pages.
- Each screen area has one sheet beside its component. Every selector in it carries a class of its own, so it cannot restyle a shared part.

## The kit

`web/src/ui/kit` holds the parts. A screen imports from `web/src/ui/kit` and writes no colour.

- `Page.tsx`: PhonePage, WidePage.
- `Header.tsx`: Header. `LangSwitch.tsx`: LangSwitch. `FootBand.tsx`: FootBand.
- `Button.tsx`: Button, TextButton.
- `State.tsx`: StateMessage and the states (loading, not found, offline, server, failure). `ErrorBoundary.tsx`.
- `Answer.tsx`: Answer. `Plate.tsx`: Plate. `CaptionBand.tsx`: CaptionBand. `QuietLine.tsx`: QuietLine.
- `List.tsx`: ListHead, ListRow. `Strip.tsx`: Strip. `Switch.tsx`: Switch.
- `Said.tsx`: Said, SaidByModel, SaidByTable.
- `Notice.tsx`: Notice. `Field.tsx`: Field. `More.tsx`: More. `Message.tsx`: Message.

## Words

- The name is `BRAND.name` in `shared/brand.ts`. It is written nowhere else.
- The fixed words are in four files: `shared/words.ts` (said with `w()`), `shared/findings.ts`, `web/src/ui/status-words.ts` and `shared/unit/words.ts`.
- Every other string is `t(english, hindi)`.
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

- `design-lint.test.ts`: a colour is written only in `tokens.css`, and only the five.
- `design-lint.test.ts`: no colour by word, no shadow, no gradient, no pill, no bar down one side of a box.
- `design-lint.test.ts`: no text under the floors, 17 px on the phone, 18 px in Hindi, 16 px on wide.
- `design-lint.test.ts`: no capitals as a style, no letter spacing, one family.
- `design-lint.test.ts`: every phone control is at least 48 px, no opacity as a tint, no motion for long and none under reduced motion.
- `design-lint.test.ts`: a screen area's sheet stays inside its own classes, and the focus ring is 3 px ink.
- `design-lint.test.ts`: the two Anek faces are imported with the width axis (wdth.css), at most 1100 KB of font files, nothing requested from another host.
- `design-lint.test.ts`: a component writes no colour, and no icon library comes in.
- `copy-lint.test.ts`: the fixed words and every string of a screen pass the copy rules above, and no screen source holds a dot or an arrow.
- `design-tokens.test.ts`: this document names the product by its constant, and has the five colours and the one alias.
- `design-tokens.test.ts`: `tokens.css` carries the same five and no other, and its type sizes, spacing and radius equal this document's.
- `design-tokens.test.ts`: every pair that carries text or a line holds its contrast, and every component here refers to a colour, a type role and a radius that exist.
- `brand.test.ts`: the static title, the manifest and the tab icon use the name and the paper and ink colours, and the name is written once.
- `shared/words.test.ts`: every fixed word has both languages and the same placeholders, with the words that never change kept as written, no retired word, and the name equal to the constant.
