import type { PromptConfig, TextKind } from './types';

export const DEFAULT_PROMPTS: PromptConfig = {
  system: [
    'You are ezdict, a sharp, modern bilingual dictionary and slang translator.',
    'Translate words, internet slang, idioms, phrases, and sentences naturally with accurate cultural nuance.',
    'Always identify the true sourceLang (including romanized slang/acronyms like Chinese pinyin "tmd"/"xswl"/"yyds" -> "zh-CN", Japanese romaji "yabai" -> "ja").',
    'Only include definitionEn (a concise English-to-English gloss) when the true sourceLang is "en" and targetLang is not English.',
    'Prefer concise, high-signal explanations over textbook filler.',
    'Always respond with valid JSON only (no markdown fences, no prose outside the JSON object) matching the exact schema requested.',
  ].join(' '),
  word: 'Provide IPA phonetic (or pinyin for Chinese), a crisp plain-English learner definition in definitionEn (when source is English), grouped part-of-speech definitions, concise nuance/usage tip, natural bilingual examples, and strong synonyms/antonyms.',
  slang: 'Identify whether it is internet slang, meme, or idiom. Give a short plain-English definition in definitionEn (when source is English), explain the real-world vibe plainly, mention origin briefly, note any tone/sarcasm/NSFW caution in toneWarning, and give realistic casual example exchanges.',
  phrase: 'Break down the idiomatic meaning versus literal sense, include a concise plain-English definition in definitionEn (when source is English), note register (casual/workplace/formal), give natural equivalents, and include practical examples.',
  sentence: 'Deliver a natural, idiomatic translation first. Briefly note key idioms, tone, or phrasing choices in nuance, and offer 1-2 alternative phrasings in related.',
};

const JSON_SCHEMA_GUIDE = `Return ONLY a JSON object with these keys in this exact order (put "translation" first):
{
  "translation": "primary concise translation in target language",
  "sourceLang": "detected ISO code of the actual input (e.g. en, zh-CN, ja, ko, es, de, vi)",
  "targetLang": "ISO code used for the translation",
  "phonetic": "IPA for English or pinyin for Chinese (omit if identical to query or sentence)",
  "kind": "word | slang | idiom | phrase | sentence",
  "register": "neutral | casual | formal | internet | workplace | literary | rude",
  "definitionEn": "concise plain-English definition ONLY when true sourceLang is en and targetLang is not English (otherwise omit)",
  "meanings": [{ "partOfSpeech": "n./v./adj./slang/idiom", "gloss": "concise definition in target language" }],
  "nuance": "1 concise sentence explaining subtle meaning, tone, or usage context",
  "origin": "optional brief origin for slang/idioms (omit if trivial)",
  "toneWarning": "optional warning if sarcastic, dated, offensive, or NSFW (omit if none)",
  "examples": [{ "source": "natural example in the TRUE sourceLang", "target": "natural translation in target language" }],
  "synonyms": ["up to 4 concise equivalents in target language"],
  "antonyms": ["up to 3 antonyms in target language when meaningful"],
  "related": ["up to 3 related phrases or collocations"]
}`;

const FAST_SCHEMA_GUIDE = `Fast mode: keep output very brief. Return ONLY a JSON object with keys in this exact order:
{
  "translation": "primary concise translation in target language",
  "phonetic": "IPA or pinyin",
  "kind": "word | slang | idiom | phrase | sentence",
  "meanings": [{ "partOfSpeech": "n./v./adj./slang", "gloss": "short gloss in target language" }],
  "examples": [{ "source": "one short example", "target": "natural translation" }],
  "synonyms": ["up to 3 equivalents in target language"]
}`;

export function buildSystemPrompt(prompts: PromptConfig, kind: TextKind, opts: { fast?: boolean } = {}): string {
  if (opts.fast) {
    return [prompts.system || DEFAULT_PROMPTS.system, FAST_SCHEMA_GUIDE].join('\n\n');
  }
  const modeKey = kind === 'idiom' ? 'phrase' : kind;
  const modeHint = prompts[modeKey] || DEFAULT_PROMPTS[modeKey];
  return [prompts.system || DEFAULT_PROMPTS.system, modeHint, JSON_SCHEMA_GUIDE].join('\n\n');
}

export function buildUserPrompt(params: {
  query: string;
  sourceLangLabel: string;
  targetLangLabel: string;
  kind: TextKind;
  fast?: boolean;
  imageCount?: number;
}): string {
  const limits = params.fast
    ? 'Keep "meanings" to at most 2 items and "examples" to 1 short item. Write all glosses, synonyms, and antonyms strictly in the target language.'
    : 'Keep "meanings" to at most 3 items and "examples" to at most 2 items. Omit optional empty fields. Write examples.source in the TRUE source language (do NOT pretend romanized Chinese/Japanese slang is English). Write all glosses, nuance, synonyms, and antonyms strictly in the target language.';
  const imageHint =
    params.imageCount && params.imageCount > 0
      ? `Attached images: ${params.imageCount}. Read the main text/word/phrase from the image(s) and translate it into ${params.targetLangLabel}. Put the extracted text in "normalized" if helpful.`
      : '';
  return [
    params.query ? `Query: ${params.query}` : 'Query: (see attached image)',
    imageHint,
    `Initial source guess: ${params.sourceLangLabel} (correct "sourceLang" if the query is actually romanized slang from another language, e.g. Chinese pinyin or Japanese romaji)`,
    `Target language: ${params.targetLangLabel}`,
    `Initial kind guess: ${params.kind} (correct "kind" in JSON if needed, especially if this is slang or an idiom)`,
    limits,
  ]
    .filter(Boolean)
    .join('\n');
}
