#!/usr/bin/env bash
# Let GitHub deploy this repository's main branch, once. Run it after the first deploy by hand.
#
#   PROJECT_ID=my-project GITHUB_REPO=owner/name ./infra/github-setup.sh
#
# No key is created or stored. GitHub's own identity token for a run of
# .github/workflows/deploy.yml on main of that one repository is exchanged for a deploy account
# (workload identity federation). That account may start a build as the build account, deploy
# this one service as the service's account, and nothing else. Whoever can push to main of the
# repository can therefore change what the service runs.
#
# It then stores the names the workflow reads as repository variables (needs the gh CLI signed
# in to an account that administers the repository). Safe to run again.
set -euo pipefail
cd "$(dirname "$0")/.."
. infra/names.sh

: "${GITHUB_REPO:?Set GITHUB_REPO to owner/name}"
POOL="${WIF_POOL:-github-actions}"
PROVIDER="${WIF_PROVIDER:-setout-main}"
exists() { "$@" >/dev/null 2>&1; }

# Names can be given away and taken by someone else; the numbers cannot. Both are checked.
repo_id="$(gh api "repos/${GITHUB_REPO}" --jq .id)"
owner_id="$(gh api "repos/${GITHUB_REPO}" --jq .owner.id)"
owner="${GITHUB_REPO%%/*}"
workflow="${GITHUB_REPO}/.github/workflows/deploy.yml@refs/heads/main"

exists gcloud run services describe "$SERVICE" --region "$REGION" \
  || { echo "Service ${SERVICE} does not exist yet. Deploy once by hand first: ./infra/deploy.sh" >&2; exit 1; }

gcloud services enable iamcredentials.googleapis.com sts.googleapis.com iam.googleapis.com
number="$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')"
pool_name="projects/${number}/locations/global/workloadIdentityPools/${POOL}"

exists gcloud iam workload-identity-pools describe "$POOL" --location global \
  || gcloud iam workload-identity-pools create "$POOL" --location global --display-name="GitHub Actions"

mapping="google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.ref=assertion.ref"
condition="assertion.repository=='${GITHUB_REPO}' && assertion.repository_id=='${repo_id}'"
condition+=" && assertion.repository_owner=='${owner}' && assertion.repository_owner_id=='${owner_id}'"
condition+=" && assertion.ref=='refs/heads/main' && assertion.workflow_ref=='${workflow}'"
flags=(--location global --workload-identity-pool "$POOL" --attribute-mapping "$mapping" --attribute-condition "$condition")
if exists gcloud iam workload-identity-pools providers describe "$PROVIDER" --location global --workload-identity-pool "$POOL"; then
  gcloud iam workload-identity-pools providers update-oidc "$PROVIDER" "${flags[@]}" >/dev/null
else
  gcloud iam workload-identity-pools providers create-oidc "$PROVIDER" "${flags[@]}" \
    --issuer-uri https://token.actions.githubusercontent.com --display-name="${GITHUB_REPO##*/} main" >/dev/null
fi

exists gcloud iam service-accounts describe "$DEPLOY_SA" \
  || gcloud iam service-accounts create "${DEPLOY_SA%%@*}" --display-name="Setout deploys from GitHub"
member="serviceAccount:${DEPLOY_SA}"

# Start a build, and only as the build account.
for role in roles/cloudbuild.builds.editor roles/serviceusage.serviceUsageConsumer; do
  gcloud projects add-iam-policy-binding "$PROJECT_ID" --member "$member" --role "$role" --condition=None >/dev/null
done
gcloud iam service-accounts add-iam-policy-binding "$BUILD_SA" --member "$member" --role roles/iam.serviceAccountUser >/dev/null
for role in roles/storage.objectCreator roles/storage.legacyBucketReader; do
  gcloud storage buckets add-iam-policy-binding "gs://${STAGING}" --member "$member" --role "$role" >/dev/null
done
# Deploy this one service, as the service's account, from images in this one store.
gcloud run services add-iam-policy-binding "$SERVICE" --region "$REGION" --member "$member" --role roles/run.developer >/dev/null
gcloud iam service-accounts add-iam-policy-binding "$RUN_SA" --member "$member" --role roles/iam.serviceAccountUser >/dev/null
gcloud artifacts repositories add-iam-policy-binding "$AR_REPO" --location "$REGION" --member "$member" --role roles/artifactregistry.reader >/dev/null
for secret in "$ANTHROPIC_SECRET" "$GEMINI_SECRET"; do
  if exists gcloud secrets describe "$secret"; then
    gcloud secrets add-iam-policy-binding "$secret" --member "$member" --role roles/secretmanager.viewer >/dev/null
  fi
done
# Only tokens the provider above accepted for this repository may act as the deploy account.
gcloud iam service-accounts add-iam-policy-binding "$DEPLOY_SA" --role roles/iam.workloadIdentityUser \
  --member "principalSet://iam.googleapis.com/${pool_name}/attribute.repository/${GITHUB_REPO}" >/dev/null

gh variable set GCP_PROJECT --repo "$GITHUB_REPO" --body "$PROJECT_ID"
gh variable set GCP_REGION --repo "$GITHUB_REPO" --body "$REGION"
gh variable set GCP_WIF_PROVIDER --repo "$GITHUB_REPO" --body "${pool_name}/providers/${PROVIDER}"
gh variable set GCP_DEPLOY_SA --repo "$GITHUB_REPO" --body "$DEPLOY_SA"
gh variable list --repo "$GITHUB_REPO" --json name --jq '.[].name' | grep -qx MODEL_PROVIDER \
  || gh variable set MODEL_PROVIDER --repo "$GITHUB_REPO" --body none

echo "Done. Pushes to main of ${GITHUB_REPO} now deploy ${SERVICE}."
echo "To use a model: store its key with infra/secret.sh, then set the repository variables"
echo "MODEL_PROVIDER (anthropic or gemini) and MODEL_SPEND_CAP_USD, and push or run the workflow."
