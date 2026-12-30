import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { MagpieStatus } from './types';

const DEFAULT_MAGPIE_PORT = 3425;

export function getMagpieConfigPath(): string {
  const xdg = process.env.XDG_CONFIG_HOME;
  return join(xdg && xdg.trim() ? xdg : join(homedir(), '.config'), 'magpie', 'settings.json');
}

export function isMagpieAppInstalled(): boolean {
  if (process.platform === 'darwin') {
    return existsSync('/Applications/magpie.app') || existsSync(join(homedir(), 'Applications', 'magpie.app'));
  }
  return existsSync(getMagpieConfigPath());
}

export function readMagpiePort(configPath = getMagpieConfigPath()): { port: number; found: boolean } {
  if (!existsSync(configPath)) {
    return { port: DEFAULT_MAGPIE_PORT, found: false };
  }
  try {
    const raw = JSON.parse(readFileSync(configPath, 'utf8')) as Record<string, unknown>;
    const port = Number(raw.port);
    if (Number.isInteger(port) && port > 0 && port < 65536) {
      return { port, found: true };
    }
    return { port: DEFAULT_MAGPIE_PORT, found: true };
  } catch {
    return { port: DEFAULT_MAGPIE_PORT, found: false };
  }
}

export async function probeMagpie(timeoutMs = 1500): Promise<MagpieStatus> {
  const configPath = getMagpieConfigPath();
  const { port, found } = readMagpiePort(configPath);
  const baseUrl = `http://127.0.0.1:${port}/v1`;
  const installed = isMagpieAppInstalled() || found;

  try {
    const res = await fetch(`${baseUrl}/models`, {
      headers: { Authorization: 'Bearer magpie-local' },
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) {
      return {
        installed,
        configPath,
        settingsFound: found,
        port,
        baseUrl,
        reachable: true,
        models: [],
        error: `HTTP ${res.status}`,
      };
    }

    const body = (await res.json()) as { data?: Array<{ id?: string }> };
    const models = (body.data ?? [])
      .map((item) => item.id)
      .filter((id): id is string => typeof id === 'string' && id.length > 0);

    return {
      installed,
      configPath,
      settingsFound: found,
      port,
      baseUrl,
      reachable: true,
      models,
    };
  } catch (err) {
    return {
      installed,
      configPath,
      settingsFound: found,
      port,
      baseUrl,
      reachable: false,
      models: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
