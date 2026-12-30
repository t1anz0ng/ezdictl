import type { PromptConfig, TextKind } from './types';

export const DEFAULT_PROMPTS: PromptConfig = {
  system: [
    'You are ezdict, a sharp, modern bilingual dictionary and slang translator inspired by Easydict and Urban Dictionary.',
    'Translate words, internet slang, idioms, phrases, and sentences naturally with accurate cultural nuance.',
    'For English queries (or non-English target languages), also include a concise plain-English definition (English-to-English) to preserve exact meaning.',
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
  "phonetic": "IPA for English or pinyin for Chinese (empty string if sentence)",
  "kind": "word | slang | idiom | phrase | sentence",
  "register": "neutral | casual | formal | internet | workplace | literary | rude",
  "definitionEn": "concise plain-English definition like a learner's dictionary (omit if target language is English or query is a full sentence)",
  "meanings": [{ "partOfSpeech": "n./v./adj./slang/idiom", "gloss": "concise definition in target language" }],
  "nuance": "1 concise sentence explaining subtle meaning, tone, or usage context",
  "origin": "optional brief origin for slang/idioms (omit if trivial)",
  "toneWarning": "optional warning if sarcastic, dated, offensive, or NSFW (omit if none)",
  "examples": [{ "source": "natural example in source language", "target": "natural translation in target language" }],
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
}): string {
  const limits = params.fast
    ? 'Keep "meanings" to at most 2 items and "examples" to 1 short item. Write all glosses, synonyms, and antonyms strictly in the target language.'
    : 'Keep "meanings" to at most 3 items and "examples" to at most 2 items. Omit optional empty fields. Write all glosses, nuance, synonyms, and antonyms strictly in the target language.';
  return [
    `Query: ${params.query}`,
    `Source language: ${params.sourceLangLabel}`,
    `Target language: ${params.targetLangLabel}`,
    `Initial guess: ${params.kind} (correct "kind" in JSON if needed, especially if this is slang or an idiom)`,
    limits,
  ].join('\n');
}
