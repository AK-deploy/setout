# Setout

Setout: is it built where the drawing says?

Setout tells Amber, Kaya's procurement agent, whether the right unit stands on the right pad. The place comes from the position of the phone, so nobody types a room.

Kaya AI Grand Challenge. Track 02, Contextual Intelligence. The problem we chose: "Is this the right thing, in the right place?" Professionals division.

## How it works

1. **Load the project.** It holds the pads and the units planned on them. The records Amber holds are loaded as JSON: order lines, submittals, deliveries and schedule activities. In this repository all of it is sample data.
2. **Put the floor sheet on a table.** A printed sheet at 1:50 tells the phone where it stands. The planned units are drawn over the camera on their pads.
3. **Photograph one nameplate.** A model reads the plate. Code compares the text, character for character, with the order line, the submittal and the unit planned at the pad the phone is aimed at. The place comes from geometry and needs no model call.
4. **Read one of five answers.** "Right unit, right place". "Right model, planned elsewhere". "On no order". "Cannot read the plate". "Cannot place". Each answer states its basis: placed by geometry, text matched exactly, or seen by eye.

Example from the sample job: a chiller with the plate of CH-02 stands on pad P-1, Level 3. The answer is "Right model, planned elsewhere." Under it: "You are at pad P-1, Level 3. CH-02 is planned for pad P-2, Level 4."

A unit on a pad that is booked for another delivery also gets "Drop-off not free." and a proposal for Amber. In the sample job, pad P-1 is booked for delivery D-013 (CH-01) on 12 Dec, so CH-02 on pad P-1 gets this too. The proposal reads "Proposed for Amber: move delivery D-013 or clear pad P-1. Waiting for a person." Nothing is sent: a person approves or dismisses it in the web app. It is withdrawn when the unit is moved.

The Round 1 structure check is still here, with one repair. The first build, before the repair, was measured once: it passed three defects wrongly at confidence 0.95. All three were defects of position or size. The model no longer gives a verdict on position or size. A pass now reads "Seen built. Position and size not checked from this photo." The model's own confidence number is no longer shown. The repair does not find those three defects. It stops the check from passing them. The repaired build has not been measured.

Every step is also a tool on an MCP server, over stdio and HTTP. The new tool is `check_unit_here`.

## Run it

Needs Node 20.19 or newer.

```bash
npm ci
npm run build
npm start
```

Then open http://localhost:8080/units/plant-sample/F3. It is the sample job: a floor sheet at 1:50 and boxes with printed sample plates. The structure check on a simulated site, drawn by code, with planted defects, is at http://localhost:8080/site.

With no model key, a check returns no findings. The screen says "No AI model is connected. Nothing looked at this picture." For a real model, name the provider and set a spending cap in US dollars: `MODEL_PROVIDER=gemini GEMINI_API_KEY=your-key MODEL_SPEND_CAP_USD=your-cap npm start`, or `MODEL_PROVIDER=anthropic ANTHROPIC_API_KEY=your-key MODEL_SPEND_CAP_USD=your-cap npm start`. The result is then scored against what was planted.

## What we measured, including what it missed

Every picture was drawn by code. None was taken on a real site. The as-built row is of the first build, before the repair.

| What we ran | Result | Time and cost |
|---|---|---|
| Drawing reader, gemini-3.5-flash-lite, sample sheet | 13 of 13 fields right | 4 to 12 s, about ₹0.24 |
| As-built check of the first build, before the repair, gemini-3.5-flash, one run of one view: 75 elements, 8 planted defects | 5 caught, 3 passed wrongly at confidence 0.95, 0 false alarms | 96 s, 6 model calls, ₹3.97 |
| The 5 it caught | All 5 were elements that were not built | |
| The 3 it passed wrongly | A column 400 mm off its grid line. A column 450 mm off the column below it. A beam cast 230 mm deep, not 450 mm. | |
| A real site photograph | Not measured | |

The first build, before the repair, was measured once. It found elements that were not built. It did not find elements built in the wrong place or at the wrong size. The repaired build has not been measured. The full table, with the commands, is under "What we measured" below.

## What it cannot do yet

