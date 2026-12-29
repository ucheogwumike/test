#!/usr/bin/env bash
# Mirrors this repo's committed tree (HEAD) into the mobileApp/ subdirectory
# of the Reviel-Technologies-Inc/Reviel monorepo, directly on Development,
# then pulls and pushes that branch to origin. Fully automatic — nothing to
# review or push by hand.
#
# Run manually, or let the post-commit hook (scripts/install-sync-hook.sh)
# fire it after every commit here.
set -euo pipefail

# Git hooks run inside the calling git process's environment, which can
# carry GIT_DIR/GIT_WORK_TREE/GIT_INDEX_FILE pointing at *this* (source)
# repo. Those env vars override `-C <dir>` repo discovery, so every
# "destination" git command below could silently operate on the wrong
# repo — explains refs that mysteriously "don't exist" only when run via
# the post-commit hook, never when run by hand. Strip them before anything
# else runs.
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_OBJECT_DIRECTORY GIT_COMMON_DIR GIT_PREFIX 2>/dev/null || true

SRC="${SYNC_SRC:-/Users/ucheogwumike/Documents/test-v2}"
DST_REPO_ROOT="${SYNC_DST_REPO_ROOT:-/Users/ucheogwumike/Documents/Reviel}"
DST_SUBDIR="${SYNC_DST_SUBDIR:-mobileApp}"
DST_BRANCH="${SYNC_DST_BRANCH:-Development}"
DST_BASE_BRANCH="${SYNC_DST_BASE_BRANCH:-Development}"
DST_REMOTE="${SYNC_DST_REMOTE:-origin}"

DST="$DST_REPO_ROOT/$DST_SUBDIR"

log() { echo "[sync-to-mobileapp] $*"; }

if [ ! -e "$SRC/.git" ]; then
  log "source repo not found at $SRC, skipping"
  exit 0
fi
if [ ! -e "$DST_REPO_ROOT/.git" ]; then
  log "destination repo not found at $DST_REPO_ROOT, skipping"
  exit 0
fi

SRC_SHA="$(git -C "$SRC" rev-parse HEAD)"
SRC_SHORT="$(git -C "$SRC" rev-parse --short HEAD)"
SRC_SUBJECT="$(git -C "$SRC" log -1 --format=%s)"
SRC_BRANCH="$(git -C "$SRC" rev-parse --abbrev-ref HEAD)"

# Skip no-op reruns: if this exact source commit was already synced, don't
# create an empty/duplicate commit on the destination branch.
LAST_SYNCED_FILE="$DST_REPO_ROOT/.git/sync-to-mobileapp.last-synced-sha"
if [ -f "$LAST_SYNCED_FILE" ] && [ "$(cat "$LAST_SYNCED_FILE")" = "$SRC_SHA" ]; then
  log "already synced $SRC_SHORT, nothing to do"
  exit 0
fi

