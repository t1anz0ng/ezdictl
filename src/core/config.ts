import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { DEFAULT_REPO } from '../version';
import { DEFAULT_PROMPTS } from './prompts';
import type { EzdictConfig, Protocol, ProviderPreset } from './types';

export interface PresetDefaults {
  protocol: Protocol;
  baseUrl: string;
  apiKey: string;
  apiKeyEnv: string;
  model: string;
  description: string;
}

export const PROVIDER_PRESETS: Record<ProviderPreset, PresetDefaults> = {
  magpie: {
    protocol: 'openai',
    baseUrl: 'http://127.0.0.1:3425/v1',
    apiKey: 'magpie-local',
    apiKeyEnv: 'MAGPIE_API_KEY',
    model: 'gpt-4o-mini',
    description: 'Local Magpie LLM gateway (http://127.0.0.1:3425/v1)',
  },
  openai: {
    protocol: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    apiKey: '',
    apiKeyEnv: 'OPENAI_API_KEY',
    model: 'gpt-4o-mini',
    description: 'OpenAI API',
  },
  anthropic: {
    protocol: 'anthropic',
    baseUrl: 'https://api.anthropic.com',
    apiKey: '',
    apiKeyEnv: 'ANTHROPIC_API_KEY',
    model: 'claude-3-5-haiku-latest',
    description: 'Anthropic Messages API',
  },
  openrouter: {
    protocol: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1',
    apiKey: '',
    apiKeyEnv: 'OPENROUTER_API_KEY',
    model: 'openai/gpt-4o-mini',
    description: 'OpenRouter unified API',
  },
  ollama: {
    protocol: 'openai',
    baseUrl: 'http://127.0.0.1:11434/v1',
    apiKey: 'ollama',
    apiKeyEnv: 'OLLAMA_API_KEY',
    model: 'qwen2.5:7b',
    description: 'Local Ollama OpenAI-compatible server',
  },
  custom: {
    protocol: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    apiKey: '',
    apiKeyEnv: 'EZDICT_API_KEY',
    model: 'gpt-4o-mini',
    description: 'Custom OpenAI- or Anthropic-compatible endpoint',
  },
};

export function getConfigDir(): string {
  const xdg = process.env.XDG_CONFIG_HOME;
  return join(xdg && xdg.trim() ? xdg : join(homedir(), '.config'), 'ezdict');
}

export function getDataDir(): string {
  const xdg = process.env.XDG_DATA_HOME;
  return join(xdg && xdg.trim() ? xdg : join(homedir(), '.local', 'share'), 'ezdict');
}

export function getCacheDir(): string {
  const xdg = process.env.XDG_CACHE_HOME;
  return join(xdg && xdg.trim() ? xdg : join(homedir(), '.cache'), 'ezdict');
}

export function getConfigPath(): string {
  const override = process.env.EZDICT_CONFIG;
  if (override && override.trim()) return override.trim();
  return join(getConfigDir(), 'config.json');
}

export function getDefaultDbPath(config?: EzdictConfig): string {
  if (process.env.EZDICT_DB && process.env.EZDICT_DB.trim()) {
    return process.env.EZDICT_DB.trim();
  }
  if (config?.storage.dbPath && config.storage.dbPath.trim()) {
    return expandHome(config.storage.dbPath.trim());
  }
  return join(getDataDir(), 'ezdict.sqlite');
}

export function expandHome(p: string): string {
  if (p === '~') return homedir();
  if (p.startsWith('~/')) return join(homedir(), p.slice(2));
  return p;
}

export function detectProviderFromEnv(): ProviderPreset | null {
  if (process.env.EZDICT_PROVIDER && process.env.EZDICT_PROVIDER in PROVIDER_PRESETS) {
    return process.env.EZDICT_PROVIDER as ProviderPreset;
  }
  if (process.env.EZDICT_BASE_URL || process.env.EZDICT_API_KEY) return 'custom';
  if (process.env.OPENAI_API_KEY) return 'openai';
  if (process.env.ANTHROPIC_API_KEY) return 'anthropic';
  if (process.env.OPENROUTER_API_KEY) return 'openrouter';
  return null;
}

