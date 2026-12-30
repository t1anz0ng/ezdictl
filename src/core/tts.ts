import { rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resolveApiKey } from './config';
import type { EzdictConfig } from './types';

let activeProc: Bun.Subprocess | null = null;
let activeTempFile: string | null = null;

function cleanupTempFile(path: string | null): void {
  if (!path) return;
  try {
    rmSync(path, { force: true });
  } catch {
    // Best-effort cleanup
  }
}

export function stopSpeech(): void {
  if (activeProc) {
    try {
      activeProc.kill();
    } catch {
      // Process may already have exited
    }
    activeProc = null;
  }
  cleanupTempFile(activeTempFile);
  activeTempFile = null;
}

export function normalizeSpeechEndpoint(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return 'https://api.openai.com/v1/audio/speech';
  if (trimmed.endsWith('/audio/speech')) return trimmed;
  if (trimmed.endsWith('/v1')) return `${trimmed}/audio/speech`;
  return `${trimmed}/v1/audio/speech`;
}

export function pickMacVoice(lang: string): string | null {
  const code = lang.toLowerCase();
  if (code.startsWith('zh-tw') || code.startsWith('zh-hk')) return 'Meijia';
  if (code.startsWith('zh')) return 'Tingting';
  if (code.startsWith('ja')) return 'Kyoko';
  if (code.startsWith('ko')) return 'Yuna';
  if (code.startsWith('fr')) return 'Thomas';
  if (code.startsWith('de')) return 'Anna';
  if (code.startsWith('es')) return 'Monica';
  if (code.startsWith('en')) return 'Samantha';
  return null;
}

function findAudioPlayer(): string[] | null {
  if (process.platform === 'darwin') {
    return Bun.which('afplay') ? ['afplay'] : null;
  }
  if (process.platform === 'linux') {
    if (Bun.which('mpv')) return ['mpv', '--no-video', '--really-quiet'];
    if (Bun.which('ffplay')) return ['ffplay', '-nodisp', '-autoexit', '-loglevel', 'quiet'];
    if (Bun.which('mpg123')) return ['mpg123', '-q'];
  }
  return null;
}

function spawnDetached(cmd: string[], tempFile: string | null = null): void {
  stopSpeech();
  activeTempFile = tempFile;
  const proc = Bun.spawn(cmd, {
    stdin: 'ignore',
    stdout: 'ignore',
    stderr: 'ignore',
  });
  activeProc = proc;
  void proc.exited.finally(() => {
    if (activeProc === proc) {
      activeProc = null;
      cleanupTempFile(tempFile);
      if (activeTempFile === tempFile) activeTempFile = null;
    } else {
      cleanupTempFile(tempFile);
    }
  });
}

function speakWithSystem(text: string, lang: string): string {
  const cleaned = text.trim();
  if (!cleaned) throw new Error('Nothing to pronounce');

  if (process.platform === 'darwin') {
    if (!Bun.which('say')) throw new Error('macOS "say" command not found');
    const voice = pickMacVoice(lang);
    const args = voice ? ['say', '-v', voice, cleaned] : ['say', cleaned];
    spawnDetached(args);
    return voice ? `Speaking (${voice})` : 'Speaking…';
  }

  if (process.platform === 'linux') {
    const espeak = Bun.which('espeak-ng') ? 'espeak-ng' : Bun.which('espeak') ? 'espeak' : null;
    if (espeak) {
      spawnDetached([espeak, cleaned]);
      return `Speaking (${espeak})`;
    }
    if (Bun.which('spd-say')) {
      spawnDetached(['spd-say', cleaned]);
      return 'Speaking (spd-say)';
    }
    throw new Error('No system TTS found. Install espeak-ng or speech-dispatcher, or set tts.mode to "api".');
  }

  throw new Error('System TTS is not supported on this platform. Set tts.mode to "api" in Config.');
}

async function speakWithApi(text: string, config: EzdictConfig): Promise<string> {
  const player = findAudioPlayer();
  if (!player) {
    throw new Error('No audio player found (need afplay on macOS, or mpv/ffplay/mpg123 on Linux).');
  }

  const endpoint = normalizeSpeechEndpoint(config.tts.baseUrl || config.baseUrl);
  const apiKey = config.tts.apiKey.trim() || resolveApiKey(config);
  const model = config.tts.model.trim() || 'gpt-4o-mini-tts';
  const voice = config.tts.voice.trim() || 'alloy';

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('TTS request timed out')), 15_000);
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        voice,
        input: text.trim().slice(0, 1000),
        response_format: 'mp3',
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const detail = (await response.text().catch(() => '')).slice(0, 240);
      throw new Error(
        `TTS API failed (${response.status}) at ${endpoint}${detail ? `: ${detail}` : ''}`,
      );
    }

    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength === 0) {
      throw new Error('TTS API returned empty audio.');
    }

    const tempPath = join(tmpdir(), `ezdict-tts-${process.pid}-${Date.now()}.mp3`);
    writeFileSync(tempPath, bytes);
    spawnDetached([...player, tempPath], tempPath);
    return `Speaking (${voice})`;
  } finally {
    clearTimeout(timer);
  }
}

export async function speakText(
  text: string,
  lang: string,
  config: EzdictConfig,
): Promise<string> {
  const cleaned = text.trim();
  if (!cleaned) throw new Error('Nothing to pronounce');
  if (config.tts.mode === 'api') {
    return await speakWithApi(cleaned, config);
  }
  return speakWithSystem(cleaned, lang);
}
