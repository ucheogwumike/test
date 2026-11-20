#!/usr/bin/env bash
# Installs a post-commit hook in this repo that runs sync-to-mobileapp.sh
# after every commit. Hooks live under .git/hooks, which git doesn't track,
# so this needs to be re-run once per clone/worktree.
set -euo pipefail

REPO_DIR="$(dirname "${BASH_SOURCE[0]}")"
HOOK="$(git -C "$REPO_DIR" rev-parse --git-path hooks/post-commit)"
mkdir -p "$(dirname "$HOOK")"

cat > "$HOOK" <<'EOF'
#!/usr/bin/env bash
# Installed by scripts/install-sync-hook.sh — fires the mobileApp mirror
# after every commit. Never blocks the commit itself (always exits 0).
"$(git rev-parse --show-toplevel)/scripts/sync-to-mobileapp.sh" || \
  echo "[sync-to-mobileapp] sync failed, see output above (commit was not affected)"
exit 0
EOF

chmod +x "$HOOK"
echo "Installed post-commit hook at $HOOK"
