#!/usr/bin/env bash
# Update a running Swarm stack to the newest published backend image: find the newest `sha-<commit>` tag on GHCR,
# show what is new since the running image (change list in the image, see changes.sh), take the cross-host deployment
# lock (lock.sh), write the tag into the env file (TODO_IMAGE_TAG), run the migration job with the new image
# (scripts/swarm-deploy.sh, which takes the lock over), then watch the rolling update and the readiness check.
# Deployment lock: checked before the confirmation (who holds it, since when, what to do; an orphaned lock can be released
# after typing "freigeben", never with --yes) and taken after it; after the wait the script checks again whether the env
# file changed, the tag is live already or (after UPDATE_RECHECK_AFTER seconds, default 60) a newer tag exists.
# If swarm-deploy.sh fails, the env file is restored from its .bak copy.
#
# Usage: deploy/swarm/update.sh [options]
#   --env-file FILE   stack variables (default: ./.env, else stack.env next to this script)
#   --tag TAG         use this tag (e.g. sha-6c074f7 or 0.1.0) instead of looking up the newest sha- tag
#   --stack NAME      stack name (default: todo)
#   --dry-run         only show what would happen and what is new (no file change, no docker calls)
#   --force           also redeploy when the tag did not change
#   --yes             do not ask for confirmation
#   --channel NAME    newest tag to follow: edge (default, every main build) or latest (release builds)
#   --plain           no dialogs (whiptail/dialog) even in a terminal; the confirmation is one line
#
# Output (lib-ui.sh): "Was ist neu" lists Breaking changes first (red, bold), then migrations/manual steps (yellow), then
# new things (green); errors are red. NO_COLOR or an output that is not a terminal gives plain text without escape codes.
# There is exactly one confirmation, with or without Breaking changes. In a terminal with whiptail or dialog it is a
# scrollable dialog with the list (and a menu for the version); otherwise one line.
#
# How the newest tag is found: the Docker workflow pushes `edge` (newest main build) together with `sha-<commit>`
# on every push to main (and `latest`/semver tags for v* tags). The sha- tag whose digest equals `edge` is the newest
# build. It is found in constant time via the image label org.opencontainers.image.revision (verified against the
# digest of `edge`); comparing all tags is only a fallback. Needs curl and docker.
# Back up the database first (scripts/backup-db.sh, docs/BETRIEB.md).
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=lib-ui.sh
. "$SCRIPT_DIR/lib-ui.sh"
ui_init
STACK=todo
STACK_SET=0
ENV_FILE=""
TAG=""
DRY=0
FORCE=0
YES=0
FOLLOW_TAG=edge
WAIT_SECONDS=600
RECHECK_AFTER="${UPDATE_RECHECK_AFTER:-60}"

while [ $# -gt 0 ]; do
  case "$1" in
    --env-file) ENV_FILE="${2:?missing value for --env-file}"; shift 2 ;;
    --tag) TAG="${2:?missing value for --tag}"; shift 2 ;;
    --stack) STACK="${2:?missing value for --stack}"; STACK_SET=1; shift 2 ;;
    --dry-run) DRY=1; shift ;;
    --force) FORCE=1; shift ;;
    --yes|-y) YES=1; shift ;;
    --channel) FOLLOW_TAG="${2:?missing value for --channel}"; shift 2 ;;
    --plain) UI_PLAIN=1; shift ;;
    -h|--help) sed -n '2,29p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "unknown option: $1 (see --help)" >&2; exit 64 ;;
  esac
done
[[ "$STACK" =~ ^[a-z][a-z0-9-]*$ ]] || { echo "invalid stack name: $STACK" >&2; exit 64; }
case "$FOLLOW_TAG" in edge|latest) ;; *) echo "invalid channel: $FOLLOW_TAG (edge or latest)" >&2; exit 64 ;; esac

START_TIME=$(date +%s)
elapsed() { local t=$(( $(date +%s) - START_TIME )); printf '%02d:%02d' $((t / 60)) $((t % 60)); }
say() { printf '[%s] %s\n' "$(elapsed)" "$*"; }
STEP=0; STEPS=6
step() { STEP=$((STEP + 1)); printf '\n[%s] %s%s\n' "$(elapsed)" "$(ui_bold "$(printf '== Step %d/%d: %s' "$STEP" "$STEPS" "$*")")" "$(ui_step_bar "$STEP" "$STEPS")"; }
die() { printf '%s\n' "$(ui_err "[$(elapsed)] error: $*")" >&2; exit 1; }
need() { command -v "$1" >/dev/null 2>&1 || die "$1 is required"; }
need curl
[ "$DRY" = 1 ] || need docker

