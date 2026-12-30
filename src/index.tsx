#!/usr/bin/env bun
import { existsSync } from 'node:fs';
import { render } from 'ink';
import { readClipboard } from './core/clipboard';
import { getConfigPath, getDefaultDbPath, isConfigReady, loadConfig } from './core/config';
import { DEMO_RESULTS, DEMO_VOCAB } from './core/demo';
import { detectQuery } from './core/lang';
import { translateWithLLM } from './core/llm';
import { openRexPanel } from './core/rex';
import { VocabStore } from './core/store';
import type { EzdictConfig, RexSplitMode, ThemeName } from './core/types';
import { readCachedUpdateInfo } from './core/updater';
import { runConfigCommand } from './commands/config';
import { runModelCommand } from './commands/model';
import { runRexCommand } from './commands/rex';
import { runSetupCommand, runSetupWizard } from './commands/setup';
import { runSkillCommand } from './commands/skill';
import { runUpdateCommand } from './commands/update';
import { runVocabCommand } from './commands/vocab';
import { InteractiveApp } from './tui/InteractiveApp';
import { LookupApp } from './tui/LookupApp';
import { renderResultPlain, renderVocabList } from './tui/renderPlain';
import { VERSION } from './version';

const SUBCOMMANDS = new Set([
  'setup',
  'model',
  'models',
  'config',
  'save',
  'list',
  'vocab',
  'saved',
  'history',
  'search',
  'unsave',
  'rm',
  'delete',
  'clear-history',
  'export',
  'rex',
  'skill',
  'update',
  'version',
  'help',
]);

interface ParsedArgs {
  subcommand: string | null;
  subArgs: string[];
  query: string;
  clip: boolean;
  rex: boolean;
  rexSplit?: RexSplitMode;
  panel: boolean;
  interactive: boolean;
  save: boolean;
  noCache: boolean;
  fast: boolean;
  plain: boolean;
  json: boolean;
  colorMode: 'auto' | 'always' | 'never';
  fromLang?: string;
  toLang?: string;
  model?: string;
  theme?: ThemeName;
  demo?: string;
  help: boolean;
  version: boolean;
}

function printHelp(): void {
  console.log(`ezdict v${VERSION} — fast terminal dictionary & slang translator

Usage:
  ezdict                       Launch interactive TUI
  ezdict <word|phrase|slang>   Fast lookup (auto-joins words, no quotes needed)
  ezdict -c | --clip           Read clipboard and translate
  ezdict --rex [query...]      Open result in a Rex terminal split panel
  echo "phrase" | ezdict       Read text from stdin

Lookup flags:
  -c, --clip            Read query from system clipboard
  --rex                 Open lookup inside a Rex split panel (clipboard if no query)
  --right | --below | --tab  Override Rex panel placement
  -i, --panel           Keep action keys open ([s]ave [y]copy [f]lip [r]efresh [/]new [q]uit)
  -s, --save            Auto-save lookup to vocabulary book
  --from <lang>         Override source language (e.g. en, zh-CN, ja)
  --to <lang>           Override target language (e.g. zh-CN, en, ja, ko)
  -m, --model <name>    Override model for this lookup
  -r, --no-cache        Bypass SQLite cache and query the LLM fresh
  -F, --fast            Ultra-lean prompt (and skips reasoning on GPT-5/6/o-series)
  --theme <name>        catppuccin | tokyo | github | mono
  --plain               Print compact ANSI card and exit (no Ink live UI)
  --json                Print structured JSON output
  --color / --no-color  Force ANSI colors on or off
  --demo [key]          Print demo output (no cap | fremdschämen | no mames | やばい | serendipity | vocab)

Commands:
  save [id|query] [--tag t] [--note n]   Save word (defaults to last lookup)
  list | vocab | saved [--tag t]         Show saved vocabulary book
  history [--limit n]                    Show recent lookup history
  search <keyword> [--saved]             Search history & saved words
  unsave <id|query>                      Remove bookmark without deleting history
  rm <id|query>                          Delete entry from database
  clear-history                          Delete unsaved history entries
  export [--format json|csv|md] [--all]  Export vocabulary
  setup                                  Interactive first-time setup wizard
  model [name] [--list [query]]          Interactive searchable model switcher
  config [setup|model|show|init|preset|get|set|prompt|magpie|edit|path]
  rex [open|setup]                       Open Rex panel or print hotkey setup guide
  skill [show|install [--dir <path>]]    Print or install agent skill (opens Rex panel)
  update [--check]                       Check for updates and self-update binary
  version                                Print version

Tip: Use "--" to look up a literal subcommand word, e.g. "ezdict -- history".`);
}

