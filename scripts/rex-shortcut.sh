#!/usr/bin/env bash
set -euo pipefail

# Reads the current clipboard and opens a Rex terminal panel running ezdict.
# Bind this script to a global shortcut in Raycast, Hammerspoon, skhd, or macOS Shortcuts.

EZDICT_BIN="${EZDICT_BIN:-$(command -v ezdict || true)}"
if [ -z "$EZDICT_BIN" ]; then
  ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
  if [ -x "$ROOT_DIR/dist/ezdict" ]; then
    EZDICT_BIN="$ROOT_DIR/dist/ezdict"
  else
    echo "ezdict binary not found. Run 'bun run build' or install ezdict into PATH." >&2
    exit 1
  fi
fi

exec "$EZDICT_BIN" --rex "$@"
