#!/usr/bin/env bash
# Deploy Setout to Google Cloud Run in Mumbai (asia-south1). Checks, pictures and projects are
# kept in a Cloud Storage bucket mounted as the data folder.
#
#   PROJECT_ID=my-project MODEL_PROVIDER=none ./infra/deploy.sh
#   PROJECT_ID=my-project MODEL_PROVIDER=anthropic MODEL_SPEND_CAP_USD=<cap> ./infra/deploy.sh
#   PROJECT_ID=my-project MODEL_PROVIDER=gemini MODEL_SPEND_CAP_USD=<cap> ./infra/deploy.sh
#
# In order:
#   1. Refuses unless the working tree is clean, and builds the image from the commit itself
#      (git archive HEAD), never from this folder, so the image is exactly one commit.
#   2. Builds: by hand with Cloud Build, as the build account; on GitHub with docker on the
#      runner. Either way the image is pushed to Artifact Registry.
#   3. First deploy: creates the service, then tests it.
#      Later deploys: starts the new revision with no traffic under the tag "candidate", tests
#      it there with reads and one write that it erases again (infra/smoke.sh), and moves
#      traffic to it only if that passes. Then the same test runs against the live address; if
#      that fails, traffic is moved back to where it was. The tag "candidate" is taken off as
#      soon as traffic has moved, and whenever the script stops early.
#   4. Prints the revision and the command that goes back.
#
# The model key is not passed here. Store it once with infra/secret.sh.
#
# Other settings of the server are passed on when they are set in the environment, and left at
# the server's default when they are not: ANTHROPIC_MODEL, ANTHROPIC_EFFORT, GEMINI_MODELS,
# GEMINI_THINKING, RETENTION_DAYS, CHECKS_PER_IP_PER_HOUR, CHECKS_PER_DAY, TEXT_PER_DAY,
# STORED_PER_DAY. Every deploy sets all of the service's settings anew: one that was passed
# last time and is not passed now goes back to its default.
#
# GitHub runs this script on every push to main (.github/workflows/deploy.yml, set up once by
# infra/github-setup.sh) with DEPLOY_CI=true: nothing is asked, only the image and the service
# are touched, and a run that would put an older commit over the one that serves now stops.
# There the repository variables MODEL_PROVIDER and MODEL_SPEND_CAP_USD are the one place the
# model is chosen. By hand the script also creates what is missing: the bucket, the image
# store and the accounts the service and the build run as; and it stops before changing the
# model the service runs with unless MODEL_CHANGE_OK=1 is given. Safe to run again.
#
# Needs the gcloud CLI signed in to an account that may create those, billing on the project,
# and Node 20 or later for the test.
set -euo pipefail
cd "$(dirname "$0")/.."
. infra/names.sh

: "${MODEL_PROVIDER:?Set MODEL_PROVIDER to anthropic, gemini or none}"
SECRET=""
case "$MODEL_PROVIDER" in
  none) ;;
  anthropic) SECRET="$ANTHROPIC_SECRET"; KEY_NAME=ANTHROPIC_API_KEY ;;
  gemini) SECRET="$GEMINI_SECRET"; KEY_NAME=GEMINI_API_KEY ;;
  *) echo "MODEL_PROVIDER must be anthropic, gemini or none, got \"${MODEL_PROVIDER}\"" >&2; exit 1 ;;
esac
if [ "$MODEL_PROVIDER" != none ]; then
  : "${MODEL_SPEND_CAP_USD:?Set MODEL_SPEND_CAP_USD to the most, in US dollars, the model may cost}"
fi
CI_MODE="${DEPLOY_CI:-false}"

if [ -n "$(git status --porcelain)" ]; then
  echo "The working tree has changes that are not committed. Commit or stash them: the image is built from the commit, so they would not be in it." >&2
  exit 1
fi
COMMIT="$(git rev-parse HEAD)"
IMAGE="${REGION}-docker.pkg.dev/${PROJECT_ID}/${AR_REPO}/setout:${COMMIT:0:12}-$(date -u +%Y%m%dT%H%M%SZ)"

# The settings of the server that are passed on when the environment holds them (server/config.ts reads each).
SETTINGS=(ANTHROPIC_MODEL ANTHROPIC_EFFORT GEMINI_MODELS GEMINI_THINKING RETENTION_DAYS CHECKS_PER_IP_PER_HOUR CHECKS_PER_DAY TEXT_PER_DAY STORED_PER_DAY)

