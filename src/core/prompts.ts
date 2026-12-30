import type { PromptConfig, TextKind } from './types';

export const DEFAULT_PROMPTS: PromptConfig = {
  system: [
    'You are ezdict, a sharp, modern bilingual dictionary and slang translator inspired by Easydict and Urban Dictionary.',
    'Translate words, internet slang, idioms, phrases, and sentences naturally with accurate cultural nuance.',
    'Prefer concise, high-signal explanations over textbook filler.',
    'Always respond with valid JSON only (no markdown fences, no prose outside the JSON object) matching the exact schema requested.',
  ].join(' '),
  word: 'Provide IPA phonetic (or pinyin for Chinese), grouped part-of-speech definitions, concise nuance/usage tip, natural bilingual examples, and strong synonyms/antonyms.',
  slang: 'Identify whether it is internet slang, meme, or idiom. Explain the real-world vibe/meaning plainly, mention origin or context briefly, note any tone/sarcasm/NSFW caution in toneWarning, and give realistic casual example exchanges.',
  phrase: 'Break down the idiomatic meaning versus literal sense, note register (casual/workplace/formal), give natural equivalents, and include practical examples.',
  sentence: 'Deliver a natural, idiomatic translation first. Briefly note key idioms, tone, or phrasing choices in nuance, and offer 1-2 alternative phrasings in related.',
};

const JSON_SCHEMA_GUIDE = `Return ONLY a JSON object with these exact keys:
{
  "normalized": "canonical form or corrected spelling if helpful, else same as query",
  "kind": "word | slang | idiom | phrase | sentence",
  "register": "neutral | casual | formal | internet | workplace | literary | rude",
  "phonetic": "IPA for English or pinyin for Chinese (empty string if sentence)",
  "translation": "primary concise translation in target language",
  "meanings": [{ "partOfSpeech": "n./v./adj./slang/idiom/etc.", "gloss": "definition in target language", "literal": "optional literal meaning" }],
  "nuance": "1-2 concise sentences explaining subtle meaning, tone, or usage context",
  "origin": "optional brief etymology or meme origin for slang/idioms (omit if trivial)",
  "toneWarning": "optional warning if sarcastic, dated, offensive, or NSFW (omit if none)",
  "examples": [{ "source": "example in source language", "target": "natural translation in target language", "note": "optional short tip" }],
  "synonyms": ["up to 5 concise synonyms or equivalent expressions"],
  "antonyms": ["up to 3 antonyms when meaningful"],
  "related": ["up to 4 related phrases, collocations, or alternative translations"]
}`;

export function buildSystemPrompt(prompts: PromptConfig, kind: TextKind): string {
  const modeKey = kind === 'idiom' ? 'phrase' : kind;
  const modeHint = prompts[modeKey] || DEFAULT_PROMPTS[modeKey];
  return [prompts.system || DEFAULT_PROMPTS.system, modeHint, JSON_SCHEMA_GUIDE].join('\n\n');
}

export function buildUserPrompt(params: {
  query: string;
  sourceLangLabel: string;
  targetLangLabel: string;
  kind: TextKind;
}): string {
  return [
    `Query: ${params.query}`,
    `Source language: ${params.sourceLangLabel}`,
    `Target language: ${params.targetLangLabel}`,
    `Initial guess: ${params.kind} (correct "kind" in JSON if needed, especially if this is slang or an idiom)`,
    'Keep "meanings" to at most 4 items and "examples" to at most 3 items. Ensure all glosses, nuance, and translations are written clearly for a fluent bilingual reader.',
  ].join('\n');
}
