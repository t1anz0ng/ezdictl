function runClipboardRead(cmd: string[]): string | null {
  try {
    const proc = Bun.spawnSync(cmd, { stdout: 'pipe', stderr: 'ignore' });
    if (proc.exitCode !== 0) return null;
    return proc.stdout.toString('utf8');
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