say() { printf '\n== %s\n' "$*"; }
summary() { if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then printf '%s\n' "$*" >>"$GITHUB_STEP_SUMMARY"; fi; }
exists() { "$@" >/dev/null 2>&1; }
service_json() { gcloud run services describe "$SERVICE" --region "$REGION" --format=json; }
# Reads one value out of the service description on stdin:
#   url        the service's address
#   serving    the one revision with all the traffic; nothing when traffic is split
#   back       where traffic is now, as update-traffic takes it: rev=percent[,rev=percent]
#   latest     the newest revision
#   candidate  the address of the tag "candidate"
#   provider   MODEL_PROVIDER as the service was last deployed with
pick() { node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const d=JSON.parse(s);const t=d.status.traffic||[];const env=(((d.spec||{}).template||{}).spec||{}).containers?.[0]?.env||[];const v={url:d.status.url,serving:(t.find(x=>x.percent===100)||{}).revisionName,back:t.filter(x=>x.percent>0&&x.revisionName).map(x=>x.revisionName+"="+x.percent).join(","),latest:d.status.latestCreatedRevisionName,candidate:(t.find(x=>x.tag==="candidate")||{}).url,provider:(env.find(e=>e.name==="MODEL_PROVIDER")||{}).value}[process.argv[1]];process.stdout.write(v||"")})' "$1"; }

# What is left to undo when the script ends, however it ends.
STAGE=before      # before | candidate | moved | served: how far the deploy got
TAGGED=false      # whether the tag "candidate" may be on a revision
SAID=false        # whether the run's summary already holds a line about how this run ended
PREV=""
BACK=""
src=""
finish() {
  local code=$?
  trap - EXIT
  [ -z "$src" ] || rm -rf "$src"
  if [ "$TAGGED" = true ]; then
    # A candidate that is not serving must not keep a public address of its own with the data mounted.
    gcloud run services update-traffic "$SERVICE" --region "$REGION" --remove-tags candidate >/dev/null 2>&1 \
      || echo "The tag \"candidate\" could not be taken off. Take it off with: gcloud run services update-traffic ${SERVICE} --region ${REGION} --remove-tags candidate" >&2
  fi
  if [ "$code" -ne 0 ] && [ "$SAID" != true ]; then
    case "$STAGE" in
      before) summary "**Not deployed.** The script stopped before a candidate of \`${COMMIT:0:12}\` was started (exit ${code}). Nothing serving was changed." ;;
      candidate) summary "**Not deployed.** The candidate of \`${COMMIT:0:12}\` could not be started or tested (exit ${code}). Traffic stays on \`${PREV:-where it was}\`." ;;
      moved) summary "**Stopped after traffic was moved** to the revision of \`${COMMIT:0:12}\` (exit ${code}), before its live test ended.${BACK:+ To go back: \`gcloud run services update-traffic ${SERVICE} --region ${REGION} --to-revisions ${BACK}\`}" ;;
    esac
  fi
  exit "$code"
}
trap finish EXIT

echo "Project ${PROJECT_ID}, region ${REGION}, service ${SERVICE}"
echo "Commit  ${COMMIT}"
echo "Model   ${MODEL_PROVIDER}${MODEL_SPEND_CAP_USD:+, at most \$${MODEL_SPEND_CAP_USD}}"
for v in "${SETTINGS[@]}"; do
  if [ -n "${!v:-}" ]; then echo "Setting ${v}=${!v}"; fi
done
if [ "$CI_MODE" != true ] && [ "${YES:-}" != 1 ]; then
  read -r -p "Deploy this? [y/N] " answer
  [ "$answer" = y ] || [ "$answer" = Y ] || { echo "Nothing was deployed."; SAID=true; exit 1; }
fi

