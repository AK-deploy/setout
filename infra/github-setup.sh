#!/usr/bin/env bash
# Let GitHub deploy this repository's main branch, once. Run it after the first deploy by hand.
#
#   PROJECT_ID=my-project GITHUB_REPO=owner/name ./infra/github-setup.sh
#
# No key is created or stored. GitHub's own identity token for a run of
# .github/workflows/deploy.yml on main of that one repository is exchanged for a deploy account
# (workload identity federation). That account may push images to this service's one image
# store, deploy this one service as the service's account, see that the model key exists, and
# nothing else: it holds no role on the project and cannot start a build. The image is built on
# GitHub's runner. Whoever can push to main of the repository can therefore change what the
# service runs.
#
# It then stores the names the workflow reads as repository variables (needs the gh CLI signed
# in to an account that administers the repository; that is checked before anything is changed).
# Safe to run again: a run takes away the grants an earlier version of this script gave and
# this one no longer needs.
set -euo pipefail
cd "$(dirname "$0")/.."
. infra/names.sh

: "${GITHUB_REPO:?Set GITHUB_REPO to owner/name}"
POOL="${WIF_POOL:-github-actions}"
PROVIDER="${WIF_PROVIDER:-setout-main}"
exists() { "$@" >/dev/null 2>&1; }

# The variables are written last, with gh. If gh may not write them, nothing is changed at all:
# cloud grants with no variables would leave a workflow that silently does nothing.
admin="$(gh api "repos/${GITHUB_REPO}" --jq .permissions.admin)" \
  || { echo "gh could not read ${GITHUB_REPO}. Sign in with: gh auth login" >&2; exit 1; }
[ "$admin" = true ] \
  || { echo "The gh account does not administer ${GITHUB_REPO}, so it cannot set repository variables. Nothing was changed." >&2; exit 1; }

# Names can be given away and taken by someone else; the numbers cannot. Both are checked.
repo_id="$(gh api "repos/${GITHUB_REPO}" --jq .id)"
owner_id="$(gh api "repos/${GITHUB_REPO}" --jq .owner.id)"
owner="${GITHUB_REPO%%/*}"
workflow="${GITHUB_REPO}/.github/workflows/deploy.yml@refs/heads/main"
# The subject of GitHub's token for a run on main. GitHub writes it in one of two ways: by name
# (repo:owner/name:...) or, for a repository set to the form that survives a rename, by name and
# number (repo:owner@id/name@id:...). The repository says which, so it is asked, not assumed. A job
# that names an environment gets another subject (...:environment:<name>): give it as WIF_SUBJECT
# if the deploy job ever does.
subject_prefix="$(gh api "repos/${GITHUB_REPO}/actions/oidc/customization/sub" --jq '.sub_claim_prefix // empty' 2>/dev/null || true)"
SUBJECT="${WIF_SUBJECT:-${subject_prefix:-repo:${GITHUB_REPO}}:ref:refs/heads/main}"
echo "Sign-in subject: ${SUBJECT}"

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

# True when the access policy on standard input (JSON) gives the member the role.
holds() {
  node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const p=JSON.parse(s||"{}");const[role,who]=process.argv.slice(1);process.exit((p.bindings||[]).some(b=>b.role===role&&(b.members||[]).includes(who))?0:1)})' "$1" "$2"
}
# Take a grant away if it is there, and say so. The words after the role and the member are the
# gcloud words that name what the grant is on, with `--` between the group and the resource:
#   drop <role> <member> iam service-accounts -- <account>
# The policy is read first and a read that fails stops the script: nothing is skipped silently.
drop() {
  local role="$1" who="$2" policy; shift 2
  local group=()
  while [ "$1" != -- ]; do group+=("$1"); shift; done
  shift
  policy="$(gcloud "${group[@]}" get-iam-policy "$@" --format=json)"
  if holds "$role" "$who" <<<"$policy"; then
    gcloud "${group[@]}" remove-iam-policy-binding "$@" --member "$who" --role "$role" >/dev/null
    echo "Removed ${role} from ${who} on ${group[*]} $1."
  fi
}

