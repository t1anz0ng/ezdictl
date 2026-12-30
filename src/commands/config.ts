import { existsSync } from 'node:fs';
import {
  PROVIDER_PRESETS,
  createDefaultConfig,
  getConfigPath,
  getConfigValue,
  loadConfig,
  loadRawConfig,
  maskSecret,
  parseValueForKey,
  resolveApiKey,
  saveConfig,
  setConfigValue,
} from '../core/config';
import { probeMagpie } from '../core/magpie';
import { DEFAULT_PROMPTS } from '../core/prompts';
import type { ProviderPreset } from '../core/types';
import { runModelCommand } from './model';
import { runSetupCommand } from './setup';

function printConfigSummary(): void {
  const cfg = loadConfig();
  const path = getConfigPath();
  const exists = existsSync(path);
  const resolvedKey = resolveApiKey(cfg);

  console.log(`Config file: ${path}${exists ? '' : ' (using defaults — run "ezdict setup" or "ezdict config init" to save)'}`);
  console.log('');
  console.log(`  provider     : ${cfg.provider}`);
  console.log(`  protocol     : ${cfg.protocol}`);
  console.log(`  baseUrl      : ${cfg.baseUrl}`);
  console.log(`  model        : ${cfg.model}`);
  console.log(`  apiKey       : ${maskSecret(resolvedKey)}${cfg.apiKeyEnv ? ` (env: ${cfg.apiKeyEnv})` : ''}`);
  console.log(`  languages    : ${cfg.nativeLang} ⇄ ${cfg.secondaryLang} (autoDetect=${cfg.autoDetect})`);
  console.log(`  theme        : ${cfg.theme}`);
  console.log(`  temperature  : ${cfg.temperature}`);
  console.log(`  rex          : split=${cfg.rex.split}, ratio=${cfg.rex.ratio}%, focus=${cfg.rex.focus}`);
  console.log(`  storage      : saveHistory=${cfg.storage.saveHistory}, maxHistory=${cfg.storage.maxHistory}`);
  console.log(`  update       : checkOnStart=${cfg.update.checkOnStart}, repo=${cfg.update.repo}`);
  console.log('');
  console.log('Prompts:');
  console.log(`  system   : ${cfg.prompts.system.slice(0, 76)}${cfg.prompts.system.length > 76 ? '…' : ''}`);
  console.log(`  word     : ${cfg.prompts.word.slice(0, 76)}${cfg.prompts.word.length > 76 ? '…' : ''}`);
  console.log(`  slang    : ${cfg.prompts.slang.slice(0, 76)}${cfg.prompts.slang.length > 76 ? '…' : ''}`);
  console.log(`  phrase   : ${cfg.prompts.phrase.slice(0, 76)}${cfg.prompts.phrase.length > 76 ? '…' : ''}`);
  console.log(`  sentence : ${cfg.prompts.sentence.slice(0, 76)}${cfg.prompts.sentence.length > 76 ? '…' : ''}`);
}

