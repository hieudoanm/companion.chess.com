#!/usr/bin/env bash
set -euo pipefail

# Trigger the "Train Models" workflow (.github/workflows/train-models.yaml)
# on GitHub's ubuntu runners — downloads each matrix player's archive,
# trains the policy+value net (CPU), then runs the arena round-robin.
# The player list lives in the workflow's strategy.matrix; it cannot be
# overridden from here.

REPO="hieudoanm/companion.chess.com"
WORKFLOW="train-models.yaml"

ts() { date '+%Y-%m-%dT%H:%M:%S%z'; }

log()   { printf '[%s] [INFO ] %s\n' "$(ts)" "$*"; }
warn()  { printf '[%s] [WARN ] %s\n' "$(ts)" "$*" >&2; }
error() { printf '[%s] [ERROR] %s\n' "$(ts)" "$*" >&2; }
die()   { error "$*"; exit 1; }

SAMPLE="400000"
EPOCHS="4"
GAMES="40"
TEMPERATURE="1.0"
MCTS="64"
TIME_CONTROL="rapid"
COLLECT_TITLES="true"
TITLES_LIMIT="0"
TITLES_DELAY="0.4"
WATCH=0
BRANCH="master"

usage() {
  cat <<'EOF'
Usage: train.sh [options]

Dispatch the Train Models workflow on GitHub Actions (ubuntu runners).

Options:
  --sample N         reservoir sample size, 0 = all positions (default: 400000)
  --epochs N         training epochs (default: 4)
  --games N          arena series length per pair (default: 40)
  --temperature T    match sampling temperature, 0 = deterministic (default: 1.0)
  --mcts N           PUCT MCTS sims per move, 0 = off (default: 64)
  --time-control TC  bullet | blitz | rapid (default: rapid)
  --titles           collect chess.com titled players into docslite (default: on)
  --no-titles        skip titled-player collection
  --titles-limit N   max titled players per title, 0 = all (default: 0)
  --titles-delay S   seconds between chess.com API requests (default: 0.4)
  --branch NAME      ref to dispatch on (default: master)
  --watch            follow the run with `gh run watch`
  -h, --help         show this help

Requires: gh CLI authenticated (`gh auth login`).
EOF
}

while [ $# -gt 0 ]; do
  case "$1" in
    --sample)        SAMPLE="$2"; shift 2 ;;
    --epochs)        EPOCHS="$2"; shift 2 ;;
    --games)         GAMES="$2"; shift 2 ;;
    --temperature)   TEMPERATURE="$2"; shift 2 ;;
    --mcts)          MCTS="$2"; shift 2 ;;
    --time-control)  TIME_CONTROL="$2"; shift 2 ;;
    --titles)        COLLECT_TITLES="true"; shift ;;
    --no-titles)     COLLECT_TITLES="false"; shift ;;
    --titles-limit)  TITLES_LIMIT="$2"; shift 2 ;;
    --titles-delay)  TITLES_DELAY="$2"; shift 2 ;;
    --branch)        BRANCH="$2"; shift 2 ;;
    --watch)         WATCH=1; shift ;;
    -h|--help)       usage; exit 0 ;;
    *)               die "unknown option: $1 (try --help)" ;;
  esac
done

command -v gh >/dev/null 2>&1 || die "gh CLI not found — https://cli.github.com"
gh auth status >/dev/null 2>&1 || die "gh not authenticated — run: gh auth login"

case "$TIME_CONTROL" in
  bullet|blitz|rapid) ;;
  *) die "--time-control must be bullet, blitz, or rapid" ;;
esac

log "dispatching $WORKFLOW on $REPO@$BRANCH"
log "  sample=$SAMPLE epochs=$EPOCHS games=$GAMES temperature=$TEMPERATURE mcts=$MCTS time-control=$TIME_CONTROL collect-titles=$COLLECT_TITLES"

gh workflow run "$WORKFLOW" \
  --repo "$REPO" \
  --ref "$BRANCH" \
  -f "sample=$SAMPLE" \
  -f "epochs=$EPOCHS" \
  -f "games=$GAMES" \
  -f "temperature=$TEMPERATURE" \
  -f "mcts=$MCTS" \
  -f "time-control=$TIME_CONTROL" \
  -f "collect-titles=$COLLECT_TITLES" \
  -f "titles-limit=$TITLES_LIMIT" \
  -f "titles-delay=$TITLES_DELAY"

# the run appears in the list within a few seconds — grab its id
RUN_ID=""
for _ in $(seq 1 15); do
  sleep 2
  RUN_ID=$(gh run list --repo "$REPO" --workflow "$WORKFLOW" \
    --branch "$BRANCH" --limit 1 --json databaseId \
    --jq '.[0].databaseId' 2>/dev/null || true)
  [ -n "$RUN_ID" ] && [ "$RUN_ID" != "null" ] && break
done

if [ -z "$RUN_ID" ] || [ "$RUN_ID" = "null" ]; then
  warn "could not detect the new run id — check:"
  warn "  gh run list --repo $REPO --workflow $WORKFLOW"
  exit 0
fi

URL="https://github.com/$REPO/actions/runs/$RUN_ID"
log "run started: $URL"

if [ "$WATCH" -eq 1 ]; then
  gh run watch "$RUN_ID" --repo "$REPO" --exit-status
else
  log "watch it with: gh run watch $RUN_ID --repo $REPO"
fi
