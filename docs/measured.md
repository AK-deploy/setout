# What was measured

Every picture is drawn by code. None of this is accuracy on a real site.

## 9 Dec 2026: this build, on Claude

Two real calls, made on the deployed service with `claude-opus-5-5`. Each was made once.

| What | Result | How |
|---|---|---|
| As-built check, view P1 of the simulated site (75 elements, 8 planted defects among them) | 3 caught, 4 missed, 1 sent to a person as "Cannot judge", 0 false alarms. 8 of 75 need a person: 3 "Not built" and 5 "Cannot judge"; 67 "seen built"; 14 more are mostly hidden from that spot and were not judged. 29 s, 12 model calls, ₹32 | "Check as-built" pressed once on the simulated site page of the deployed service |
| Unit check on the sample picture `examples/plant-building/table-CH-01-on-P-1.jpg` | Pad P-1 named from geometry. Plate: "Cannot read the plate", no plate found, which is right: the box in that picture carries no plate. 5 s, 1 model call, ₹1.6 | `POST /api/unit-checks` with the aim point from the README beside the picture |

The three caught are a column, its starter bars and a chajja that are not there; both looks agreed on each. The four missed are a column 400 mm off its grid, a column 450 mm off the one below it, a beam cast 230 mm deep, not 450 mm, and a slab bay left out of the pour. The missing guardrail was not flagged; it is among the five "Cannot judge". An element the check does not flag now reads "Seen built. Position and size not checked from this photo."

## 8 Dec 2026: the first build, on Gemini

Everything in this table was run on 8 Dec 2026; the commands are in the last column. The as-built rows are of the first build, before the repair.

The browser tests in `e2e/` have been rewritten for this build's screens since then, so the rows that name a Playwright command are of the first build's tests. The rewritten tests ran once on GitHub on 9 Dec 2026: 344 passed and 170 failed.

| What | Result | How |
|---|---|---|
| Drawing reader, sample column layout sheet | 13 of 13 fields right; both chains of bays confirmed by arithmetic; 4 to 12 s | `npx tsx eval/drawing.ts` against a server on `gemini-3.5-flash-lite` |
| The same sheet made small, tilted 2.5°, blurred and saved at JPEG quality 38 | 13 of 13 fields right | `npx tsx eval/drawing.ts --phone` |
| Code pattern centres against their true positions, in the live-view test frame | within 0.03 px | measured once by hand on that frame; `shared/pose/refine.test.ts` holds the method to 0.1 px on synthetic patterns |
| Live view: outlines against the exact ones for the same view, 75 elements, 1280 × 720 frame | median 1.8 px, worst 2.1 px (16.9 px before the pattern centres were used) | `npx playwright test --project=live` |
| Live view: distance to the sheet | 1.64 m read for a true 1.64 m | same test asserts 1.5 to 1.8 m |
| Photo route: the server's outlines for a saved view against the exact ones, 74 elements, 1600 × 1200 | median 1.8 px, worst 2.1 px; distance to the sheet 1.64 m for a true 1.64 m | `npx playwright test e2e/photo.e2e.ts` |
| The four sample views through the photo route | all four placed; expected outline error reported as 15 to 18 cm at 16 to 20 m | `npx tsx eval/replay.ts examples/photos/shanti-a-P1.jpg --url http://localhost:8080` |
| As-built check on the small model `gemini-3.5-flash-lite`, one run each: view P1 (8 planted defects judged) and view P4 (10) | P1: 2 caught, 6 passed wrongly, 0 false alarms, 26 s. P4: 2 caught, 3 handed to a person, 5 passed wrongly, 4 false alarms, 31 s. Results vary from run to run. | same command, server on that model |
| As-built check on `gemini-3.5-flash`, view P1 (75 elements, 8 planted defects among them), one run | 5 caught, 3 passed wrongly, 0 false alarms; every element answered; 96 s, 6 model calls, ₹3.97 | same command, server started with `GEMINI_MODELS=gemini-3.5-flash LOOK_BATCH=16 SECOND_LOOK_BATCH=8 MODEL_CONCURRENCY=2` |
| The same model, view P4 (76 elements, 10 planted defects), two runs | Neither run finished: the model returned 503 or did not answer within 120 s on 3 of 5 first looks, then on 4 of 5. In the first run 32 elements were answered, 4 planted defects among them: 3 caught, 1 passed wrongly, 1 false alarm. Every unanswered element came back as "not assessed"; none was passed. | same |
| As-built check on `gemini-3.8-flash` | Not measured. All 10 calls returned 503, and a one-word request sent directly to the model got no answer in 60 s. | same, `GEMINI_MODELS=gemini-3.8-flash` |
| The dropped design (whole frame, every outline on one picture), `gemini-3.5-flash`, view P1 | 0 of 9 caught | recorded before the change; the reason for per-element strips |
| A real site photograph | Not measured | |

