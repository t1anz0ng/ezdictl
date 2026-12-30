# ezdict

Fast terminal dictionary & slang translator.

![ezdict Rex agent skill demo (JA → EN)](assets/demo-rex-ja-hd.webp)

## Features

- **Fast launch** — `ezdict no cap`, `ezdict fremdschämen`, or `ezdict` for the interactive TUI.
- **Auto-detect & flip** — detects input language and flips `nativeLang ⇄ secondaryLang` (20+ languages, searchable picker).
- **Rich cards** — phonetics, concise English gloss (`EN`), definitions, nuance, origin, tone warnings, and examples.
- **Streaming & `--fast`** — renders live as results arrive; `--fast` uses a compact prompt.
- **Bring your own model** — OpenAI, Anthropic, OpenRouter, Ollama, any compatible API, or optional local [Magpie](https://github.com/yetone/magpie).
- **Vocab & Rex panel** — local history/bookmarks/export, `-c` clipboard, and `--rex` split panel.
- **Auto-update** — prebuilt single binaries with SHA256-verified `ezdict update`.

![ezdict auto-detect EN ⇄ ES preview](assets/preview-auto.png)

| Japanese → English (`やばい`) | German → English (`fremdschämen`) |
| :---: | :---: |
| ![Japanese to English preview](assets/preview-ja.png) | ![German to English preview](assets/preview-de.png) |

![Saved vocabulary preview](assets/preview-vocab-intl.png)

## Install

```bash
curl -fsSL https://raw.githubusercontent.com/t1anz0ng/ezdictl/main/scripts/install.sh | bash
```

From source:

```bash
git clone https://github.com/t1anz0ng/ezdictl.git && cd ezdictl
bun install && bun run build
ln -sf "$PWD/dist/ezdict" ~/.local/bin/ezdict
```

## Usage

```bash
ezdict no cap
ezdict fremdschämen
ezdict やばい
ezdict --to de take it easy
ezdict --fast lowkey
ezdict -i lowkey             # interactive card actions
ezdict                       # full TUI
ezdict -c                    # clipboard
ezdict --rex                 # open clipboard in Rex split panel
ezdict --json "no cap"       # JSON output
```

Vocabulary & history:

```bash
ezdict save
ezdict save "no cap" --tag meme
ezdict list
ezdict history
ezdict search cringe
ezdict rm lowkey
ezdict export --format md
```

## Setup & Config

Run the setup wizard (also opens automatically on first launch if unconfigured):

```bash
ezdict setup
```

Or edit `~/.config/ezdict/config.json` via `4:Config` inside the TUI, or CLI:

```bash
ezdict config init openai    # openai | anthropic | openrouter | ollama | magpie | custom
ezdict model                 # searchable model picker
ezdict config set reasoningEffort none
ezdict config set nativeLang es
ezdict config set secondaryLang en
ezdict config set theme tokyo
ezdict config prompt slang "Explain slang concisely with natural everyday equivalents."
ezdict config magpie         # optional local Magpie shortcut
```

Env vars also work: `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY`, `EZDICT_BASE_URL`, `EZDICT_API_KEY`, `EZDICT_MODEL`, `EZDICT_CONFIG`.

## Agent Skill & Rex Shortcut

Install the skill so your AI agent opens lookups in a Rex panel instead of flooding chat:

```bash
ezdict skill install         # writes ~/.agents/skills/ezdict/SKILL.md
ezdict skill                 # print SKILL.md to stdout
ezdict rex setup             # hotkey / Hammerspoon snippet
```

```lua
-- ~/.hammerspoon/init.lua
hs.hotkey.bind({"cmd", "alt"}, "D", function()
  hs.task.new("/Applications/Rex.app/Contents/Helpers/Rex Server.rex/Contents/MacOS/rex", nil, {
    "split", "--split=right", "--ratio", "38", "--label", "ezdict", "--",
    "ezdict", "--panel", "--clip"
  }):start()
end)
```

## Update

```bash
ezdict update
```

## License

MIT