if [ -z "$ENV_FILE" ]; then
  if [ -f ./.env ]; then ENV_FILE=./.env
  elif [ -f "$SCRIPT_DIR/stack.env" ]; then ENV_FILE="$SCRIPT_DIR/stack.env"
  else die "no .env or stack.env found; pass --env-file"; fi
fi
[ -f "$ENV_FILE" ] || die "env file not found: $ENV_FILE"

# setup.sh records the stack name as TODO_STACK; --stack wins.
if [ "$STACK_SET" = 0 ]; then
  env_stack="$(sed -n 's/^TODO_STACK=//p' "$ENV_FILE" | tail -n 1 | tr -d "\"'")"
  if [ -n "$env_stack" ]; then STACK="$env_stack"; fi
  [[ "$STACK" =~ ^[a-z][a-z0-9-]*$ ]] || die "invalid stack name: $STACK"
fi

# Image repository: ghcr.io/magicalwig34653/todo-backend (the same name as in stack.yaml).
# shellcheck source=lib.sh
. "$SCRIPT_DIR/lib.sh"
# shellcheck source=changes.sh
. "$SCRIPT_DIR/changes.sh"
# shellcheck source=lock.sh
. "$SCRIPT_DIR/lock.sh"
IMAGE_BASE="$(stack_image_base)"
[ -n "$IMAGE_BASE" ] || die "cannot read the ghcr.io image name from stack.yaml"
REPO="${IMAGE_BASE#ghcr.io/}"
env_tag() { local t; t="$(sed -n 's/^TODO_IMAGE_TAG=//p' "$ENV_FILE" | tail -n 1 | tr -d "\"'")"; printf '%s' "${t:-latest}"; }
CURRENT_TAG="$(env_tag)"
CURRENT_IMAGE="${IMAGE_BASE}:${CURRENT_TAG}"

step "Find the newest image tag"
TAG_FROM_LOOKUP=0
if [ -z "$TAG" ]; then
  find_newest_sha_tag; TAG_FROM_LOOKUP=1
else
  say "Using the tag from --tag: ${TAG}"
fi

# Terminal with whiptail/dialog: choose the newest tag or type another one (no menu with --tag, --yes, --dry-run, --plain).
if [ "$TAG_FROM_LOOKUP" = 1 ] && [ "$YES" = 0 ] && [ "$DRY" = 0 ] && ui_dialog_tool >/dev/null; then
  ui_menu "Version wählen" "Läuft: ${CURRENT_TAG} (Stack ${STACK})" Neuester "${TAG} (empfohlen)" Anderer "Tag selbst eingeben" \
    || { echo "Aborted."; exit 1; }
  if [ "$UI_OUT" = Anderer ]; then
    ui_input "Tag" "Image-Tag eingeben (z. B. sha-6c074f7 oder 0.1.0)" "$TAG" || { echo "Aborted."; exit 1; }
    [[ "$UI_OUT" =~ ^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$ ]] || die "invalid tag: ${UI_OUT}"
    TAG="$UI_OUT"; TAG_FROM_LOOKUP=0
  fi
fi

NEW_IMAGE="${IMAGE_BASE}:${TAG}"
echo "Stack:     ${STACK}"
echo "Env file:  ${ENV_FILE}"
echo "Current:   ${CURRENT_IMAGE}"
echo "New:       ${NEW_IMAGE}"

# Tag the backend runs now (empty in a dry run or without the service).
LIVE_TAG=""
if [ "$DRY" = 0 ]; then LIVE_TAG="$(running_backend_tag "${STACK}_backend")"; fi
[ -z "$LIVE_TAG" ] || echo "Live:      ${STACK}_backend runs ${LIVE_TAG}"
if [ "$TAG" = "$CURRENT_TAG" ] && [ "$FORCE" = 0 ]; then
  if [ -n "$LIVE_TAG" ] && [ "$LIVE_TAG" != "$TAG" ]; then
    echo "Die Env-Datei nennt schon ${TAG}, ${STACK}_backend läuft aber mit ${LIVE_TAG} (z. B. nach einem abgebrochenen Update). Das Update wird ausgeführt."
  else
    echo "Already on the newest tag. Nothing to do (use --force to redeploy anyway)."
    exit 0
  fi
elif [ "$LIVE_TAG" = "$TAG" ] && [ "$FORCE" = 0 ]; then
  echo "${STACK}_backend läuft bereits mit ${TAG}; nichts zu tun. Die Env-Datei nennt noch ${CURRENT_TAG}."
  echo "Zum Angleichen (mit erneuter Migration und Rollout): update.sh --tag ${TAG} --force"
  exit 0
fi

