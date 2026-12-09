# How Setout is measured

This folder holds the cases, the scoring and the runner that ask three builds of Setout the same questions. It holds no result. Results are in `eval/results/` and nowhere else, and every number on a page, in a terminal or in the README is worked out from the rows of one result file there.

Run every command from the top folder of the repository, in bash or zsh. This guide says how to carry out the measuring, command by command.

## The three sets

- **S1, structure views.** The four views of the virtual site, `S1-P1` to `S1-P4`. The picture and the planted defects come from the repository, not from this folder.
- **S2, rendered placement cases.** About 200, `S2-001` to `S2-200`: the Level 3 plant room drawn by code, one unit placed by code. In order of id: 80 on the planned pad, 48 on another pad, 36 off every pad, 36 across a pad line.
- **S3, table stills.** About 60, `S3-001` to `S3-060`: phone photographs of the 1:50 floor sheet with boxes on it, each with a close-up of the plate. In order of id: 16 on the planned pad, 16 on another unit's pad, 8 off every pad, 8 across a pad line, 4 with the code covered or outside the frame, 8 with a household device on a pad.

The pictures of S2 and S3 are a 1:50 table model and pictures drawn by code. No real site is in any set.

## A case file

Each case is one JSON file named by its id, in `eval/cases/all/`: `S3-001.json`, with the still `S3-001.jpg` and, for S3, the close-up `S3-001-plate.jpg`. S2 has the still only. Case pictures never go into git: `eval/cases/` and `eval/sealed/` are ignored. A file may hold only the fields below. A field the checker does not know is refused, so a mistyped name is a problem and never a missing truth. The truth is written before the shot or the render and never changed after.

A structure view holds the id and the view:

```json
{ "id": "S1-P2", "view": "P2" }
```

- `id`: `S1-P1` to `S1-P4`.
- `view`: `P1` to `P4`, the same as the id.
- `note`: optional, up to 280 characters. A note is for people and is never scored.

A rendered case is written by the generator (`npx tsx eval/make-cases.ts --set S2 --seed <whole number>`), never by hand:

- `id`: `S2-001` to `S2-200`.
- `unit`: the tag of the box the camera aims at, such as `CH-02`.
- `true_place`: a pad (`P-1`), `none` (off every pad) or `line` (across a pad line). `no_sheet` belongs only to the table stills.
- `true_spot_mm`: the centre of the box in millimetres from the lower left corner of the room outline, x to the right and y up the page.
- `render`: the description the picture was drawn from (seed, group, box, view). The generator fills it in.
- `note`: optional.

A table still is written by hand by the shooter. This one shows the form only; its numbers are not a case:

```json
{
  "id": "S3-001",
  "unit": "CH-01",
  "true_place": "P-1",
  "true_spot_mm": [3250, 2100],
  "aim": [0.5, 0.5],
  "plate_text": ["WC-350-A", "K24-07729"],
  "plate_text_again": ["WC-350-A", "K24-07729"],
  "plate_kind": "printed",
  "true_record": "PO 1045 line 2, CH-01"
}
```

- `id`: `S3-001` to `S3-060`.
- `unit`: the tag of the box the phone aims at, or `none` for a household device.
- `true_place`: a pad (`P-1`), `none` (off every pad), `line` (across a pad line) or `no_sheet` (code covered or outside the frame).
- `true_spot_mm`: the centre of the box in millimetres from the lower left corner of the room outline, x then y. Required unless `true_place` is `no_sheet`.
- `aim`: optional, where the box is in the still as fractions of its width and height `[x, y]`. Leave it out when the box is at the centre.
- `plate_text`: one string for each line of the plate, top to bottom, every character as printed. O and 0 are different characters.
- `plate_text_again`: the same typed a second time. If the two differ the checker refuses the case: read the plate again before the shot.
- `plate_kind`: `printed`, or `household` for a charger, an adapter or any device on no order.
- `true_record`: for a printed plate the order line and the unit (`PO 1045 line 2, CH-01`), ending in the tag in `unit`; for a household device `On no order`, with `unit` set to `none`.
- `note`: optional.