`gemini-3.5-flash-lite` is not good enough for this job. It finds an element that is absent (a column, a guardrail, starter bars) and misses the others every time: a column 400 mm off its grid, a column 450 mm off the one below it, a beam cast half as deep. From the terrace it also flagged two walls and a slab that are there.

`gemini-3.5-flash` did better on the one view it finished, and has the same blind spot. From view P1 it flagged all five planted defects that are a missing element (a column, a guardrail, a slab bay, starter bars, a chajja), both looks agreed on each, and it raised no false alarm over 75 elements. It passed the other three at 0.95 confidence: the column 400 mm off its grid, the column 450 mm off the one below it, and the beam cast 230 mm deep instead of 450 mm. Its note on each says the element is "inside the outline". This is one run of one view, so it is not a rate.

As measured on the first build, the check found elements that are not there. It did not find an element that is there but in the wrong place or the wrong size by less than half a metre, on any model we ran. The camera position from one sheet is itself good to about 15 cm at 16 m, so a shift of that order is near the limit of what one photograph can show.

## Not measured

- This build more than once, or from any view but P1. The repair stops the check from passing position and size; it does not find the three defects above.
- The unit check: no accuracy of the place or of the plate reading.
- `gemini-3.8-flash`, the first model in the default list. It was overloaded on the development key at the time of the run (8 Dec 2026, 13:50 to 14:10 IST).
- A complete run of view P4 on `gemini-3.5-flash`, for the same reason. The two unfinished runs show what a check does when the model fails part-way: the elements it could not get an answer for are listed as "not assessed" with a warning, and the run says how many calls failed.
- Any model more than once. The development key allows 20 requests a day on each of these models, and a check of a full view makes 6 calls at the batch sizes above and 10 to 15 at the defaults.
- Claude beyond the two calls at the top of this page.

To measure any model, start the server on it and run `npx tsx eval/replay.ts examples/photos/shanti-a-P4.jpg --url http://localhost:8080 --rounds N`: it prints what was caught, missed, not judged and falsely flagged, with the mean over the rounds. [eval/README.md](../eval/README.md) is the guide to the case sets, the seal and the runner that asks three builds the same questions.

## Models, cost and time

The figures in this table are Gemini's, except the last row.

| Job | Model | Calls | Time | Estimated cost |
|---|---|---|---|---|
| Check of a full view (89 elements) | `gemini-3.8-flash`, falling back to `gemini-3.5-flash` then `gemini-3.5-flash-lite` when busy or hanging | 12 first looks (8 elements each) plus one per 4 flagged elements | 38 to 54 s measured on the small model at 3 to 4 calls in flight; 96 s on `gemini-3.5-flash` for 75 elements in batches of 16 with 2 calls in flight, on a free key | about ₹4.6 (US$0.05): 115,000 input and 7,000 output tokens at US$0.30 and US$2.50 per million |
| Check with a scope (say, the structure of one floor: 20 elements) | same | 3 to 5 | about a quarter of that | about ₹1 |
| Read a drawing | same | 1 | 4 to 12 s | ₹0.24 |
| Draft an issue, write the report, answer a question | same | 1 | a few seconds | well under ₹0.10 |
| Check of a full view (75 elements), on `claude-opus-5-5` | Claude | 12 | 29 s, one run | ₹32, one run |

The cost shown with each check is an estimate from the tokens the API reports. For Gemini the prices are the settings `PRICE_IN_PER_M_USD` and `PRICE_OUT_PER_M_USD`, and `USD_INR` turns dollars into rupees; set them from the provider's current price list. Thinking is set low (`GEMINI_THINKING`). Batch sizes are settings (`LOOK_BATCH`, `SECOND_LOOK_BATCH`): larger batches make fewer calls, which matters on a small quota, and each call takes longer, so raise `LOOK_ATTEMPT_MS` with them (one call of 16 elements took 10 to 78 s on `gemini-3.5-flash`).

[running.md](running.md) says how to choose the model and cap what it may spend.