export async function runConfigCommand(args: string[]): Promise<number> {
  const sub = args[0] ?? 'show';
  const rest = args.slice(1);

  if (sub === 'show' || sub === 'ls') {
    if (rest.includes('--json')) {
      const cfg = loadConfig();
      const safe = { ...cfg, apiKey: maskSecret(cfg.apiKey) };
      console.log(JSON.stringify(safe, null, 2));
      return 0;
    }
    printConfigSummary();
    return 0;
  }

  if (sub === 'path') {
    console.log(getConfigPath());
    return 0;
  }

  if (sub === 'setup') {
    return await runSetupCommand();
  }

  if (sub === 'model' || sub === 'models') {
    return await runModelCommand(rest);
  }

  if (sub === 'init') {
    const preset = (rest[0] as ProviderPreset | undefined) ?? 'openai';
    if (!(preset in PROVIDER_PRESETS)) {
      console.error(`Unknown preset "${preset}". Available: ${Object.keys(PROVIDER_PRESETS).join(', ')}`);
      return 1;
    }
    const cfg = createDefaultConfig(preset);
    saveConfig(cfg);
    console.log(`✓ Wrote default "${preset}" config to ${getConfigPath()}`);
    return 0;
  }

  if (sub === 'get') {
    const key = rest[0];
    if (!key) {
      console.error('Usage: ezdict config get <key>');
      return 1;
    }
    const value = getConfigValue(loadConfig(), key);
    if (value === undefined) {
      console.error(`Unknown config key: ${key}`);
      return 1;
    }
    console.log(typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value));
    return 0;
  }

  if (sub === 'set') {
    const key = rest[0];
    const rawVal = rest.slice(1).join(' ');
    if (!key || !rest[1]) {
      console.error('Usage: ezdict config set <key> <value>');
      console.error('Examples:');
      console.error('  ezdict config set model claude-sonnet-4-5');
      console.error('  ezdict config set theme tokyo');
      console.error('  ezdict config set prompts.slang "Explain slang like a witty friend."');
      return 1;
    }
    const current = loadRawConfig();
    const updated = setConfigValue(current, key, parseValueForKey(rawVal));
    saveConfig(updated);
    console.log(`✓ Set ${key} in ${getConfigPath()}`);
    return 0;
  }

  if (sub === 'preset') {
    const preset = rest[0] as ProviderPreset | undefined;
    if (!preset || !(preset in PROVIDER_PRESETS)) {
      console.log('Available presets:');
      for (const [name, p] of Object.entries(PROVIDER_PRESETS)) {
        console.log(`  ${name.padEnd(11)} ${p.protocol.padEnd(10)} ${p.baseUrl}  (${p.description})`);
      }
      return preset ? 1 : 0;
    }
    const info = PROVIDER_PRESETS[preset];
    const cfg = loadRawConfig();
    cfg.provider = preset;
    cfg.protocol = info.protocol;
    cfg.baseUrl = info.baseUrl;
    cfg.apiKey = info.apiKey;
    cfg.apiKeyEnv = info.apiKeyEnv;
    cfg.model = info.model;
    saveConfig(cfg);
    console.log(`✓ Switched provider preset to "${preset}" (${info.baseUrl}, model: ${info.model})`);
    return 0;
  }

  if (sub === 'prompt') {
    const target = rest[0] ?? 'system';
    const valid = ['system', 'word', 'slang', 'phrase', 'sentence'] as const;
    if (target === 'reset') {
      const cfg = loadRawConfig();
      cfg.prompts = { ...DEFAULT_PROMPTS };
      saveConfig(cfg);
      console.log('✓ Reset all prompts to defaults.');
      return 0;
    }
    if (!valid.includes(target as (typeof valid)[number])) {
      console.error(`Usage: ezdict config prompt <${valid.join('|')}|reset> [text...]`);
      return 1;
    }
    const key = target as (typeof valid)[number];
    const text = rest.slice(1).join(' ');
    const cfg = loadRawConfig();
    if (!text) {
      console.log(cfg.prompts[key]);
      return 0;
    }
    cfg.prompts[key] = text;
    saveConfig(cfg);
    console.log(`✓ Updated prompts.${key} in ${getConfigPath()}`);
    return 0;
  }

  if (sub === 'magpie') {
    const status = await probeMagpie();
    console.log('Magpie gateway status');
    console.log('─────────────────────');
    console.log(`  installed     : ${status.installed ? 'yes' : 'no'}`);
    console.log(`  settings.json : ${status.settingsFound ? status.configPath : 'not found (using default port 3425)'}`);
    console.log(`  endpoint      : ${status.baseUrl}`);
    console.log(`  reachable     : ${status.reachable ? 'yes' : `no (${status.error ?? 'offline'})`}`);

    if (status.models.length > 0) {
      console.log(`  models (${status.models.length})   : ${status.models.slice(0, 10).join(', ')}${status.models.length > 10 ? '…' : ''}`);
    }

    const shouldApply = !rest.includes('--check');
    if (shouldApply) {
      const cfg = loadRawConfig();
      cfg.provider = 'magpie';
      cfg.protocol = rest.includes('--anthropic') ? 'anthropic' : 'openai';
      cfg.baseUrl = rest.includes('--anthropic')
        ? `http://127.0.0.1:${status.port}`
        : status.baseUrl;
      cfg.apiKey = 'magpie-local';
      const explicitModelFlag = rest.indexOf('--model');
      if (explicitModelFlag !== -1 && rest[explicitModelFlag + 1]) {
        cfg.model = rest[explicitModelFlag + 1]!;
      } else if (status.models.length > 0 && !status.models.includes(cfg.model)) {
        cfg.model = status.models[0]!;
      }
      saveConfig(cfg);
      console.log('');
      console.log(`✓ Configured ezdict to use Magpie (${cfg.protocol}) at ${cfg.baseUrl} with model "${cfg.model}".`);
    }
    return status.reachable ? 0 : 0;
  }

  if (sub === 'edit') {
    const path = getConfigPath();
    if (!existsSync(path)) {
      saveConfig(loadRawConfig(), path);
    }
    const editor = process.env.EDITOR || process.env.VISUAL || 'vi';
    const proc = Bun.spawnSync([editor, path], { stdin: 'inherit', stdout: 'inherit', stderr: 'inherit' });
    return proc.exitCode ?? 0;
  }

  console.error(
    `Unknown config subcommand "${sub}". Use: setup | model | show | init | preset | get | set | prompt | magpie | edit | path`,
  );
  return 1;
}
