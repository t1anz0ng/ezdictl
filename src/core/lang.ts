import type { LangDetection, TextKind } from './types';

export interface LanguageOption {
  code: string;
  short: string;
  label: string;
  nativeName: string;
  aliases: string[];
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'ar', short: 'AR', label: 'Arabic', nativeName: 'العربية', aliases: ['ara', 'arabic', '阿拉伯语'] },
  { code: 'zh-CN', short: 'ZH', label: 'Chinese (Simplified)', nativeName: '简体中文', aliases: ['zh', 'cn', 'zh-hans', 'chinese', '中文', '简体', '汉语', 'mandarin'] },
  { code: 'zh-TW', short: 'ZH-TW', label: 'Chinese (Traditional)', nativeName: '繁體中文', aliases: ['tw', 'hk', 'zh-hk', 'zh-hant', 'traditional', '繁體', '繁体', '粤语'] },
  { code: 'nl', short: 'NL', label: 'Dutch', nativeName: 'Nederlands', aliases: ['nld', 'dutch', '荷兰语'] },
  { code: 'en', short: 'EN', label: 'English', nativeName: 'English', aliases: ['en-us', 'en-gb', 'eng', 'english', '英语', '英文'] },
  { code: 'fr', short: 'FR', label: 'French', nativeName: 'Français', aliases: ['fra', 'french', '法语', '法文'] },
  { code: 'de', short: 'DE', label: 'German', nativeName: 'Deutsch', aliases: ['ger', 'deu', 'german', '德语', '德文'] },
  { code: 'hi', short: 'HI', label: 'Hindi', nativeName: 'हिन्दी', aliases: ['hin', 'hindi', '印地语'] },
  { code: 'id', short: 'ID', label: 'Indonesian', nativeName: 'Bahasa Indonesia', aliases: ['ind', 'indonesian', '印尼语'] },
  { code: 'it', short: 'IT', label: 'Italian', nativeName: 'Italiano', aliases: ['ita', 'italian', '意大利语'] },
  { code: 'ja', short: 'JA', label: 'Japanese', nativeName: '日本語', aliases: ['jp', 'jpn', 'japanese', '日语', '日文'] },
  { code: 'ko', short: 'KO', label: 'Korean', nativeName: '한국어', aliases: ['kr', 'kor', 'korean', '韩语', '韩文'] },
  { code: 'pl', short: 'PL', label: 'Polish', nativeName: 'Polski', aliases: ['pol', 'polish', '波兰语'] },
  { code: 'pt', short: 'PT', label: 'Portuguese', nativeName: 'Português', aliases: ['pt-br', 'pt-pt', 'por', 'portuguese', '葡萄牙语', '葡语'] },
  { code: 'ru', short: 'RU', label: 'Russian', nativeName: 'Русский', aliases: ['rus', 'russian', '俄语', '俄文'] },
  { code: 'es', short: 'ES', label: 'Spanish', nativeName: 'Español', aliases: ['spa', 'spanish', '西班牙语', '西语'] },
  { code: 'sv', short: 'SV', label: 'Swedish', nativeName: 'Svenska', aliases: ['swe', 'swedish', '瑞典语'] },
  { code: 'th', short: 'TH', label: 'Thai', nativeName: 'ไทย', aliases: ['tha', 'thai', '泰语'] },
  { code: 'tr', short: 'TR', label: 'Turkish', nativeName: 'Türkçe', aliases: ['tur', 'turkish', '土耳其语'] },
  { code: 'vi', short: 'VI', label: 'Vietnamese', nativeName: 'Tiếng Việt', aliases: ['vn', 'vie', 'vietnamese', '越南语'] },
];

const LANG_LABELS: Record<string, string> = {
  ...Object.fromEntries(SUPPORTED_LANGUAGES.map((l) => [l.code, l.label])),
  auto: 'Auto',
};

const LANG_SHORT: Record<string, string> = {
  ...Object.fromEntries(SUPPORTED_LANGUAGES.map((l) => [l.code, l.short])),
  auto: 'AUTO',
};

// Characters strongly associated with Traditional Chinese rather than Simplified
const TRAD_HINTS = /[體國學說這為會發點時間經關對開門東長車馬魚鳥書畫風雲龍裏萬與業義]/;

// Common English slang / internet abbreviations / informal cues
const EN_SLANG_TERMS = new Set([
  'cap',
  'nocap',
  'no cap',
  'rizz',
  'sus',
  'bet',
  'slay',
  'lowkey',
  'highkey',
  'deadass',
  'fr',
  'frfr',
  'ngl',
  'tbh',
  'imo',
  'imho',
  'idk',
  'smh',
  'fomo',
  'goat',
  'ghost',
  'ghosted',
  'salty',
  'shade',
  'tea',
  'vibe',
  'vibes',
  'bussin',
  'yeet',
  'simp',
  'flex',
  'clout',
  'mid',
  'cope',
  'ratio',
  'based',
  'cringe',
  'delulu',
  'cooked',
  'ate',
  'aura',
  'bruh',
  'bro',
  'iykyk',
  'tl;dr',
  'tldr',
  'fyi',
  'afaik',
  'lgtm',
  'wfh',
  'nvm',
  'rn',
  'wyd',
  'hmu',
  'ong',
  'istg',
  'lit',
  'fire',
  'sick',
  'chill',
  'hits different',
  'touch grass',
  'rent free',
  'spill the tea',
  'say less',
  'it hits different',
  'side eye',
  'green flag',
  'red flag',
  'main character',
  'let him cook',
]);

