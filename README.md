# Setout

Setout checks construction work against its drawing, on site, from a phone. One printed sheet tells the phone where it stands, and the drawing appears over the camera. The phone then says whether what is built is what the drawing shows, and whether the unit standing on a pad is the one the buyer's records plan for that pad. When it cannot tell, it says so.

It is an entry in the Kaya AI Grand Challenge, Track 02 (Contextual Intelligence), Professionals division, on the problem "Is this the right thing, in the right place?"

<p>
  <img src="docs/img/drawing-over-site.webp" width="230" alt="Phone screen of a check on the simulated site. The drawing lies over the building as magenta outlines. The heading reads: No AI model is connected. Nothing looked at this picture.">
  <img src="docs/img/unit-on-pad.webp" width="230" alt="Phone screen of a unit check on the sample plant job. The place reads pad P-1, Level 3, with the unit, order, delivery and submittal planned there. The heading reads: Not assessed. No AI model is connected.">
  <img src="docs/img/cannot-place.webp" width="230" alt="Phone screen of the same unit check answering Cannot place. The aim point is within the margin of pads P-1 and P-3.">
</p>

No model was connected when these were taken, so no plate was read and no element was judged. Left: a check on the simulated site, with the drawing laid over the building. Middle: a unit check on the sample plant job, where the pad is named from the phone's position. Right: the same check with the aim between two pads. The table in the middle and right pictures is drawn by code, like the site.

Running at https://setout-tk6vnrxuuq-el.a.run.app with no model connected.

## Run it

Needs Node 20.19 or later.

```bash
npm ci
npm run build
npm start
```

Open http://localhost:8080. The start page leads to a simulated site with planted defects (`/site`) and to a sample plant job (`/units/plant-sample/F3`). The unit check there needs a camera and the floor sheet on paper; print it from `/sheets/plant-sample`. A phone needs HTTPS for its camera.

No key is needed. Without one no model runs. Every page works and a unit's pad is still named from the phone's position. A check says "No AI model is connected. Nothing looked at this picture."

To connect a model, name the provider and cap its spending in US dollars:

```bash
MODEL_PROVIDER=gemini GEMINI_API_KEY=your-key MODEL_SPEND_CAP_USD=2 npm start
```

`MODEL_PROVIDER=anthropic` with `ANTHROPIC_API_KEY` selects Claude.

## What it does

- A model reads a 2D column layout drawing into a grid, sizes and grades. Each value shows the characters it was read from, and nothing is saved until a person confirms it.
- Print one QR sheet for each spot. Scan it and the design is drawn over the camera.
- Press "Check as-built". A model judges each element in view from its own close-up. Code sets the severity and names the Indian Standard.
- Mark each finding "Confirm" or "False alarm". A model drafts the issue in one of 12 languages for you to send on WhatsApp.
- Photograph a nameplate with the floor sheet in view. The pad comes from geometry, and code compares the plate a model read with the order lines, character for character. The answer is one of five: "Right unit, right place", "Right model, planned elsewhere", "On no order", "Cannot read the plate", "Cannot place".
- Call the drawing reader, both checks and the drafts from an agent through 13 MCP tools, over stdio and over HTTP at `/mcp`.

## Measured

These figures are one finished run of one view by the first build (Round 1), on gemini-3.5-flash. Every picture measured so far was drawn by code. No real site has been scored.

| Measure | Result |
|---|---|
| In view | 75 elements, 8 planted defects |
| Caught | 5, all of them missing elements |
| Passed wrongly, each at confidence 0.95 | 3: a column 400 mm off its grid, a column 450 mm off the one below, a beam cast 230 mm deep, not 450 mm |
| False alarms | 0 |
| Time and cost | 96 s, 6 model calls, ₹3.97 |

Two runs on the smaller gemini-3.5-flash-lite did worse. [docs/measured.md](docs/measured.md) has every run with its command, and cost and time by job.

This build has not been measured. It no longer passes what it cannot check: a pass reads "Seen built. Position and size not checked from this photo." It does not find those three defects. The Claude provider has not been called with a real key.

## What it cannot do

- It takes no dimensions. The start page says "Visual check, not a survey." Offsets are in tens of centimetres.
- The place needs the printed sheet in the photo. Without it the answer is "Cannot place".
- The unit check runs on a table: a floor sheet at 1:50 and boxes with printed sample plates. The records are sample data, with no live link to Amber, Kaya's procurement agent. No real plant room has been photographed.
- The frame generator makes a regular concrete frame: one column size, one beam size, rectangular bays.
- No site engineer has tried the screens and no native reader has read the Hindi.
- On this build 344 browser tests pass and 170 fail.

## More

- [docs/how-it-works.md](docs/how-it-works.md): both checks step by step, where each part of a finding comes from, and the limits in full
- [docs/running.md](docs/running.md): settings, tests, Docker, Cloud Run and the repository map
- [docs/MCP.md](docs/MCP.md): each tool's arguments with a real example of its output
- [docs/DESIGN.md](docs/DESIGN.md): the interface as built
