# Setout demo video: shot list (under 5 minutes)

One realistic example from start to finish: a block in Pune, built from 2D drawings, checked from the gate. Record the screen at 1920 × 1080 with a model connected (`MODEL_PROVIDER=gemini`, `GEMINI_API_KEY` and `MODEL_SPEND_CAP_USD` set), so every result on screen is a real one. Say what is on screen; do not narrate claims the screen does not show.

| # | Time | On screen | Say |
|---|---|---|---|
| 1 | 0:00–0:25 | The start page: the picture with its ring and plate 19. Then the sample column layout drawing | The problem in one breath: small checks made from memory, and no BIM model on an ordinary Indian site. "So we start from the drawing." |
| 2 | 0:25–1:10 | `/new` → *Read a drawing* with `examples/column-layout-shanti-a.png` → a red line crosses the plan and the section and leaves each figure behind it | "The model reads the sheet. Code decides what to believe." Point at a figure the reader was unsure of: it stands in a red box until it is touched. |
| 3 | 1:10–1:30 | *Place QR sheets* → press two columns → *Save* → the QR sheets page with *Print* | One sheet, taped to the column it names. That is how the phone knows where it stands. |
| 4 | 1:30–2:30 | `/site`, choose station P1 on the plan, *Check as-built* → the plumb bob while it runs → the result: the count, the rings and plates, the list worst first | "This is the block as it was put up, with defects planted on purpose." When it lands, open plate 19: the answer, the severity mark, the two pictures, the reason and the standard. Then *Details*: the model, the time, the cost and the model's words in quotation marks. On the check's Details, the pegs of the planted defects: caught, not judged, missed. Say the missed ones out loud. |
| 5 | 2:30–3:00 | The plate on the picture is a link; switch *Virtual site* to *Drawing* under the picture; *Details* | Where every answer came from: the element, the photo region, the hashes, the model, the cost, the repairs made to the model's answer. |
| 6 | 3:00–3:30 | *Confirm* on one (the stamp), *Undo*, *Next*; *False alarm* on another; *Draft the issue* in Hindi; *Send* | A person decides. The draft is in the crew's language and goes where the crew already is. |
| 7 | 3:30–4:15 | A terminal: an MCP client lists the tools, calls `check_site_photo` on `examples/photos/shanti-a-P4.jpg`, then `site_status` | "Amber cannot see the site. This is how it can." Show the JSON: findings with their band and basis, sources, handoff. Show the refusal for a photo with no code in it. |
| 8 | 4:15–4:45 | The camera view on a phone with the desk sheet (or the recorded fake-camera run): the corner ticks close on the code, the red dot lands, the drawing is laid over the view, the one key *Check* | The same design locked to a printed code, held on the motion sensors. |
| 9 | 4:45–5:00 | README, *Measured* and *What it cannot do* | What was measured, and what was not: no real site photographs yet. |

Before recording: `npm run build`, start the server with a key, run `npx tsx eval/examples.ts --url http://localhost:8080` so the sample files match the running build, and run one check first so the model is warm.