The group a case belongs to follows from the number in its id. `npx tsx eval/make-cases.ts` and `npx tsx scripts/seal.ts --check` both say how many cases of each group were found against how many are planned, and name any case whose truth does not fit its group.

## Making the cases

```
npx tsx eval/make-cases.ts --set S1
npx tsx eval/make-cases.ts --set S2 --seed <whole number>
```

Both write into `eval/cases/all/` (`--out <folder>` names another). They refuse when the set is already there, because truth is written once. They print no truth, no seed and no view of a case. The S3 files and pictures are the shooter's and are put in the same folder by hand.

About one seed in five cannot be planned (of 1 to 60: 5, 15, 17, 18, 24, 26, 35, 37, 43, 51 and 54). The command then stops and writes nothing: choose another seed. Drawing the 200 pictures takes tens of minutes.

In the group 'off every pad' the centre of the box is 0.8 m outside every pad. Its footprint may still overlap a pad.

## Sealing

A case is sealed when the number at the end of its id, divided by 4, leaves 2 or 3. That is the middle two of every four cases in a row, and it makes `S1-P2` and `S1-P3` sealed. The rule needs only the id, so the open half can be given out before the seal is made.

1. Check the split first. This writes nothing:

   ```
   npx tsx scripts/seal.ts --check
   ```

   It prints how many cases of each set would be sealed and open, and every problem it finds. Mend the problems before sealing.

2. Seal:

   ```
   npx tsx scripts/seal.ts
   ```

   It moves the sealed cases from `eval/cases/all/` into `eval/sealed/` and the open ones into `eval/cases/open/`, writes `eval/sealed-manifest.sha256` and `eval/seal.json`, prints the two lines to commit with, and prints the sealed hash as its last line. It commits nothing.

3. What is committed: `eval/sealed-manifest.sha256` (lines `<sha256>  eval/sealed/<name>`, which `shasum -a 256 -c eval/sealed-manifest.sha256` reads) and `eval/seal.json`. What goes on the USB stick: the whole folder `eval/sealed/`. What goes to the coder: `eval/cases/open/` only. Nobody runs the sealed half before the final run.

4. To prove later that the sealed half is the one that was hashed:

   ```
   npx tsx scripts/seal.ts --verify
   ```

   Every line must end in OK.

## Starting a build

A build is a tag: `round1`, `r2-start` or `final`. Each is started beside the working folder, in the folder `../setout-<tag>`, with the settings of the Round 1 run, so that the three builds are asked under the same conditions.

```
scripts/serve-build.sh round1 8912
scripts/serve-build.sh r2-start 8913
scripts/serve-build.sh final 8914
```

Give each a terminal of its own, and put the model key in the environment of that terminal first. The script never takes a key as an argument and never prints one. It refuses a tag that does not exist and the ports it knows are in use on this machine.

The fixed settings are: the server listens on 127.0.0.1 only; each build keeps its own data in `data-eval`; the one model is `gemini-3.5-flash`; `LOOK_BATCH=16`, `SECOND_LOOK_BATCH=8` and `MODEL_CONCURRENCY=2`; and no hourly or daily limit gets in the way of a measured run. The server is started with `npx tsx server/index.ts`, not the development server, because a frozen build must not restart when a file changes. A place run makes no model call and needs no key; a structure view and a plate do.

The build on the working folder is started with the usual `npm run dev:server` on its own port and is asked with `--build working`. Its results are never part of the table.

## The runner

```
npx tsx eval/run.ts --build round1|r2-start|final|working --set S1|S2|S3 [--part place|plates] [--half open|sealed] --url <address> [--case <id>]... [--limit <n>] [--label <word>]
```

- `--build`: the build asked. A result file is of one build. Required.
- `--set`: `S1`, `S2` or `S3`. Required.
- `--part`: S3 only. `place` is the default and sends the still. `plates` sends the close-up, costs model calls and is asked for by name. It writes its own file, `S3-plates`.
- `--half`: `open` is the default. `sealed` opens the sealed half only when the tag `final` exists, the working folder equals it apart from `eval/results`, `eval/GATE.md`, `eval/seen-early.json`, `e2e/` and `playwright.config.ts`, the manifest verifies, and the build is a tagged one without a label. Otherwise the run is refused and nothing is written.
- `--url`: the address of the build to ask, for example `http://127.0.0.1:8912`. Required. There is no default.
- `--case`: ask only this case. It may be given more than once.
- `--limit`: ask at most this many cases in this run.
- `--label`: open half only. A second model or setting on the same build, kept in a file of its own. A labelled file never reaches the table.

