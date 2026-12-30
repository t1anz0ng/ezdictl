import { resolveApiKey } from './config';
import type { EzdictConfig, ProviderPreset } from './types';

export interface ModelCatalogResult {
  models: string[];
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

function modelsEndpoint(config: EzdictConfig): string {
  const base = config.baseUrl.trim().replace(/\/+$/, '');
  if (base.endsWith('/chat/completions')) return base.replace(/\/chat\/completions$/, '/models');
  if (base.endsWith('/messages')) return base.replace(/\/messages$/, '/models');
  if (base.endsWith('/v1')) return `${base}/models`;
  return `${base}/v1/models`;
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
): Promise<ModelCatalogResult> {
  const fallback = mergeUniqueModels(config.model, CURATED_MODELS[config.provider] ?? CURATED_MODELS.custom);
  const apiKey = resolveApiKey(config);
  const endpoint = modelsEndpoint(config);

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
      data?: Array<{ id?: string; name?: string }>;
      models?: Array<{ id?: string; name?: string } | string>;
    };

    const live: string[] = [];
    if (Array.isArray(body.data)) {
      for (const item of body.data) {
        if (typeof item?.id === 'string' && item.id.trim()) live.push(item.id.trim());
        else if (typeof item?.name === 'string' && item.name.trim()) live.push(item.name.trim());
      }
    } else if (Array.isArray(body.models)) {
      for (const item of body.models) {
        if (typeof item === 'string') {
          if (item.trim()) live.push(item.trim());
        } else if (item && typeof item === 'object') {
          if (typeof item.id === 'string' && item.id.trim()) live.push(item.id.trim());
          else if (typeof item.name === 'string' && item.name.trim()) live.push(item.name.trim());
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
