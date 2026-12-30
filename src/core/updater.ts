import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { VERSION } from '../version';
import { getCacheDir } from './config';
import type { UpdateInfo } from './types';

const CHECK_TTL_MS = 24 * 60 * 60 * 1000;

export function compareSemver(a: string, b: string): number {
  const parse = (v: string) =>
    v
      .trim()
      .replace(/^v/, '')
      .split('-')[0]!
      .split('.')
      .map((n) => Number.parseInt(n, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

export function getPlatformAssetName(): string | null {
  const os = process.platform === 'darwin' ? 'darwin' : process.platform === 'linux' ? 'linux' : null;
  const arch = process.arch === 'arm64' ? 'arm64' : process.arch === 'x64' ? 'x64' : null;
  if (!os || !arch) return null;
  return `ezdict-${os}-${arch}`;
}

function getCacheFile(): string {
  return join(getCacheDir(), 'update-check.json');
}

export function readCachedUpdateInfo(): UpdateInfo | null {
  const file = getCacheFile();
  if (!existsSync(file)) return null;
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as UpdateInfo;
    if (!parsed.checkedAt) return null;
    const age = Date.now() - Date.parse(parsed.checkedAt);
    if (Number.isNaN(age) || age > CHECK_TTL_MS) return null;
    parsed.hasUpdate = compareSemver(parsed.latestVersion, VERSION) > 0;
    return parsed;
  } catch {
    return null;
  }
}

function writeCachedUpdateInfo(info: UpdateInfo): void {
  try {
    mkdirSync(dirname(getCacheFile()), { recursive: true });
    writeFileSync(getCacheFile(), JSON.stringify(info, null, 2), 'utf8');
  } catch {
    // Non-fatal cache failure
  }
}

interface GitHubRelease {
  tag_name?: string;
  html_url?: string;
  published_at?: string;
  assets?: Array<{ name?: string; browser_download_url?: string }>;
}

export async function checkForUpdate(
  repo: string,
  opts: { useCache?: boolean; timeoutMs?: number } = {},
): Promise<UpdateInfo> {
  if (opts.useCache) {
    const cached = readCachedUpdateInfo();
    if (cached) return cached;
  }

  const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': `ezdict/${VERSION}`,
    },
    signal: AbortSignal.timeout(opts.timeoutMs ?? 5000),
  });

  if (!res.ok) {
    throw new Error(`Update check failed (${res.status}) for ${repo}`);
  }

  const release = (await res.json()) as GitHubRelease;
  const latestVersion = (release.tag_name ?? VERSION).replace(/^v/, '');
  const assetName = getPlatformAssetName();
  const asset = release.assets?.find((a) => a.name === assetName);
  const checksum = release.assets?.find((a) => a.name === 'SHA256SUMS');

  const info: UpdateInfo = {
    currentVersion: VERSION,
    latestVersion,
    hasUpdate: compareSemver(latestVersion, VERSION) > 0,
    releaseUrl: release.html_url ?? `https://github.com/${repo}/releases`,
    assetName: asset?.name,
    assetUrl: asset?.browser_download_url,
    checksumUrl: checksum?.browser_download_url,
    publishedAt: release.published_at,
    checkedAt: new Date().toISOString(),
  };

  writeCachedUpdateInfo(info);
  return info;
}

export async function sha256Hex(data: ArrayBuffer | Uint8Array): Promise<string> {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function parseChecksumForAsset(checksumsText: string, assetName: string): string | null {
  for (const line of checksumsText.split(/\r?\n/)) {
    const match = line.trim().match(/^([a-fA-F0-9]{64})\s+\*?(.+)$/);
    if (match && match[2] === assetName) {
      return match[1]!.toLowerCase();
    }
  }
  return null;
}

export async function performSelfUpdate(info: UpdateInfo): Promise<{ updatedTo: string; targetPath: string }> {
  if (!info.assetUrl || !info.assetName) {
    throw new Error(`No prebuilt binary found for ${process.platform}/${process.arch}. Release: ${info.releaseUrl}`);
  }

  const execPath = process.execPath;
  if (execPath.endsWith('/bun') || execPath.endsWith('bun.exe')) {
    throw new Error(
      `Running from source via Bun. Update with "git pull && bun install" or install the compiled release binary from ${info.releaseUrl}`,
    );
  }

  const binaryRes = await fetch(info.assetUrl, { signal: AbortSignal.timeout(60_000) });
  if (!binaryRes.ok) {
    throw new Error(`Failed to download ${info.assetName} (${binaryRes.status})`);
  }
  const binaryBytes = new Uint8Array(await binaryRes.arrayBuffer());

  if (info.checksumUrl) {
    const sumRes = await fetch(info.checksumUrl, { signal: AbortSignal.timeout(10_000) });
    if (sumRes.ok) {
      const expected = parseChecksumForAsset(await sumRes.text(), info.assetName);
      if (expected) {
        const actual = await sha256Hex(binaryBytes);
        if (actual !== expected) {
          throw new Error(`SHA256 mismatch for ${info.assetName}: expected ${expected}, got ${actual}`);
        }
      }
    }
  }

  const tempPath = join(tmpdir(), `ezdict-update-${Date.now()}`);
  writeFileSync(tempPath, binaryBytes);
  chmodSync(tempPath, 0o755);

  try {
    renameSync(tempPath, execPath);
  } catch {
    // Cross-device rename fallback: copy then swap inside target directory
    const sidecar = `${execPath}.new`;
    writeFileSync(sidecar, binaryBytes);
    chmodSync(sidecar, 0o755);
    renameSync(sidecar, execPath);
  }

  return { updatedTo: info.latestVersion, targetPath: execPath };
}
