import { resolveApiKey } from './config';
import { langLabel, normalizeLangCode } from './lang';
import { buildSystemPrompt, buildUserPrompt } from './prompts';
import type {
  DefinitionMeaning,
  ExampleSentence,
  EzdictConfig,
  ImageAttachment,
  TextKind,
  TranslationResult,
} from './types';

export interface TranslateRequest {
  query: string;
  sourceLang: string;
  targetLang: string;
  kind: TextKind;
  config: EzdictConfig;
  images?: ImageAttachment[];
  fast?: boolean;
  signal?: AbortSignal;
  onStreamText?: (
    partialText: string,
    previewTranslation: string,
    partialResult: Partial<TranslationResult>,
  ) => void;
}

function normalizeEndpoint(baseUrl: string, protocol: 'openai' | 'anthropic'): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (protocol === 'anthropic') {
    if (trimmed.endsWith('/v1/messages')) return trimmed;
    if (trimmed.endsWith('/v1')) return `${trimmed}/messages`;
    return `${trimmed}/v1/messages`;
  }
  if (trimmed.endsWith('/chat/completions')) return trimmed;
  if (trimmed.endsWith('/v1')) return `${trimmed}/chat/completions`;
  return `${trimmed}/v1/chat/completions`;
}

function unescapeJsonString(raw: string): string {
  return raw
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '')
    .replace(/\\t/g, '\t')
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, '\\');
}

function extractJsonStringField(raw: string, key: string): string {
  const re = new RegExp(`"${key}"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)`);
  const match = raw.match(re);
  return match?.[1] ? unescapeJsonString(match[1]) : '';
}

function extractCompleteObjectsFromArray<T>(raw: string, key: string): T[] {
  const keyIdx = raw.indexOf(`"${key}"`);
  if (keyIdx === -1) return [];
  const startBracket = raw.indexOf('[', keyIdx);
  if (startBracket === -1) return [];
  const out: T[] = [];
  let depth = 0;
  let inString = false;
  let escape = false;
  let objStart = -1;

  for (let i = startBracket + 1; i < raw.length; i++) {
    const ch = raw[i]!;
    if (escape) {
      escape = false;
      continue;
    }
    if (inString) {
      if (ch === '\\') escape = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      if (depth === 0) objStart = i;
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0 && objStart !== -1) {
        try {
          out.push(JSON.parse(raw.slice(objStart, i + 1)) as T);
        } catch {
          // Wait for complete valid object
        }
        objStart = -1;
      }
    } else if (ch === ']' && depth === 0) {
      break;
    }
  }
  return out;
}

