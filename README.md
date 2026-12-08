# Pramaan

**Stand on site, point a phone at a QR sheet on a column, and see whether what is built is what the drawing says.** The structural design appears over the real building at true scale. One tap compares the photo with the design, element by element, and every difference comes back with where to look, how sure the check is, and what a person should do next.

*Pramaan* (प्रमाण) is Hindi for proof.

Kaya AI Grand Challenge · Track 02, Contextual Intelligence · the question we chose: **is this the right thing, in the right place?**, asked of the structure of a building.

## The problem

A ground-floor column is cast 400 mm off its grid line. Nobody notices until the beam shuttering above will not fit. A slab edge has had its guardrail taken down for a material hoist and it never went back. A bay was left out of a pour. None of these is a big decision. They are small checks, made from memory against a drawing that is back in the site office, and each one that slips costs rework, delay or an injury.

Tools that put the design in front of the site engineer exist, but they start from a BIM model. In India that means metros, airports and large public works. The ordinary site (a house, an apartment block, a small commercial building) is built from 2D drawings, and has no model to put in front of anyone.

Pramaan starts from the drawing.

## What it does

1. **Read the drawing.** Upload a photo, scan or PDF of the column layout plan. A vision model reads the grid, the member sizes and the grades, each with the characters it read them from. Code checks every value against its own quote and adds the bays up against the overall dimension printed on the sheet. You confirm, and the 3D frame is built from those numbers. No BIM model, no file format.
2. **Fix a QR sheet to a column.** Print the A4 sheet at 100% and tape it flat to the column face it names. Cast columns are the first thing every site has, so that one sheet tells a phone exactly where it stands.
3. **Scan, look, check.** In the phone's browser the design sits over the camera picture, locked to the code and held steady by the motion sensors. Tap *Check as-built*. Every element of the drawing that is in view is judged on its own close-up, and anything flagged is looked at a second time.
4. **Decide and send.** Each finding says what a person should do. You confirm or dismiss it. The issue and the day's site report are drafted in the crew's language (twelve Indian languages) and go out on WhatsApp.

Everything the phone app does, another agent can do through the MCP server: read a drawing, open a project, check a site photo, ask what the site looks like against the drawings.

## Try it in five minutes

Needs Node 20.19 or newer.

```bash
npm ci
npm run build
npm start            # http://localhost:8080
```

With no key set, the server runs on an **offline stand-in**: every screen works, but checks return placeholder answers and the interface says so on every result. To use a real model:

```bash
GEMINI_API_KEY=your-key npm start
```

Then:

