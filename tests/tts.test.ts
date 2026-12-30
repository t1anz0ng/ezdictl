import { describe, expect, test } from 'bun:test';
import { formatTtsInput, inferAudioExt, normalizeSpeechEndpoint, pickMacVoice } from '../src/core/tts';

describe('tts helpers', () => {
  test('normalizeSpeechEndpoint builds OpenAI-compatible speech endpoint', () => {
    expect(normalizeSpeechEndpoint('')).toBe('https://api.openai.com/v1/audio/speech');
    expect(normalizeSpeechEndpoint('https://api.openai.com/v1')).toBe('https://api.openai.com/v1/audio/speech');
    expect(normalizeSpeechEndpoint('http://127.0.0.1:3425')).toBe('http://127.0.0.1:3425/v1/audio/speech');
    expect(normalizeSpeechEndpoint('https://example.com/v1/audio/speech/')).toBe('https://example.com/v1/audio/speech');
  });

  test('pickMacVoice maps common language codes', () => {
    expect(pickMacVoice('en')).toBe('Samantha');
    expect(pickMacVoice('zh-CN')).toBe('Tingting');
    expect(pickMacVoice('zh-TW')).toBe('Meijia');
    expect(pickMacVoice('ja')).toBe('Kyoko');
    expect(pickMacVoice('ko')).toBe('Yuna');
    expect(pickMacVoice('sv')).toBeNull();
  });

  test('inferAudioExt detects wav from content-type and RIFF header', () => {
    expect(inferAudioExt('audio/wav', new Uint8Array())).toBe('.wav');
    expect(inferAudioExt('audio/mpeg', new Uint8Array())).toBe('.mp3');
    const riff = new TextEncoder().encode('RIFF\x00\x00\x00\x00WAVEfmt ');
    expect(inferAudioExt(null, riff)).toBe('.wav');
  });

  test('formatTtsInput wraps Gemini TTS single words with read-aloud prompt', () => {
    expect(formatTtsInput('lamaze', 'google/models/gemini-2.5-flash-preview-tts')).toBe(
      'Read aloud: lamaze',
    );
    expect(formatTtsInput('Read aloud: lamaze', 'google/models/gemini-2.5-flash-preview-tts')).toBe(
      'Read aloud: lamaze',
    );
    expect(formatTtsInput('lamaze', 'openai/gpt-4o-mini-tts')).toBe('lamaze');
  });
});