// Common Chinese pinyin internet abbreviations (Latin letters, actually zh-CN)
const ZH_PINYIN_SLANG = new Set([
  'tmd',
  'cnm',
  'xswl',
  'yyds',
  'awsl',
  'nsdd',
  'nbl',
  'sjb',
  'bhys',
  'dbq',
  'zqsg',
  'yygq',
  'u1s1',
  'xfxy',
  'srds',
  'bzd',
  'gkd',
  'kdl',
  'ssmy',
  'pyq',
]);

// Common Chinese internet slang cues
const ZH_SLANG_TERMS = new Set([
  '破防',
  '内卷',
  '躺平',
  '摆烂',
  '社死',
  '社恐',
  '社牛',
  '上头',
  '下头',
  '离谱',
  '绝绝子',
  'yyds',
  'emo',
  'pua',
  '画饼',
  '摸鱼',
  '搬砖',
  '打工人',
  '吃瓜',
  '真香',
  '种草',
  '拔草',
  '踩雷',
  '避雷',
  '干饭',
  '整活',
  '拿捏',
  '拉胯',
  '拉满',
  '显眼包',
  '松弛感',
  '情绪价值',
  '抽象',
  '糊弄',
  '冤种',
  '搭子',
  '发疯',
  '卷王',
  '润了',
  '懂的都懂',
]);

export function normalizeLangCode(raw: string): string {
  const value = raw.trim().toLowerCase().replace(/_/g, '-');
  if (!value) return raw.trim();
  for (const lang of SUPPORTED_LANGUAGES) {
    if (
      lang.code.toLowerCase() === value ||
      lang.short.toLowerCase() === value ||
      lang.label.toLowerCase() === value ||
      lang.nativeName.toLowerCase() === value ||
      lang.aliases.includes(value)
    ) {
      return lang.code;
    }
  }
  return raw.trim();
}

export function filterLanguages(query: string): LanguageOption[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return SUPPORTED_LANGUAGES;
  const tokens = trimmed.split(/\s+/).filter(Boolean);

  const scored: Array<{ lang: LanguageOption; score: number }> = [];
  for (const lang of SUPPORTED_LANGUAGES) {
    const haystack = [
      lang.code,
      lang.short,
      lang.label,
      lang.nativeName,
      ...lang.aliases,
    ]
      .join(' ')
      .toLowerCase();

    if (!tokens.every((tok) => haystack.includes(tok))) continue;

    let score = 10;
    const code = lang.code.toLowerCase();
    const short = lang.short.toLowerCase();
    const label = lang.label.toLowerCase();
    if (code === trimmed || short === trimmed || lang.aliases.includes(trimmed)) {
      score = 100;
    } else if (code.startsWith(trimmed) || short.startsWith(trimmed) || label.startsWith(trimmed)) {
      score = 60;
    } else if (lang.nativeName.toLowerCase().includes(trimmed)) {
      score = 50;
    }
    scored.push({ lang, score });
  }

  return scored.sort((a, b) => b.score - a.score).map((s) => s.lang);
}

export function langLabel(code: string): string {
  const normalized = normalizeLangCode(code);
  return LANG_LABELS[normalized] ?? code;
}

export function langShort(code: string): string {
  const normalized = normalizeLangCode(code);
  return LANG_SHORT[normalized] ?? code.toUpperCase();
}

export function isChinese(code: string): boolean {
  const normalized = normalizeLangCode(code);
  return normalized === 'zh-CN' || normalized === 'zh-TW';
}

