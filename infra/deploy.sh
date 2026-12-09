#!/usr/bin/env bash
# Deploy Setout to Google Cloud Run in Mumbai (asia-south1). Checks, pictures and projects are
# kept in a Cloud Storage bucket mounted as the data folder.
#
#   PROJECT_ID=my-project MODEL_PROVIDER=none ./infra/deploy.sh
#   PROJECT_ID=my-project MODEL_PROVIDER=anthropic MODEL_SPEND_CAP_USD=<cap> ./infra/deploy.sh
#   PROJECT_ID=my-project MODEL_PROVIDER=gemini MODEL_SPEND_CAP_USD=<cap> ./infra/deploy.sh
#
# In order:
#   1. Refuses unless the working tree is clean, so the image is exactly one commit.
#   2. Builds that commit with Cloud Build and pushes the image to Artifact Registry.
#   3. First deploy: creates the service, then tests it.
#      Later deploys: starts the new revision with no traffic under the tag "candidate", tests
#      it there with reads only, moves traffic to it only if that passes, then tests the live
#      address with one real check that it erases again (infra/smoke.sh).
#   4. Prints the revision and the command that rolls back.
#
# The model key is not passed here. Store it once with infra/secret.sh.
#
# GitHub runs this script on every push to main (.github/workflows/deploy.yml, set up once by
# infra/github-setup.sh) with DEPLOY_CI=true: nothing is asked, and only the build and the
# service are touched. By hand it also creates what is missing: the bucket, the image store
# and the accounts the service and the build run as. Safe to run again.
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
  echo "The working tree has changes that are not committed. Commit or stash them: the image is built from one commit." >&2
  exit 1
fi
COMMIT="$(git rev-parse HEAD)"
IMAGE="${REGION}-docker.pkg.dev/${PROJECT_ID}/${AR_REPO}/setout:${COMMIT:0:12}-$(date -u +%Y%m%dT%H%M%SZ)"

say() { printf '\n== %s\n' "$*"; }
summary() { if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then printf '%s\n' "$*" >>"$GITHUB_STEP_SUMMARY"; fi; }
exists() { "$@" >/dev/null 2>&1; }
service_json() { gcloud run services describe "$SERVICE" --region "$REGION" --format=json; }
# Reads one value out of the service description on stdin.
pick() { node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const d=JSON.parse(s);const t=d.status.traffic||[];const v={url:d.status.url,serving:(t.find(x=>x.percent===100)||{}).revisionName,latest:d.status.latestCreatedRevisionName,candidate:(t.find(x=>x.tag==="candidate")||{}).url}[process.argv[1]];process.stdout.write(v||"")})' "$1"; }

echo "Project ${PROJECT_ID}, region ${REGION}, service ${SERVICE}"
echo "Commit  ${COMMIT}"
echo "Model   ${MODEL_PROVIDER}${MODEL_SPEND_CAP_USD:+, at most \$${MODEL_SPEND_CAP_USD}}"
if [ "$CI_MODE" != true ] && [ "${YES:-}" != 1 ]; then
  read -r -p "Deploy this? [y/N] " answer
  [ "$answer" = y ] || [ "$answer" = Y ] || { echo "Nothing was deployed."; exit 1; }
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

say "Build ${IMAGE##*/}"
build_id="$(gcloud builds submit . --config infra/cloudbuild.yaml --substitutions "_IMAGE=${IMAGE}" \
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
      exit 1
      ;;
  esac
done
echo "Built."

ENV_VARS="DATA_DIR=/data,REGION=${REGION},MODEL_PROVIDER=${MODEL_PROVIDER},APP_COMMIT=${COMMIT}"
[ "$MODEL_PROVIDER" = none ] || ENV_VARS="${ENV_VARS},MODEL_SPEND_CAP_USD=${MODEL_SPEND_CAP_USD}"
deploy_args=(
  --image "$IMAGE" --region "$REGION" --service-account "$RUN_SA"
  # One instance at most: the hourly limits and the file store both assume a single writer.
  --memory 1Gi --cpu 1 --min-instances 0 --max-instances 1 --concurrency 20 --timeout 180
  --execution-environment gen2 --cpu-boost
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

if ! exists gcloud run services describe "$SERVICE" --region "$REGION"; then
  if [ "$CI_MODE" = true ]; then
    echo "The service does not exist yet. Make the first deploy by hand: ./infra/deploy.sh" >&2
    exit 1
  fi
  say "First deploy"
  gcloud run deploy "$SERVICE" "${deploy_args[@]}" --allow-unauthenticated --set-env-vars "$ENV_VARS"
  URL="$(service_json | pick url)"
  # The printed QR codes carry the service's own address, which exists only now.
  gcloud run services update "$SERVICE" --region "$REGION" --update-env-vars "PUBLIC_URL=${URL}" >/dev/null
  say "Test ${URL}"
  ./infra/smoke.sh "$URL" --commit "$COMMIT"
  echo
  echo "Deployed: ${URL}"
  echo "Print the QR sheets from ${URL}/sheets/<project> so the codes carry this address."
  exit 0
fi

before="$(service_json)"
URL="$(pick url <<<"$before")"
PREV="$(pick serving <<<"$before")"
rollback="gcloud run services update-traffic ${SERVICE} --region ${REGION} --to-revisions ${PREV}=100"

say "Candidate, with no traffic"
gcloud run deploy "$SERVICE" "${deploy_args[@]}" --set-env-vars "${ENV_VARS},PUBLIC_URL=${URL}" --no-traffic --tag candidate
after="$(service_json)"
CANDIDATE="$(pick latest <<<"$after")"
CANDIDATE_URL="$(pick candidate <<<"$after")"

say "Test the candidate ${CANDIDATE}"
if ! ./infra/smoke.sh "$CANDIDATE_URL" --read-only --commit "$COMMIT"; then
  echo "The candidate failed its test. Traffic stays on ${PREV}." >&2
  summary "**Not deployed.** Candidate \`${CANDIDATE}\` of \`${COMMIT:0:12}\` failed its test. Traffic stays on \`${PREV}\`."
  exit 1
fi

say "Move traffic to ${CANDIDATE}"
gcloud run services update-traffic "$SERVICE" --region "$REGION" --to-revisions "${CANDIDATE}=100" >/dev/null

say "Test ${URL}"
if ! ./infra/smoke.sh "$URL" --commit "$COMMIT"; then
  echo "The live address failed its test after traffic moved. To go back:" >&2
  echo "  ${rollback}" >&2
  summary "**Deployed, but the live test failed.** Revision \`${CANDIDATE}\` of \`${COMMIT:0:12}\` has the traffic. To go back: \`${rollback}\`"
  exit 1
fi

echo
echo "Deployed: ${URL}"
echo "Revision: ${CANDIDATE} (before: ${PREV})"
echo "To go back: ${rollback}"
summary "**Deployed \`${COMMIT:0:12}\`** as revision \`${CANDIDATE}\` (before: \`${PREV}\`). To go back: \`${rollback}\`"