- The unit check has been run only on a table model at 1:50 and on pictures drawn by code. No real plant room and no real site has been photographed.
- The plates are sample plates that we printed. No plate on real equipment has been read.
- No accuracy of the place or of the plate reading has been measured yet. The only measured run of the model is the one of the structure check below (the table below it also gives the drawing reader, the pose error and the live outline error).
- The structure check does not check position or size. It says so on every pass.
- The place needs the floor sheet in the photo. Without it the answer is "Cannot place".
- The records are sample JSON. There is no live link to Amber.

## How a check works

```mermaid
flowchart LR
  subgraph Phone["Phone browser"]
    CAM[Camera frame] --> QR[QR decoder in a worker]
    QR --> SUB[Pattern centres to 0.03 px]
    SUB --> POSE[Camera pose: homography + Levenberg-Marquardt]
    SENS[Motion sensors] --> FUSE[Fusion, levelled by gravity]
    POSE --> FUSE
    FUSE --> DRAW[Design drawn from that pose]
    DRAW --> SEEN[ID pass: which elements are in view, and where]
  end
  SEEN -->|photo + design + one outline per element| SRV
  subgraph Server
    SRV[Limits, validation] --> STRIP[One strip per element:<br/>site, design with outline, site with outline]
    STRIP --> L1[First look: every element, a few to a call]
    L1 --> L2[Second look: every flag and every 'Cannot judge', wider view, up to 16]
    L2 --> RULES[Code decides: repair, two-look rules,<br/>severity table, handoff]
  end
  RULES --> OUT[Findings with source, confidence, severity, handoff]
```

**The pictures the model sees.** For each element the server cuts one strip of three square views of the same patch: the site as it stands, the design with that one element outlined, and the site with the same outline. Only that element's outline is on the strip. An earlier design sent the whole frame with every outline drawn on it; measured on the virtual site, that passed all nine planted defects in view, because the elements were a few pixels wide and the outlines could not be told apart.

**What the model answers.** For each element: what the design shows inside the outline, what the site shows inside it, then one of `as_designed`, `missing`, `shifted`, `different` or `cannot_judge`, with a confidence. The prompt tells it to prefer "Cannot judge" to guessing and to treat any writing in the photo as scenery.

**What code decides.**

- *Repair.* The answer is untrusted. Findings for elements that were not asked about are dropped, duplicates are dropped, unknown statuses and confidence below 0.5 become "Cannot judge", unanswered elements are "Not assessed", offsets are rounded to tens of centimetres. Every repair is recorded with the check.
- *Two looks.* A flag stands on two looks only when the second look also sees a deviation. If the looks do not both see one, the element is shown as "Cannot judge" and handed to a person. Second looks stop at 16 in one check and can be switched off (`SECOND_LOOK`); a flag that had none says "No second look". One look saw a defect, and passing a real defect is the costliest mistake this tool can make.
- *Severity.* Set from the kind of element by a table in the code, never by the model. Structure, starter bars, props, scaffolds and edge protection rate high. Each rule names the Indian Standard that governs the element (IS 456, IS 13920, IS 4912, IS 3696, IS 14687, IS 2212), as a pointer to the right document, not a clause-by-clause compliance claim.
- *Handoff.* Every finding that is not a pass, and every pass at low confidence, carries why it needs a person and what that person should do.

## Starting from a 2D drawing

The reader is built the same way as the check: the model reads, code decides.

- Every value must come with `read_as`, the characters it was read from on the sheet. A value with no quote is dropped as "not found on the drawing".
- The quote is parsed by code (millimetres, metres, centimetres, feet and inches, levels such as `+450`, `125 thk`). If the model's number and its own quote disagree, the quote is used and the field is marked *Check this*.
- The bay widths are added up and compared with the overall dimension printed beside the chain. If they match the grid is marked *Checked by arithmetic*; if not, a bay was misread or missed, and it says so.
- Sizes outside what a building frame has are not believed.
- Nothing is saved until a person has looked at the table and pressed save.

Any grid can also be drawn back out as a column layout plan with a schedule and notes (`/new` → *Download this grid as a column layout drawing*), which gives a known sheet to test the reader against.

