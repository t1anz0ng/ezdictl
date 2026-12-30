import { readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ImageAttachment } from './types';

function runClipboardRead(cmd: string[]): string | null {
  try {
    const proc = Bun.spawnSync(cmd, { stdout: 'pipe', stderr: 'ignore' });
    if (proc.exitCode !== 0) return null;
    return proc.stdout.toString('utf8');
  } catch {
    return null;
  }
}

function runClipboardReadBytes(cmd: string[]): Uint8Array | null {
  try {
    const proc = Bun.spawnSync(cmd, { stdout: 'pipe', stderr: 'ignore' });
    if (proc.exitCode !== 0) return null;
    const bytes = proc.stdout;
    return bytes && bytes.byteLength > 0 ? bytes : null;
  } catch {
    return null;
  }
}

function runClipboardWrite(cmd: string[], text: string): boolean {
  try {
    const proc = Bun.spawnSync(cmd, {
      stdin: new TextEncoder().encode(text),
      stdout: 'ignore',
      stderr: 'ignore',
    });
    return proc.exitCode === 0;
  } catch {
    return false;
  }
}

export function readClipboard(): string {
  const candidates: string[][] =
    process.platform === 'darwin'
      ? [['pbpaste']]
      : process.platform === 'win32'
        ? [['powershell', '-NoProfile', '-Command', 'Get-Clipboard -Raw']]
        : [
            ['wl-paste', '--no-newline'],
            ['xclip', '-selection', 'clipboard', '-o'],
            ['xsel', '--clipboard', '--output'],
          ];

  for (const cmd of candidates) {
    const result = runClipboardRead(cmd);
    if (result !== null) return result.trim();
  }
  throw new Error('Could not read clipboard. Ensure pbpaste (macOS), wl-paste, or xclip is available.');
}

function readMacClipboardImage(id: string): ImageAttachment | null {
  const infoProc = Bun.spawnSync(['osascript', '-e', 'clipboard info'], {
    stdout: 'pipe',
    stderr: 'ignore',
  });
  if (infoProc.exitCode !== 0) return null;
  const info = infoProc.stdout.toString('utf8');
  const hasPng = info.includes('PNGf');
  const hasTiff = info.includes('TIFF');
  if (!hasPng && !hasTiff) return null;

  const stamp = `${process.pid}-${Date.now()}`;
  const rawPath = join(tmpdir(), `ezdict-clip-${stamp}.${hasPng ? 'png' : 'tiff'}`);
  const pngPath = hasPng ? rawPath : join(tmpdir(), `ezdict-clip-${stamp}.png`);
  try {
    const cls = hasPng ? '«class PNGf»' : '«class TIFF»';
    const script = [
      `set imgData to the clipboard as ${cls}`,
      `set outFile to open for access POSIX file "${rawPath}" with write permission`,
      'set eof outFile to 0',
      'write imgData to outFile',
      'close access outFile',
    ].join('\n');
    const writeProc = Bun.spawnSync(['osascript', '-e', script], {
      stdout: 'ignore',
      stderr: 'ignore',
    });
    if (writeProc.exitCode !== 0) return null;

    if (!hasPng) {
      const conv = Bun.spawnSync(['sips', '-s', 'format', 'png', rawPath, '--out', pngPath], {
        stdout: 'ignore',
        stderr: 'ignore',
      });
      if (conv.exitCode !== 0) return null;
    }

    const bytes = readFileSync(pngPath);
    if (bytes.byteLength === 0) return null;
    return {
      id,
      mediaType: 'image/png',
      base64: bytes.toString('base64'),
      byteLength: bytes.byteLength,
    };
  } catch {
    return null;
  } finally {
    try {
      rmSync(rawPath, { force: true });
    } catch {}
    if (pngPath !== rawPath) {
      try {
        rmSync(pngPath, { force: true });
      } catch {}
    }
  }
}

export function readClipboardImage(id = 'image1'): ImageAttachment | null {
  if (process.platform === 'darwin') {
    return readMacClipboardImage(id);
  }
  if (process.platform === 'linux') {
    const candidates: Array<{ cmd: string[]; mediaType: string }> = [
      { cmd: ['wl-paste', '--type', 'image/png'], mediaType: 'image/png' },
      { cmd: ['xclip', '-selection', 'clipboard', '-t', 'image/png', '-o'], mediaType: 'image/png' },
      { cmd: ['wl-paste', '--type', 'image/jpeg'], mediaType: 'image/jpeg' },
      { cmd: ['xclip', '-selection', 'clipboard', '-t', 'image/jpeg', '-o'], mediaType: 'image/jpeg' },
    ];
    for (const candidate of candidates) {
      const bytes = runClipboardReadBytes(candidate.cmd);
      if (bytes) {
        return {
          id,
          mediaType: candidate.mediaType,
          base64: Buffer.from(bytes).toString('base64'),
          byteLength: bytes.byteLength,
        };
      }
    }
  }
  return null;
}

export function writeClipboard(text: string): boolean {
  const candidates: string[][] =
    process.platform === 'darwin'
      ? [['pbcopy']]
      : process.platform === 'win32'
        ? [['powershell', '-NoProfile', '-Command', 'Set-Clipboard -Value $input']]
        : [
            ['wl-copy'],
            ['xclip', '-selection', 'clipboard', '-i'],
            ['xsel', '--clipboard', '--input'],
          ];

  for (const cmd of candidates) {
    if (runClipboardWrite(cmd, text)) return true;
  }
  return false;
}