export function detectLanguageCode(text: string): { code: string; confidence: number } {
  const trimmed = text.trim();
  if (!trimmed) return { code: 'en', confidence: 0 };

  const kana = (trimmed.match(/[\u3040-\u30ff]/g) ?? []).length;
  const hangul = (trimmed.match(/[\uac00-\ud7af\u1100-\u11ff]/g) ?? []).length;
  const han = (trimmed.match(/[\u4e00-\u9fff]/g) ?? []).length;
  const cyrillic = (trimmed.match(/[\u0400-\u04ff]/g) ?? []).length;
  const arabic = (trimmed.match(/[\u0600-\u06ff]/g) ?? []).length;
  const thai = (trimmed.match(/[\u0e00-\u0e7f]/g) ?? []).length;
  const latin = (trimmed.match(/[a-zA-Z]/g) ?? []).length;
  const total = kana + hangul + han + cyrillic + arabic + thai + latin;

  if (total === 0) return { code: 'en', confidence: 0.2 };

  if (kana > 0 && kana / total >= 0.12) {
    return { code: 'ja', confidence: Math.min(0.99, 0.7 + kana / total) };
  }
  if (hangul > 0 && hangul / total >= 0.15) {
    return { code: 'ko', confidence: Math.min(0.99, 0.7 + hangul / total) };
  }
  if (cyrillic > 0 && cyrillic / total >= 0.25) {
    return { code: 'ru', confidence: Math.min(0.99, 0.7 + cyrillic / total) };
  }
  if (arabic > 0 && arabic / total >= 0.25) {
    return { code: 'ar', confidence: Math.min(0.99, 0.7 + arabic / total) };
  }
  if (thai > 0 && thai / total >= 0.25) {
    return { code: 'th', confidence: Math.min(0.99, 0.7 + thai / total) };
  }
  if (han > 0 && (han / total >= 0.15 || han >= 1)) {
    // Mixed short text like "这个 yyds" or "我 emo 了" is still Chinese
    if (han >= latin * 0.25) {
      const code = TRAD_HINTS.test(trimmed) ? 'zh-TW' : 'zh-CN';
      return { code, confidence: Math.min(0.98, 0.65 + han / total) };
    }
  }

  if (ZH_PINYIN_SLANG.has(trimmed.toLowerCase())) {
    return { code: 'zh-CN', confidence: 0.92 };
  }

  // Lightweight diacritic checks for common European languages + Vietnamese
  if (/[ăâđêôơưắằẳẵặấầẩẫậếềểễệốồổỗộớờởỡợứừửữự]/i.test(trimmed)) {
    return { code: 'vi', confidence: 0.9 };
  }
  if (/[äöüß]/i.test(trimmed)) return { code: 'de', confidence: 0.75 };
  if (/[ñ¿¡]/i.test(trimmed)) return { code: 'es', confidence: 0.8 };
  if (/[œçàâèéêëîïùûü]/i.test(trimmed)) return { code: 'fr', confidence: 0.72 };

  return { code: 'en', confidence: Math.min(0.98, 0.6 + latin / total * 0.35) };
}

export function detectTextKind(text: string, sourceLang: string): TextKind {
  const trimmed = text.trim();
  const lower = trimmed.toLowerCase();

  if (EN_SLANG_TERMS.has(lower) || ZH_SLANG_TERMS.has(trimmed) || ZH_PINYIN_SLANG.has(lower)) {
    return 'slang';
  }

  const hasSentencePunct = /[.!?。！？；;]/.test(trimmed);

  if (isChinese(sourceLang) || sourceLang === 'ja' || sourceLang === 'ko') {
    const cleanLen = trimmed.replace(/\s+/g, '').length;
    if (hasSentencePunct || cleanLen >= 16) return 'sentence';
    if (cleanLen <= 4) return 'word';
    return 'phrase';
  }

  const words = trimmed.split(/\s+/).filter(Boolean);
  if (hasSentencePunct && words.length >= 4) return 'sentence';
  if (words.length >= 8) return 'sentence';
  if (words.length === 1) {
    // Check camelCase/short ALL_CAPS acronyms or slang markers
    if (/^[a-z0-9'-]+$/i.test(trimmed) && trimmed.length <= 5 && trimmed === trimmed.toUpperCase() && /[A-Z]{2,}/.test(trimmed)) {
      return 'slang';
    }
    return 'word';
  }
  return 'phrase';
}

export function pickTargetLang(
  sourceLang: string,
  nativeLang: string,
  secondaryLang: string,
): string {
  const src = normalizeLangCode(sourceLang);
  const nat = normalizeLangCode(nativeLang);
  const sec = normalizeLangCode(secondaryLang);

  if (isChinese(src) && isChinese(nat)) return sec;
  if (src === nat) return sec;
  return nat;
}

export function detectQuery(
  text: string,
  opts: { nativeLang?: string; secondaryLang?: string; sourceOverride?: string; targetOverride?: string } = {},
): LangDetection {
  const nativeLang = normalizeLangCode(opts.nativeLang ?? 'zh-CN');
  const secondaryLang = normalizeLangCode(opts.secondaryLang ?? 'en');
  const detected = opts.sourceOverride && opts.sourceOverride !== 'auto'
    ? { code: normalizeLangCode(opts.sourceOverride), confidence: 1 }
    : detectLanguageCode(text);

  const targetLang = opts.targetOverride && opts.targetOverride !== 'auto'
    ? normalizeLangCode(opts.targetOverride)
    : pickTargetLang(detected.code, nativeLang, secondaryLang);

  const kind = detectTextKind(text, detected.code);

  return {
    code: detected.code,
    label: langLabel(detected.code),
    confidence: detected.confidence,
    kind,
    targetLang,
  };
}