# What the deploy account may do: push images to this one store, deploy this one service as
# the service's account, and see that the model key exists.
gcloud artifacts repositories add-iam-policy-binding "$AR_REPO" --location "$REGION" --member "$member" --role roles/artifactregistry.writer >/dev/null
gcloud run services add-iam-policy-binding "$SERVICE" --region "$REGION" --member "$member" --role roles/run.developer >/dev/null
gcloud iam service-accounts add-iam-policy-binding "$RUN_SA" --member "$member" --role roles/iam.serviceAccountUser >/dev/null
for secret in "$ANTHROPIC_SECRET" "$GEMINI_SECRET"; do
  if exists gcloud secrets describe "$secret"; then
    gcloud secrets add-iam-policy-binding "$secret" --member "$member" --role roles/secretmanager.viewer >/dev/null
  fi
done

# What it may no longer do. Earlier, GitHub deploys started a Cloud Build: the deploy account
# held two roles on the whole project, could act as the build account and could write to the
# build's bucket. The image is now built on GitHub's runner, so all of that goes.
project_policy="$(gcloud projects get-iam-policy "$PROJECT_ID" --format=json)"
for role in roles/cloudbuild.builds.editor roles/serviceusage.serviceUsageConsumer; do
  if holds "$role" "$member" <<<"$project_policy"; then
    gcloud projects remove-iam-policy-binding "$PROJECT_ID" --member "$member" --role "$role" --condition=None >/dev/null
    echo "Removed ${role} from ${member} on the project ${PROJECT_ID}."
  fi
done
if exists gcloud iam service-accounts describe "$BUILD_SA"; then
  drop roles/iam.serviceAccountUser "$member" iam service-accounts -- "$BUILD_SA"
fi
if exists gcloud storage buckets describe "gs://${STAGING}"; then
  for role in roles/storage.objectCreator roles/storage.legacyBucketReader; do
    drop "$role" "$member" storage buckets -- "gs://${STAGING}"
  done
fi
# Writing to the store includes reading it.
drop roles/artifactregistry.reader "$member" artifacts repositories -- "$AR_REPO" --location "$REGION"

# Only GitHub's token for main of this repository may act as the deploy account: the binding
# names that one subject. An earlier version named every token of the pool that carried this
# repository's name, whichever provider of the pool had accepted it; that member goes.
gcloud iam service-accounts add-iam-policy-binding "$DEPLOY_SA" --role roles/iam.workloadIdentityUser \
  --member "principal://iam.googleapis.com/${pool_name}/subject/${SUBJECT}" >/dev/null
drop roles/iam.workloadIdentityUser "principalSet://iam.googleapis.com/${pool_name}/attribute.repository/${GITHUB_REPO}" iam service-accounts -- "$DEPLOY_SA"

# The variables, last: the workflow does nothing until GCP_PROJECT is set, so it is the last of all.
gh variable set GCP_REGION --repo "$GITHUB_REPO" --body "$REGION"
gh variable set GCP_WIF_PROVIDER --repo "$GITHUB_REPO" --body "${pool_name}/providers/${PROVIDER}"
gh variable set GCP_DEPLOY_SA --repo "$GITHUB_REPO" --body "$DEPLOY_SA"
gh variable list --repo "$GITHUB_REPO" --json name --jq '.[].name' | grep -qx MODEL_PROVIDER \
  || gh variable set MODEL_PROVIDER --repo "$GITHUB_REPO" --body none
gh variable set GCP_PROJECT --repo "$GITHUB_REPO" --body "$PROJECT_ID"

echo "Done. Pushes to main of ${GITHUB_REPO} now deploy ${SERVICE}."
echo "Wait two minutes before the first push or run: the permissions above take that long to spread, and a deploy started sooner is refused at sign-in."
echo "To use a model: store its key with infra/secret.sh, then set the repository variables"
echo "MODEL_PROVIDER (anthropic or gemini) and MODEL_SPEND_CAP_USD, and run the Deploy workflow."
echo "Those two variables are the one place the model is chosen: every push deploys with them."
