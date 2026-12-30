import { describe, expect, test } from 'bun:test';
import { createDefaultConfig } from '../src/core/config';
import {
  extractPartialTranslation,
  parsePartialTranslation,
  parseTranslationOutput,
  translateWithLLM,
} from '../src/core/llm';

describe('llm parser and streaming client', () => {
  test('parses fenced JSON cleanly and extracts partial stream preview', () => {
    const raw = '```json\n{"kind":"slang","register":"internet","translation":"说真的","meanings":[{"partOfSpeech":"slang","gloss":"认真地说"}],"examples":[],"synonyms":["for real"],"antonyms":[],"related":[]}\n```';
    const result = parseTranslationOutput(raw, {
      query: 'no cap',
      sourceLang: 'en',
      targetLang: 'zh-CN',
      kind: 'phrase',
    });
    expect(result.kind).toBe('slang');
    expect(result.translation).toBe('说真的');
    expect(result.synonyms).toEqual(['for real']);

    expect(extractPartialTranslation('{"translation":"说真')).toBe('说真');

    const partial = parsePartialTranslation(
      '{"translation":"说真的","phonetic":"/noʊ kæp/","kind":"slang","definitionEn":"For real; not lying.","meanings":[{"partOfSpeech":"slang","gloss":"认真地说"}],"examples":[{"source":"No cap","target":"说真的"',
      { query: 'no cap', sourceLang: 'en', targetLang: 'zh-CN', kind: 'phrase' },
    );
    expect(partial.translation).toBe('说真的');
    expect(partial.definitionEn).toBe('For real; not lying.');
    expect(partial.phonetic).toBe('/noʊ kæp/');
    expect(partial.kind).toBe('slang');
    expect(partial.meanings).toEqual([{ partOfSpeech: 'slang', gloss: '认真地说' }]);
    // Incomplete example object is withheld until closing brace arrives
    expect(partial.examples).toEqual([]);
  });

  test('salvages truncated JSON cleanly instead of dumping raw JSON', () => {
    const truncated =
      '{"translation":"đụ má mày (đmm)","phonetic":"/ˌsiː.ɛnˈɛm/","kind":"slang","register":"rude","definitionEn":"A vulgar internet abbreviation.","meanings":[{"partOfSpeech":"slang","gloss":"Câu chửi tục"}],"nuance":"Common online.","toneWarning":"Very vulgar.","examples":[{"source":"He typed cnm.","target":"Nó gõ đmm."},{"source":"She is a CNM at the local';
    const result = parseTranslationOutput(truncated, {
      query: 'cnm',
      sourceLang: 'en',
      targetLang: 'vi',
      kind: 'word',
    });
    expect(result.translation).toBe('đụ má mày (đmm)');
    expect(result.kind).toBe('slang');
    expect(result.register).toBe('rude');
    expect(result.definitionEn).toBe('A vulgar internet abbreviation.');
    expect(result.meanings).toEqual([{ partOfSpeech: 'slang', gloss: 'Câu chửi tục' }]);
    expect(result.toneWarning).toBe('Very vulgar.');
    expect(result.examples).toEqual([{ source: 'He typed cnm.', target: 'Nó gõ đmm.' }]);
  });

  test('falls back gracefully when model returns plain prose', () => {
    const result = parseTranslationOutput('literally just plain text', {
      query: 'test',
      sourceLang: 'en',
      targetLang: 'zh-CN',
      kind: 'word',
    });
    expect(result.translation).toBe('literally just plain text');
    expect(result.meanings).toEqual([]);
  });

  test('streams from OpenAI-compatible mock server (Magpie style)', async () => {
    const server = Bun.serve({
      port: 0,
      fetch(req) {
        expect(req.url).toContain('/v1/chat/completions');
        const payload = JSON.stringify({
          kind: 'slang',
          translation: '真的绝了',
          meanings: [{ partOfSpeech: 'slang', gloss: '表示强烈认可' }],
          examples: [],
          synonyms: ['slay'],
          antonyms: [],
          related: [],
        });
        const sse = [
          `data: ${JSON.stringify({ choices: [{ delta: { content: payload.slice(0, 25) } }] })}\n\n`,
          `data: ${JSON.stringify({ choices: [{ delta: { content: payload.slice(25) } }] })}\n\n`,
          'data: [DONE]\n\n',
        ].join('');
        return new Response(sse, { headers: { 'Content-Type': 'text/event-stream' } });
      },
    });

    try {
      const cfg = createDefaultConfig('magpie');
      cfg.baseUrl = `http://127.0.0.1:${server.port}/v1`;
      const previews: string[] = [];
      const res = await translateWithLLM({
        query: 'no cap',
        sourceLang: 'en',
        targetLang: 'zh-CN',
        kind: 'slang',
        config: cfg,
        onStreamText: (_full, preview) => {
          if (preview) previews.push(preview);
        },
      });

      expect(res.translation).toBe('真的绝了');
      expect(res.synonyms).toEqual(['slay']);
      expect(previews.length).toBeGreaterThan(0);
    } finally {
      server.stop(true);
    }
  });

  test('streams from Anthropic-compatible mock server', async () => {
    const server = Bun.serve({
      port: 0,
      fetch(req) {
        expect(req.url).toContain('/v1/messages');
        const payload = JSON.stringify({
          kind: 'word',
          translation: '意外之喜',
          meanings: [],
          examples: [],
          synonyms: [],
          antonyms: [],
          related: [],
        });
        const sse = `data: ${JSON.stringify({ type: 'content_block_delta', delta: { type: 'text_delta', text: payload } })}\n\n`;
        return new Response(sse, { headers: { 'Content-Type': 'text/event-stream' } });
      },
    });

    try {
      const cfg = createDefaultConfig('magpie');
      cfg.protocol = 'anthropic';
      cfg.baseUrl = `http://127.0.0.1:${server.port}`;
      const res = await translateWithLLM({
        query: 'serendipity',
        sourceLang: 'en',
        targetLang: 'zh-CN',
        kind: 'word',
        config: cfg,
      });

      expect(res.translation).toBe('意外之喜');
    } finally {
      server.stop(true);
    }
  });
});