if [ "$CI_MODE" != true ]; then
  say "What the service needs"
  gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
    secretmanager.googleapis.com storage.googleapis.com logging.googleapis.com

  # The service runs as its own account, which may use the data bucket and read the model key.
  exists gcloud iam service-accounts describe "$RUN_SA" \
    || gcloud iam service-accounts create "${RUN_SA%%@*}" --display-name="Setout service"
  exists gcloud storage buckets describe "gs://${BUCKET}" \
    || gcloud storage buckets create "gs://${BUCKET}" --location="$REGION" --uniform-bucket-level-access --public-access-prevention
  # Erased means gone: the bucket keeps no copy of a deleted object. Said here, so it does not
  # rest on the default of the day (which keeps deleted objects for a week).
  gcloud storage buckets update "gs://${BUCKET}" --clear-soft-delete >/dev/null
  gcloud storage buckets add-iam-policy-binding "gs://${BUCKET}" --member="serviceAccount:${RUN_SA}" --role=roles/storage.objectUser >/dev/null
  if [ -n "$SECRET" ]; then
    exists gcloud secrets describe "$SECRET" \
      || { echo "The key is not stored yet. Run: PROJECT_ID=${PROJECT_ID} ./infra/secret.sh ${MODEL_PROVIDER}" >&2; exit 1; }
    gcloud secrets add-iam-policy-binding "$SECRET" --member="serviceAccount:${RUN_SA}" --role=roles/secretmanager.secretAccessor >/dev/null
  fi

  # Images, with old ones deleted by the policy in infra/ar-cleanup.json.
  exists gcloud artifacts repositories describe "$AR_REPO" --location "$REGION" \
    || gcloud artifacts repositories create "$AR_REPO" --repository-format=docker --location "$REGION" --description="Setout images"
  gcloud artifacts repositories set-cleanup-policies "$AR_REPO" --location "$REGION" --policy=infra/ar-cleanup.json --no-dry-run >/dev/null

  # The build runs as its own account, which may push images here, read the uploaded source
  # and write its log, and nothing else. Uploaded source is deleted after a week.
  exists gcloud iam service-accounts describe "$BUILD_SA" \
    || gcloud iam service-accounts create "${BUILD_SA%%@*}" --display-name="Setout build"
  if ! exists gcloud storage buckets describe "gs://${STAGING}"; then
    gcloud storage buckets create "gs://${STAGING}" --location="$REGION" --uniform-bucket-level-access --public-access-prevention
    lifecycle="$(mktemp)"
    echo '{"rule":[{"action":{"type":"Delete"},"condition":{"age":7}}]}' >"$lifecycle"
    gcloud storage buckets update "gs://${STAGING}" --lifecycle-file="$lifecycle" >/dev/null
    rm -f "$lifecycle"
  fi
  gcloud storage buckets add-iam-policy-binding "gs://${STAGING}" --member="serviceAccount:${BUILD_SA}" --role=roles/storage.objectViewer >/dev/null
  gcloud artifacts repositories add-iam-policy-binding "$AR_REPO" --location "$REGION" --member="serviceAccount:${BUILD_SA}" --role=roles/artifactregistry.writer >/dev/null
  gcloud projects add-iam-policy-binding "$PROJECT_ID" --member="serviceAccount:${BUILD_SA}" --role=roles/logging.logWriter --condition=None >/dev/null
fi

# Is there a service yet? Only "it cannot be found" means a first deploy; any other failure to
# read it (no permission, no network) stops the script and is shown.
FIRST=false
if ! described="$(gcloud run services describe "$SERVICE" --region "$REGION" --format='value(metadata.name)' 2>&1)"; then
  case "$described" in
    *"annot find"*|*NOT_FOUND*|*"ot found"*|*"could not be found"*) FIRST=true ;;
    *) echo "The service ${SERVICE} could not be read:" >&2; echo "$described" >&2; exit 1 ;;
  esac
fi
if [ "$FIRST" = true ] && [ "$CI_MODE" = true ]; then
  echo "The service does not exist yet. Make the first deploy by hand: ./infra/deploy.sh" >&2
  exit 1
fi

URL=""
if [ "$FIRST" != true ]; then
  before="$(service_json)"
  URL="$(pick url <<<"$before")"
  PREV="$(pick serving <<<"$before")"
  BACK="$(pick back <<<"$before")"

  if [ "$CI_MODE" = true ]; then
    # A run of an older commit (a re-run of an old deploy) must not go over a newer one that serves.
    serving="$(curl -fsS --max-time 60 --retry 3 --retry-delay 5 --retry-all-errors "$URL/api/health" \
      | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{process.stdout.write(String(JSON.parse(s).commit||""))})')" || serving=""
    if [ -z "$serving" ]; then
      echo "The commit that serves now could not be read from ${URL}/api/health, so this deploy is not checked against it."
    elif [ "$serving" = "$COMMIT" ]; then
      echo "The service already runs ${COMMIT:0:12}. It is deployed again, with the settings above."
    elif ! git cat-file -e "${serving}^{commit}" 2>/dev/null; then
      echo "The commit that serves now, ${serving:0:12}, is not in this repository's history (a deploy by hand), so this deploy is not checked against it."
    elif ! git merge-base --is-ancestor "$serving" HEAD; then
      echo "Not deployed: this would go back from ${serving:0:12}, which serves now, to ${COMMIT:0:12}, which does not contain it. Run the Deploy workflow on the newest commit of main instead." >&2
      summary "**Not deployed.** \`${COMMIT:0:12}\` does not contain \`${serving:0:12}\`, which serves now: this run would have gone back to an older commit."
      SAID=true
      exit 1
    fi
  else
    # By hand: the model is not changed in passing. With GitHub deploys set up, the repository
    # variables decide it, and the next push would set it back.
    now_provider="$(pick provider <<<"$before")"
    if [ -n "$now_provider" ] && [ "$now_provider" != none ] && [ "$now_provider" != "$MODEL_PROVIDER" ] && [ "${MODEL_CHANGE_OK:-}" != 1 ]; then
      echo "The service runs with MODEL_PROVIDER=${now_provider}; this deploy would set ${MODEL_PROVIDER}." >&2
      echo "If that is meant, run again with MODEL_CHANGE_OK=1. Where GitHub deploys are set up, change the repository variables MODEL_PROVIDER and MODEL_SPEND_CAP_USD instead: every push deploys with them." >&2
      exit 1
    fi
  fi
