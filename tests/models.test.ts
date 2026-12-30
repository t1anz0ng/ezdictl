import { describe, expect, test } from 'bun:test';
import { createDefaultConfig } from '../src/core/config';
import { fetchAvailableModels, filterModels, mergeUniqueModels } from '../src/core/models';

describe('models catalog and search', () => {
  test('merges unique models keeping current model first', () => {
    const merged = mergeUniqueModels('custom-fast', ['gpt-4o', 'custom-fast', 'claude-sonnet'], ['gpt-4o', 'qwen']);
    expect(merged).toEqual(['custom-fast', 'gpt-4o', 'claude-sonnet', 'qwen']);
  });

  test('filters models with multi-token fuzzy search and ranks exact/prefix higher', () => {
    const list = ['openai/gpt-4o-mini', 'gpt-4o', 'gpt-4o-mini', 'anthropic/claude-sonnet-4'];
    expect(filterModels(list, '')).toEqual(list);
    expect(filterModels(list, '4o mini')).toEqual(['gpt-4o-mini', 'openai/gpt-4o-mini']);
    expect(filterModels(list, 'gpt-4o')[0]).toBe('gpt-4o');
    expect(filterModels(list, 'sonnet')).toEqual(['anthropic/claude-sonnet-4']);
    expect(filterModels(list, 'nonexistent')).toEqual([]);
  });

  test('falls back to curated preset list when API key is missing', async () => {
    const prevKey = process.env.OPENAI_API_KEY;
    const prevEz = process.env.EZDICT_API_KEY;
    try {
      delete process.env.OPENAI_API_KEY;
      delete process.env.EZDICT_API_KEY;
      const cfg = createDefaultConfig('openai');
      const res = await fetchAvailableModels(cfg);
      expect(res.source).toBe('preset');
      expect(res.models).toContain('gpt-4o-mini');
    } finally {
      if (prevKey !== undefined) process.env.OPENAI_API_KEY = prevKey;
      if (prevEz !== undefined) process.env.EZDICT_API_KEY = prevEz;
    }
  });
});
