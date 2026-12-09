#!/usr/bin/env bash
# Start a tagged build beside the working folder, with the settings of the Round 1 run.
#
# Usual lines, from the top folder:
#   scripts/serve-build.sh round1 8913
#   scripts/serve-build.sh r2-start 8914
#   scripts/serve-build.sh final 8915
#
# Where the settings come from: measurement.md section 3, "To start an older build beside the working
# folder". Every build runs with the same ones, those of the Round 1 run, so that the three builds are
# asked under the same conditions:
#   HOST=127.0.0.1                          the build is reachable from this machine only
#   DATA_DIR=<worktree>/data-eval           each build keeps its own data
#   GEMINI_MODELS=gemini-3.5-flash          the one model of the run
#   LOOK_BATCH=16, SECOND_LOOK_BATCH=8      the batch sizes of the run
#   MODEL_CONCURRENCY=2                     the concurrency of the run
#   CHECKS_PER_IP_PER_HOUR=100000, CHECKS_PER_DAY=1000000   no limit gets in the way of a measured run
# The server is started with `npx tsx server/index.ts`, not `npm run dev:server`: a frozen build must not
# restart when a file changes.
#
# The caller's environment passes through untouched: GEMINI_API_KEY and, when set, MODEL_PROVIDER,
# MODEL_SPEND_CAP_USD, ANTHROPIC_API_KEY, ANTHROPIC_MODEL and ANTHROPIC_EFFORT. The script never prints a
# key and never takes one as an argument. The ports 8080, 5218 and 8799 are in use by someone else on
# this machine and are refused.
set -euo pipefail

usage() {
  echo "Usage: scripts/serve-build.sh <round1|r2-start|final> <port>" >&2
  echo "  port: a number from 1024 to 65535, not 8080, 5218 or 8799 (in use on this machine)" >&2
  echo "  Run it from the top folder. Example: scripts/serve-build.sh round1 8913" >&2
  exit 2
}

[ "$#" -eq 2 ] || usage
tag="$1"
port="$2"

case "$tag" in
  round1 | r2-start | final) ;;
  *) usage ;;
esac

case "$port" in
  '' | *[!0-9]*) usage ;;
esac
if [ "${#port}" -gt 5 ]; then usage; fi
port=$((10#$port))
if [ "$port" -lt 1024 ] || [ "$port" -gt 65535 ]; then usage; fi
case "$port" in
  8080 | 5218 | 8799) usage ;;
esac

if ! commit="$(git rev-parse --verify --quiet "$tag^{commit}")"; then
  echo "There is no tag $tag here. Fetch it first: git fetch <remote> tag $tag" >&2
  exit 1
fi

worktree="../setout-$tag"
if [ ! -e "$worktree" ]; then
  git worktree add "$worktree" "$tag"
fi
if [ "$(git -C "$worktree" rev-parse HEAD)" != "$commit" ]; then
  echo "The folder $worktree is not at the tag $tag: it is at $(git -C "$worktree" rev-parse --short HEAD), the tag is at $(git rev-parse --short "$commit"). Stopping: remove or fix that folder first." >&2
  exit 1
fi
worktree="$(cd "$worktree" && pwd)"

if [ ! -d "$worktree/node_modules" ]; then
  (cd "$worktree" && npm ci)
fi

models="gemini-3.5-flash"
if [ -n "${GEMINI_API_KEY:-}" ] || [ -n "${ANTHROPIC_API_KEY:-}" ]; then
  key_state="Model key: set"
else
  key_state="Model key: not set (place runs need none; structure and plates do)"
fi
echo "$tag $(git rev-parse --short "$commit") $(git show -s --format=%cI "$commit") port $port models $models. $key_state"

cd "$worktree"
# The server says this commit in /api/health; the measuring runner refuses a server that names another.
export APP_COMMIT="$commit"
exec env \
  PORT="$port" \
  HOST=127.0.0.1 \
  DATA_DIR="$PWD/data-eval" \
  GEMINI_MODELS="$models" \
  LOOK_BATCH=16 \
  SECOND_LOOK_BATCH=8 \
  MODEL_CONCURRENCY=2 \
  CHECKS_PER_IP_PER_HOUR=100000 \
  CHECKS_PER_DAY=1000000 \
  npx tsx server/index.ts
