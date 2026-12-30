import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { VocabStore } from '../src/core/store';
import type { TranslationResult } from '../src/core/types';

function makeResult(query: string, translation: string, targetLang = 'zh-CN'): TranslationResult {
  return {
    query,
    sourceLang: targetLang === 'en' ? 'zh-CN' : 'en',
    targetLang,
    kind: query.includes(' ') ? 'slang' : 'word',
    translation,
    meanings: [],
    examples: [],
    synonyms: [],
    antonyms: [],
    related: [],
  };
}

describe('VocabStore', () => {
  let store: VocabStore;

  beforeEach(() => {
    store = new VocabStore(':memory:');
  });

  afterEach(() => {
    store.close();
  });

  test('records history, deduplicates lookups, and increments count', () => {
    const first = store.record(makeResult('no cap', '说真的'));
    expect(first.lookupCount).toBe(1);
    expect(first.saved).toBe(false);

    const second = store.record(makeResult('No Cap', '不吹牛'), { saved: true, tags: ['slang'] });
    expect(second.id).toBe(first.id);
    expect(second.lookupCount).toBe(2);
    expect(second.saved).toBe(true);
    expect(second.tags).toEqual(['slang']);

    const cached = store.getCached('no cap', 'zh-CN');
    expect(cached?.result.translation).toBe('不吹牛');
  });

  test('searches, filters saved, and preserves saved words when clearing history', () => {
    store.record(makeResult('serendipity', '意外之喜'), { saved: true, tags: ['fav'] });
    store.record(makeResult('lowkey', '有点'), { saved: false });
    store.record(makeResult('破防', 'hit right in the feels', 'en'), { saved: true });

    expect(store.list({ savedOnly: true }).length).toBe(2);
    expect(store.list({ savedOnly: true, tag: 'fav' }).length).toBe(1);
    expect(store.search('feels').length).toBe(1);

    const cleared = store.clearHistory();
    expect(cleared).toBe(1);
    expect(store.stats()).toEqual({ total: 2, saved: 2, history: 0 });
  });

  test('prunes only unsaved history beyond maxHistory', () => {
    store.record(makeResult('keep-me', '留着我'), { saved: true, maxHistory: 2 });
    store.record(makeResult('h1', '一'), { maxHistory: 2 });
    store.record(makeResult('h2', '二'), { maxHistory: 2 });
    store.record(makeResult('h3', '三'), { maxHistory: 2 });

    expect(store.stats()).toEqual({ total: 3, saved: 1, history: 2 });
    expect(store.find('keep-me')).not.toBeNull();
  });
});