function parseCliArgs(argv: string[]): ParsedArgs {
  const out: ParsedArgs = {
    subcommand: null,
    subArgs: [],
    query: '',
    clip: false,
    rex: false,
    panel: false,
    interactive: false,
    save: false,
    noCache: false,
    fast: false,
    plain: false,
    json: false,
    colorMode: 'auto',
    help: false,
    version: false,
  };

  if (argv.length > 0 && SUBCOMMANDS.has(argv[0]!)) {
    out.subcommand = argv[0]!;
    out.subArgs = argv.slice(1);
    return out;
  }

  const positional: string[] = [];
  let afterDoubleDash = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (afterDoubleDash) {
      positional.push(arg);
      continue;
    }
    if (arg === '--') {
      afterDoubleDash = true;
      continue;
    }
    if (arg === '-h' || arg === '--help') {
      out.help = true;
    } else if (arg === '-v' || arg === '--version') {
      out.version = true;
    } else if (arg === '-c' || arg === '--clip' || arg === '--clipboard') {
      out.clip = true;
    } else if (arg === '--rex') {
      out.rex = true;
    } else if (arg === '--right') {
      out.rexSplit = 'right';
    } else if (arg === '--below') {
      out.rexSplit = 'below';
    } else if (arg === '--tab') {
      out.rexSplit = 'tab';
    } else if (arg === '--panel') {
      out.panel = true;
      out.interactive = true;
    } else if (arg === '-i' || arg === '--interactive') {
      out.interactive = true;
    } else if (arg === '-s' || arg === '--save') {
      out.save = true;
    } else if (arg === '-r' || arg === '--no-cache' || arg === '--refresh') {
      out.noCache = true;
    } else if (arg === '-F' || arg === '--fast') {
      out.fast = true;
    } else if (arg === '--plain') {
      out.plain = true;
    } else if (arg === '--json') {
      out.json = true;
    } else if (arg === '--color') {
      out.colorMode = 'always';
    } else if (arg === '--no-color') {
      out.colorMode = 'never';
    } else if (arg === '--from' && argv[i + 1]) {
      out.fromLang = argv[++i]!;
    } else if (arg === '--to' && argv[i + 1]) {
      out.toLang = argv[++i]!;
    } else if ((arg === '-m' || arg === '--model') && argv[i + 1]) {
      out.model = argv[++i]!;
    } else if (arg === '--theme' && argv[i + 1]) {
      out.theme = argv[++i] as ThemeName;
    } else if (arg === '--demo') {
      const next = argv[i + 1];
      if (next && !next.startsWith('-')) {
        out.demo = argv[++i]!;
      } else {
        out.demo = 'no cap';
      }
    } else {
      positional.push(arg);
    }
  }

  out.query = positional.join(' ').trim();
  return out;
}

async function readStdinIfPiped(): Promise<string> {
  if (process.stdin.isTTY) return '';
  try {
    const text = await new Response(Bun.stdin.stream()).text();
    return text.trim();
  } catch {
    return '';
  }
}