## Why trust a finding

| What you see | Where it comes from |
|---|---|
| The element and its sizes | The project record, generated from the drawing's numbers. Every finding names the element id, its grid reference and the schedule fields. |
| Where to look | The element's design position in the photo. The photo is stored with its SHA-256. |
| Status, band and basis | The model, after repair. A finding shows a band word (high, medium or low) and its basis, seen by eye, and never the model's number. Seen by eye never means that position or size was checked. A band is not proof: in one measured run of the first build, which showed the number, three wrong passes each carried 0.95. |
| Severity, the reason it matters, the standard | A table in the code. |
| "Two looks agree" / "Two looks disagree" / "No second look" | Fixed rules in the code. |
| What to do next | Written by code from the status, the severity and the second look. |
| Issue text, report text, answers | Drafted by the model and checked against a schema. With no model, or when the model fails, the draft is a fixed template written by code, and the screen says so. A report that drops a safety item is replaced by the template. An answer that cites no real field of the element is not shown. |

Other things that are true of every screen and every tool:

- **A visual check, not a survey.** Offsets are in tens of centimetres, never millimetres.
- **With no model connected there are no findings.** The result says "No AI model is connected. Nothing looked at this picture." and the virtual site shows no scorecard.
- **A person decides.** Nothing is sent, saved as an issue or counted as confirmed until someone says so. Decisions are stored with the server's time. A decision can be undone.
- **The photo is untrusted input.** The model has no tools and no write access. Uploads are re-encoded on arrival, which removes location and device data from them.
- **No accounts.** Each browser holds a random session id; checks, photos and issues are visible only to it. The privacy page says what is kept, where and for how long, and has a button that erases it.

## Design

The answer is drawn the way a structural sheet draws it. Where the product says where something is, it draws the design as a line drawing on the picture, with a key plan that has the sheet's grid bubbles. Where it says whether numbers add up, it draws a dimension chain that closes or stands open. Everything else is black text on white, separated by space. A line is never a divider: it is a line of the drawing or the edge of something you press. It is written down in [docs/DESIGN.md](docs/DESIGN.md), the design as built: the colours and type, each part, the rules for each screen and a list of what not to do. Read it before changing a style sheet in `web/src/styles/` or a part in `web/src/ui/kit/`.

It is made for a site engineer outdoors, with one hand free, often reading Hindi, on a phone. What it holds to:

- **Five colours, one job each.** Paper is the ground. Ink is text, the lines of a drawing and the band where a person acts. Second ink is for words that qualify another word. Red pen means "a person must look here" and nothing else. Drawing magenta is the design line on a picture and nothing else.
- **No green.** A pass is unmarked and counted. "Cannot judge" is a dashed plate, told apart by shape and not by hue.
- **One type family.** Anek Latin with Anek Devanagari, served by the app, with tabular figures on every number.
- **The foot of a phone screen is the ink band where a person acts.** The top is for reading.
- **Every fixed string has both languages.** The model's words, the rule table's reasons, the standards' names and the server's refusals are English, and are marked as English on a Hindi screen.

What holds each rule, in a unit test:

- `web/src/design-lint.test.ts`: a colour is written only in `tokens.css`, and only the five. No colour by word, shadow, gradient, pill or bar down one side of a box. No text under 17 px on the phone, 18 px in Hindi, 16 px on wide. No capitals as a style, no letter spacing, one family. Every phone control at least 48 px high. The two Anek faces come from the app, within 1100 KB, and nothing is requested from another host. A component writes no colour, and no icon library comes in.
- `web/src/design-tokens.test.ts`: `tokens.css` carries the five colours of `docs/DESIGN.md` and no other, with its type sizes, spacing and radius; every pair that carries text or a line holds its contrast.
- `web/src/copy-lint.test.ts`: the fixed words and every string of a screen pass the copy rules, and no screen source holds a dot or an arrow between facts.
- `shared/words.test.ts`: every fixed word has both languages and the same placeholders, and no retired word is used.
- `web/src/brand.test.ts`: the page title, the manifest and the tab icon use the product's name and its paper and ink colours, and the name is written once.

