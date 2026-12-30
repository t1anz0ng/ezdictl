import { resolveApiKey } from './config';
import type { EzdictConfig, ProviderPreset } from './types';

export interface ModelMetadata {
  ownedBy?: string;
  label?: string;
  promptPerM?: number;
  completionPerM?: number;
  isRoutingGroup?: boolean;
}

export interface ModelCatalogResult {
  models: string[];
  meta?: Record<string, ModelMetadata>;
  source: 'live' | 'preset';
  error?: string;
}

export const CURATED_MODELS: Record<ProviderPreset, string[]> = {
  openai: [
    'gpt-4o-mini',
    'gpt-4o',
    'gpt-4.1-mini',
    'gpt-4.1-nano',
    'gpt-4.1',
    'o4-mini',
    'o3-mini',
  ],
  anthropic: [
    'claude-3-5-haiku-latest',
    'claude-sonnet-4-20250514',
    'claude-3-7-sonnet-latest',
    'claude-3-5-sonnet-latest',
    'claude-opus-4-20250514',
  ],
  openrouter: [
    'openai/gpt-4o-mini',
    'openai/gpt-4.1-mini',
    'anthropic/claude-3.5-haiku',
    'anthropic/claude-sonnet-4',
    'google/gemini-2.5-flash',
    'deepseek/deepseek-chat-v3-0324',
    'qwen/qwen-2.5-72b-instruct',
  ],
  ollama: [
    'qwen2.5:7b',
    'qwen2.5:14b',
    'llama3.2:latest',
    'gemma3:4b',
    'gemma3:12b',
    'deepseek-r1:8b',
    'mistral:latest',
  ],
  magpie: [
    'gpt-4o-mini',
    'gpt-4o',
    'claude-3-5-haiku-latest',
    'claude-sonnet-4-20250514',
    'gemini-2.5-flash',
  ],
  custom: [
    'gpt-4o-mini',
    'gpt-4o',
    'claude-3-5-haiku-latest',
    'deepseek-chat',
    'qwen-plus',
  ],
};

const CURATED_TTS_MODELS = [
  'openai/gpt-4o-mini-tts',
  'gpt-4o-mini-tts',
  'tts-1',
  'tts-1-hd',
];

function modelsEndpoint(config: EzdictConfig, kind?: 'speech'): string {
  const base = config.baseUrl.trim().replace(/\/+$/, '');
  const path = base.endsWith('/chat/completions')
    ? base.replace(/\/chat\/completions$/, '/models')
    : base.endsWith('/messages')
      ? base.replace(/\/messages$/, '/models')
      : base.endsWith('/v1')
        ? `${base}/models`
        : `${base}/v1/models`;
  return kind === 'speech' ? `${path}?kind=speech` : path;
}

export function mergeUniqueModels(current: string, primary: string[], fallback: string[] = []): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of [current, ...primary, ...fallback]) {
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

export function filterModels(models: string[], query: string): string[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return models;
  const tokens = trimmed.split(/\s+/).filter(Boolean);

  const scored: Array<{ model: string; score: number }> = [];
  for (const model of models) {
    const lower = model.toLowerCase();
    if (!tokens.every((tok) => lower.includes(tok))) continue;
    let score = 0;
    if (lower === trimmed) score = 100;
    else if (lower.startsWith(trimmed)) score = 60;
    else if (lower.includes(trimmed)) score = 40;
    else score = 20;
    // Slight preference for shorter exact-feeling IDs
    score -= lower.length * 0.01;
    scored.push({ model, score });
  }

  return scored.sort((a, b) => b.score - a.score).map((item) => item.model);
}

export async function fetchAvailableModels(
  config: EzdictConfig,
  timeoutMs = 3000,
  kind?: 'speech',
): Promise<ModelCatalogResult> {
  const fallback =
    kind === 'speech'
      ? mergeUniqueModels(config.tts.model, CURATED_TTS_MODELS)
      : mergeUniqueModels(config.model, CURATED_MODELS[config.provider] ?? CURATED_MODELS.custom);
  const apiKey = resolveApiKey(config);
  const endpoint = modelsEndpoint(config, kind);

  if (!apiKey && config.provider !== 'magpie' && config.provider !== 'ollama') {
    return {
      models: fallback,
      source: 'preset',
      error: `No API key set (showing curated ${config.provider} list)`,
    };
  }

  try {
    const headers: Record<string, string> = {};
    if (config.protocol === 'anthropic') {
      headers['x-api-key'] = apiKey || 'magpie-local';
      headers.Authorization = `Bearer ${apiKey || 'magpie-local'}`;
      headers['anthropic-version'] = '2023-06-01';
    } else if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    const res = await fetch(endpoint, {
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) {
      return {
        models: fallback,
        source: 'preset',
        error: `Endpoint returned HTTP ${res.status} (showing curated list)`,
      };
    }

    const body = (await res.json()) as {
      data?: Array<{
        id?: string;
        name?: string;
        owned_by?: string;
        magpie_label?: string;
        pricing?: { prompt?: string | number; completion?: string | number };
      }>;
      models?: Array<{ id?: string; name?: string; owned_by?: string } | string>;
    };

    const live: string[] = [];
    const meta: Record<string, ModelMetadata> = {};
    if (Array.isArray(body.data)) {
      for (const item of body.data) {
        const id =
          typeof item?.id === 'string' && item.id.trim()
            ? item.id.trim()
            : typeof item?.name === 'string' && item.name.trim()
              ? item.name.trim()
              : '';
        if (!id) continue;
        live.push(id);
        const promptRaw = Number(item.pricing?.prompt);
        const completionRaw = Number(item.pricing?.completion);
        meta[id] = {
          ownedBy: typeof item.owned_by === 'string' && item.owned_by.trim() ? item.owned_by.trim() : undefined,
          label: typeof item.magpie_label === 'string' && item.magpie_label.trim() ? item.magpie_label.trim() : undefined,
          promptPerM: Number.isFinite(promptRaw) && promptRaw > 0 ? Number((promptRaw * 1_000_000).toFixed(2)) : undefined,
          completionPerM:
            Number.isFinite(completionRaw) && completionRaw > 0
              ? Number((completionRaw * 1_000_000).toFixed(2))
              : undefined,
          isRoutingGroup:
            id.startsWith('auto/') ||
            (typeof item.magpie_label === 'string' && item.magpie_label.toLowerCase().includes('routing group')),
        };
      }
    } else if (Array.isArray(body.models)) {
      for (const item of body.models) {
        if (typeof item === 'string') {
          if (item.trim()) live.push(item.trim());
        } else if (item && typeof item === 'object') {
          const id =
            typeof item.id === 'string' && item.id.trim()
              ? item.id.trim()
              : typeof item.name === 'string' && item.name.trim()
                ? item.name.trim()
                : '';
          if (!id) continue;
          live.push(id);
          if (typeof item.owned_by === 'string' && item.owned_by.trim()) {
            meta[id] = { ownedBy: item.owned_by.trim() };
          }
        }
      }
    }

    if (live.length === 0) {
      return {
        models: fallback,
        source: 'preset',
        error: 'Endpoint returned no models (showing curated list)',
      };
    }

    return {
      models: mergeUniqueModels(config.model, live.sort((a, b) => a.localeCompare(b))),
      meta,
      source: 'live',
    };
  } catch (err) {
    return {
      models: fallback,
      source: 'preset',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