- **Virtual site** (`/site`): no printer, no site. A simulated block as it was put up, with eleven defects planted on purpose. Stand on a spot, look around, tap *Check as-built*. With a model connected the result is scored against what was planted: caught, missed, not judged, false alarms.
- **Your project** (`/new`): tap *Get a sample drawing to try*, then *Upload a drawing* with the file you just saved. The grid fills in, each value with the text it was read from.
- **Model** (`/model/shanti-a`): turn the design, tap an element, ask a question. The answer comes only from that element's schedule data, and names the fields it used.
- **QR sheets** (`/sheets/shanti-a`): the A4 sheets. The desk sheet stands the block on your table at 1:100.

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
    L1 --> L2[Second look: every flag and every 'can't judge', wider view]
    L2 --> RULES[Code decides: repair, two-look rules,<br/>severity table, handoff]
  end
  RULES --> OUT[Findings with source, confidence, severity, handoff]
```

**The pictures the model sees.** For each element the server cuts one strip of three square views of the same patch: the site as it stands, the design with that one element outlined, and the site with the same outline. Only that element's outline is on the strip. An earlier design sent the whole frame with every outline drawn on it; measured on the virtual site, that passed all nine planted defects in view, because the elements were a few pixels wide and the outlines could not be told apart.

**What the model answers.** For each element: what the design shows inside the outline, what the site shows inside it, then one of `as_designed`, `missing`, `shifted`, `different` or `cannot_judge`, with a confidence. The prompt tells it to prefer "can't judge" to guessing and to treat any writing in the photo as scenery.

**What code decides.**

- *Repair.* The answer is untrusted. Findings for elements that were not asked about are dropped, duplicates are dropped, unknown statuses and confidence below 0.5 become "can't judge", unanswered elements are "not assessed", offsets are rounded to tens of centimetres. Every repair is recorded with the check.
- *Two looks.* A flag stands only when the second look also sees a deviation. A flag is never cleared quietly: if the looks disagree the element is shown as "can't judge" and handed to a person. One look saw a defect, and passing a real defect is the costliest mistake this tool can make.
- *Severity.* Set from the kind of element by a table in the code, never by the model. Structure, starter bars, props, scaffolds and edge protection rate high. Each rule names the Indian Standard that governs the element (IS 456, IS 13920, IS 4912, IS 3696, IS 14687, IS 2212), as a pointer to the right document, not a clause-by-clause compliance claim.
- *Handoff.* Every finding that is not a clean pass carries why it needs a person and what that person should do.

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
| Status and confidence | The model, after repair. Confidence is shown as a band and a number: High from 0.85, Medium from 0.6, anything lower says "take a closer look". |
| Severity, the reason it matters, the standard | A table in the code. |
| "Two looks agree" / "The two looks disagree" | Fixed rules in the code. |
| What to do next | Written by code from the status, the severity and the second look. |
| Issue text, report text, answers | Drafted by the model, checked against a schema, with a template made by code as the fallback. A report that drops a safety item falls back to the template. An answer that cites no real field of the element is not shown. |

Other things that are true of every screen and every tool:

- **A visual check, not a survey.** Offsets are in tens of centimetres, never millimetres.
- **The stand-in is disclosed.** With no model connected, results say that nothing looked at the photo, and the virtual site withholds its scorecard.
- **A person decides.** Nothing is sent, saved as an issue or counted as confirmed until someone says so. Decisions are stored with the server's time.
- **The photo is untrusted input.** The model has no tools and no write access. Uploads are re-encoded on arrival, which removes location and device data from them.
- **No accounts.** Each browser holds a random session id; checks, photos and issues are visible only to it. The privacy page says what is kept, where and for how long, and has a button that erases it.

## Design

The interface is a field ledger on a drawing sheet: paper ground, ink-blue lines, rows and numbered marks instead of cards, and one burnt-orange colour for the one thing to do now. It is written down in [docs/DESIGN.md](docs/DESIGN.md): the colours and type, each component, the rules for each screen, a list of what not to do, and where each decision came from (77 sources studied, with what was taken and what was not, and where the build departs from the first plan). Read it before changing `web/src/styles.css` or a component in `web/src/ui/`.

It is made for a site engineer outdoors, with one hand free, often reading Hindi, on a phone. What it holds to, and the test that checks each:

- **The honesty labels stay where they are.** The offline stand-in notice, "Simulated site · not a photo", the confidence bands, "For a person", "Two looks agree" and "The two looks disagree", severity, and "Visual check, not a survey" are fixed wording in the page itself. They are never a toast, a tooltip or hidden on a phone. `e2e/honesty.e2e.ts` finds each at 360 px in English and Hindi.
- **Status is a word, a shape and a colour.** The six statuses are told apart with the colour removed (`e2e/greyscale.e2e.ts`).
- **Contrast is computed.** Every allowed text, edge and fill colour pair is listed in the front matter of `docs/DESIGN.md` with a minimum ratio: 7:1 for text, 3:1 for control edges. `web/src/design-tokens.test.ts` computes each and fails if `styles.css` drifts from the document.
- **Size.** Controls are 48 px high and the primary button 56 px; no text is under 14 px; the layout holds at 360 px and reflows at 320 px with wide text spacing, in English and Hindi (`e2e/layout.e2e.ts`, `e2e/reflow.e2e.ts`, `e2e/focus.e2e.ts`). Axe runs on every screen in both languages and in Sun mode.
- **Sun mode.** A switch in the top bar turns on a high-contrast version of the same screens and is remembered on that device. A device that asks for more contrast is offered the switch; nothing reads ambient light.
- **Plain style rules.** No shadows, pills, uppercase labels, gradients (other than the hatch for "unsure" and the print scale bar) or colour words in any string, and no font loaded from a CDN (`web/src/design-lint.test.ts`, `web/src/copy-lint.test.ts`). Every string has an English and a Hindi text. The fonts are IBM Plex, served by the app.
- **Preview.** `npm run dev:web` serves `/design`, one page with every token, component and state in English, Hindi, light and Sun mode. It is not in the production build.

What has not been done: the body size (17 px) and the choice of Plex over Khand for headings were decided by a comparison under a glare filter on a laptop, not on a phone in sun. The screens have been compared with screenshots of the old interface and with the tests above, not tried by site engineers. The start page is longer on a phone than the document's target (see section 11 of `docs/DESIGN.md`).

## Call it from an agent (MCP)

Every entry point of the phone app is also a tool on an MCP server, over stdio and over HTTP at `/mcp`. Results are typed JSON (`structuredContent` with an output schema), with a one-line summary and the same JSON as text for clients that show only text.

```bash
# stdio, for a client that starts the server as a child process
claude mcp add pramaan -- npm --prefix /path/to/pramaan run --silent mcp

# HTTP, against a running server
claude mcp add --transport http pramaan http://localhost:8080/mcp
```

| Tool | What it does |
|---|---|
| `read_drawing` | Reads a 2D column layout (PDF or picture) into grid, sizes and grades, each with the text it was read from and how far code could confirm it. |
| `create_project` | Makes a project from those numbers: the frame, its elements, the QR sheets. |
| `list_projects`, `get_project`, `find_elements` | What the drawings say: grid, levels, sheets, and every element with its schedule data. |
| `ask_element` | Answers a question from one element's own fields, and names the fields. |
| `check_site_photo` | Checks one photograph that has a project's QR sheet in view. The code in the picture says where the camera stood; the server draws the design from there and judges every element in view. Refuses, with a reason, when there is no code or the camera cannot be placed well enough. |
| `list_checks`, `get_check` | What a check found, finding by finding, each with its sources. |
| `site_status` | Where the site stands against the drawings: what matches, what deviates, what is unjudged, what a person has not reviewed. |
| `draft_issue`, `daily_report` | Drafts in twelve languages, with a template fallback. |

Every result carries `sources` (the project record, the drawing fields, the photo with its region and SHA-256, the check, the drawing file), and every answer or judgement carries `confidence`, `confidence_band` and a `handoff` when a person must look. Errors are structured too: a code a program can branch on and a plain message. A check made with no model connected is reported as not assessed, so placeholder answers never reach another agent as findings.

[docs/MCP.md](docs/MCP.md) has each tool's arguments and a real example of its output.

## What we measured

Everything in this table was run on 8 Dec 2026; the commands are in the last column. Every picture is drawn by code. None of this is accuracy on a real site.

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

**What that means.** As measured, the check finds elements that are not there. It does not find an element that is there but in the wrong place or the wrong size by less than half a metre, on any model we ran. The camera position from one sheet is itself good to about 15 cm at 16 m, so a shift of that order is near the limit of what one photograph can show.

**Not measured.**

- `gemini-3.8-flash`, the first model in the default list. It was overloaded on the development key at the time of the run (8 Dec 2026, 13:50 to 14:10 IST).
- A complete run of view P4 on `gemini-3.5-flash`, for the same reason. The two unfinished runs show what a check does when the model fails part-way: the elements it could not get an answer for are listed as “not assessed” with a warning, and the run says how many calls failed.
- Any model more than once. The development key allows 20 requests a day on each of these models, and a check of a full view makes 6 calls at the batch sizes above and 10 to 15 at the defaults.

To measure any model, start the server on it and run `npx tsx eval/replay.ts examples/photos/shanti-a-P4.jpg --rounds N`: it prints what was caught, missed, not judged and falsely flagged, with the mean over the rounds.

## Models, cost and time

| Job | Model | Calls | Time | Estimated cost |
|---|---|---|---|---|
| Check of a full view (89 elements) | `gemini-3.8-flash`, falling back to `gemini-3.5-flash` then `gemini-3.5-flash-lite` when busy or hanging | 12 first looks (8 elements each) plus one per 4 flagged elements | 38 to 54 s measured on the small model at 3 to 4 calls in flight; 96 s on `gemini-3.5-flash` for 75 elements in batches of 16 with 2 calls in flight, on a free key | about ₹4.6 (US$0.05): 115,000 input and 7,000 output tokens at US$0.30 and US$2.50 per million |
| Check with a scope (say, the structure of one floor: 20 elements) | same | 3 to 5 | about a quarter of that | about ₹1 |
| Read a drawing | same | 1 | 4 to 12 s | ₹0.24 |
| Draft an issue, write the report, answer a question | same | 1 | a few seconds | well under ₹0.10 |

The cost shown with each check is an estimate from the tokens the API reports and the prices in `.env` (`PRICE_IN_PER_M_USD`, `PRICE_OUT_PER_M_USD`, `USD_INR`); set them from the provider's current price list. Thinking is set low (`GEMINI_THINKING`). Batch sizes are settings (`LOOK_BATCH`, `SECOND_LOOK_BATCH`): larger batches make fewer calls, which matters on a small quota, and each call takes longer, so raise `LOOK_ATTEMPT_MS` with them (one call of 16 elements took 10 to 78 s on `gemini-3.5-flash`).

## Run, test, deploy

```bash
npm run dev:server   # API on :8080 (tsx watch)
npm run dev:web      # web app on :5173, proxying /api
npm run typecheck
npm test             # unit tests: shared code, server, MCP tools, pose and check maths
npm run build && npm run test:e2e   # browser tests on the built app, with the offline stand-in
```

- **Unit tests** (386) cover the frame generator, the answer repair, the two-look rules, the drawing reader's parsing and arithmetic, the pose solver against synthetic views with corner noise, the pattern refinement, the sensor fusion, the software rasteriser and the photo route against synthetic photographs with a known camera, every API route with a scripted model, every MCP tool through a real MCP client, and the stylesheet and the copy against `docs/DESIGN.md` (token values, contrast of every colour pair, the style rules, the wording rules, Sun mode).
- **Browser tests** (103, Playwright) drive the built app on the real server: the check flow from the virtual site through review, issue and report; session isolation; a project made from a grid and its A4 sheets; the content security policy on every page; layout and tap targets on a laptop and a phone; axe accessibility rules in English and Hindi, and in Sun mode; the honesty labels at 360 px; the six statuses with the colour removed; focus never hidden behind the fixed bar; reflow at 320 px with wide text spacing; the live view with a camera that plays the virtual site, QR sheet and all; and the photo route, whose outlines are held to the exact ones.
- **Settings** are all in [.env.example](.env.example).
- **Docker**: `docker build -t pramaan . && docker run -p 8080:8080 -e GEMINI_API_KEY=... -v pramaan-data:/data pramaan`.
- **Cloud Run** (Mumbai): [infra/deploy.sh](infra/deploy.sh) builds from source, keeps the key in Secret Manager and mounts a bucket as the data directory. It has not been run against a live project.
- A phone needs HTTPS for the camera. Deploy, or put a tunnel in front of a local server, and print the QR sheets from that address so the codes carry it.

## Repository

| Path | What |
|---|---|
| `shared/` | Code used by both sides: the frame generator, the demo site and its planted defects, findings and severity rules, the answer repair, the drawing reader's validation, the drawing generator, the pose solver and pattern refinement |
| `server/` | Fastify API, the check pipeline (`check.ts`, `verify.ts`, `images.ts`), the Gemini client and the offline stand-in (`ai/`), prompts, drafts, the drawing reader, storage, the MCP server (`mcp/`), the check from one photograph (`photo/`) and the software renderer it draws the design with (`render/`) |
| `web/` | Vite + React + three.js app: virtual site, live view, model viewer, checks, project builder, printable sheets |
| `e2e/` | Playwright tests |
| `eval/` | Scripts that replay and score a check, show the strips the model is sent, test the drawing reader, and make the sample inputs |
| `examples/` | A sample column layout drawing and four views of the virtual site, each with its QR sheet in view |
| `docs/` | [Design contract](docs/DESIGN.md), [MCP guide](docs/MCP.md), [demo shot list](docs/demo-script.md) |
| `deck/` | The pitch deck as HTML, and scripts to take its screenshots and render it to PDF |
| `infra/` | Cloud Run deploy script |

## Limits

- Accuracy on real site photographs has not been measured. Every picture in this repository is drawn by code. See *What we measured* for what has been.
- As measured, the check finds elements that are missing. An element that is built but shifted or sized wrong by less than half a metre was passed by every model we ran (see *What we measured*).
- The frame generator makes a regular reinforced-concrete frame: one column size, one beam size, rectangular bays. Irregular grids, shear walls, stairs and services are not modelled.
- The check sees what a careful eye would from that spot. A shift straight towards or away from the camera, an element hidden behind another, and anything smaller than about a tenth of a percent of the frame are beyond it.
- The pose comes from one printed code. With the pattern refinement the outline error in the tests is about 2 px, but those use clean pictures; glare, motion blur and a sheet that is not flat will do worse. For a single photograph the server reports its own estimate: 15 to 18 cm at 16 to 20 m for the sample views, and it refuses a photo it cannot place.
- An element that is mostly hidden behind others from where you stand (less than 30% of it showing) is not judged from there. The check says how many, so you know to look from another spot.
- Storage is plain files on one instance. The hourly limits are per instance.
- Photos are sent to Google's Gemini API for a check, which may process them outside India.