fi

say "Build ${IMAGE##*/}"
# The source of the image is the commit, unpacked into a folder of its own: a file that git
# ignores (a local .env, a stray node_modules) cannot get into the image.
src="$(mktemp -d)"
git archive HEAD | tar -x -C "$src"
if [ "$CI_MODE" = true ]; then
  # On GitHub the image is built on the runner and pushed: the deploy account may write to
  # this one image store and holds no right to start a build in the project.
  gcloud auth configure-docker "${REGION}-docker.pkg.dev" --quiet
  docker build -t "$IMAGE" "$src"
  docker push "$IMAGE"
else
  build_id="$(gcloud builds submit "$src" --config infra/cloudbuild.yaml --substitutions "_IMAGE=${IMAGE}" \
    --service-account "projects/${PROJECT_ID}/serviceAccounts/${BUILD_SA}" \
    --gcs-source-staging-dir "gs://${STAGING}/source" --async --format='value(id)')"
  echo "Cloud Build ${build_id}"
  while :; do
    status="$(gcloud builds describe "$build_id" --format='value(status)')"
    case "$status" in
      SUCCESS) break ;;
      QUEUED|WORKING|PENDING) sleep 10 ;;
      *)
        echo "The build ended as ${status}. Its log: $(gcloud builds describe "$build_id" --format='value(logUrl)')" >&2
        gcloud builds log "$build_id" 2>/dev/null | tail -40 >&2 || true
        summary "**Not deployed.** The build of \`${COMMIT:0:12}\` ended as ${status}."
        SAID=true
        exit 1
        ;;
    esac
  done
fi
rm -rf "$src"
src=""
echo "Built."

# Every setting of the service, set anew on each deploy. The pairs are joined with "@" (the
# "^@^" in front tells gcloud so), because a list of models holds commas.
ENV_VARS="DATA_DIR=/data@REGION=${REGION}@MODEL_PROVIDER=${MODEL_PROVIDER}@APP_COMMIT=${COMMIT}"
if [ "$MODEL_PROVIDER" != none ]; then ENV_VARS="${ENV_VARS}@MODEL_SPEND_CAP_USD=${MODEL_SPEND_CAP_USD}"; fi
for v in "${SETTINGS[@]}"; do
  if [ -n "${!v:-}" ]; then
    case "${!v}" in *@*) echo "${v} holds an \"@\", which this script cannot pass on." >&2; exit 1 ;; esac
    ENV_VARS="${ENV_VARS}@${v}=${!v}"
  fi
done
deploy_args=(
  --image "$IMAGE" --region "$REGION" --service-account "$RUN_SA"
  # One instance at most: the hourly limits and the file store both assume a single writer.
  --memory 1Gi --cpu 1 --min-instances 0 --max-instances 1 --concurrency 20 --timeout 180
  # The processor stays on between requests while the instance lives: a unit check answers at
  # once and reads the plate after the reply is sent, which needs the processor then.
  --execution-environment gen2 --cpu-boost --no-cpu-throttling
  # The image runs as the user node (id 1000); a mounted bucket belongs to root unless told.
  --add-volume "name=data,type=cloud-storage,bucket=${BUCKET},mount-options=uid=1000;gid=1000"
  --add-volume-mount "volume=data,mount-path=/data"
  --startup-probe "httpGet.path=/api/health,initialDelaySeconds=1,periodSeconds=3,timeoutSeconds=2,failureThreshold=40"
)
if [ -n "$SECRET" ]; then
  deploy_args+=(--set-secrets "${KEY_NAME}=${SECRET}:latest")
