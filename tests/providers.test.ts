import { describe, expect, test } from 'bun:test';
import { createDefaultConfig } from '../src/core/config';
import { translateWithLLM } from '../src/core/llm';
import { fetchAvailableModels } from '../src/core/models';

function makeJsonPayload(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    kind: 'slang',
    register: 'internet',
    phonetic: '/loʊ kiː/',
    translation: '有点；暗暗地',
    meanings: [{ partOfSpeech: 'slang', gloss: '稍微、低调地' }],
    nuance: 'Casual softener.',
    examples: [{ source: 'I lowkey love it.', target: '我其实还挺喜欢的。' }],
    synonyms: ['kinda', 'sorta'],
    antonyms: ['highkey'],
    related: ['low-key'],
    ...overrides,
  });
}

describe('provider integration matrix (mocked)', () => {
  test('OpenRouter: handles /api/v1/models and /api/v1/chat/completions with Bearer auth', async () => {
    let sawAuth = '';
    let sawModel = '';
    const server = Bun.serve({
      port: 0,
      async fetch(req) {
        const url = new URL(req.url);
        sawAuth = req.headers.get('authorization') ?? '';
        if (url.pathname === '/api/v1/models') {
          return Response.json({
            data: [{ id: 'openai/gpt-4o-mini' }, { id: 'anthropic/claude-3.5-haiku' }],
          });
        }
        if (url.pathname === '/api/v1/chat/completions') {
          const body = (await req.json()) as { model: string };
          sawModel = body.model;
          const sse =
            `data: ${JSON.stringify({ choices: [{ delta: { content: makeJsonPayload() } }] })}\n\n` +
            'data: [DONE]\n\n';
          return new Response(sse, { headers: { 'Content-Type': 'text/event-stream' } });
        }
        return new Response('not found', { status: 404 });
      },
    });

    try {
      const cfg = createDefaultConfig('openrouter');
      cfg.baseUrl = `http://127.0.0.1:${server.port}/api/v1`;
      cfg.apiKey = 'sk-or-test-key';
      cfg.model = 'anthropic/claude-3.5-haiku';

      const catalog = await fetchAvailableModels(cfg);
      expect(catalog.source).toBe('live');
      expect(catalog.models).toContain('openai/gpt-4o-mini');
      expect(sawAuth).toBe('Bearer sk-or-test-key');

      const res = await translateWithLLM({
        query: 'lowkey',
        sourceLang: 'en',
        targetLang: 'zh-CN',
        kind: 'slang',
        config: cfg,
      });
      expect(sawModel).toBe('anthropic/claude-3.5-haiku');
      expect(res.translation).toBe('有点；暗暗地');
    } finally {
      server.stop(true);
    }
  });

  test('Ollama: works without API key and parses { models: [{ name }] }', async () => {
    const server = Bun.serve({
      port: 0,
      fetch(req) {
        const url = new URL(req.url);
        if (url.pathname === '/v1/models') {
          return Response.json({
            models: [{ name: 'qwen2.5:7b' }, { name: 'llama3.2:latest' }],
          });
        }
        if (url.pathname === '/v1/chat/completions') {
          // Non-streaming JSON fallback
          return Response.json({
            choices: [{ message: { content: makeJsonPayload({ translation: '低调地；有点' }) } }],
          });
        }
        return new Response('not found', { status: 404 });
      },
    });

    try {
      const cfg = createDefaultConfig('ollama');
      cfg.baseUrl = `http://127.0.0.1:${server.port}/v1`;
      cfg.apiKey = '';

      const catalog = await fetchAvailableModels(cfg);
      expect(catalog.source).toBe('live');
      expect(catalog.models).toContain('llama3.2:latest');

      const res = await translateWithLLM({
        query: 'lowkey',
        sourceLang: 'en',
        targetLang: 'zh-CN',
        kind: 'slang',
        config: cfg,
      });
      expect(res.translation).toBe('低调地；有点');
    } finally {
      server.stop(true);
    }
  });

  test('Anthropic: sends x-api-key + anthropic-version and handles non-streaming JSON fallback', async () => {
    let sawApiKey = '';
    let sawVersion = '';
    const server = Bun.serve({
      port: 0,
      fetch(req) {
        sawApiKey = req.headers.get('x-api-key') ?? '';
        sawVersion = req.headers.get('anthropic-version') ?? '';
        return Response.json({
          content: [{ type: 'text', text: makeJsonPayload({ translation: '暗暗地；有点' }) }],
        });
      },
    });

    try {
      const cfg = createDefaultConfig('anthropic');
      cfg.baseUrl = `http://127.0.0.1:${server.port}`;
      cfg.apiKey = 'sk-ant-mock';

      const res = await translateWithLLM({
        query: 'lowkey',
        sourceLang: 'en',
        targetLang: 'zh-CN',
        kind: 'slang',
        config: cfg,
      });
      expect(sawApiKey).toBe('sk-ant-mock');
      expect(sawVersion).toBe('2023-06-01');
      expect(res.translation).toBe('暗暗地；有点');
    } finally {
      server.stop(true);
    }
  });

  test('Error handling: surfaces HTTP 401 and 429 cleanly', async () => {
    const server = Bun.serve({
      port: 0,
      fetch(req) {
        const status = req.url.includes('429') ? 429 : 401;
        return new Response('quota exceeded', { status });
      },
    });

    try {
      const cfg = createDefaultConfig('openai');
      cfg.apiKey = 'sk-bad';
      cfg.baseUrl = `http://127.0.0.1:${server.port}/401/v1`;
      await expect(
        translateWithLLM({ query: 'hi', sourceLang: 'en', targetLang: 'zh-CN', kind: 'word', config: cfg }),
      ).rejects.toThrow(/401/);

      cfg.baseUrl = `http://127.0.0.1:${server.port}/429/v1`;
      await expect(
        translateWithLLM({ query: 'hi', sourceLang: 'en', targetLang: 'zh-CN', kind: 'word', config: cfg }),
      ).rejects.toThrow(/429/);
    } finally {
      server.stop(true);
    }
  });
});