# Deployment lock: an existing one is explained; an orphaned one can be released after typing "freigeben" (never with
# --yes). Returns only when the lock was released, otherwise the run ends here, before anything is changed.
handle_existing_lock() {
  local answer
  lock_report update
  if [ "$LOCK_STATE" = orphan ]; then
    if [ "$YES" = 1 ]; then
      echo "Mit --yes wird keine Sperre freigegeben. Nach Prüfung: docker config rm ${LOCK_ID} (oder update.sh ohne --yes starten)."
    else
      printf 'Verwaiste Sperre %s jetzt freigeben? Zum Freigeben „freigeben“ eintippen, alles andere bricht ab: ' "$LOCK_ID"
      read -r answer || answer=""
      if [ "$answer" = freigeben ]; then
        # Removed by id: if the lock was replaced meanwhile, the new one stays.
        docker config rm "$LOCK_ID" >/dev/null || die "Freigabe fehlgeschlagen; die Sperre wurde inzwischen ersetzt oder entfernt. update.sh neu starten."
        say "Sperre ${LOCK_ID} freigegeben."
        return 0
      fi
    fi
  fi
  echo "Aborted."
  exit 1
}
LOCK_HELD=0; LOCK_HANDED=0; TAG_WRITTEN=0; DEPLOYED=0
on_exit() {
  if [ "$TAG_WRITTEN" = 1 ] && [ "$DEPLOYED" = 0 ] && [ -f "${ENV_FILE}.bak" ]; then
    cat "${ENV_FILE}.bak" > "$ENV_FILE"
    ui_err "[$(elapsed)] Env-Datei aus ${ENV_FILE}.bak zurückgespielt (TODO_IMAGE_TAG=$(env_tag)); es wurde nichts ausgerollt oder das Deploy ist gescheitert." >&2; echo >&2
  fi
  if [ "$LOCK_HELD" = 1 ] && [ "$LOCK_HANDED" = 0 ]; then lock_release_own || true; fi
}
if [ "$DRY" = 0 ]; then
  trap on_exit EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM
  if lock_read; then handle_existing_lock; fi
fi
# What is new: the change list the CI put into the new image (public registry, no GitHub token), from the running
# revision on (its label, else its sha- tag). Without a list the update goes on.
WHATS_NEW_TEXT=""
show_whats_new() {
  local config list running=""
  [ -n "${TOKEN:-}" ] || TOKEN="$(registry_token 2>/dev/null || true)"
  config="$(image_config_of "$TAG" 2>/dev/null || true)"
  if ! list="$(changes_from_config "$config")"; then
    echo "Was ist neu: keine Änderungsliste im Image ${NEW_IMAGE} (das Update geht trotzdem weiter)."
    return 0
  fi
  local from="${LIVE_TAG:-$CURRENT_TAG}"
  config="$(image_config_of "$from" 2>/dev/null || true)"
  running="$(revision_in_config "$config")"
  if [ -z "$running" ] && [[ "$from" =~ ^sha-[0-9a-f]{7,40}$ ]]; then running="${from#sha-}"; fi
  local shown; shown="$(print_changes "$list" "$running")"
  # In the dialog (no colours) the groups get their own banners: Breaking, then what has to be done by hand (Migration,
  # Handgriff), then the news.
  WHATS_NEW_TEXT="Was ist neu (${from} -> ${TAG}):"$'\n'"$(printf '%s\n' "$shown" | awk '
    /^  - [Bb][Rr][Ee][Aa][Kk][Ii][Nn][Gg]:/ { b[++nb] = "  !! " substr($0, 5); next }
    /^  - ([Mm]igration|[Hh]andgriff):/ { m[++nm] = "  >> " substr($0, 5); next }
    /^  - / { o[++no] = $0; next }
    { n[++nn] = $0 }
    END {
      for (i = 1; i <= nn; i++) print n[i]
      if (nb) { print ""; print "!!! ACHTUNG: BREAKING CHANGES (vor dem Update lesen) !!!"; for (i = 1; i <= nb; i++) print b[i] }
      if (nm) { print ""; print "=== VON HAND NÖTIG (Migration / Handgriff) ==="; for (i = 1; i <= nm; i++) print m[i] }
      if ((nb || nm) && no) { print ""; print "--- NEU: ---" }
      for (i = 1; i <= no; i++) print o[i]
    }')"
  ui_bold "Was ist neu (${from} -> ${TAG}):"; echo
  printf '%s\n' "$shown" | ui_changes
}
echo
show_whats_new || echo "Was ist neu: keine Änderungsliste im Image ${NEW_IMAGE} (das Update geht trotzdem weiter)."
echo

if [ "$DRY" = 1 ]; then
  echo "Dry run: would set TODO_IMAGE_TAG=${TAG}, run the migration job, then roll ${STACK}_backend."
  exit 0
fi