The screens have not been tried by site engineers. The Hindi has not been read by a native reader.

## Call it from an agent (MCP)

Every entry point of the phone app is also a tool on an MCP server, over stdio and over HTTP at `/mcp`. Results are typed JSON (`structuredContent` with an output schema), with a one-line summary and the same JSON as text for clients that show only text.

```bash
# stdio, for a client that starts the server as a child process
claude mcp add setout -- npm --prefix /path/to/setout run --silent mcp

# HTTP, against a running server
claude mcp add --transport http setout http://localhost:8080/mcp
```

| Tool | What it does |
|---|---|
| `list_projects` | List the projects this server holds. Start here to get a project id. |
| `get_project` | Get one project as the drawings describe it: column grid, floor levels, printed sheets and where each is fixed, and element counts by kind. |
| `read_drawing` | Read a photo, scan or PDF of a 2D column layout into grid, sizes and grades. Each value comes with the characters it was read from. A person must confirm. |
| `create_project` | Create a project from a column grid. Use the values from read_drawing after a person has confirmed them. |
| `find_elements` | Find elements on the drawings with their size, concrete, steel and levels. Narrow by kind, storey or grid reference such as B2. |
| `ask_element` | Ask a question about one element. The answer uses only that element’s own drawing fields. When the fields do not hold the answer, it says so and hands off. |
| `check_site_photo` | Check one site photo against the drawings. The photo must show one of the project’s printed sheets. The first build, before the repair, was measured once: it flagged missing elements and passed wrong position and size. The repaired build has not been measured. |
| `check_unit_here` | Check one photo of an equipment nameplate, taken with the printed floor sheet in view. Says which pad the phone is aimed at and whether this unit is planned there. |
| `list_checks` | List the photo checks stored under a session, newest first, with counts, findings, cost and any decision a person made. |
| `get_check` | Get one photo check in full: every finding with its outcome, severity, Indian Standard, hand-off and the decision a person made. |
| `site_status` | Report where the site stands against the drawings, from the stored photo checks of one project. Lists what needs a person and what no person has reviewed. |
| `draft_issue` | Write an issue from one finding, in the crew’s language. Returns a draft only. Nothing is stored or sent. Refuses a pass and a finding that was not assessed. |
| `daily_report` | Write the day report for one project from that day’s checks. Code counts the numbers. Returns a draft for the site engineer to read and sign. |

The first build, before the repair, was measured once, on one view drawn by code, with gemini-3.5-flash. The view had 75 elements and 8 planted defects. The check caught 5. All five were missing elements. It passed 3 wrongly, each at confidence 0.95. One was a column 400 mm off its grid line. One was a column 450 mm off the column below it. One was a beam cast 230 mm deep, not 450 mm. It raised 0 false alarms. It took 96 s, 6 model calls and ₹3.97. No real site photograph has been checked. The repaired build has not been measured.

Every result carries `sources` (the project record, the drawing fields, the photo with its region and SHA-256, the check, the drawing file). Every finding carries a `confidence_band`, a `basis` and a `handoff` when a person must look, and its `confidence` is null: the model's number is not passed on. A reading of a drawing and an answer about an element carry a `confidence`. `check_unit_here` needs no room name: the place comes from the printed floor sheet in the photo, by geometry, with no model call, and each part of its answer states its basis. Errors are structured too: a code a program can branch on and a plain message. With no model, or when the model fails, the draft from `draft_issue` or `daily_report` is a fixed template written by code, and the result says so. A check made with no model connected has no findings: `model_looked_at_photo` is false and `notice` says so. A check's `counts` give `need_a_person`, `not_assessed` and `no_difference`, which add up to `findings`.

[docs/MCP.md](docs/MCP.md) has each tool's arguments and a real example of its output.

## What we measured

Everything in this table was run on 8 Dec 2026; the commands are in the last column. Every picture is drawn by code. None of this is accuracy on a real site. The as-built rows are of the first build, before the repair. The repaired build has not been measured.

