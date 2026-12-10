# Running, testing and deploying Setout

## Run it

Needs Node 20.19 or later.

```bash
npm ci
npm run build
npm start
```

Then open http://localhost:8080. The start page links to both sample jobs.

- http://localhost:8080/site is the structure check on a simulated site, drawn by code, with planted defects.
- http://localhost:8080/units/plant-sample/F3 is the unit check on the sample plant job: a floor sheet at 1:50 and boxes with printed sample plates. It needs a camera aimed at the printed sheet. Print the sheet and the plates from http://localhost:8080/sheets/plant-sample.
- http://localhost:8080/records/plant-sample shows the buyer's records of the sample job.

With no model key, a check returns no findings. The screen says "No AI model is connected. Nothing looked at this picture." The place of a unit is still stated, because it needs no model.

For a real model, name the provider and set a spending cap in US dollars: `MODEL_PROVIDER=gemini GEMINI_API_KEY=your-key MODEL_SPEND_CAP_USD=your-cap npm start`, or `MODEL_PROVIDER=anthropic ANTHROPIC_API_KEY=your-key MODEL_SPEND_CAP_USD=your-cap npm start`. On the simulated site the result is then scored against what was planted.

A phone needs HTTPS for the camera. Deploy, or put a tunnel in front of a local server, and print the QR sheets from that address so the codes carry it.

## Choosing the model, and what it may spend

All settings are in [.env.example](../.env.example). Copy it to `.env` and start with `npm run start:env`, or export the values in your shell.

- The provider is chosen by `MODEL_PROVIDER`: `anthropic`, `gemini` or `none`. It has no default. The server never picks one from which key is present, and never tries the other provider when a call fails.
- The default Claude model is `claude-opus-5-5` (`ANTHROPIC_MODEL`), at effort `low` (`ANTHROPIC_EFFORT`).
- Every call is written to `DATA_DIR/ledger/model-calls.jsonl`, with its tokens and cost.
- `MODEL_SPEND_CAP_USD` must be set. The spending cap needs room for one worst-case call (about $0.2). A call that does not fit beside the calls in flight waits; it is refused only when the cap is spent, with `budget_reached`.
- Claude's prices come from the table in `server/ai/prices.ts`, with the date it was read. `PRICE_IN_PER_M_USD` and `PRICE_OUT_PER_M_USD` are Gemini's.
- `npx tsx server/ai/smoke.ts` makes one real call through the whole stack and prints what it cost. It spends money, is run by hand, and no test runs it.

[measured.md](measured.md) has what each job cost and how long it took.

## Develop and test

```bash
npm run dev:server   # API on :8080 (tsx watch)
npm run dev:web      # web app on :5173, proxying /api
npm run typecheck
npm test             # unit tests: shared code, server, MCP tools, pose and check maths
npm run build && npm run test:e2e   # browser tests on the built app
```

- Unit tests (3400: 3399 pass and 1 is skipped, in a fresh `npx vitest run`) cover:
  - the frame generator, the answer repair and the two-look rules
  - the drawing reader's parsing and arithmetic
  - the pose solver against synthetic views with corner noise, the pattern refinement and the sensor fusion
  - the software rasteriser and the photo route against synthetic photographs with a known camera
  - every API route with a scripted model, and every MCP tool through a real MCP client
  - the model providers with a faked client, the cost ledger and the spending cap
  - the stylesheets, the tokens and the copy against `docs/DESIGN.md` and the design's rules (token values, contrast of every colour pair, the style and motion rules, the wording rules), and the text rules on every screen in both languages (`web/src/rules/`)
- The browser tests (Playwright, `e2e/`) were rewritten for the drawing-sheet screens by reading the finished source; they have not been run on this build. Their last run, on GitHub on 9 Dec 2026, was of the screens before the redesign. `npx tsx e2e/static-check.ts` checks that the words and selectors they pin are in the source, and prints one line per problem.

## Deploy