The runner sends each case to the build, scores the answer against the truth file, writes the row, and goes on. It prints the counts, each with its range, and the placement counts again for the cases whose true place is a pad. It writes `eval/results/<build>.<set>.<half>[.<label>].json` and, beside it, the build's whole answer for each case in `eval/results/raw/<file name>/<id>.json`. Each file records the commit of the build, the model each answer names, and the model the server reported at the start of each session. Each model-scored case is run once.

A build that lacks the question is not an error. If a build has no place question or no plate question, the runner files the set as "could not be asked", with the reason, and reads no case.

Exit codes: 0 when the set was asked to its end, 2 when the run was refused (nothing written), 3 when it stopped.

### A stop, and how to resume

A stop means the build could not be asked now: the model was busy, the key or the billing was refused, the spending cap was reached, a limit of the server was hit, the build was not reachable, or no model is connected. The case that met a stop is not recorded, and a recorded case is never asked again. The runner prints why it stopped and which case it would go on from. When the cause is mended, give the same command again. It reads the result file, skips every case that has a row, and asks the rest. A case that the build answered with a failure of its own (a photograph it could not use, a model that did not answer in time) is recorded as broke and is not asked again.

If the runner says the hourly allowance of the build was reached, start the build with `scripts/serve-build.sh`, which lifts it.

### `eval/seen-early.json`

A sealed case that the coder sees by accident is not counted. The shooter lists it by hand:

```json
[
  { "id": "S3-014", "reason": "Shown on a screen during a call before the final run." }
]
```

Each entry is the id and a reason of up to 200 characters. No file means none. The runner leaves those ids out of a sealed run, and the result file and the page list them with the reason. This file may be changed after the tag `final`.

## Importing a stored check

`npx tsx eval/import-check.ts <stored run .json> --build round1` turns a check that the product stored into a result file of origin `stored_check`. It is how the Round 1 record of 8 Dec enters the page. Such a file never fills a cell of the table.

## The Friday gate

On Fri 11 Dec the open table stills decide whether place by position continues. Only the open stills whose true place is a pad count, because the first version always names the nearest pad.

```
npx tsx eval/run.ts --gate
```

It reads `eval/results/r2-start.S3.open.json`, prints one line, appends it to `eval/GATE.md` (creating the file with the heading `# Friday gate` when it is not there), and, when the right pad was named in fewer than 9 of 10 answered, prints the question to put to the owner. If the file is not there it says `r2-start has not been run on the open table stills.` and exits with 2. It also refuses a run that has not reached its last case, and a build that could not be asked.

The line ends in `Decision: `. The code never writes the decision. The owner alone decides; the coder types the owner's words after `Decision: ` and pushes the file. Nothing is swapped without that line.

## What runs when

Wed 9 Dec, first task: read the daily request limit for the model in AI Studio and call it Q. A structure view costs about 6 calls a build. A plate costs 1. Place costs none.

**Fri 11 Dec.** `round1` on `S1-P4`, then on `S1-P1` if Q is 12 or more. Then `r2-start` on open S2 and S3, place only, and the gate.

```
npx tsx eval/run.ts --build round1 --set S1 --half open --url http://127.0.0.1:8912 --case S1-P4
npx tsx eval/run.ts --build round1 --set S1 --half open --url http://127.0.0.1:8912 --case S1-P1
npx tsx eval/run.ts --build r2-start --set S2 --half open --url http://127.0.0.1:8913
npx tsx eval/run.ts --build r2-start --set S3 --half open --url http://127.0.0.1:8913
npx tsx eval/run.ts --gate
```

The tag `r2-start` is made on the best build that exists on Fri 11 Dec, and the build is started from it before these runs.

**Tue 15 Dec**, after the tag `final` is made and the build is started on its port, in this order:

