#!/usr/bin/env bash
# ============================================================
# Backup Management — list, restore, diff, tag versions
# Usage: bash .claude/backup-manage.sh <command> [args...]
# ============================================================
set -e

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_DIR"

if [ ! -d ".git" ]; then
  echo "❌ No git repository found. Run this from the project root."
  exit 1
fi

cmd="${1:-help}"
shift 2>/dev/null || true

case "$cmd" in

  list|ls)
    echo ""
    echo "📋 Backup History"
    echo "═══════════════════════════════════════════════════════════════"
    git log --oneline --decorate --format="%C(yellow)%h%C(reset) | %C(cyan)%ad%C(reset) | %C(green)%an%C(reset) | %s" --date=format:"%Y-%m-%d %H:%M" | head -50
    echo ""
    echo "Total backups: $(git rev-list --count HEAD 2>/dev/null || echo 0)"
    ;;

  status|st)
    echo ""
    echo "📊 Backup Status"
    echo "═══════════════════════════════════════════════════════════════"
    echo "Current version:  $(git rev-parse --short HEAD)"
    echo "Total backups:    $(git rev-list --count HEAD 2>/dev/null || echo 0)"
    echo "Last backup:      $(git log -1 --format='%ad — %s' --date=format:'%Y-%m-%d %H:%M' 2>/dev/null || echo 'None')"
    echo ""
    if ! git diff --quiet 2>/dev/null || ! git diff --cached --quiet 2>/dev/null; then
      echo "⚠️  Uncommitted changes exist — run 'bash .claude/backup.sh' to back them up."
      git status --short
    else
      echo "✅ Working tree is clean — everything is backed up."
    fi
    echo ""
    ;;

  restore|revert)
    TARGET="${1:-HEAD~1}"
    if [ -z "$1" ]; then
      echo "Usage: bash .claude/backup-manage.sh restore <commit-hash>"
      echo "       Use 'list' to see available versions."
      echo "       Defaulting to previous version: $TARGET"
      echo ""
    fi
    echo "⚠️  About to restore files to version: $TARGET"
    echo "    Current changes will be placed in a safety commit first."
    read -p "    Continue? (y/n) " -n 1 -r
    echo ""
    if [[ $REPLY =~ ^[Yy]$ ]]; then
      # Safety: commit current state before reverting
      if ! git diff --quiet 2>/dev/null || ! git diff --cached --quiet 2>/dev/null; then
        git add -A
        git commit -m "safety-save before restore to $TARGET" || true
      fi
      git checkout "$TARGET" -- .
      echo "✅ Files restored to version $TARGET"
      echo "   Run 'git checkout main' to return to the latest version if needed."
    else
      echo "   Cancelled."
    fi
    ;;

  diff|d)
    A="${1:-HEAD~1}"
    B="${2:-HEAD}"
    echo "📊 Diff: $A → $B"
    echo "═══════════════════════════════════════════════════════════════"
    git diff --stat "$A" "$B"
    echo ""
    echo "--- Detailed changes ---"
    git diff "$A" "$B"
    ;;

  tag|label)
    TAG_NAME="$1"
    if [ -z "$TAG_NAME" ]; then
      echo "Usage: bash .claude/backup-manage.sh tag <name>"
      echo "       Give the current version a memorable name (e.g., 'before-refactor')"
      exit 1
    fi
    git tag -a "$TAG_NAME" -m "Manual tag: $TAG_NAME at $(date '+%Y-%m-%d %H:%M')"
    echo "✅ Tagged current version as '$TAG_NAME'"
    ;;

  info|show)
    TARGET="${1:-HEAD}"
    echo "📦 Backup Info: $TARGET"
    echo "═══════════════════════════════════════════════════════════════"
    git log "$TARGET" -1 --format="Commit:  %H%nAuthor:  %an%nDate:    %ad%nMessage: %s%n%nChanged files:" --date=format:"%Y-%m-%d %H:%M:%S"
    git diff-tree --no-commit-id --name-status -r "$TARGET" 2>/dev/null
    ;;

  safety-save|save)
    MESSAGE="${1:-manual-safety-save: $(date '+%Y-%m-%d %H:%M:%S')}"
    bash "$(dirname "$0")/backup.sh" "$MESSAGE"
    ;;

  help|--help|-h)
    echo ""
    echo "🛡️  Code Backup System — Management Commands"
    echo "═══════════════════════════════════════════════════════════════"
    echo "  list (ls)          — Show backup history (last 50)"
    echo "  status (st)        — Show current backup status"
    echo "  restore <hash>     — Restore files to a specific version"
    echo "  diff [a] [b]       — Show diff between two versions"
    echo "  tag <name>         — Give current version a memorable label"
    echo "  info [hash]        — Show details of a backup version"
    echo "  safety-save [msg]  — Manually create a backup right now"
    echo "  help               — Show this help"
    echo ""
    echo "Auto-backup: enabled (triggers on every Edit/Write)"
    echo "Script location: .claude/backup.sh  (auto)  .claude/backup-manage.sh (manual)"
    echo ""
    ;;

  *)
    echo "Unknown command: '$cmd'. Run 'bash .claude/backup-manage.sh help' for usage."
    exit 1
    ;;

esac
