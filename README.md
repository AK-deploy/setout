# Setout

Setout checks construction work against its drawing, on site, from a phone. One printed sheet tells the phone where it stands, and the drawing appears over the camera. The phone then says whether what is built is what the drawing shows, and whether the unit standing on a pad is the one the buyer's records plan for that pad. When it cannot tell, it says so.

It is an entry in the Kaya AI Grand Challenge, Track 02 (Contextual Intelligence), Professionals division, on the problem "Is this the right thing, in the right place?"

<p>
  <img src="docs/img/check-result.webp" width="230" alt="The result of a check on the simulated site: 8 of 75 need a person. 67 seen built. Position and size not checked. That is not a sign-off. Numbered rings on the picture mark the eight elements.">
  <img src="docs/img/unit-on-pad.webp" width="230" alt="A unit check on the sample plant job. Under the picture of the table: Place: pad P-1, Level 3. Planned here: unit CH-01, chiller; order PO 1045 line 2; delivery D-013, booked 12 Dec; submittal approved, revision B.">
  <img src="docs/img/cannot-place.webp" width="230" alt="The same unit check answering Cannot place: the aim point is within the margin of pads P-1 and P-3. Margin from this photo: 0.6 m. The advice reads: Step to the side of the unit and aim at its middle.">
</p>

Left: a check of the simulated site by claude-opus-5-5, which sends eight of the 75 elements in view to a person. Middle: a unit check on the sample plant job, where the pad is named from the phone's position, with what the records plan for it. Right: the same check with the aim between two pads. The site and the table are drawn by code.

Running at https://setout-tk6vnrxuuq-el.a.run.app.

## Run it

Needs Node 20.19 or later.

```bash
npm ci
npm run build
npm start
```

Open http://localhost:8080. The start page leads to a simulated site with planted defects (`/site`) and to a sample plant job (`/units/plant-sample/F3`). The unit check there needs a camera and the floor sheet on paper; print it from `/sheets/plant-sample`. A phone needs HTTPS for its camera.

It runs without a key: every page opens and a unit's pad is still named from the phone's position. Reading a drawing, judging what is built, reading a plate and drafting an issue need a model. Name the provider and cap its spending in US dollars:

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

One finished run of one view for each build, on the simulated site. Every picture measured so far was drawn by code. No real site has been scored.

| | First build, gemini-3.5-flash, 8 Dec | This build, claude-opus-5-5, 9 Dec |
|---|---|---|
| In view | 75 elements, 8 planted defects | 75 elements, 8 planted defects |
| Caught | 5, all of them missing elements | 3, all of them missing elements |
| Missed | 3, each passed at confidence 0.95 | 4, shown as seen built with position and size not checked |
| Sent to a person as "Cannot judge" | 0 | 1 |
| False alarms | 0 | 0 |
| Time and cost | 96 s, 6 model calls, ₹3.97 | 29 s, 12 model calls, ₹32 |

Neither build finds a column 400 mm off its grid, a column 450 mm off the one below, or a beam cast 230 mm deep, not 450 mm. The first build passed them; this one says "Seen built. Position and size not checked from this photo." This build's run also missed a slab bay left out of the pour. [docs/measured.md](docs/measured.md) has every run with its command, and cost and time by job.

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
