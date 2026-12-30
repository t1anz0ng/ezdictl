import { describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createDefaultConfig,
  getConfigValue,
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

    const user = buildUserPrompt({
      query: 'no cap',
      sourceLangLabel: 'English',
      targetLangLabel: 'Chinese (Simplified)',
      kind: 'slang',
    });
    expect(user).toContain('Query: no cap');
    expect(user).toContain('Initial guess: slang');
  });
});