| What | Result | How |
|---|---|---|
| Drawing reader, sample column layout sheet | 13 of 13 fields right; both chains of bays confirmed by arithmetic; 4 to 12 s | `npx tsx eval/drawing.ts` against a server on `gemini-3.5-flash-lite` |
| The same sheet made small, tilted 2.5°, blurred and saved at JPEG quality 38 | 13 of 13 fields right | `npx tsx eval/drawing.ts --phone` |
| Code pattern centres against their true positions, in the live-view test frame | within 0.03 px | measured once by hand on that frame; `shared/pose/refine.test.ts` holds the method to 0.1 px on synthetic patterns |
| Live view: outlines against the exact ones for the same view, 75 elements, 1280 × 720 frame | median 1.8 px, worst 2.1 px (16.9 px before the pattern centres were used) | `npx playwright test --project=live` |
| Live view: distance to the sheet | 1.64 m read for a true 1.64 m | same test asserts 1.5 to 1.8 m |
| Photo route: the server's outlines for a saved view against the exact ones, 74 elements, 1600 × 1200 | median 1.8 px, worst 2.1 px; distance to the sheet 1.64 m for a true 1.64 m | `npx playwright test e2e/photo.e2e.ts` |
| The four sample views through the photo route | all four placed; expected outline error reported as 15 to 18 cm at 16 to 20 m | `npx tsx eval/replay.ts examples/photos/shanti-a-P1.jpg` |
| As-built check on the **small model** `gemini-3.5-flash-lite`, one run each: view P1 (8 planted defects judged) and view P4 (10) | P1: 2 caught, 6 passed wrongly, 0 false alarms, 26 s. P4: 2 caught, 3 handed to a person, 5 passed wrongly, 4 false alarms, 31 s. Results vary from run to run. | same command, server on that model |
| As-built check on `gemini-3.5-flash`, view P1 (75 elements, 8 planted defects among them), one run | 5 caught, 3 passed wrongly, 0 false alarms; every element answered; 96 s, 6 model calls, ₹3.97 | same command, server started with `GEMINI_MODELS=gemini-3.5-flash LOOK_BATCH=16 SECOND_LOOK_BATCH=8 MODEL_CONCURRENCY=2` |
| The same model, view P4 (76 elements, 10 planted defects), two runs | Neither run finished: the model returned 503 or did not answer within 120 s on 3 of 5 first looks, then on 4 of 5. In the first run 32 elements were answered, 4 planted defects among them: 3 caught, 1 passed wrongly, 1 false alarm. Every unanswered element came back as “not assessed”; none was passed. | same |
| As-built check on `gemini-3.8-flash` | Not measured. All 10 calls returned 503, and a one-word request sent directly to the model got no answer in 60 s. | same, `GEMINI_MODELS=gemini-3.8-flash` |
| The dropped design (whole frame, every outline on one picture), `gemini-3.5-flash`, view P1 | 0 of 9 caught | recorded before the change; the reason for per-element strips |

**The small model is not good enough for this job, and we say so.** It finds an element that is plainly absent (a column, a guardrail, starter bars) and misses the subtler ones every time: a column 400 mm off its grid, a column 450 mm off the one below it, a beam cast half as deep. From the terrace it also flagged two walls and a slab that are there.

**`gemini-3.5-flash` did clearly better on the one view it finished, and has the same blind spot.** From view P1 it flagged all five planted defects that are a missing element (a column, a guardrail, a slab bay, starter bars, a chajja), both looks agreed on each, and it raised no false alarm over 75 elements. It passed the other three at 0.95 confidence: the column 400 mm off its grid, the column 450 mm off the one below it, and the beam cast 230 mm deep instead of 450 mm. Its note on each says the element is “inside the outline”. This is one run of one view, so it is not a rate.

**What that means.** As measured on the first build, the check found elements that are not there. It did not find an element that is there but in the wrong place or the wrong size by less than half a metre, on any model we ran. The camera position from one sheet is itself good to about 15 cm at 16 m, so a shift of that order is near the limit of what one photograph can show.

**Not measured.**

