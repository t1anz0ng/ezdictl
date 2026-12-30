import { existsSync } from 'node:fs';
import type { RexConfig, RexSplitMode } from './types';

const MAC_REX_HELPER_BIN = '/Applications/Rex.app/Contents/Helpers/Rex Server.rex/Contents/MacOS/rex';

export function findRexBinary(configuredBin = ''): string | null {
  if (configuredBin && configuredBin.trim() && existsSync(configuredBin.trim())) {
    return configuredBin.trim();
  }
  const fromPath = Bun.which('rex');
  if (fromPath) return fromPath;
  if (process.platform === 'darwin' && existsSync(MAC_REX_HELPER_BIN)) {
    return MAC_REX_HELPER_BIN;
  }
  return null;
}

export function resolveSelfCommand(): string[] {
  const execPath = process.execPath;
  // Running inside compiled binary
  if (!execPath.endsWith('/bun') && !execPath.endsWith('\\bun.exe') && !execPath.endsWith('bun')) {
    return [execPath];
  }
  const entrypoint = process.argv[1];
  if (entrypoint) {
    return [execPath, 'run', entrypoint];
  }
  return ['ezdict'];
}

export interface OpenRexPanelOptions {
  query?: string;
  useClipboard?: boolean;
  targetLang?: string;
  split?: RexSplitMode;
  ratio?: number;
  focus?: boolean;
  rexConfig: RexConfig;
}

export function buildRexArgs(opts: OpenRexPanelOptions, rexBlock = process.env.REX_BLOCK): string[] {
  const split = opts.split ?? opts.rexConfig.split ?? 'right';
  const ratio = opts.ratio ?? opts.rexConfig.ratio ?? 38;
  const focus = opts.focus ?? opts.rexConfig.focus ?? true;

  const selfCmd = resolveSelfCommand();
  const ezdictArgs: string[] = [...selfCmd, '--panel'];
  if (opts.targetLang) {
    ezdictArgs.push('--to', opts.targetLang);
  }
  if (opts.query && opts.query.trim()) {
    ezdictArgs.push(opts.query.trim());
  } else if (opts.useClipboard !== false) {
    ezdictArgs.push('--clip');
  }

  if (split === 'tab' || !rexBlock) {
    return [
      'window',
      'new',
      'ezdict',
      ...(focus ? [] : ['--focus=false']),
      '--',
      ...ezdictArgs,
    ];
  }

  return [
    'split',
    '-b',
    rexBlock,
    `--split=${split}`,
    '--ratio',
    String(Math.min(80, Math.max(20, ratio))),
    '--label',
    'ezdict',
    ...(focus ? [] : ['--focus=false']),
    '--',
    ...ezdictArgs,
  ];
}

export function openRexPanel(opts: OpenRexPanelOptions): { ok: boolean; command: string; error?: string } {
  const bin = findRexBinary(opts.rexConfig.bin);
  if (!bin) {
    return {
      ok: false,
      command: '',
      error: 'Rex CLI not found. Install Rex CLI (`rex`) or set config "rex.bin" to its full path.',
    };
  }

  const args = buildRexArgs(opts);
  const proc = Bun.spawnSync([bin, ...args], {
    stdout: 'pipe',
    stderr: 'pipe',
  });

  const displayCmd = `${bin} ${args.map((a) => (a.includes(' ') ? JSON.stringify(a) : a)).join(' ')}`;
  if (proc.exitCode !== 0) {
    const stderr = proc.stderr.toString('utf8').trim();
    return {
      ok: false,
      command: displayCmd,
      error: stderr || `rex exited with status ${proc.exitCode}`,
    };
  }

  return { ok: true, command: displayCmd };
}

export function renderRexSetupGuide(configuredBin = ''): string {
  const bin = findRexBinary(configuredBin) ?? MAC_REX_HELPER_BIN;
  const selfCmd = resolveSelfCommand().join(' ');
  return [
    'Rex clipboard panel setup',
    '─────────────────────────',
    `Detected rex CLI: ${bin}`,
    '',
    '1. Quick command (translate clipboard in a Rex split panel):',
    `   ${selfCmd} --rex`,
    '',
    '2. Bind a shell alias (~/.zshrc):',
    `   alias ezd='${selfCmd} --rex'`,
    `   alias ez='${selfCmd}'`,
    '',
    '3. Global hotkey (macOS Shortcut / Raycast / Hammerspoon / skhd):',
    '   Run this command when your shortcut fires:',
    `   "${bin}" split --split=right --ratio 38 --label ezdict -- ${selfCmd} --panel --clip`,
    '',
    '   Or with Hammerspoon (~/.hammerspoon/init.lua):',
    '   hs.hotkey.bind({"cmd", "alt"}, "D", function()',
    `     hs.task.new("${bin}", nil, {`,
    '       "split", "--split=right", "--ratio", "38", "--label", "ezdict", "--",',
    '       "ezdict", "--panel", "--clip"',
    '     }):start()',
    '   end)',
    '',
    '4. Helper script included in the repo:',
    '   scripts/rex-shortcut.sh',
  ].join('\n');
}
