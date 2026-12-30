# ezdict

A fast, modern terminal dictionary & slang translator inspired by [Easydict](https://github.com/tisfeng/Easydict) — built with **TypeScript**, **Bun**, and **Ink** (the same React-for-terminals stack behind modern AI CLI agents).

![ezdict preview](assets/preview.png)

## Features

- **Fast launch, zero friction** — `ezdict serendipity`, `ezdict no cap` (multi-word args auto-joined), `ezdict 破防`, or bare `ezdict` for the full interactive TUI.
- **Smart language & kind detection** — offline Unicode & slang detection automatically flips between your native and secondary languages (English ⇄ Chinese by default, flexible to any language via `--to`). Distinguishes words, internet slang, idioms, phrases, and sentences.
- **Modern dictionary cards** — IPA phonetics / pinyin, grouped POS definitions, nuance & etymology/origin, tone warnings, bilingual examples, synonyms, antonyms, and related phrases.
- **Magpie-ready** — works out of the box with local [Magpie](https://github.com/yetone/magpie) (`http://127.0.0.1:3425/v1`), plus OpenAI, Anthropic, OpenRouter, Ollama, or any OpenAI-/Anthropic-compatible endpoint.
- **Built-in vocabulary book & history** — fast local `bun:sqlite` storage with caching, deduplication, lookup counters, tags, notes, search, and JSON/CSV/Markdown export.
- **Clipboard & Rex terminal panel shortcut** — read your clipboard with `-c` or pop open a split panel directly inside [Rex](https://superlogical.com) with `--rex`.
- **Single-binary releases & self-update** — cross-compiled with `bun build --compile` and verified with SHA256 checksums via `ezdict update`.

| Chinese slang → English | Saved vocabulary book |
| :---: | :---: |
| ![Chinese to English preview](assets/preview-zh.png) | ![Saved vocabulary preview](assets/preview-vocab.png) |

## Quick Start

### Install prebuilt binary

```bash
curl -fsSL https://raw.githubusercontent.com/t1anz0ng/ezdictl/main/scripts/install.sh | bash
```

### Build from source

```bash
git clone https://github.com/t1anz0ng/ezdictl.git
cd ezdictl
bun install
bun run build
ln -sf "$PWD/dist/ezdict" ~/.local/bin/ezdict
```

## Usage

```bash
# Instant lookup (auto-joins words, no quotes needed)
ezdict serendipity
ezdict no cap
ezdict break a leg
ezdict 破防

# Override target language
ezdict --to ja take it easy

# Interactive card mode (keep [s]ave [y]copy [f]lip [r]efresh [/]new [q]uit live)
ezdict -i lowkey

# Full tabbed TUI (Translate / Saved / History / Config)
ezdict

# Read clipboard or stdin
ezdict -c
echo "hits different" | ezdict

# Open clipboard (or query) in a Rex terminal split panel
ezdict --rex
ezdict --rex --below "rent free"

# Auto-save or script-friendly output
ezdict -s ubiquitous
ezdict --json "no cap"
ezdict --plain "no cap"
```

### Vocabulary & History

```bash
ezdict save                  # bookmark the most recent lookup
ezdict save "no cap" --tag slang --note "heard in standup"
ezdict list                  # show saved vocabulary book
ezdict history --limit 20    # show recent history
ezdict search feels          # search saved + history
ezdict unsave "no cap"       # remove bookmark (keep history)
ezdict rm lowkey             # delete entry
ezdict clear-history         # prune unsaved history only
ezdict export --format md    # export as json | csv | md
```

## Configuration

Config lives at `~/.config/ezdict/config.json` (override with `EZDICT_CONFIG`).

### Connect Magpie (recommended)

```bash
ezdict config magpie
```

This checks `~/.config/magpie/settings.json` (default port `3425`), probes `/v1/models`, and writes your config automatically. Pass `--anthropic` to use Magpie's Anthropic-compatible `/v1/messages` endpoint, or `--model <name>` to pick a specific model.

### Customize model, provider, languages, and prompts

```bash
ezdict config show
ezdict config init openrouter
ezdict config preset anthropic
ezdict config set model claude-sonnet-4-5
ezdict config set nativeLang zh-CN
ezdict config set secondaryLang en
ezdict config set theme tokyo               # catppuccin | tokyo | github | mono
ezdict config prompt slang "Explain slang concisely with modern Chinese equivalents."
ezdict config prompt reset
ezdict config edit
```

Environment variable overrides are also supported: `EZDICT_PROVIDER`, `EZDICT_PROTOCOL`, `EZDICT_BASE_URL`, `EZDICT_API_KEY`, `EZDICT_MODEL`, `EZDICT_CONFIG`, `EZDICT_DB`.

## Rex Terminal Panel Shortcut

Run the setup guide to inspect your detected `rex` binary and copy-paste bindings:

```bash
ezdict rex setup
```

Bind `scripts/rex-shortcut.sh` (or `ezdict --rex`) to a global shortcut in Raycast, Hammerspoon, `skhd`, or macOS Shortcuts:

```lua
-- ~/.hammerspoon/init.lua
hs.hotkey.bind({"cmd", "alt"}, "D", function()
  hs.task.new("/Applications/Rex.app/Contents/Helpers/Rex Server.rex/Contents/MacOS/rex", nil, {
    "split", "--split=right", "--ratio", "38", "--label", "ezdict", "--",
    "ezdict", "--panel", "--clip"
  }):start()
end)
```

## Updating

```bash
ezdict update --check
ezdict update
```

Updates download the matching platform binary from GitHub Releases and verify its SHA256 checksum before replacing the installed executable.

## Development

```bash
bun run typecheck
bun test
bun run build
bun run dev -- --demo "no cap" --color
```

### Regenerating README previews with `charmbracelet/freeze`

```bash
brew install charmbracelet/tap/freeze   # or: go install github.com/charmbracelet/freeze@latest
bun run preview
```

### Release pipeline

Tagging `vX.Y.Z` triggers `.github/workflows/release.yml`, which typechecks, runs tests, cross-compiles standalone binaries for `darwin-arm64`, `darwin-x64`, `linux-x64`, and `linux-arm64`, generates `SHA256SUMS`, and publishes a GitHub Release.

## License

MIT