# Wrapped in a retry loop below: something external occasionally touches
# this repo's refs at exactly the wrong moment (ref lookups transiently
# fail, then succeed moments later on their own) — most likely a background
# git process (an editor's git integration doing an auto-fetch/gc, Spotlight
# indexing, etc.) racing with these commands rather than anything wrong with
# the repo itself. Retrying is cheaper than diagnosing that race precisely.
do_sync() {
  # Switch to (or create) the sync branch in the destination repo *before*
  # checking its status below — checking on whatever branch happened to be
  # checked out otherwise risks a false positive (mobileApp/ can look fully
  # untracked on a branch where it isn't tracked the same way).
  if git -C "$DST_REPO_ROOT" show-ref --verify --quiet "refs/heads/$DST_BRANCH"; then
    git -C "$DST_REPO_ROOT" checkout -q "$DST_BRANCH"
  else
    log "creating $DST_BRANCH off $DST_BASE_BRANCH"
    git -C "$DST_REPO_ROOT" checkout -q -b "$DST_BRANCH" "$DST_BASE_BRANCH"
  fi

  # Pick up anyone else's commits on this branch first, so our mirror commit
  # lands on top of the latest — avoids a non-fast-forward surprise at push
  # time below.
  git -C "$DST_REPO_ROOT" fetch -q "$DST_REMOTE" "$DST_BRANCH" || true
  if git -C "$DST_REPO_ROOT" show-ref --verify --quiet "refs/remotes/$DST_REMOTE/$DST_BRANCH"; then
    if ! git -C "$DST_REPO_ROOT" merge -q --no-edit "$DST_REMOTE/$DST_BRANCH"; then
      git -C "$DST_REPO_ROOT" merge --abort 2>/dev/null || true
      log "merge conflict pulling $DST_REMOTE/$DST_BRANCH — needs manual resolution, not retrying"
      return 2
    fi
  fi

  # Make sure mobileApp/ itself has no unrelated work in progress that this
  # would clobber — other parts of the monorepo (e.g. server/) are fine.
  if [ -n "$(git -C "$DST_REPO_ROOT" status --porcelain -- "$DST_SUBDIR")" ]; then
    log "$DST_SUBDIR has uncommitted changes, refusing to touch it:"
    git -C "$DST_REPO_ROOT" status --short -- "$DST_SUBDIR" | sed 's/^/[sync-to-mobileapp]   /'
    return 1
  fi

  # Selective mirror, NOT a full wipe-and-replace: only ever touch
  # destination paths this script itself previously wrote (tracked in
  # MANIFEST_FILE below). A plain `rm -rf mobileApp/` here — the original
  # approach — silently deletes anything a teammate committed directly to
  # mobileApp/ on the destination side (test-v2 never tracked it, so git
  # archive never reproduces it, so it just vanishes on the next sync). That
  # actually happened: a teammate's voice-reply feature, added straight to
  # Reviel's mobileApp/, got wiped out by this script and had to be manually
  # restored on top (see Reviel commit 9fb9275). Diffing against our own
  # manifest instead of the live directory means we only ever add/update
  # paths test-v2 provides and only ever remove paths we previously added
  # ourselves — anyone else's files in mobileApp/ are never touched, synced
  # or not. git archive still keeps secrets (.env, credentials.json,
  # release.keystore, ...) and generated output (node_modules, Pods, ...)
  # out, same as before — they were never tracked in the source repo, so
  # they never appear in the extracted tree regardless of this change.
  MANIFEST_FILE="$DST_REPO_ROOT/.git/sync-to-mobileapp.manifest"
  OLD_MANIFEST_SORTED="$(sort "$MANIFEST_FILE" 2>/dev/null || true)"

  EXTRACT_DIR="$DST_REPO_ROOT/.git/sync-to-mobileapp.tmp"
  WORKFLOWS_DIR="$DST_REPO_ROOT/.git/sync-to-mobileapp.tmp-workflows"
  rm -rf "$EXTRACT_DIR" "$WORKFLOWS_DIR"
  mkdir -p "$EXTRACT_DIR"
  git -C "$SRC" archive "$SRC_SHA" | tar -x -C "$EXTRACT_DIR"

  # GitHub Actions only ever reads workflows from the repo ROOT's
  # .github/workflows/ — a copy nested under mobileApp/ is invisible to it.
  # Relocate them (into a scratch dir for now), prefixed so they're
  # obviously this app's alongside whatever else the monorepo already runs.
  if [ -d "$EXTRACT_DIR/.github/workflows" ]; then
    mkdir -p "$WORKFLOWS_DIR"
    for f in "$EXTRACT_DIR"/.github/workflows/*; do
      mv "$f" "$WORKFLOWS_DIR/mobile-$(basename "$f")"
    done
  fi
  rm -rf "$EXTRACT_DIR/.github"

  NEW_MANIFEST_FILE="${MANIFEST_FILE}.new"
  : > "$NEW_MANIFEST_FILE"
  (cd "$EXTRACT_DIR" && find . -type f) | sed "s#^\\.#$DST_SUBDIR#" >> "$NEW_MANIFEST_FILE"
  if [ -d "$WORKFLOWS_DIR" ]; then
    (cd "$WORKFLOWS_DIR" && find . -type f) | sed 's#^\.#.github/workflows#' >> "$NEW_MANIFEST_FILE"
  fi
  sort -o "$NEW_MANIFEST_FILE" "$NEW_MANIFEST_FILE"

  # Paths we wrote last time that test-v2 no longer provides (deleted or
  # renamed there) — safe to remove since the manifest proves we added them.
  while IFS= read -r path; do
    [ -n "$path" ] && git -C "$DST_REPO_ROOT" rm -rq -f --ignore-unmatch -- "$path"
  done < <(comm -23 <(printf '%s\n' "$OLD_MANIFEST_SORTED") "$NEW_MANIFEST_FILE")

  # Write every current path into place.
  while IFS= read -r path; do
    [ -n "$path" ] || continue
    case "$path" in
      .github/workflows/*) from="$WORKFLOWS_DIR/${path#.github/workflows/}" ;;
      *)                    from="$EXTRACT_DIR/${path#"$DST_SUBDIR"/}" ;;
    esac
    to="$DST_REPO_ROOT/$path"
    mkdir -p "$(dirname "$to")"
    cp "$from" "$to"
  done < "$NEW_MANIFEST_FILE"

  rm -rf "$EXTRACT_DIR" "$WORKFLOWS_DIR"
  mv "$NEW_MANIFEST_FILE" "$MANIFEST_FILE"

  git -C "$DST_REPO_ROOT" add -A "$DST_SUBDIR" ".github/workflows"

  if git -C "$DST_REPO_ROOT" diff --cached --quiet; then
    log "no changes to sync from $SRC_SHORT"
    echo "$SRC_SHA" > "$LAST_SYNCED_FILE"
    return 0
  fi

  git -C "$DST_REPO_ROOT" commit -q -m "Sync mobileApp/ from test-v2@$SRC_SHORT

$SRC_SUBJECT

Mirrored from ucheogwumike/test branch '$SRC_BRANCH' commit $SRC_SHA.

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>"

  if ! git -C "$DST_REPO_ROOT" push -q "$DST_REMOTE" "$DST_BRANCH"; then
    log "push to $DST_REMOTE/$DST_BRANCH failed (likely raced with another push) — will retry"
    return 1
  fi

  echo "$SRC_SHA" > "$LAST_SYNCED_FILE"
  log "synced $SRC_SHORT -> $DST_BRANCH ($(git -C "$DST_REPO_ROOT" rev-parse --short HEAD)), pushed to $DST_REMOTE/$DST_BRANCH"
}

ATTEMPTS=3
for attempt in $(seq 1 "$ATTEMPTS"); do
  status=0
  do_sync || status=$?
  if [ "$status" -eq 0 ]; then
    exit 0
  fi
  if [ "$status" -eq 2 ]; then
    log "sync failed, needs manual resolution (not retrying)"
    exit 2
  fi
  if [ "$attempt" -lt "$ATTEMPTS" ]; then
    log "attempt $attempt/$ATTEMPTS failed, retrying in 2s..."
    sleep 2
  fi
done

log "sync failed after $ATTEMPTS attempts, see output above (commit was not affected)"
exit 1