function getUpdateBadge(config: EzdictConfig): string | undefined {
  if (!config.update.checkOnStart) return undefined;
  const info = readCachedUpdateInfo();
  if (!info?.hasUpdate) return undefined;
  return `↑ v${info.latestVersion}`;
}

async function main(): Promise<number> {
  const parsed = parseCliArgs(process.argv.slice(2));
  let config = loadConfig();

  if (parsed.model) config.model = parsed.model;
  if (parsed.theme) config.theme = parsed.theme;

  if (parsed.help || parsed.subcommand === 'help') {
    printHelp();
    return 0;
  }
  if (parsed.version || parsed.subcommand === 'version') {
    console.log(`ezdict v${VERSION}`);
    return 0;
  }

  if (parsed.demo !== undefined) {
    const useColor =
      parsed.colorMode === 'always'
        ? true
        : parsed.colorMode === 'never'
          ? false
          : Boolean(process.stdout.isTTY);
    if (parsed.demo === 'vocab') {
      console.log(
        renderVocabList(DEMO_VOCAB, {
          color: useColor,
          themeName: config.theme,
          title: 'Vocabulary & recent lookups (3 saved · 1 recent)',
        }),
      );
      return 0;
    }
    const sample = DEMO_RESULTS[parsed.demo] ?? DEMO_RESULTS['no cap']!;
    if (parsed.json) {
      console.log(JSON.stringify(sample, null, 2));
      return 0;
    }
    console.log(
      renderResultPlain(sample, {
        color: useColor,
        themeName: config.theme,
        saved: parsed.demo === 'no cap' || parsed.demo === '破防',
        lookupCount: parsed.demo === 'no cap' ? 4 : 1,
      }),
    );
    return 0;
  }

  if (parsed.subcommand === 'setup') {
    return await runSetupCommand();
  }
  if (parsed.subcommand === 'model' || parsed.subcommand === 'models') {
    return await runModelCommand(parsed.subArgs);
  }
  if (parsed.subcommand === 'config') {
    return await runConfigCommand(parsed.subArgs);
  }
  if (parsed.subcommand === 'rex') {
    return runRexCommand(parsed.subArgs, config);
  }
  if (parsed.subcommand === 'skill') {
    return runSkillCommand(parsed.subArgs);
  }
  if (parsed.subcommand === 'update') {
    return await runUpdateCommand(parsed.subArgs, config);
  }

  const dbPath = getDefaultDbPath(config);
  const store = new VocabStore(dbPath);

  try {
    if (parsed.subcommand) {
      return runVocabCommand(parsed.subcommand, parsed.subArgs, store, config);
    }

    if (parsed.rex) {
      const res = openRexPanel({
        query: parsed.query || undefined,
        useClipboard: !parsed.query,
        targetLang: parsed.toLang,
        split: parsed.rexSplit,
        rexConfig: config.rex,
      });
      if (!res.ok) {
        console.error(`✕ ${res.error}`);
        return 1;
      }
      console.log(`✓ Opened Rex panel for ${parsed.query ? `"${parsed.query}"` : 'clipboard'}`);
      return 0;
    }

    let query = parsed.query;
    if (!query && parsed.clip) {
      query = readClipboard();
      if (!query) {
        console.error('Clipboard is empty.');
        return 1;
      }
    }
    if (!query) {
      query = await readStdinIfPiped();
    }

    const updateBadge = getUpdateBadge(config);

    // First-run auto-onboarding in TTY when no config file & no API key exist yet
    if (
      process.stdout.isTTY &&
      process.stdin.isTTY &&
      !existsSync(getConfigPath()) &&
      !isConfigReady(config) &&
      !parsed.plain &&
      !parsed.json
    ) {
      const configured = await runSetupWizard({ pendingQuery: query || undefined });
      if (!configured) return 0;
      config = {
        ...configured,
        ...(parsed.model ? { model: parsed.model } : {}),
        ...(parsed.theme ? { theme: parsed.theme } : {}),
      };
    }

    // No query: launch full interactive TUI when attached to a TTY
    if (!query) {
      if (!process.stdout.isTTY) {
        printHelp();
        return 0;
      }
      process.stdout.write('\x1b[?1049h\x1b[?1000h\x1b[?1006h\x1b[2J\x1b[H');
      try {
        const instance = render(
          <InteractiveApp
            config={config}
            store={store}
            targetOverride={parsed.toLang}
            updateBadge={updateBadge}
          />,
          { maxFps: 15 },
        );
        await instance.waitUntilExit();
      } finally {
        process.stdout.write('\x1b[?1000l\x1b[?1006l\x1b[?1049l');
      }
      return 0;
    }

    // Non-TTY, --plain, or --json: clean direct output without Ink live rendering
    const shouldRenderPlain = parsed.plain || parsed.json || !process.stdout.isTTY;
    if (shouldRenderPlain && !parsed.interactive) {
      const detection = detectQuery(query, {
        nativeLang: config.nativeLang,
        secondaryLang: config.secondaryLang,
        sourceOverride: parsed.fromLang ?? (config.autoDetect ? undefined : config.secondaryLang),
        targetOverride: parsed.toLang ?? (config.autoDetect ? undefined : config.nativeLang),
      });

      const cachedHit = !parsed.noCache ? store.getCached(query, detection.targetLang) : null;
      let result = cachedHit?.result;
      let saved = cachedHit?.entry.saved ?? false;
      let lookupCount = cachedHit?.entry.lookupCount ?? 1;
      const cached = Boolean(cachedHit);

      if (!result) {
        result = await translateWithLLM({
          query,
          sourceLang: detection.code,
          targetLang: detection.targetLang,
          kind: detection.kind,
          config,
          fast: parsed.fast,
        });
        if (config.storage.saveHistory || parsed.save) {
          const entry = store.record(result, {
            saved: parsed.save ? true : undefined,
            maxHistory: config.storage.maxHistory,
          });
          saved = entry.saved;
          lookupCount = entry.lookupCount;
        }
      } else if (parsed.save && cachedHit) {
        const updated = store.setSaved(cachedHit.entry.id, true);
        saved = updated?.saved ?? true;
      }

      if (parsed.json) {
        console.log(JSON.stringify({ ...result, saved, cached, lookupCount }, null, 2));
        return 0;
      }

      const useColor =
        parsed.colorMode === 'always'
          ? true
          : parsed.colorMode === 'never'
            ? false
            : Boolean(process.stdout.isTTY);
      console.log(
        renderResultPlain(result, {
          color: useColor,
          themeName: config.theme,
          saved,
          cached,
          lookupCount,
        }),
      );
      return 0;
    }

    // Modern inline Ink streaming UI (fast exit by default, alternate screen in --panel / -i mode)
    if (parsed.interactive) {
      process.stdout.write('\x1b[?1049h\x1b[2J\x1b[H');
      try {
        const instance = render(
          <LookupApp
            initialQuery={query}
            config={config}
            store={store}
            sourceOverride={parsed.fromLang}
            targetOverride={parsed.toLang}
            autoSave={parsed.save}
            noCache={parsed.noCache}
            fast={parsed.fast}
            interactive
            updateBadge={updateBadge}
          />,
          { maxFps: 15 },
        );
        await instance.waitUntilExit();
      } finally {
        process.stdout.write('\x1b[?1049l');
      }
      return 0;
    }

    const instance = render(
      <LookupApp
        initialQuery={query}
        config={config}
        store={store}
        sourceOverride={parsed.fromLang}
        targetOverride={parsed.toLang}
        autoSave={parsed.save}
        noCache={parsed.noCache}
        fast={parsed.fast}
        interactive={false}
        updateBadge={updateBadge}
      />,
      { incrementalRendering: true, maxFps: 15 },
    );
    await instance.waitUntilExit();
    return 0;
  } finally {
    store.close();
  }
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(`✕ ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
