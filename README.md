# ezdict

A fast, modern terminal dictionary & slang translator inspired by [Easydict](https://github.com/tisfeng/Easydict) — built with **TypeScript**, **Bun**, and **Ink** (the same React-for-terminals stack behind modern AI CLI agents).

![ezdict preview](assets/preview.png)

## Features

- **Fast launch, zero friction** — `ezdict serendipity`, `ezdict no cap` (multi-word args auto-joined), `ezdict 破防`, or bare `ezdict` for the full interactive TUI.
- **Smart language & kind detection** — offline Unicode & slang detection automatically flips between your native and secondary languages (English ⇄ Chinese by default, flexible to any language via `--to`). Distinguishes words, internet slang, idioms, phrases, and sentences.
- **Modern dictionary cards** — IPA phonetics / pinyin, grouped POS definitions, nuance & etymology/origin, tone warnings, bilingual examples, synonyms, antonyms, and related phrases.
- **Flexible LLM backends (Magpie optional)** — works with OpenAI, Anthropic, OpenRouter, Ollama, or any OpenAI-/Anthropic-compatible endpoint via `ezdict setup` or `~/.config/ezdict/config.json`. Local [Magpie](https://github.com/yetone/magpie) (`http://127.0.0.1:3425/v1`) is supported and recommended as an optional preset, never required.
- **Built-in vocabulary book & history** — fast local `bun:sqlite` storage with caching, deduplication, lookup counters, tags, notes, search, and JSON/CSV/Markdown export.
- **Clipboard & Rex terminal panel shortcut** — read your clipboard with `-c` or pop open a split panel directly inside [Rex](https://superlogical.com) with `--rex`.
- **Single-binary releases & self-update** — cross-compiled with `bun build --compile` and verified with SHA256 checksums via `ezdict update`.

| German → English (`fremdschämen`) | Spanish → English (`no mames`) |
| :---: | :---: |
| ![German to English preview](assets/preview-de.png) | ![Spanish to English preview](assets/preview-es.png) |

![Saved vocabulary preview](assets/preview-vocab.png)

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

No Magpie required. Configure `ezdict` in whichever way you prefer — interactive setup, editing `~/.config/ezdict/config.json` (override with `EZDICT_CONFIG`), or environment variables.

### Option 1: Interactive setup wizard (recommended)

On first run in a terminal (when no config file and no API key env var exist yet), `ezdict` launches the 5-step Ink setup wizard automatically — and if you ran `ezdict <query>`, it immediately continues translating after saving. You can also launch it anytime with:

```bash
ezdict setup
```

Steps:
1. **Provider** — pick `openai`, `anthropic`, `openrouter`, `ollama`, `custom`, or optional `magpie` (auto-highlighted with `recommended` only when running locally; detected env keys are badged too).
2. **Connect** — configure protocol (when applicable), base URL, and masked API key (or leave blank to keep using env vars).
3. **Model** — reuses the searchable live model picker (with curated fallback and custom model ID support).
4. **Style** — choose default language pair and color theme with live preview.
5. **Finish** — runs a quick connectivity check, writes `~/.config/ezdict/config.json`, and starts immediately.

### Option 2: Direct config file or CLI (`~/.config/ezdict/config.json`)

```bash
ezdict config init openai       # openai | anthropic | openrouter | ollama | magpie | custom
ezdict config edit              # open ~/.config/ezdict/config.json in $EDITOR
ezdict config show
ezdict config preset anthropic
ezdict model                    # interactive searchable model picker
ezdict model gpt-4o-mini        # switch model directly
ezdict model --list sonnet      # filter models non-interactively
ezdict config set nativeLang zh-CN
ezdict config set secondaryLang en
ezdict config set theme tokyo   # catppuccin | tokyo | github | mono
ezdict config prompt slang "Explain slang concisely with modern Chinese equivalents."
ezdict config prompt reset
```

### Option 3: Zero-config environment variables

When no config file exists yet, `ezdict` automatically picks up `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, or `OPENROUTER_API_KEY` from your environment. You can also override any setting with `EZDICT_PROVIDER`, `EZDICT_PROTOCOL`, `EZDICT_BASE_URL`, `EZDICT_API_KEY`, `EZDICT_MODEL`, `EZDICT_CONFIG`, and `EZDICT_DB`.

### Optional: Connect local Magpie

If you use [Magpie](https://github.com/yetone/magpie) to manage multiple models and subscriptions locally, you can auto-configure it with one command:

```bash
ezdict config magpie
```

This checks `~/.config/magpie/settings.json` (default port `3425`), probes `/v1/models`, and writes your config automatically. Pass `--anthropic` to use Magpie's Anthropic-compatible `/v1/messages` endpoint, or `--model <name>` to pick a specific model.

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
