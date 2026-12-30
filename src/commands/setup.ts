import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import {
  PROVIDER_PRESETS,
  createDefaultConfig,
  getConfigPath,
  loadRawConfig,
  saveConfig,
} from '../core/config';
import { normalizeLangCode } from '../core/lang';
import { probeMagpie } from '../core/magpie';
import type { Protocol, ProviderPreset, ThemeName } from '../core/types';

const PROVIDER_ORDER: ProviderPreset[] = [
  'openai',
  'anthropic',
  'openrouter',
  'ollama',
  'magpie',
  'custom',
];

const THEMES: ThemeName[] = ['catppuccin', 'tokyo', 'github', 'mono'];

async function ask(
  rl: ReturnType<typeof createInterface>,
  prompt: string,
  fallback?: string,
): Promise<string> {
  const suffix = fallback !== undefined && fallback !== '' ? ` [${fallback}]` : '';
  const answer = (await rl.question(`${prompt}${suffix}: `)).trim();
  return answer || fallback || '';
}

export async function runSetupCommand(): Promise<number> {
  const configPath = getConfigPath();

  if (!stdin.isTTY) {
    console.error('Interactive setup requires a terminal (TTY).');
    console.error('Instead, you can configure ezdict directly with:');
    console.error('  ezdict config init <openai|anthropic|openrouter|ollama|magpie|custom>');
    console.error('  ezdict config set model <model-name>');
    console.error('  ezdict config set baseUrl <url>');
    console.error(`  # or edit ${configPath}`);
    return 1;
  }

  const magpie = await probeMagpie(1000);
  const current = loadRawConfig(configPath);
  const rl = createInterface({ input: stdin, output: stdout });

  try {
    console.log('');
    console.log('◆ ezdict setup');
    console.log(`  Config will be saved to: ${configPath}`);
    console.log('');
    console.log('Choose a provider:');

    const orderedProviders: ProviderPreset[] = magpie.reachable
      ? ['magpie', ...PROVIDER_ORDER.filter((p) => p !== 'magpie')]
      : PROVIDER_ORDER;

    orderedProviders.forEach((p, idx) => {
      const info = PROVIDER_PRESETS[p];
      let note = info.description;
      if (p === 'magpie' && magpie.reachable) {
        note = `Local Magpie gateway (recommended · detected on :${magpie.port})`;
      } else if (p === 'magpie' && magpie.installed) {
        note = 'Local Magpie gateway (optional · installed, currently offline)';
      } else if (p === 'magpie') {
        note = 'Local Magpie gateway (optional · recommended if you use multiple providers)';
      }
      console.log(`  ${idx + 1}. ${p.padEnd(11)} ${note}`);
    });
    console.log('');

    const defaultChoice = '1';
    const rawChoice = await ask(rl, 'Provider number or name', defaultChoice);
    let provider: ProviderPreset = orderedProviders[0]!;
    const numeric = Number.parseInt(rawChoice, 10);
    if (numeric >= 1 && numeric <= orderedProviders.length) {
      provider = orderedProviders[numeric - 1]!;
    } else if (rawChoice in PROVIDER_PRESETS) {
      provider = rawChoice as ProviderPreset;
    }

    const preset = PROVIDER_PRESETS[provider];
    const cfg = createDefaultConfig(provider);
    cfg.prompts = current.prompts;
    cfg.rex = current.rex;
    cfg.storage = current.storage;
    cfg.update = current.update;

    if (provider === 'custom') {
      const proto = (await ask(rl, 'Protocol (openai/anthropic)', preset.protocol)).toLowerCase();
      cfg.protocol = (proto === 'anthropic' ? 'anthropic' : 'openai') as Protocol;
      cfg.baseUrl = await ask(rl, 'Base URL', preset.baseUrl);
    } else if (provider === 'magpie') {
      cfg.baseUrl = magpie.baseUrl;
      const proto = (await ask(rl, 'Protocol (openai/anthropic)', 'openai')).toLowerCase();
      cfg.protocol = (proto === 'anthropic' ? 'anthropic' : 'openai') as Protocol;
      if (cfg.protocol === 'anthropic') {
        cfg.baseUrl = `http://127.0.0.1:${magpie.port}`;
      }
    } else {
      cfg.baseUrl = await ask(rl, 'Base URL', preset.baseUrl);
    }

    if (provider === 'magpie') {
      cfg.apiKey = 'magpie-local';
    } else if (provider === 'ollama') {
      cfg.apiKey = 'ollama';
    } else {
      const envName = preset.apiKeyEnv || 'EZDICT_API_KEY';
      const hasEnv = Boolean(process.env[envName]);
      const keyInput = await ask(
        rl,
        hasEnv
          ? `API key (leave blank to keep using $${envName})`
          : `API key (leave blank to read $${envName} from env)`,
        '',
      );
      cfg.apiKey = keyInput;
      cfg.apiKeyEnv = envName;
    }

    let defaultModel = preset.model;
    if (provider === 'magpie' && magpie.models.length > 0) {
      console.log(`  Detected Magpie models: ${magpie.models.slice(0, 8).join(', ')}${magpie.models.length > 8 ? '…' : ''}`);
      defaultModel = magpie.models[0]!;
    }
    cfg.model = await ask(rl, 'Model', defaultModel);

    const nativeRaw = await ask(rl, 'Native language', current.nativeLang);
    const secondaryRaw = await ask(rl, 'Secondary language', current.secondaryLang);
    cfg.nativeLang = normalizeLangCode(nativeRaw);
    cfg.secondaryLang = normalizeLangCode(secondaryRaw);

    const themeRaw = (await ask(rl, `Theme (${THEMES.join('/')})`, current.theme)).toLowerCase();
    cfg.theme = THEMES.includes(themeRaw as ThemeName) ? (themeRaw as ThemeName) : 'catppuccin';

    saveConfig(cfg, configPath);

    console.log('');
    console.log(`✓ Saved config to ${configPath}`);
    console.log(`  provider: ${cfg.provider} (${cfg.protocol})`);
    console.log(`  baseUrl : ${cfg.baseUrl}`);
    console.log(`  model   : ${cfg.model}`);
    console.log(`  langs   : ${cfg.nativeLang} ⇄ ${cfg.secondaryLang}`);
    console.log('');
    console.log('Try it now: ezdict no cap');
    if (cfg.provider !== 'magpie' && !cfg.apiKey && !process.env[cfg.apiKeyEnv]) {
      console.log(`Note: export ${cfg.apiKeyEnv}="your-key" before translating.`);
    }
    return 0;
  } finally {
    rl.close();
  }
}