export function createDefaultConfig(provider: ProviderPreset = 'openai'): EzdictConfig {
  const preset = PROVIDER_PRESETS[provider] ?? PROVIDER_PRESETS.openai;
  return {
    provider,
    protocol: preset.protocol,
    baseUrl: preset.baseUrl,
    apiKey: preset.apiKey,
    apiKeyEnv: preset.apiKeyEnv,
    model: preset.model,
    reasoningEffort: '',
    temperature: 0.2,
    timeoutMs: 30_000,
    nativeLang: 'zh-CN',
    secondaryLang: 'en',
    autoDetect: true,
    theme: 'catppuccin',
    prompts: { ...DEFAULT_PROMPTS },
    rex: {
      split: 'right',
      ratio: 38,
      focus: true,
      bin: '',
    },
    storage: {
      saveHistory: true,
      maxHistory: 500,
      dbPath: '',
    },
    update: {
      checkOnStart: true,
      repo: DEFAULT_REPO,
    },
    tts: {
      mode: 'system',
      model: 'gpt-4o-mini-tts',
      voice: 'alloy',
      baseUrl: '',
      apiKey: '',
    },
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function mergeConfig(base: EzdictConfig, patch: Record<string, unknown>): EzdictConfig {
  const out: EzdictConfig = {
    ...base,
    prompts: { ...base.prompts },
    rex: { ...base.rex },
    storage: { ...base.storage },
    update: { ...base.update },
    tts: { ...base.tts },
  };

  for (const [key, val] of Object.entries(patch)) {
    if (val === undefined) continue;
    if (key === 'prompts' && isPlainObject(val)) {
      out.prompts = { ...out.prompts, ...(val as Partial<EzdictConfig['prompts']>) };
    } else if (key === 'rex' && isPlainObject(val)) {
      out.rex = { ...out.rex, ...(val as Partial<EzdictConfig['rex']>) };
    } else if (key === 'storage' && isPlainObject(val)) {
      out.storage = { ...out.storage, ...(val as Partial<EzdictConfig['storage']>) };
    } else if (key === 'update' && isPlainObject(val)) {
      out.update = { ...out.update, ...(val as Partial<EzdictConfig['update']>) };
    } else if (key === 'tts' && isPlainObject(val)) {
      out.tts = { ...out.tts, ...(val as Partial<EzdictConfig['tts']>) };
    } else if (key in out) {
      (out as unknown as Record<string, unknown>)[key] = val;
    }
  }
  return out;
}

export function loadConfig(configPath = getConfigPath()): EzdictConfig {
  const hasFile = existsSync(configPath);
  const envProvider = !hasFile ? detectProviderFromEnv() : null;
  const base = createDefaultConfig(envProvider ?? 'openai');
  let merged = base;

  if (hasFile) {
    try {
      const raw = JSON.parse(readFileSync(configPath, 'utf8'));
      if (isPlainObject(raw)) {
        merged = mergeConfig(base, raw);
      }
    } catch {
      // Keep defaults when config file is temporarily malformed
    }
  }

  return applyEnvOverrides(merged);
}

export function loadRawConfig(configPath = getConfigPath()): EzdictConfig {
  const hasFile = existsSync(configPath);
  const base = createDefaultConfig('openai');
  if (!hasFile) return base;
  try {
    const raw = JSON.parse(readFileSync(configPath, 'utf8'));
    return isPlainObject(raw) ? mergeConfig(base, raw) : base;
  } catch {
    return base;
  }
}

export function isConfigReady(config: EzdictConfig, configPath = getConfigPath()): boolean {
  if (config.provider === 'magpie' || config.provider === 'ollama') return true;
  if (resolveApiKey(config)) return true;
  return existsSync(configPath) && Boolean(config.baseUrl) && Boolean(config.apiKey);
}

export function applyEnvOverrides(config: EzdictConfig): EzdictConfig {
  const out = { ...config };
  if (process.env.EZDICT_PROVIDER) {
    out.provider = process.env.EZDICT_PROVIDER as ProviderPreset;
  }
  if (process.env.EZDICT_PROTOCOL === 'openai' || process.env.EZDICT_PROTOCOL === 'anthropic') {
    out.protocol = process.env.EZDICT_PROTOCOL;
  }
  if (process.env.EZDICT_BASE_URL) {
    out.baseUrl = process.env.EZDICT_BASE_URL.trim();
  }
  if (process.env.EZDICT_MODEL) {
    out.model = process.env.EZDICT_MODEL.trim();
  }
  if (process.env.EZDICT_API_KEY) {
    out.apiKey = process.env.EZDICT_API_KEY.trim();
  }
  return out;
}

export function resolveApiKey(config: EzdictConfig): string {
  if (process.env.EZDICT_API_KEY) return process.env.EZDICT_API_KEY.trim();
  if (config.apiKey && config.apiKey.trim()) return config.apiKey.trim();
  if (config.apiKeyEnv && process.env[config.apiKeyEnv]) {
    return process.env[config.apiKeyEnv]!.trim();
  }
  if (config.provider === 'magpie') return 'magpie-local';
  if (config.provider === 'ollama') return 'ollama';
  // Common fallback environment variables
  if (config.protocol === 'anthropic' && process.env.ANTHROPIC_API_KEY) {
    return process.env.ANTHROPIC_API_KEY.trim();
  }
  if (process.env.OPENAI_API_KEY) return process.env.OPENAI_API_KEY.trim();
  return '';
}

export function saveConfig(config: EzdictConfig, configPath = getConfigPath()): void {
  mkdirSync(dirname(configPath), { recursive: true });
  writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
}

export function maskSecret(secret: string): string {
  if (!secret) return '(not set)';
  if (secret === 'magpie-local' || secret === 'ollama') return secret;
  if (secret.length <= 8) return '***';
  return `${secret.slice(0, 4)}…${secret.slice(-4)}`;
}

export function parseValueForKey(raw: string): unknown {
  const trimmed = raw.trim();
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  return raw;
}

export function getConfigValue(config: EzdictConfig, path: string): unknown {
  const parts = path.split('.').filter(Boolean);
  let cursor: unknown = config;
  for (const part of parts) {
    if (!isPlainObject(cursor) || !(part in cursor)) return undefined;
    cursor = cursor[part];
  }
  return cursor;
}

export function setConfigValue(config: EzdictConfig, path: string, value: unknown): EzdictConfig {
  const parts = path.split('.').filter(Boolean);
  if (parts.length === 0) {
    throw new Error('Config key cannot be empty.');
  }
  const clone: Record<string, unknown> = structuredClone(config) as unknown as Record<string, unknown>;
  let cursor: Record<string, unknown> = clone;
  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i]!;
    if (!isPlainObject(cursor[part])) {
      cursor[part] = {};
    }
    cursor = cursor[part] as Record<string, unknown>;
  }
  cursor[parts[parts.length - 1]!] = value;
  return clone as unknown as EzdictConfig;
}