1. `r2-start`, then `final`, on sealed S2 and S3, place only.

   ```
   npx tsx eval/run.ts --build r2-start --set S2 --half sealed --url http://127.0.0.1:8913
   npx tsx eval/run.ts --build r2-start --set S3 --half sealed --url http://127.0.0.1:8913
   npx tsx eval/run.ts --build final --set S2 --half sealed --url http://127.0.0.1:8914
   npx tsx eval/run.ts --build final --set S3 --half sealed --url http://127.0.0.1:8914
   ```

   `round1` on sealed S2, S3 and plates. It cannot be asked these questions, so each run files "could not be asked" and makes no model call. `r2-start` is asked for the plates in the same way, because the plate question comes after that tag.

   ```
   npx tsx eval/run.ts --build round1 --set S2 --half sealed --url http://127.0.0.1:8912
   npx tsx eval/run.ts --build round1 --set S3 --half sealed --url http://127.0.0.1:8912
   npx tsx eval/run.ts --build round1 --set S3 --part plates --half sealed --url http://127.0.0.1:8912
   npx tsx eval/run.ts --build r2-start --set S3 --part plates --half sealed --url http://127.0.0.1:8913
   ```

2. `S1-P2` on `round1`, then on `final`.

   ```
   npx tsx eval/run.ts --build round1 --set S1 --half sealed --url http://127.0.0.1:8912 --case S1-P2
   npx tsx eval/run.ts --build final --set S1 --half sealed --url http://127.0.0.1:8914 --case S1-P2
   ```

3. Sealed plates on `final`: household first, then printed in order of id. The runner puts them in that order itself.

   ```
   npx tsx eval/run.ts --build final --set S3 --part plates --half sealed --url http://127.0.0.1:8914
   ```

4. `S1-P3` on `round1`, then on `final`.

   ```
   npx tsx eval/run.ts --build round1 --set S1 --half sealed --url http://127.0.0.1:8912 --case S1-P3
   npx tsx eval/run.ts --build final --set S1 --half sealed --url http://127.0.0.1:8914 --case S1-P3
   ```

5. `final` on the open structure view `S1-P1`.

   ```
   npx tsx eval/run.ts --build final --set S1 --half open --url <address> --case S1-P1
   ```

   The repair page opens on view P1; this run fills its third column.

Keep 10 calls for the rehearsal. If Q minus 10 is under 12, give all of Q to these runs on 15 Dec and rehearse the plate beats on 16 Dec. What is left runs on 16 Dec after the rehearsal, with no code change after the `final` tag. What has still not run is listed as "not run".

## Where the results go

Every run writes `eval/results/<build>.<set>.<half>[.<label>].json`, for example `final.S3-plates.sealed.json`. These files are committed.

Only a result file with origin `runner`, half `sealed`, no label and a build of `round1`, `r2-start` or `final` fills a cell of the table. The page at `/scoreboard` imports `eval/results/*.json` and `eval/seal.json` when it is built, and reads them with `eval/core/board.ts`. The repair page is `/scoreboard?show=repair&view=P1` (`P1` to `P4`). Where no sealed run exists a cell says "not measured yet" and never shows a stand-in.

The same table as text, for the README and for reading aloud, comes from the same files:

```
npx tsx eval/board-text.ts
npx tsx eval/board-text.ts --markdown
```

No figure is typed by hand anywhere.

## Trying one thing by hand

`eval/replay.ts`, `eval/export.ts`, `eval/photo.ts`, `eval/strips.ts` and `eval/drawing.ts` are the tools for trying one thing by hand. They write no result file. `eval/replay.ts` sends one saved capture or one photograph to a running server, several rounds if asked, and scores each round with the same function the runner uses:

```
npx tsx eval/replay.ts examples/photos/shanti-a-P1.jpg --url http://127.0.0.1:8912 --rounds 3
```

`--url` is required.

## What is never claimed

- Any accuracy on a real site, a real plant room, or a real equipment plate at full size.
- A simulation figure as a measurement.
- Plate reading as an improvement. It is new, so it has no before.
- Fewer wrong passes as better detection. The final build finds no position or size defect. It stops claiming them.
- A result from the open half as the sealed result, or rendered and photograph results added together.