function extractCompleteStringsFromArray(raw: string, key: string): string[] {
  const re = new RegExp(`"${key}"\\s*:\\s*\\[([^\\]]*)\\]`);
  const match = raw.match(re);
  if (!match?.[1]) return [];
  try {
    const parsed = JSON.parse(`[${match[1]}]`);
    return Array.isArray(parsed)
      ? parsed.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

export function extractPartialTranslation(raw: string): string {
  return extractJsonStringField(raw, 'translation');
}

export function parsePartialTranslation(
  raw: string,
  meta: Pick<TranslateRequest, 'query' | 'sourceLang' | 'targetLang' | 'kind'>,
): Partial<TranslationResult> {
  const translation = extractJsonStringField(raw, 'translation');
  const rawSourceLang = extractJsonStringField(raw, 'sourceLang');
  const rawTargetLang = extractJsonStringField(raw, 'targetLang');
  const definitionEn = extractJsonStringField(raw, 'definitionEn');
  const phonetic = extractJsonStringField(raw, 'phonetic');
  const register = extractJsonStringField(raw, 'register');
  const rawKind = extractJsonStringField(raw, 'kind');
  const nuance = extractJsonStringField(raw, 'nuance');
  const origin = extractJsonStringField(raw, 'origin');
  const toneWarning = extractJsonStringField(raw, 'toneWarning');

  const rawMeanings = extractCompleteObjectsFromArray<Record<string, unknown>>(raw, 'meanings');
  const rawExamples = extractCompleteObjectsFromArray<Record<string, unknown>>(raw, 'examples');

  return {
    query: meta.query,
    sourceLang: rawSourceLang ? normalizeLangCode(rawSourceLang) : meta.sourceLang,
    targetLang: rawTargetLang ? normalizeLangCode(rawTargetLang) : meta.targetLang,
    kind: normalizeKind(rawKind, meta.kind),
    register: register || undefined,
    phonetic: phonetic || undefined,
    translation: translation || undefined,
    definitionEn: definitionEn || undefined,
    meanings: asMeanings(rawMeanings),
    nuance: nuance || undefined,
    origin: origin || undefined,
    toneWarning: toneWarning || undefined,
    examples: asExamples(rawExamples),
    synonyms: extractCompleteStringsFromArray(raw, 'synonyms'),
    antonyms: extractCompleteStringsFromArray(raw, 'antonyms'),
    related: extractCompleteStringsFromArray(raw, 'related'),
  };
}

function stripCodeFences(text: string): string {
  const trimmed = text.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenceMatch && fenceMatch[1]) return fenceMatch[1].trim();
  const unclosedFence = trimmed.match(/^```(?:json)?\s*([\s\S]*)$/i);
  if (unclosedFence && unclosedFence[1]) return unclosedFence[1].trim();
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

function normalizeKind(raw: unknown, fallback: TextKind): TextKind {
  if (raw === 'word' || raw === 'slang' || raw === 'idiom' || raw === 'phrase' || raw === 'sentence') {
    return raw;
  }
  return fallback;
}

function asStringArray(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean)
    .slice(0, limit);
}

function asMeanings(value: unknown): DefinitionMeaning[] {
  if (!Array.isArray(value)) return [];
  const out: DefinitionMeaning[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const gloss = typeof obj.gloss === 'string' ? obj.gloss.trim() : '';
    if (!gloss) continue;
    out.push({
      partOfSpeech: typeof obj.partOfSpeech === 'string' ? obj.partOfSpeech.trim() : '',
      gloss,
      literal: typeof obj.literal === 'string' && obj.literal.trim() ? obj.literal.trim() : undefined,
    });
  }
  return out.slice(0, 5);
}

function asExamples(value: unknown): ExampleSentence[] {
  if (!Array.isArray(value)) return [];
  const out: ExampleSentence[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const source = typeof obj.source === 'string' ? obj.source.trim() : '';
    const target = typeof obj.target === 'string' ? obj.target.trim() : '';
    if (!source && !target) continue;
    out.push({
      source,
      target,
      note: typeof obj.note === 'string' && obj.note.trim() ? obj.note.trim() : undefined,
    });
  }
  return out.slice(0, 4);
}

export function parseTranslationOutput(
  rawText: string,
  meta: Pick<TranslateRequest, 'query' | 'sourceLang' | 'targetLang' | 'kind'> & {
    model?: string;
    provider?: string;
    latencyMs?: number;
  },
): TranslationResult {
  const cleaned = stripCodeFences(rawText);
  try {
    const parsed = JSON.parse(cleaned) as Record<string, unknown>;
    const translation = typeof parsed.translation === 'string' ? parsed.translation.trim() : '';
    const resolvedSource =
      typeof parsed.sourceLang === 'string' && parsed.sourceLang.trim()
        ? normalizeLangCode(parsed.sourceLang)
        : meta.sourceLang;
    const resolvedTarget =
      typeof parsed.targetLang === 'string' && parsed.targetLang.trim()
        ? normalizeLangCode(parsed.targetLang)
        : meta.targetLang;
    return {
      query: meta.query,
      normalized: typeof parsed.normalized === 'string' && parsed.normalized.trim() ? parsed.normalized.trim() : undefined,
      sourceLang: resolvedSource,
      targetLang: resolvedTarget,
      kind: normalizeKind(parsed.kind, meta.kind),
      register: typeof parsed.register === 'string' && parsed.register.trim() ? parsed.register.trim() : undefined,
      phonetic: typeof parsed.phonetic === 'string' && parsed.phonetic.trim() ? parsed.phonetic.trim() : undefined,
      translation: translation || rawText.trim(),
      definitionEn:
        typeof parsed.definitionEn === 'string' && parsed.definitionEn.trim()
          ? parsed.definitionEn.trim()
          : undefined,
      meanings: asMeanings(parsed.meanings),
      nuance: typeof parsed.nuance === 'string' && parsed.nuance.trim() ? parsed.nuance.trim() : undefined,
      origin: typeof parsed.origin === 'string' && parsed.origin.trim() ? parsed.origin.trim() : undefined,
      toneWarning: typeof parsed.toneWarning === 'string' && parsed.toneWarning.trim() ? parsed.toneWarning.trim() : undefined,
      examples: asExamples(parsed.examples),
      synonyms: asStringArray(parsed.synonyms, 6),
      antonyms: asStringArray(parsed.antonyms, 4),
      related: asStringArray(parsed.related, 5),
      model: meta.model,
      provider: meta.provider,
      latencyMs: meta.latencyMs,
      raw: rawText,
    };
  } catch {
    // Salvage structured fields when JSON is truncated (e.g. hit max_tokens) or missing a closing brace
    const salvaged = parsePartialTranslation(cleaned, meta);
    if (salvaged.translation) {
      return {
        query: meta.query,
        sourceLang: salvaged.sourceLang ?? meta.sourceLang,
        targetLang: salvaged.targetLang ?? meta.targetLang,
        kind: normalizeKind(salvaged.kind, meta.kind),
        register: salvaged.register,
        phonetic: salvaged.phonetic,
        translation: salvaged.translation,
        definitionEn: salvaged.definitionEn,
        meanings: salvaged.meanings ?? [],
        nuance: salvaged.nuance,
        origin: salvaged.origin,
        toneWarning: salvaged.toneWarning,
        examples: salvaged.examples ?? [],
        synonyms: salvaged.synonyms ?? [],
        antonyms: salvaged.antonyms ?? [],
        related: salvaged.related ?? [],
        model: meta.model,
        provider: meta.provider,
        latencyMs: meta.latencyMs,
        raw: rawText,
      };
    }

    return {
      query: meta.query,
      sourceLang: meta.sourceLang,
      targetLang: meta.targetLang,
      kind: meta.kind,
      translation: rawText.trim(),
      meanings: [],
      examples: [],
      synonyms: [],
      antonyms: [],
      related: [],
      model: meta.model,
      provider: meta.provider,
      latencyMs: meta.latencyMs,
      raw: rawText,
    };
  }
}

async function consumeOpenAISSE(
  response: Response,
  onChunk: (delta: string) => void,
): Promise<string> {
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('text/event-stream')) {
    const json = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = json.choices?.[0]?.message?.content ?? '';
    if (content) onChunk(content);
    return content;
  }

  const reader = response.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let buffer = '';
  let full = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const data = trimmed.slice(5).trim();
      if (!data || data === '[DONE]') continue;
      try {
        const parsed = JSON.parse(data) as {
          choices?: Array<{ delta?: { content?: string }; message?: { content?: string } }>;
        };
        const delta = parsed.choices?.[0]?.delta?.content ?? parsed.choices?.[0]?.message?.content ?? '';
        if (delta) {
          full += delta;
          onChunk(delta);
        }
      } catch {
        // Ignore malformed SSE keepalive frames
      }
    }
  }
  return full;
}

async function consumeAnthropicSSE(
  response: Response,
  onChunk: (delta: string) => void,
): Promise<string> {
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('text/event-stream')) {
    const json = (await response.json()) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    const text = (json.content ?? [])
      .filter((block) => block.type === 'text' && typeof block.text === 'string')
      .map((block) => block.text!)
      .join('');
    if (text) onChunk(text);
    return text;
  }

  const reader = response.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let buffer = '';
  let full = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const data = trimmed.slice(5).trim();
      if (!data) continue;
      try {
        const parsed = JSON.parse(data) as {
          type?: string;
          delta?: { type?: string; text?: string };
        };
        if (parsed.type === 'content_block_delta' && parsed.delta?.text) {
          full += parsed.delta.text;
          onChunk(parsed.delta.text);
        }
      } catch {
        // Ignore non-JSON SSE frames
      }
    }
  }
  return full;
}

export async function translateWithLLM(req: TranslateRequest): Promise<TranslationResult> {
  const { config } = req;
  const apiKey = resolveApiKey(config);
  const endpoint = normalizeEndpoint(config.baseUrl, config.protocol);

  if (!apiKey && config.provider !== 'magpie' && config.provider !== 'ollama') {
    throw new Error(
      `No API key configured for "${config.provider}". Run "ezdict setup", set ${config.apiKeyEnv || 'EZDICT_API_KEY'}, or edit ~/.config/ezdict/config.json (run "ezdict config edit").`,
    );
  }

  const images = req.images ?? [];
  const hasImages = images.length > 0;
  const systemPrompt = buildSystemPrompt(config.prompts, req.kind, { fast: req.fast });
  const userPrompt = buildUserPrompt({
    query: req.query,
    sourceLangLabel: langLabel(req.sourceLang),
    targetLangLabel: langLabel(req.targetLang),
    kind: req.kind,
    fast: req.fast,
    imageCount: images.length,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('Request timed out')), config.timeoutMs);
  const onExternalAbort = () => controller.abort(req.signal?.reason);
  if (req.signal) {
    if (req.signal.aborted) {
      clearTimeout(timer);
      throw req.signal.reason ?? new Error('Aborted');
    }
    req.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const startedAt = performance.now();
  try {
    let response: Response;
    if (config.protocol === 'anthropic') {
      const userContent = hasImages
        ? [
            ...images.map((img) => ({
              type: 'image',
              source: {
                type: 'base64',
                media_type: img.mediaType,
                data: img.base64,
              },
            })),
            { type: 'text', text: userPrompt },
          ]
        : userPrompt;
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey || 'magpie-local',
          Authorization: `Bearer ${apiKey || 'magpie-local'}`,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: config.model,
          max_tokens: req.fast ? 512 : 1536,
          temperature: config.temperature,
          stream: true,
          system: systemPrompt,
          messages: [{ role: 'user', content: userContent }],
        }),
        signal: controller.signal,
      });
    } else {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

      const userContent = hasImages
        ? [
            { type: 'text', text: userPrompt },
            ...images.map((img) => ({
              type: 'image_url',
              image_url: { url: `data:${img.mediaType};base64,${img.base64}` },
            })),
          ]
        : userPrompt;

      const payload: Record<string, unknown> = {
        model: config.model,
        temperature: config.temperature,
        max_tokens: req.fast ? 512 : 1536,
        stream: true,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userContent },
        ],
      };
      const isReasoningFamily = /(^|\/)(gpt-5|gpt-6|o[134])/i.test(config.model);
      const effort = config.reasoningEffort || (req.fast && isReasoningFamily ? 'none' : '');
      if (effort) {
        payload.reasoning_effort = effort;
      }

      response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
    }

    if (!response.ok) {
      const detail = (await response.text().catch(() => '')).slice(0, 300);
      const looksLikeUnsupportedImage =
        hasImages &&
        (response.status === 400 ||
          response.status === 404 ||
          response.status === 415 ||
          response.status === 422) &&
        (/image|vision|multimodal|media_type|unsupported.*(type|content|input|modality)|does not support/i.test(
          detail,
        ) ||
          detail.trim().length > 0);
      if (looksLikeUnsupportedImage) {
        throw new Error(
          `Model "${config.model}" rejected image input (${response.status}). Switch to a vision-capable model with [m].${detail ? ` Detail: ${detail}` : ''}`,
        );
      }
      throw new Error(
        `LLM request failed (${response.status} ${response.statusText}) at ${endpoint}${detail ? `: ${detail}` : ''}`,
      );
    }

    let accumulated = '';
    const onDelta = (delta: string) => {
      accumulated += delta;
      if (req.onStreamText) {
        const preview = extractPartialTranslation(accumulated);
        const partial = parsePartialTranslation(accumulated, {
          query: req.query,
          sourceLang: req.sourceLang,
          targetLang: req.targetLang,
          kind: req.kind,
        });
        req.onStreamText(accumulated, preview, partial);
      }
    };

    const fullText =
      config.protocol === 'anthropic'
        ? await consumeAnthropicSSE(response, onDelta)
        : await consumeOpenAISSE(response, onDelta);

    const latencyMs = Math.round(performance.now() - startedAt);
    return parseTranslationOutput(fullText, {
      query: req.query,
      sourceLang: req.sourceLang,
      targetLang: req.targetLang,
      kind: req.kind,
      model: config.model,
      provider: config.provider,
      latencyMs,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('Unable to connect') || msg.includes('ECONNREFUSED') || msg.includes('fetch failed')) {
      const hint =
        config.provider === 'magpie'
          ? ' Start Magpie (or run "ezdict config magpie") to verify its local gateway port.'
          : '';
      throw new Error(`Cannot reach ${endpoint}.${hint}`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (req.signal) req.signal.removeEventListener('abort', onExternalAbort);
  }
}
