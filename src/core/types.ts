export type Protocol = 'openai' | 'anthropic';

export type ProviderPreset = 'magpie' | 'openai' | 'anthropic' | 'openrouter' | 'ollama' | 'custom';

export type TextKind = 'word' | 'slang' | 'idiom' | 'phrase' | 'sentence';

export type ThemeName = 'catppuccin' | 'tokyo' | 'github' | 'mono';

export type RexSplitMode = 'right' | 'below' | 'tab';

export interface PromptConfig {
  system: string;
  word: string;
  slang: string;
  phrase: string;
  sentence: string;
}

export interface RexConfig {
  split: RexSplitMode;
  ratio: number;
  focus: boolean;
  bin: string;
}

export interface StorageConfig {
  saveHistory: boolean;
  maxHistory: number;
  dbPath: string;
}

export interface UpdateConfig {
  checkOnStart: boolean;
  repo: string;
}

export type ReasoningEffort = '' | 'none' | 'minimal' | 'low' | 'medium' | 'high';

export type TtsMode = 'system' | 'api';

export interface TtsConfig {
  mode: TtsMode;
  model: string;
  voice: string;
  baseUrl: string;
  apiKey: string;
}

export interface ImageAttachment {
  id: string;
  mediaType: string;
  base64: string;
  byteLength?: number;
}

export interface EzdictConfig {
  provider: ProviderPreset;
  protocol: Protocol;
  baseUrl: string;
  apiKey: string;
  apiKeyEnv: string;
  model: string;
  reasoningEffort: ReasoningEffort;
  temperature: number;
  timeoutMs: number;
  nativeLang: string;
  secondaryLang: string;
  autoDetect: boolean;
  theme: ThemeName;
  prompts: PromptConfig;
  rex: RexConfig;
  storage: StorageConfig;
  update: UpdateConfig;
  tts: TtsConfig;
}

export interface DefinitionMeaning {
  partOfSpeech: string;
  gloss: string;
  literal?: string;
}

export interface ExampleSentence {
  source: string;
  target: string;
  note?: string;
}

export interface TranslationResult {
  query: string;
  normalized?: string;
  sourceLang: string;
  targetLang: string;
  kind: TextKind;
  register?: string;
  phonetic?: string;
  translation: string;
  definitionEn?: string;
  meanings: DefinitionMeaning[];
  nuance?: string;
  origin?: string;
  toneWarning?: string;
  examples: ExampleSentence[];
  synonyms: string[];
  antonyms: string[];
  related: string[];
  model?: string;
  provider?: string;
  latencyMs?: number;
  raw?: string;
}

export interface VocabEntry {
  id: number;
  query: string;
  sourceLang: string;
  targetLang: string;
  kind: TextKind;
  translation: string;
  phonetic?: string;
  register?: string;
  saved: boolean;
  tags: string[];
  note: string;
  lookupCount: number;
  resultJson: string;
  createdAt: string;
  updatedAt: string;
}

export interface LangDetection {
  code: string;
  label: string;
  confidence: number;
  kind: TextKind;
  targetLang: string;
}

export interface MagpieStatus {
  installed: boolean;
  configPath: string;
  settingsFound: boolean;
  port: number;
  baseUrl: string;
  reachable: boolean;
  models: string[];
  error?: string;
}

export interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseUrl: string;
  assetName?: string;
  assetUrl?: string;
  checksumUrl?: string;
  publishedAt?: string;
  checkedAt: string;
}