- Docker: `docker build -t setout . && docker run -p 8080:8080 -e MODEL_PROVIDER=... -e MODEL_SPEND_CAP_USD=... -e ANTHROPIC_API_KEY=... -v setout-data:/data setout`. Use `GEMINI_API_KEY` in place of `ANTHROPIC_API_KEY` for `MODEL_PROVIDER=gemini`. With `MODEL_PROVIDER=none` no cap and no key are needed. The limits per network count the address of the connection, or, when one proxy stands in front, the address that proxy saw (the last entry of `X-Forwarded-For`). So put exactly one proxy in front, as Cloud Run does. With no proxy, on the open internet, a caller could write that header itself and choose the address it is counted under.
- Cloud Run (Mumbai), the first deploy, by hand: `PROJECT_ID=my-project MODEL_PROVIDER=none ./infra/deploy.sh`. It creates what is missing (the data bucket, the image store, the accounts the service and the build run as), builds the current commit with Cloud Build, runs it with the bucket mounted as the data directory, and tests the address it prints with `infra/smoke.sh`. The working tree must be clean, and the image is built from the commit itself (`git archive HEAD`), not from the folder. The data bucket keeps no copy of a deleted object, so an erase and the retention delete for good.
- GitHub deploys, set up once: `PROJECT_ID=my-project GITHUB_REPO=owner/name ./infra/github-setup.sh`. No key is stored: GitHub's identity token for `.github/workflows/deploy.yml` on main is exchanged for a deploy account. That account may push images to this service's one image store and deploy this one service; it holds no role on the project. The script checks first that `gh` may set repository variables, and takes away the grants an earlier version of it gave. Wait two minutes after it before the first push.
- After that, every push to main that changes what runs is deployed by the `Deploy` workflow:
  - No test suite stands in front of a deploy. Its checks are the candidate's own test and the live test; the unit and browser tests run apart, in `ci.yml`.
  - The commit is built on GitHub's runner and started with no traffic, under the tag `candidate`.
  - The candidate is tested: the health report (the commit and the model provider), the page, the sample job, and one unit check that is stored, read back and erased.
  - Only then does traffic move to it, and the tag is taken off. The same test runs against the live address. If that fails, traffic is moved back to the revision before.
  - The run's summary says which of these happened, and the command that goes back: `gcloud run services update-traffic setout --region asia-south1 --to-revisions <revision>=100`. The image store keeps the newest 20 images, so a revision of the last 20 builds can take traffic again.
  - A run of an older commit than the one that serves (a re-run of an old deploy) stops before it builds.
- The model. Store the key once with `PROJECT_ID=my-project ./infra/secret.sh anthropic` (or `gemini`); the script tries the key with one free call and stores nothing when the provider refuses it. Once GitHub deploys are set up, the repository variables `MODEL_PROVIDER` and `MODEL_SPEND_CAP_USD` are the one place the model is chosen, because every push deploys with them:

  ```bash
  pbpaste | PROJECT_ID=my-project ./infra/secret.sh anthropic
  gh variable set MODEL_PROVIDER -R owner/name --body anthropic
  gh variable set MODEL_SPEND_CAP_USD -R owner/name --body <cap>
  gh workflow run deploy.yml -R owner/name --ref main
  ```

  Before GitHub deploys exist, deploy by hand with `MODEL_PROVIDER=anthropic MODEL_SPEND_CAP_USD=<cap> ./infra/deploy.sh`. A deploy by hand that would change the model a running service uses stops unless `MODEL_CHANGE_OK=1` is given.
