import { describe, expect, test } from 'bun:test';
import {
  detectLanguageCode,
  detectQuery,
  detectTextKind,
  filterLanguages,
  langShort,
  normalizeLangCode,
  pickTargetLang,
} from '../src/core/lang';

describe('lang detection', () => {
  test('detects English, Simplified Chinese, Traditional Chinese, Japanese, Korean', () => {
    expect(detectLanguageCode('serendipity').code).toBe('en');
    expect(detectLanguageCode('破防').code).toBe('zh-CN');
    expect(detectLanguageCode('這個非常有趣').code).toBe('zh-TW');
    expect(detectLanguageCode('おはようございます').code).toBe('ja');
    expect(detectLanguageCode('안녕하세요').code).toBe('ko');
  });

  test('detects mixed slang sentences as Chinese when han dominates', () => {
    expect(detectLanguageCode('这个 CLI yyds').code).toBe('zh-CN');
    expect(detectLanguageCode('tmd').code).toBe('zh-CN');
    expect(detectLanguageCode('cnm').code).toBe('zh-CN');
    expect(detectLanguageCode('xswl').code).toBe('zh-CN');
    expect(detectTextKind('tmd', 'zh-CN')).toBe('slang');
  });

  test('classifies word, slang, phrase, and sentence', () => {
    expect(detectTextKind('serendipity', 'en')).toBe('word');
    expect(detectTextKind('no cap', 'en')).toBe('slang');
    expect(detectTextKind('FOMO', 'en')).toBe('slang');
    expect(detectTextKind('break a leg', 'en')).toBe('phrase');
    expect(detectTextKind('I have been thinking about this problem all morning.', 'en')).toBe('sentence');
    expect(detectTextKind('破防', 'zh-CN')).toBe('slang');
    expect(detectTextKind('你好', 'zh-CN')).toBe('word');
  });

  test('auto-flips between native and secondary language', () => {
    expect(pickTargetLang('en', 'zh-CN', 'en')).toBe('zh-CN');
    expect(pickTargetLang('zh-CN', 'zh-CN', 'en')).toBe('en');
    expect(pickTargetLang('zh-TW', 'zh-CN', 'en')).toBe('en');
    expect(pickTargetLang('ja', 'zh-CN', 'en')).toBe('zh-CN');
  });

  test('normalizes language aliases and respects overrides', () => {
    expect(normalizeLangCode('zh')).toBe('zh-CN');
    expect(normalizeLangCode('jp')).toBe('ja');
    expect(langShort('zh-CN')).toBe('ZH');
    const q = detectQuery('no cap', { targetOverride: 'ja' });
    expect(q.code).toBe('en');
    expect(q.targetLang).toBe('ja');
    expect(q.kind).toBe('slang');
  });

  test('searches languages by short code, full English name, alias, and native name', () => {
    expect(filterLanguages('jp')[0]?.code).toBe('ja');
    expect(filterLanguages('japanese')[0]?.code).toBe('ja');
    expect(filterLanguages('法语')[0]?.code).toBe('fr');
    expect(filterLanguages('zh')[0]?.code).toBe('zh-CN');
    expect(filterLanguages('traditional')[0]?.code).toBe('zh-TW');
    expect(filterLanguages('pt-br')[0]?.code).toBe('pt');
    expect(normalizeLangCode('法语')).toBe('fr');
    expect(normalizeLangCode('jp')).toBe('ja');
  });
});