- `gemini-3.8-flash`, the first model in the default list. It was overloaded on the development key at the time of the run (8 Dec 2026, 13:50 to 14:10 IST).
- A complete run of view P4 on `gemini-3.5-flash`, for the same reason. The two unfinished runs show what a check does when the model fails part-way: the elements it could not get an answer for are listed as “not assessed” with a warning, and the run says how many calls failed.
- Any model more than once. The development key allows 20 requests a day on each of these models, and a check of a full view makes 6 calls at the batch sizes above and 10 to 15 at the defaults.

To measure any model, start the server on it and run `npx tsx eval/replay.ts examples/photos/shanti-a-P4.jpg --rounds N`: it prints what was caught, missed, not judged and falsely flagged, with the mean over the rounds.

## Models, cost and time

The figures in this table are Gemini's. Nothing here was measured on Claude.

| Job | Model | Calls | Time | Estimated cost |
|---|---|---|---|---|
| Check of a full view (89 elements) | `gemini-3.8-flash`, falling back to `gemini-3.5-flash` then `gemini-3.5-flash-lite` when busy or hanging | 12 first looks (8 elements each) plus one per 4 flagged elements | 38 to 54 s measured on the small model at 3 to 4 calls in flight; 96 s on `gemini-3.5-flash` for 75 elements in batches of 16 with 2 calls in flight, on a free key | about ₹4.6 (US$0.05): 115,000 input and 7,000 output tokens at US$0.30 and US$2.50 per million |
| Check with a scope (say, the structure of one floor: 20 elements) | same | 3 to 5 | about a quarter of that | about ₹1 |
| Read a drawing | same | 1 | 4 to 12 s | ₹0.24 |
| Draft an issue, write the report, answer a question | same | 1 | a few seconds | well under ₹0.10 |
| Any job, on `claude-opus-5-5` | Claude | Not measured | Not measured | Not measured |

The cost shown with each check is an estimate from the tokens the API reports. For Gemini the prices are the settings `PRICE_IN_PER_M_USD` and `PRICE_OUT_PER_M_USD`, and `USD_INR` turns dollars into rupees; set them from the provider's current price list. Thinking is set low (`GEMINI_THINKING`). Batch sizes are settings (`LOOK_BATCH`, `SECOND_LOOK_BATCH`): larger batches make fewer calls, which matters on a small quota, and each call takes longer, so raise `LOOK_ATTEMPT_MS` with them (one call of 16 elements took 10 to 78 s on `gemini-3.5-flash`).

**Choosing the model, and what it may spend.**

Copy .env.example to .env and start with `npm run start:env`, or export the values in your shell.

- The provider is chosen by `MODEL_PROVIDER`: `anthropic`, `gemini` or `none`. It has no default. The server never picks one from which key is present, and never tries the other provider when a call fails.
- The default Claude model is `claude-opus-5-5` (`ANTHROPIC_MODEL`), at effort `low` (`ANTHROPIC_EFFORT`).
- Every call is written to `DATA_DIR/ledger/model-calls.jsonl`, with its tokens and cost.
- `MODEL_SPEND_CAP_USD` must be set. The spending cap needs room for one worst-case call (about $0.2). A call that does not fit beside the calls in flight waits; it is refused only when the cap is spent, with `budget_reached`.
- Claude's prices come from the table in `server/ai/prices.ts`, with the date it was read. `PRICE_IN_PER_M_USD` and `PRICE_OUT_PER_M_USD` are Gemini's.
- `npx tsx server/ai/smoke.ts` makes one real call through the whole stack and prints what it cost. It spends money, is run by hand, and no test runs it.

## Run, test, deploy

```bash
npm run dev:server   # API on :8080 (tsx watch)
npm run dev:web      # web app on :5173, proxying /api
npm run typecheck
npm test             # unit tests: shared code, server, MCP tools, pose and check maths
npm run build && npm run test:e2e   # browser tests on the built app
```