step "Confirm"
ASKED_AT=$(date +%s)
if [ "$YES" = 0 ]; then
  # The one confirmation (Breaking changes are only highlighted above, never asked separately).
  ui_review_confirm "Update ${STACK}: ${LIVE_TAG:-$CURRENT_TAG} -> ${TAG}" "${WHATS_NEW_TEXT:-Keine Änderungsliste.}" \
    "Datenbank gesichert? Update auf ${TAG} starten?" 'Database backed up? Continue with the update? [y/N] ' || { echo "Aborted."; exit 1; }
else
  say "Confirmation skipped (--yes)."
fi

step "Take the deployment lock and check again"
if ! lock_acquire update.sh "$TAG"; then
  lock_read || die "could not create the deployment lock $(lock_name): ${LOCK_ERR}"
  handle_existing_lock
  lock_acquire update.sh "$TAG" || die "could not create the deployment lock $(lock_name) after the release: ${LOCK_ERR}"
fi
LOCK_HELD=1
say "Deploy-Sperre $(lock_name) gehalten."
# Things may have changed while the confirmation waited.
[ "$(env_tag)" = "$CURRENT_TAG" ] || die "Die Env-Datei wurde während der Bestätigung geändert: TODO_IMAGE_TAG ist jetzt $(env_tag) (vorher ${CURRENT_TAG}). Nichts geändert; update.sh neu starten."
LIVE_NOW="$(running_backend_tag "${STACK}_backend")"
if [ "$LIVE_NOW" = "$TAG" ] && [ "$LIVE_NOW" != "$LIVE_TAG" ] && [ "$FORCE" = 0 ]; then
  say "${STACK}_backend läuft inzwischen bereits mit ${TAG} (ein anderer Deploy war schneller). Nichts geändert."
  exit 0
fi
if [ "$TAG_FROM_LOOKUP" = 1 ] && [ $(( $(date +%s) - ASKED_AT )) -ge "$RECHECK_AFTER" ]; then
  NEWEST="$(find_newest_sha_tag >/dev/null 2>&1 && printf '%s' "$TAG")" || NEWEST=""
  if [ -z "$NEWEST" ]; then say "Neuester Tag nach der Wartezeit nicht prüfbar (Registry); es bleibt bei ${TAG}."
  elif [ "$NEWEST" != "$TAG" ]; then die "Während der Bestätigung kam ein neuerer Tag: ${NEWEST} (bestätigt war ${TAG}). Nichts geändert; update.sh neu starten."
  else say "Nach der Wartezeit geprüft: ${TAG} ist weiter der neueste Tag."; fi
fi

step "Write the new tag into ${ENV_FILE}"
cp "$ENV_FILE" "${ENV_FILE}.bak"
TAG_WRITTEN=1
TMP="$(mktemp "${ENV_FILE}.XXXXXX")"
awk -v tag="$TAG" 'BEGIN{done=0} /^TODO_IMAGE_TAG=/ {print "TODO_IMAGE_TAG=" tag; done=1; next} {print} END{if(!done) print "TODO_IMAGE_TAG=" tag}' "$ENV_FILE" > "$TMP"
cat "$TMP" > "$ENV_FILE"; rm -f "$TMP"
say "Wrote TODO_IMAGE_TAG=${TAG} (backup: ${ENV_FILE}.bak)."

step "Migrate and start the rolling update (scripts/swarm-deploy.sh)"
# Only the env file counts for the public URL; a PUBLIC_BASE_URL exported in the caller's shell (e.g. for another app) must not leak in.
unset PUBLIC_BASE_URL
set -a
# shellcheck disable=SC1090
. "$ENV_FILE"
set +a
export TODO_IMAGE_TAG="$TAG" STACK TODO_DEPLOY_LOCK_TOKEN="$LOCK_TOKEN"
# swarm-deploy.sh takes the lock over (same token) and releases it, or keeps it while a migration state is uncertain.
LOCK_HANDED=1
"$SCRIPT_DIR/../../scripts/swarm-deploy.sh" || die "scripts/swarm-deploy.sh failed (exit $?)."
DEPLOYED=1

step "Watch the rollout and check the result"
BACKEND="${STACK}_backend"
wait_for_rollout "$BACKEND" "$WAIT_SECONDS"
wait_for_pinned_rollout "${BACKEND}-pinned" "$WAIT_SECONDS"
docker service ps "$BACKEND" --filter desired-state=running --format 'table {{.Name}}\t{{.Node}}\t{{.Image}}\t{{.CurrentState}}'

BASE_URL="${PUBLIC_BASE_URL:-${RP_ORIGIN:-}}"
if [ -n "$BASE_URL" ]; then
  say "GET ${BASE_URL%/}/health/ready -> $(curl -fsS "${BASE_URL%/}/health/ready" 2>&1 || echo 'not ready yet')"
else
  say "Neither PUBLIC_BASE_URL nor RP_ORIGIN is set in the env file; skipping the readiness check."
fi
say "$(ui_ok "Done in $(elapsed).")"
