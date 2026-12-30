#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

mkdir -p assets

FREEZE_BIN="$(command -v freeze || true)"
if [ -z "$FREEZE_BIN" ] && [ -x "$HOME/go/bin/freeze" ]; then
  FREEZE_BIN="$HOME/go/bin/freeze"
fi

if [ -z "$FREEZE_BIN" ]; then
  echo "charmbracelet/freeze not found." >&2
  echo "Install it via: brew install charmbracelet/tap/freeze" >&2
  echo "            or: go install github.com/charmbracelet/freeze@latest" >&2
  exit 1
fi

EZDICT_BIN="$ROOT_DIR/dist/ezdict"
if [ ! -x "$EZDICT_BIN" ]; then
  bun run build
fi

FREEZE_ARGS=(
  --theme catppuccin-mocha
  --window
  --padding 24,28,24,28
  --margin 18
  --border.radius 12
  --shadow.blur 20
  --shadow.y 8
  --font.size 14
  --line-height 1.32
)

rm -f assets/preview.png assets/preview-zh.png assets/preview-vocab.png

# Combined hero preview showing automatic language detection & bidirectional flip (EN -> ES, then ES -> EN)
cat > /tmp/ezdict-preview-auto.sh <<EOF
#!/usr/bin/env bash
printf '\033[38;2;137;180;250m❯\033[0m \033[1mezdict no cap\033[0m\n'
"$EZDICT_BIN" --demo 'no cap' --color
printf '\n\033[38;2;137;180;250m❯\033[0m \033[1mezdict no mames\033[0m\n'
"$EZDICT_BIN" --demo 'no mames' --color
EOF
chmod +x /tmp/ezdict-preview-auto.sh

"$FREEZE_BIN" \
  --execute "bash /tmp/ezdict-preview-auto.sh" \
  --output assets/preview-auto.png \
  --width 960 \
  "${FREEZE_ARGS[@]}"

rm -f /tmp/ezdict-preview-auto.sh

"$FREEZE_BIN" \
  --execute "$EZDICT_BIN --demo 'fremdschämen' --color" \
  --output assets/preview-de.png \
  --width 960 \
  "${FREEZE_ARGS[@]}"

"$FREEZE_BIN" \
  --execute "$EZDICT_BIN --demo 'やばい' --color" \
  --output assets/preview-ja.png \
  --width 960 \
  "${FREEZE_ARGS[@]}"

"$FREEZE_BIN" \
  --execute "$EZDICT_BIN --demo 'no mames' --color" \
  --output assets/preview-es.png \
  --width 960 \
  "${FREEZE_ARGS[@]}"

"$FREEZE_BIN" \
  --execute "$EZDICT_BIN --demo vocab --color" \
  --output assets/preview-vocab-intl.png \
  --width 900 \
  "${FREEZE_ARGS[@]}"

echo "Generated previews in assets/."