- **Unit tests** (1999: 1998 pass and 1 is skipped, in a fresh `npx vitest run`) cover the frame generator, the answer repair, the two-look rules, the drawing reader's parsing and arithmetic, the pose solver against synthetic views with corner noise, the pattern refinement, the sensor fusion, the software rasteriser and the photo route against synthetic photographs with a known camera, every API route with a scripted model, every MCP tool through a real MCP client, the model providers with a faked client, the cost ledger and the spending cap, and the stylesheet and the copy against `docs/DESIGN.md` (token values, contrast of every colour pair, the style rules, the wording rules).
- **Browser tests** (Playwright, `e2e/`): the browser tests in e2e/ were written for the first build's screens. They have not been run against this build and fail against it; e2e/static-check.ts lists what they still expect.
- **Settings** are all in [.env.example](.env.example).
- **Docker**: `docker build -t setout . && docker run -p 8080:8080 -e MODEL_PROVIDER=... -e MODEL_SPEND_CAP_USD=... -e ANTHROPIC_API_KEY=... -v setout-data:/data setout`. Use `GEMINI_API_KEY` in place of `ANTHROPIC_API_KEY` for `MODEL_PROVIDER=gemini`.
- **Cloud Run** (Mumbai): [infra/deploy.sh](infra/deploy.sh) builds from source, keeps the key in Secret Manager and mounts a bucket as the data directory. It has not been run against a live project.
- A phone needs HTTPS for the camera. Deploy, or put a tunnel in front of a local server, and print the QR sheets from that address so the codes carry it.

## Repository

| Path | What |
|---|---|
| `shared/` | Code used by both sides: the frame generator, the demo site and its planted defects, findings and severity rules, the answer repair, the drawing reader's validation, the drawing generator, the pose solver and pattern refinement, the equipment and the buyer's records (`equipment.ts`, `records.ts`), place by position and the sample job (`place/`), and the unit check's comparison, proposals and words (`unit/`) |
| `server/` | Fastify API, the check pipeline (`check.ts`, `verify.ts`, `images.ts`), the model providers, the cost ledger and the spending cap (`ai/`), prompts, drafts, the drawing reader, storage, the MCP server (`mcp/`), the check from one photograph (`photo/`), the unit check (`unit/`) and the software renderer it draws the design with (`render/`) |
| `web/` | Vite + React + three.js app: virtual site, live view, model viewer, checks, project builder, printable sheets, the unit check and the buyer's records (`ui/unit/`), the scoreboard |
| `e2e/` | Playwright tests |
| `eval/` | Scripts that replay and score a check, show the strips the model is sent, test the drawing reader, and make the sample inputs; the case sets, the seal and the runner for the three builds, with [eval/README.md](eval/README.md) as the guide |
| `scripts/` | `seal.ts`, which seals half of the test cases, and `serve-build.sh`, which starts a tagged build beside the working folder |
| `examples/` | A sample column layout drawing and four views of the virtual site, each with its QR sheet in view; the sample plant building (`plant-building/`): its pads, units and records as `job.json`, and two table stills |
| `docs/` | [The design, as built](docs/DESIGN.md), [MCP guide](docs/MCP.md), [demo shot list](docs/demo-script.md) |
| `deck/` | The pitch deck as HTML, and scripts to take its screenshots and render it to PDF |
| `infra/` | Cloud Run deploy script |

## Limits

- Accuracy on real site photographs has not been measured. Every picture in this repository is drawn by code. See *What we measured* for what has been.
- The first build, before the repair, found elements that are missing. An element that is built but shifted or sized wrong by less than half a metre was passed by every model we ran. The repaired build has not been measured (see *What we measured*).
- The frame generator makes a regular reinforced-concrete frame: one column size, one beam size, rectangular bays. Irregular grids, shear walls, stairs and services are not modelled.
- The check sees what a careful eye would from that spot. A shift straight towards or away from the camera, an element hidden behind another, and anything smaller than about a tenth of a percent of the frame are beyond it.
- The pose comes from one printed code. With the pattern refinement the outline error in the tests is about 2 px, but those use clean pictures; glare, motion blur and a sheet that is not flat will do worse. For a single photograph the server reports its own estimate: 15 to 18 cm at 16 to 20 m for the sample views, and it refuses a photo it cannot place.
- An element that is mostly hidden behind others from where you stand (less than 30% of it showing) is not judged from there. The check says how many, so you know to look from another spot.
- Storage is plain files on one instance. The hourly limits are per instance.
- For a check, close-ups cut from the photo and from the design picture are sent to the configured model provider, which may process them outside India.
