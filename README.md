# Setout

Setout checks construction work against its drawing, on site, from a phone. One printed sheet tells the phone where it stands, and the drawing appears over the camera. The phone then says whether what is built is what the drawing shows, and whether the unit standing on a pad is the one the buyer's records plan for that pad. When it cannot tell, it says so.

It is an entry in the Kaya AI Grand Challenge, Track 02 (Contextual Intelligence), Professionals division, on the problem "Is this the right thing, in the right place?"

<p>
  <img src="docs/img/check-result.webp" width="230" alt="The result of a check on the virtual site, Shanti Residency Block A, Baner, Pune, from position P1: the picture of the site with eight numbered marks, then 8 of 75 need a person, 67 seen built, and the first two of the three findings under Not built (19, column B3, second floor; 56, starter bars, column B3, above second floor), with a Start with 19 button.">
  <img src="docs/img/finding.webp" width="230" alt="One finding of that check, number 19: column B3, second floor, Not built, marked Serious. A key plan marks column B3 on the grid; the virtual site and the drawing are shown side by side with the same ring. Below are the reason (a column that is not there leaves the beams and slab above it without their support), the references IS 456:2000 and IS 13920:2016, Details, and the False alarm and Confirm buttons.">
</p>

Left: a check of the virtual site. Eight of the 75 elements in view go to a person, and the first one to look at is number 19. Right: that finding, column B3 on the second floor, not built.

Running at https://setout-tk6vnrxuuq-el.a.run.app.

Watch it first: [the demo video](video/setout-demo.mp4), 2 minutes 54 seconds.

## Run it

Needs Node 20.19 or later.

```bash
npm ci
npm run build
npm start
```

Open http://localhost:8080. The first page asks once for English or Hindi. The start page leads to a simulated site with planted defects (`/site`) and to a sample plant job (`/units/plant-sample/F3`). The unit check there needs a camera and the floor sheet on paper; print it from `/sheets/plant-sample`. A phone needs HTTPS for its camera.

It runs without a key: every page opens and a unit's pad is still named from the phone's position. Reading a drawing, judging what is built, reading a plate and drafting an issue need a model. Name the provider and cap its spending in US dollars:

```bash
MODEL_PROVIDER=gemini GEMINI_API_KEY=your-key MODEL_SPEND_CAP_USD=2 npm start
```

`MODEL_PROVIDER=anthropic` with `ANTHROPIC_API_KEY` selects Claude.

## What it does

- A model reads a 2D column layout drawing into a grid, sizes and grades. Each value is written as a figure on the plan and the section; a figure the reader was unsure of stands in a red box until a person has looked at it, and nothing is saved until the person saves.
- Print one QR sheet for each spot. Scan it and the design is drawn over the camera.
- Press "Check as-built". A model judges each element in view from its own close-up. Code sets the severity and names the Indian Standard.
- Mark each finding "Confirm" or "False alarm". A model drafts the issue in one of 12 languages for you to send on WhatsApp.
- Photograph a nameplate with the floor sheet in view. The pad comes from geometry, and code compares the plate a model read with the order lines, character for character. The answer is one of five: "Right unit, right place", "Right model, planned elsewhere", "On no order", "Cannot read the plate", "Cannot place".
- Call the drawing reader, both checks and the drafts from an agent through 13 MCP tools, over stdio and over HTTP at `/mcp`.

## Measured

One finished run of one view for each build, on the virtual site.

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

- It takes no dimensions. A pass means seen built: position and size are not checked, and the result says so in the name of its mark for a screen reader and on the page What was measured. Offsets are in tens of centimetres.
- The place needs the printed sheet in the photo. Without it the answer is "Cannot place".
- The unit check runs on a table: a floor sheet at 1:50 and boxes with printed sample plates. The records are sample data, with no live link to Amber, Kaya's procurement agent. No real plant room has been photographed.
- The frame generator makes a regular concrete frame: one column size, one beam size, rectangular bays.
- No site engineer has tried the screens and no native reader has read the Hindi.
- The browser tests were rewritten for the new screens by reading the code. They have not been run on this build.

## More

- [docs/how-it-works.md](docs/how-it-works.md): both checks step by step, where each part of a finding comes from, and the limits in full
- [docs/running.md](docs/running.md): settings, tests, Docker, Cloud Run and the repository map
- [docs/MCP.md](docs/MCP.md): each tool's arguments with a real example of its output
- [docs/DESIGN.md](docs/DESIGN.md): the interface as built
