# ezdict

A fast, modern terminal dictionary & slang translator inspired by [Easydict](https://github.com/tisfeng/Easydict) — built with **TypeScript**, **Bun**, and **Ink**.

![ezdict auto-detect EN ⇄ ES preview](assets/preview-auto.png)

## Features

- **Fast launch** — `ezdict no cap`, `ezdict fremdschämen`, or bare `ezdict` for the tabbed TUI.
- **Auto-detect & flip** — offline detection flips `nativeLang ⇄ secondaryLang` automatically (supports 20+ languages via `--to` or searchable `LangPicker`).
- **Rich dictionary cards** — IPA phonetics, concise English-English gloss (`EN`), POS definitions, nuance, origin, tone warnings, and bilingual examples.
- **Progressive streaming & `--fast`** — streams fields live; `--fast` uses a lean schema (and skips reasoning on GPT-5/6/o-series).
- **Provider-agnostic** — OpenAI, Anthropic, OpenRouter, Ollama, any compatible API, or optional local [Magpie](https://github.com/yetone/magpie).
- **Interactive TUI Config** — live-switch provider, model (searchable), language (searchable), theme, reasoning effort, and `baseUrl` in `4:Config`.
- **Vocab book & Rex shortcut** — local `bun:sqlite` cache/bookmarks/export + `-c` clipboard and `--rex` split panel.
- **Single binary & auto-update** — cross-compiled releases with SHA256-verified `ezdict update`.

| Japanese → English (`やばい`) | German → English (`fremdschämen`) |
| :---: | :---: |
| ![Japanese to English preview](assets/preview-ja.png) | ![German to English preview](assets/preview-de.png) |

![Saved vocabulary preview](assets/preview-vocab-intl.png)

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
ezdict no cap
ezdict fremdschämen
ezdict やばい
ezdict no mames
ezdict serendipity

# Override target language or use fast mode
ezdict --to de take it easy
ezdict --fast lowkey

# Interactive card mode ([s]ave [y]copy [f]lip [r]efresh [/]new [q]uit)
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
ezdict save "no cap" --tag meme --note "heard in standup"
ezdict list                  # show saved vocabulary book
ezdict history --limit 20    # show recent history
ezdict search cringe         # search saved + history
ezdict unsave "no cap"       # remove bookmark (keep history)
ezdict rm lowkey             # delete entry
ezdict clear-history         # prune unsaved history only
ezdict export --format md    # export as json | csv | md
```

## Configuration

No Magpie required. Configure via the interactive wizard, `~/.config/ezdict/config.json` (override with `EZDICT_CONFIG`), or env vars.

### Option 1: Interactive setup wizard (recommended)

On first run in a terminal (when no config file or API key exists), `ezdict` opens the 5-step Ink setup wizard automatically and resumes your lookup after saving:

```bash
ezdict setup
```

### Option 2: TUI Config or CLI (`~/.config/ezdict/config.json`)

Inside `ezdict`, press `4` (`Config`) to interactively edit provider, protocol, model (searchable), reasoning effort, languages (searchable by code, full name, or native name), theme (live preview), `autoDetect`, `baseUrl`, and Rex split.

Or use the CLI:

```bash
ezdict config init openai       # openai | anthropic | openrouter | ollama | magpie | custom
ezdict config edit              # open ~/.config/ezdict/config.json in $EDITOR
ezdict model                    # interactive searchable model picker
ezdict model gpt-4o-mini        # switch model directly
ezdict config set reasoningEffort none
ezdict config set nativeLang es
ezdict config set secondaryLang en
ezdict config set theme tokyo   # catppuccin | tokyo | github | mono
ezdict config prompt slang "Explain slang concisely with natural everyday equivalents."
ezdict config prompt reset
```

### Option 3: Environment variables

Automatically detects `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, or `OPENROUTER_API_KEY` when no config file exists. Override any field with `EZDICT_PROVIDER`, `EZDICT_PROTOCOL`, `EZDICT_BASE_URL`, `EZDICT_API_KEY`, `EZDICT_MODEL`, `EZDICT_CONFIG`, `EZDICT_DB`.

### Optional: Local Magpie

```bash
ezdict config magpie
```

Detects `~/.config/magpie/settings.json` (default port `3425`), probes `/v1/models`, and configures `ezdict` automatically. Pass `--anthropic` for `/v1/messages` or `--model <name>` to pick a model.

## Rex Terminal Panel Shortcut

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

Downloads the matching platform binary from GitHub Releases and verifies its SHA256 checksum before replacing the executable.

## Development

```bash
bun run typecheck
bun test
bun run build
bun run dev -- --demo "no cap" --color
```

Regenerate README previews with `charmbracelet/freeze`:

```bash
brew install charmbracelet/tap/freeze   # or: go install github.com/charmbracelet/freeze@latest
bun run preview
```

## License

MIT