- Other settings. `ANTHROPIC_MODEL`, `ANTHROPIC_EFFORT`, `GEMINI_MODELS`, `GEMINI_THINKING`, `RETENTION_DAYS`, `CHECKS_PER_IP_PER_HOUR`, `CHECKS_PER_DAY`, `TEXT_PER_DAY` and `STORED_PER_DAY` are passed to the service when they are set: as repository variables of the same names on GitHub, or in the environment by hand. One that is not set keeps the server's default. Each deploy sets all of them anew, so a value changed on the service by hand lasts until the next deploy.
- After the first deploy, deploy by hand only when GitHub cannot. A deploy by hand comes from your own history, so the workflow cannot tell whether the next push is newer, and does not check.
- The processor of the instance stays on between requests, because a unit check answers at once and reads the plate after the reply. An instance with no requests is billed until it stops, about 15 minutes after the last one.
- The service has run at https://setout-tk6vnrxuuq-el.a.run.app since 9 Dec 2026.

## Call it from an agent

Every entry point of the phone app is also a tool on an MCP server, over stdio and over HTTP at `/mcp`. Results are typed JSON (`structuredContent` with an output schema), with a one-line summary and the same JSON as text for clients that show only text. The newest tool is `check_unit_here`.

```bash
# stdio, for a client that starts the server as a child process
claude mcp add setout -- npm --prefix /path/to/setout run --silent mcp

# HTTP, against a running server
claude mcp add --transport http setout http://localhost:8080/mcp
```

Every result carries `sources` (the project record, the drawing fields, the photo with its region and SHA-256, the check, the drawing file). Every finding carries a `confidence_band`, a `basis` and a `handoff` when a person must look, and its `confidence` is null: the model's number is not passed on. A reading of a drawing and an answer about an element carry a `confidence`. `check_unit_here` needs no room name: the place comes from the printed floor sheet in the photo, by geometry, with no model call, and each part of its answer states its basis. Errors are structured too: a code a program can branch on and a plain message. With no model, or when the model fails, the draft from `draft_issue` or `daily_report` is a fixed template written by code, and the result says so. A check made with no model connected has no findings: `model_looked_at_photo` is false and `notice` says so. A check's `counts` give `need_a_person`, `not_assessed` and `no_difference`, which add up to `findings`.

[MCP.md](MCP.md) has each of the 13 tools, its arguments and a real example of its output.

## Repository

| Path | What |
|---|---|
| `shared/` | Code used by both sides: the frame generator, the demo site and its planted defects, findings and severity rules, the answer repair, the drawing reader's validation, the drawing generator, the pose solver and pattern refinement, the equipment and the buyer's records (`equipment.ts`, `records.ts`), place by position and the sample job (`place/`), and the unit check's comparison, proposals and words (`unit/`) |
| `server/` | Fastify API, the check pipeline (`check.ts`, `verify.ts`, `images.ts`), the model providers, the cost ledger and the spending cap (`ai/`), prompts, drafts, the drawing reader, storage, the MCP server (`mcp/`), the check from one photograph (`photo/`), the unit check (`unit/`) and the software renderer it draws the design with (`render/`) |
| `web/` | Vite + React + three.js app: simulated site, live view, model viewer, checks, project builder, printable sheets, the unit check and the buyer's records (`ui/unit/`), the scoreboard |
| `e2e/` | Playwright tests |
| `eval/` | Scripts that replay and score a check, show the strips the model is sent, test the drawing reader, and make the sample inputs; the case sets, the seal and the runner for the three builds, with [eval/README.md](../eval/README.md) as the guide |
| `scripts/` | `seal.ts`, which seals half of the test cases, and `serve-build.sh`, which starts a tagged build beside the working folder |
| `examples/` | A sample column layout drawing and four views of the simulated site, each with its QR sheet in view; the sample plant building (`plant-building/`): its pads, units and records as `job.json`, and two table stills |
| `docs/` | [How it works](how-it-works.md), [what was measured](measured.md), [the design, as built](DESIGN.md), [MCP guide](MCP.md), [demo shot list](demo-script.md) |
| `deck/` | The pitch deck as HTML, and scripts to take its screenshots and render it to PDF |
| `infra/` | Cloud Run scripts: deploy, store the key, test a deploy, set up GitHub |
