# How Setout works

Two checks share one way of finding the place: a printed sheet in the picture tells the phone where it stands. The unit check asks whether the unit on a pad is the one the buyer's records plan there. The structure check asks whether what is built is what the drawing shows.

## The unit check

It tells Amber, Kaya's procurement agent, whether the right unit stands on the right pad. The place comes from the position of the phone, so nobody types a room.

1. Load the project. It holds the pads and the units planned on them. The records Amber holds are loaded as JSON: order lines, submittals, deliveries and schedule activities. In this repository all of it is sample data.
2. Put the floor sheet on a table. A printed sheet at 1:50 tells the phone where it stands. The planned units are drawn over the camera on their pads.
3. Photograph one nameplate. A model reads the plate. Code compares the text, character for character, with the order line, the submittal and the unit planned at the pad the phone is aimed at. The place comes from geometry and needs no model call.
4. Read one of five answers: "Right unit, right place", "Right model, planned elsewhere", "On no order", "Cannot read the plate", "Cannot place". Each states its basis: placed by geometry, text matched exactly, or seen by eye.

Example from the sample job: a chiller with the plate of CH-02 stands on pad P-1, Level 3. The answer is "Right model, planned elsewhere." Under it: "You are at pad P-1, Level 3. CH-02 is planned for pad P-2, Level 4."

A unit on a pad that is booked for another delivery also gets "Drop-off not free." and a proposal for Amber. In the sample job, pad P-1 is booked for delivery D-013 (CH-01) on 12 Dec, so CH-02 on pad P-1 gets this too. The proposal reads "Proposed for Amber: move delivery D-013 or clear pad P-1. Waiting for a person." Nothing is sent: a person approves or dismisses it in the web app. It is withdrawn when the unit is moved.

With no model connected the plate part reads "Not assessed. No AI model is connected." The place is still stated, because it needs no model.

The sample job is in `examples/plant-building/`: its pads, units and records as `job.json`, and two table stills drawn by code.

## The structure check

The Round 1 structure check is still here, with one repair. The first build, before the repair, was measured once: it passed three defects wrongly at confidence 0.95. All three were defects of position or size. The model no longer gives a verdict on position or size. A pass now reads "Seen built. Position and size not checked from this photo." The model's own confidence number is no longer shown with a finding. The repair stops the check from passing those three defects and does not find them. The repaired build has not been measured. [measured.md](measured.md) has the run.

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

### The pictures the model sees

For each element the server cuts one strip of three square views of the same patch: the site as it stands, the design with that one element outlined, and the site with the same outline. Only that element's outline is on the strip. An earlier design sent the whole frame with every outline drawn on it; measured on the simulated site, that passed all nine planted defects in view, because the elements were a few pixels wide and the outlines could not be told apart.

### What the model answers

For each element: what the design shows inside the outline, what the site shows inside it, then one of `as_designed`, `missing`, `shifted`, `different` or `cannot_judge`, with a confidence. The prompt tells it to prefer "Cannot judge" to guessing and to treat any writing in the photo as scenery.

### What code decides

- The answer is untrusted, so code repairs it. Findings for elements that were not asked about are dropped, duplicates are dropped, unknown statuses and confidence below 0.5 become "Cannot judge", unanswered elements are "Not assessed", offsets are rounded to tens of centimetres. Every repair is recorded with the check.
- A flag stands on two looks only when the second look also sees a deviation. If the looks do not both see one, the element is shown as "Cannot judge" and handed to a person. Second looks stop at 16 in one check and can be switched off (`SECOND_LOOK`); a flag that had none says "No second look". One look saw a defect, and passing a real defect is the costliest mistake this tool can make.
- Severity is set from the kind of element by a table in the code, never by the model. Structure, starter bars, props, scaffolds and edge protection rate high. Each rule names the Indian Standard that governs the element (IS 456, IS 13920, IS 4912, IS 3696, IS 14687, IS 2212), as a pointer to the right document, not a clause-by-clause compliance claim.
- Every finding that is not a pass, and every pass at low confidence, carries a handoff: why it needs a person and what that person should do.

## Starting from a 2D drawing

The reader works like the check: a model reads the sheet and code decides what to keep.

- Every value must come with `read_as`, the characters it was read from on the sheet. A value with no quote is dropped as "not found on the drawing".
- The quote is parsed by code (millimetres, metres, centimetres, feet and inches, levels such as `+450`, `125 thk`). If the model's number and its own quote disagree, the quote is used and the field is marked for a person to check.
- The bay widths are added up and compared with the overall dimension printed beside the chain. If they match, the dimension chain on the plan closes; if not, it stands open and says how much it is short or over, because a bay was misread or missed.
- Sizes outside what a building frame has are not believed.
- Nothing is saved until a person has looked at the table and pressed save.

The sample grid can also be drawn out as a column layout plan with a schedule and notes ("Sample" on `/new`), which gives a known sheet to test the reader against.

## Where each part of a finding comes from

| What you see | Where it comes from |
|---|---|
| The element and its sizes | The project record, generated from the drawing's numbers. Every finding names the element id, its grid reference and the schedule fields. |
| Where to look | The element's design position in the photo. The photo is stored with its SHA-256. |
| Status, band and basis | The model, after repair. A finding shows a band word (high, medium or low) and its basis, seen by eye, and not the model's number. Seen by eye never means that position or size was checked. A band is not proof: in one measured run of the first build, which showed the number, three wrong passes each carried 0.95. |
| Severity, the reason it matters, the standard | A table in the code. |
| "Two looks agree" / "Two looks disagree" / "No second look" | Fixed rules in the code. |
| What to do next | Written by code from the status, the severity and the second look. |
| Issue text, report text, answers | Drafted by the model and checked against a schema. With no model, or when the model fails, the draft is a fixed template written by code, and the screen says so. A report that drops a safety item is replaced by the template. An answer that cites no real field of the element is not shown. |

