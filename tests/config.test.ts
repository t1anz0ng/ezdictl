import { describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createDefaultConfig,
  detectProviderFromEnv,
  getConfigValue,
  isConfigReady,
  loadConfig,
  maskSecret,
  parseValueForKey,
  resolveApiKey,
  saveConfig,
  setConfigValue,
} from '../src/core/config';
import { buildSystemPrompt, buildUserPrompt } from '../src/core/prompts';

describe('config and prompts', () => {
  test('saves, loads, and updates nested config keys', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ezdict-cfg-'));
    try {
      const path = join(dir, 'config.json');
      let cfg = createDefaultConfig('magpie');
      cfg = setConfigValue(cfg, 'model', 'claude-sonnet-4-5');
      cfg = setConfigValue(cfg, 'rex.ratio', 42);
      cfg = setConfigValue(cfg, 'prompts.slang', 'Be crisp and funny.');
      saveConfig(cfg, path);

      const loaded = loadConfig(path);
      expect(getConfigValue(loaded, 'model')).toBe('claude-sonnet-4-5');
      expect(getConfigValue(loaded, 'rex.ratio')).toBe(42);
      expect(getConfigValue(loaded, 'prompts.slang')).toBe('Be crisp and funny.');
      expect(parseValueForKey('true')).toBe(true);
      expect(parseValueForKey('42')).toBe(42);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('defaults to provider-agnostic config without requiring magpie', () => {
    const cfg = createDefaultConfig();
    expect(cfg.provider).toBe('openai');
    expect(cfg.baseUrl).toBe('https://api.openai.com/v1');

    const prevAnthropic = process.env.ANTHROPIC_API_KEY;
    const prevOpenAI = process.env.OPENAI_API_KEY;
    const prevOpenRouter = process.env.OPENROUTER_API_KEY;
    const prevEzBase = process.env.EZDICT_BASE_URL;
    const prevEzKey = process.env.EZDICT_API_KEY;
    const prevEzProvider = process.env.EZDICT_PROVIDER;
    try {
      delete process.env.OPENAI_API_KEY;
      delete process.env.OPENROUTER_API_KEY;
      delete process.env.EZDICT_BASE_URL;
      delete process.env.EZDICT_API_KEY;
      delete process.env.EZDICT_PROVIDER;
      process.env.ANTHROPIC_API_KEY = 'sk-ant-test';

      expect(detectProviderFromEnv()).toBe('anthropic');
      const loaded = loadConfig(join(tmpdir(), 'nonexistent-ezdict-cfg.json'));
      expect(loaded.provider).toBe('anthropic');
      expect(loaded.protocol).toBe('anthropic');
      expect(isConfigReady(loaded, join(tmpdir(), 'nonexistent-ezdict-cfg.json'))).toBe(true);

      delete process.env.ANTHROPIC_API_KEY;
      const unconfigured = loadConfig(join(tmpdir(), 'nonexistent-ezdict-cfg.json'));
      expect(isConfigReady(unconfigured, join(tmpdir(), 'nonexistent-ezdict-cfg.json'))).toBe(false);
    } finally {
      if (prevAnthropic !== undefined) process.env.ANTHROPIC_API_KEY = prevAnthropic;
      else delete process.env.ANTHROPIC_API_KEY;
      if (prevOpenAI !== undefined) process.env.OPENAI_API_KEY = prevOpenAI;
      else delete process.env.OPENAI_API_KEY;
      if (prevOpenRouter !== undefined) process.env.OPENROUTER_API_KEY = prevOpenRouter;
      else delete process.env.OPENROUTER_API_KEY;
      if (prevEzBase !== undefined) process.env.EZDICT_BASE_URL = prevEzBase;
      else delete process.env.EZDICT_BASE_URL;
      if (prevEzKey !== undefined) process.env.EZDICT_API_KEY = prevEzKey;
      else delete process.env.EZDICT_API_KEY;
      if (prevEzProvider !== undefined) process.env.EZDICT_PROVIDER = prevEzProvider;
      else delete process.env.EZDICT_PROVIDER;
    }
  });

  test('masks secrets and resolves magpie local key by default', () => {
    const cfg = createDefaultConfig('magpie');
    expect(resolveApiKey(cfg)).toBe('magpie-local');
    expect(maskSecret('magpie-local')).toBe('magpie-local');
    expect(maskSecret('sk-1234567890abcdef')).toBe('sk-1…cdef');
  });

  test('builds mode-specific system and user prompts', () => {
    const cfg = createDefaultConfig('magpie');
    cfg.prompts.slang = 'CUSTOM_SLANG_RULE';
    const sys = buildSystemPrompt(cfg.prompts, 'slang');
    expect(sys).toContain('CUSTOM_SLANG_RULE');
    expect(sys).toContain('"translation"');
    expect(sys).toContain('"definitionEn"');

    const user = buildUserPrompt({
      query: 'no cap',
      sourceLangLabel: 'English',
      targetLangLabel: 'Chinese (Simplified)',
      kind: 'slang',
    });
    expect(user).toContain('Query: no cap');
    expect(user).toContain('Initial kind guess: slang');
  });
});
