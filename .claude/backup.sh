#!/usr/bin/env bash
# ============================================================
# Auto-Backup Script — called by Claude Code PostToolUse hook
# Also usable manually: bash .claude/backup.sh "描述信息"
# ============================================================
set -e

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_DIR"

# Check if git is initialized (worktree: .git is a file, regular repo: .git is a dir)
if [ ! -d ".git" ] && [ ! -f ".git" ]; then
  echo "[backup] No git repo found, skipping."
  exit 0
fi

TIMESTAMP=$(date '+%Y-%m-%d %H:%M:%S')
MESSAGE="${1:-auto-backup: $TIMESTAMP}"

# Stage all changes
git add -A

# Only commit if there are staged changes
if git diff --cached --quiet; then
  echo "[backup] No changes to backup at $TIMESTAMP"
  exit 0
fi

git commit -m "$MESSAGE"
echo "[backup] ✓ Backup committed at $TIMESTAMP — $(git rev-parse --short HEAD)"