else
  deploy_args+=(--clear-secrets)
fi

if [ "$FIRST" = true ]; then
  say "First deploy"
  gcloud run deploy "$SERVICE" "${deploy_args[@]}" --allow-unauthenticated --set-env-vars "^@^${ENV_VARS}"
  URL="$(service_json | pick url)"
  # The printed QR codes carry the service's own address, which exists only now.
  gcloud run services update "$SERVICE" --region "$REGION" --update-env-vars "PUBLIC_URL=${URL}" >/dev/null
  say "Test ${URL}"
  ./infra/smoke.sh "$URL" --commit "$COMMIT" --provider "$MODEL_PROVIDER"
  STAGE=served
  echo
  echo "Deployed: ${URL}"
  echo "Print the QR sheets from ${URL}/sheets/<project> so the codes carry this address."
  exit 0
fi

if [ -n "$BACK" ]; then
  rollback="gcloud run services update-traffic ${SERVICE} --region ${REGION} --to-revisions ${BACK}"
else
  rollback=""
  echo "No revision holds traffic now, so there is nothing this deploy could go back to."
fi

say "Candidate, with no traffic"
STAGE=candidate
TAGGED=true
gcloud run deploy "$SERVICE" "${deploy_args[@]}" --set-env-vars "^@^${ENV_VARS}@PUBLIC_URL=${URL}" --no-traffic --tag candidate
after="$(service_json)"
CANDIDATE="$(pick latest <<<"$after")"
CANDIDATE_URL="$(pick candidate <<<"$after")"
[ -n "$CANDIDATE_URL" ] || { echo "The candidate has no address of its own: the tag \"candidate\" is not on any revision." >&2; exit 1; }

say "Test the candidate ${CANDIDATE}"
# The whole test, the write too: it uses a session of its own, asks no model and erases what
# it stored, so it is safe while the revision before still serves.
if ! ./infra/smoke.sh "$CANDIDATE_URL" --commit "$COMMIT" --provider "$MODEL_PROVIDER"; then
  echo "The candidate failed its test. Traffic stays on ${PREV:-where it was}." >&2
  summary "**Not deployed.** Candidate \`${CANDIDATE}\` of \`${COMMIT:0:12}\` failed its test. Traffic stays on \`${PREV:-where it was}\`."
  SAID=true
  exit 1
fi

say "Move traffic to ${CANDIDATE}"
gcloud run services update-traffic "$SERVICE" --region "$REGION" --to-revisions "${CANDIDATE}=100" >/dev/null
STAGE=moved
# The candidate's own address is not needed any more.
gcloud run services update-traffic "$SERVICE" --region "$REGION" --remove-tags candidate >/dev/null
TAGGED=false

say "Test ${URL}"
if ! ./infra/smoke.sh "$URL" --commit "$COMMIT" --provider "$MODEL_PROVIDER"; then
  SAID=true
  if [ -z "$rollback" ]; then
    echo "The live address failed its test after traffic moved, and there is no revision to go back to." >&2
    summary "**Deployed, but the live test failed**, and there was no revision to go back to. Revision \`${CANDIDATE}\` of \`${COMMIT:0:12}\` has the traffic."
    exit 1
  fi
  echo "The live address failed its test after traffic moved. Going back: ${rollback}" >&2
  if $rollback >/dev/null; then
    if ./infra/smoke.sh "$URL" --read-only; then answers="and it answers"; else answers="but it did not pass a read test either"; fi
    echo "Traffic is back on ${BACK}, ${answers}." >&2
    summary "**Not deployed: moved back.** Revision \`${CANDIDATE}\` of \`${COMMIT:0:12}\` failed the test of the live address, so traffic was moved back to \`${BACK}\`, ${answers}."
  else
    echo "Traffic could not be moved back. To go back: ${rollback}" >&2
    summary "**Deployed, but the live test failed, and traffic could not be moved back.** Revision \`${CANDIDATE}\` of \`${COMMIT:0:12}\` has the traffic. To go back: \`${rollback}\`"
  fi
  exit 1
fi
STAGE=served

echo
echo "Deployed: ${URL}"
echo "Revision: ${CANDIDATE} (before: ${PREV:-${BACK:-none}})"
if [ -n "$rollback" ]; then echo "To go back: ${rollback}"; fi
summary "**Deployed \`${COMMIT:0:12}\`** as revision \`${CANDIDATE}\` (before: \`${PREV:-${BACK:-none}}\`).${rollback:+ To go back: \`${rollback}\`}"