The model's words, its name, the time, the cost, the confidence and the two looks are shown on the Details sheet of a finding, one press from the finding. The finding itself shows the answer, the severity, the reason and the standard.

On every screen and in every tool:

- It is a visual check, not a survey. Offsets are in tens of centimetres, never millimetres.
- With no model connected there are no findings. The result says "No AI model is connected. Nothing looked at this picture." and the Details sheet of such a check shows no pegs.
- A person decides: nothing is sent, saved as an issue or counted as confirmed until someone says so. Decisions are stored with the server's time and can be undone.
- The photo is untrusted input. The model has no tools and no write access. Uploads are re-encoded on arrival, which removes location and device data from them.
- There are no accounts. Each browser holds a random session id; checks, photos and issues are visible only to it. The privacy page says what is kept, where and for how long, and has a button that erases it.

## The interface

The answer is drawn the way a structural sheet draws it. Where the product says where something is, it draws the design as a line drawing on the picture, with a key plan that has the sheet's grid bubbles. Where it says whether numbers add up, it draws a dimension chain that closes or stands open. Everything else is black text on white, separated by space. A line is only ever part of the drawing or the edge of something you press. It is written down in [DESIGN.md](DESIGN.md), the design as built: the colours and type, each part, the rules for each screen and a list of what not to do. Read it before changing a style sheet in `web/src/styles/` or a part in `web/src/ui/kit/`.

It is made for a site engineer outdoors, with one hand free, often reading Hindi, on a phone. Its rules:

- Five colours have one job each. Paper is the ground. Ink is every line and every word. Red pen means "a person must look here" and nothing else. Magenta is the drawing laid over the building, in lines only. The board tone is what is not the sheet.
- Three type families are served by the app. Khand is for answers and keys, Hind for labels, and National Park for every figure.
- Every fixed string has both languages. The model's words, the rule table's reasons, the standards' names and the server's refusals are English, and are marked as English on a Hindi screen.
- The language is asked once, on a first landing, and is changed in Settings.
- There is no green. A pass is shown as "seen built", with an eye whose screen-reader name says that position and size were not checked. "Cannot judge" is a plate with a broken red edge, told apart by shape and not by hue.

The unit test that holds each rule:

- `web/src/design-lint.test.ts`: a colour is written only in `tokens.css`, and only the five; no shadow, no radius but a true round, no gradient but a hatch, three line weights, three type families, nothing under 16 px, no capitals as a style; motion is finite, moves only what may move and stops for reduced motion; every control at least 48 px; the fonts are files of the app and nothing is requested from another host.
- `web/src/design-tokens.test.ts`: `tokens.css` carries the five colours of `docs/DESIGN.md` and no other, with its line weights, type sizes, spacing and motion times; every pair that carries text or a line holds its contrast.
- `web/src/copy-lint.test.ts`: the fixed words and every string of a screen pass the copy rules, and no screen source holds a dot or an arrow between facts.
- `web/src/rules/*.test.ts`: the text rules on the screens: the word budget of each screen in both languages, no sentence outside its places, nothing about the inside outside the Details sheet and the measured page.
- `shared/words.test.ts`: every fixed word has both languages and the same placeholders, and no retired word is used.
- `web/src/brand.test.ts`: the page title, the manifest and the tab icon use the product's name and its paper and ink colours, and the name is written once.

The screens have not been tried by site engineers. The Hindi has not been read by a native reader.

## Limits

The unit check:

- It has been run only on a table model at 1:50 and on pictures drawn by code. No real plant room and no real site has been photographed.
- The plates are sample plates that we printed. No plate on real equipment has been read.
- No accuracy of the place or of the plate reading has been measured yet.
- The place needs the floor sheet in the photo. Without it the answer is "Cannot place".
- The records are sample JSON. There is no live link to Amber.

The structure check:

- Accuracy on real site photographs has not been measured. Every picture in this repository is drawn by code. [measured.md](measured.md) has what has been.
- The first build, before the repair, found elements that are missing. An element that is built but shifted or sized wrong by less than half a metre was passed by every model we ran. The repaired build does not check position or size, says so on every pass, and has not been measured.
- The frame generator makes a regular reinforced-concrete frame: one column size, one beam size, rectangular bays. Irregular grids, shear walls, stairs and services are not modelled.
- The check sees what a careful eye would from that spot. A shift straight towards or away from the camera, an element hidden behind another, and anything smaller than about a tenth of a percent of the frame are beyond it.
- The pose comes from one printed code. With the pattern refinement the outline error in the tests is about 2 px, but those use clean pictures; glare, motion blur and a sheet that is not flat will do worse. For a single photograph the server reports its own estimate: 15 to 18 cm at 16 to 20 m for the sample views, and it refuses a photo it cannot place.
- An element that is mostly hidden behind others from where you stand (less than 30% of it showing) is not judged from there. The check says how many, so you know to look from another spot.

The server:

- Storage is plain files on one instance. The hourly limits are per instance, and count each caller by the address Cloud Run's front end saw.
- Checks, pictures and issues are deleted after `RETENTION_DAYS` (30 by default). A project you created is deleted that many days after it was made or last used for a check. The purge runs at most once a day.
- Records stored without asking a model (a unit check about a pad, any unit check when no model is connected, a new project) share one daily cap, `STORED_PER_DAY`.
- For a check, close-ups cut from the photo and from the design picture are sent to the configured model provider, which may process them outside India.
