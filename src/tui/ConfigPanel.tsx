import { useState } from 'react';
import { Box, Text, useInput } from 'ink';
import { PROVIDER_PRESETS, getConfigPath } from '../core/config';
import { SUPPORTED_LANGUAGES, langLabel } from '../core/lang';
import type {
  EzdictConfig,
  Protocol,
  ProviderPreset,
  ReasoningEffort,
  RexSplitMode,
  ThemeName,
  TtsMode,
  UpdateInfo,
} from '../core/types';
import { checkForUpdate, performSelfUpdate, readCachedUpdateInfo } from '../core/updater';
import { VERSION } from '../version';
import { TextInput } from './TextInput';
import type { ThemePalette } from './theme';
import { useTerminalSize } from './useTerminalSize';

const PROVIDERS: ProviderPreset[] = ['magpie', 'openai', 'anthropic', 'openrouter', 'ollama', 'custom'];
const PROTOCOLS: Protocol[] = ['openai', 'anthropic'];
const REASONING_LEVELS: ReasoningEffort[] = ['', 'none', 'minimal', 'low', 'medium', 'high'];
const LANGS = SUPPORTED_LANGUAGES.map((l) => l.code);
const THEMES: ThemeName[] = ['catppuccin', 'tokyo', 'github', 'mono'];
const REX_SPLITS: RexSplitMode[] = ['right', 'below', 'tab'];
const TTS_MODES: TtsMode[] = ['system', 'api'];
const TTS_VOICES = ['alloy', 'ash', 'coral', 'echo', 'nova', 'sage', 'shimmer'];

type FieldId =
  | 'provider'
  | 'protocol'
  | 'model'
  | 'reasoningEffort'
  | 'nativeLang'
  | 'secondaryLang'
  | 'theme'
  | 'autoDetect'
  | 'baseUrl'
  | 'rexSplit'
  | 'saveHistory'
  | 'ttsMode'
  | 'ttsModel'
  | 'ttsVoice'
  | 'update';

const FIELDS: Array<{ id: FieldId; label: string; hint: string; description: string }> = [
  {
    id: 'provider',
    label: 'provider',
    hint: '←/→ preset',
    description: 'LLM backend preset (updates default baseUrl, protocol, and env var).',
  },
  {
    id: 'protocol',
    label: 'protocol',
    hint: '←/→ openai/anthropic',
    description: 'API wire format: OpenAI (/v1/chat/completions) or Anthropic (/v1/messages).',
  },
  {
    id: 'model',
    label: 'model',
    hint: 'Enter search picker',
    description: 'Active model ID used for lookups. Press Enter to search live/preset models.',
  },
  {
    id: 'reasoningEffort',
    label: 'reasoning',
    hint: '←/→ effort',
    description: 'Thinking depth for GPT-5/6/o-series models. Use "none" for fastest lookups.',
  },
  {
    id: 'nativeLang',
    label: 'nativeLang',
    hint: 'Enter search · ←/→ cycle',
    description: 'Your primary language — foreign inputs translate into this language.',
  },
  {
    id: 'secondaryLang',
    label: 'secondaryLang',
    hint: 'Enter search · ←/→ cycle',
    description: 'Your second language — native inputs auto-flip to this language.',
  },
  {
    id: 'theme',
    label: 'theme',
    hint: '←/→ live preview',
    description: 'Terminal color palette; updates live across all tabs.',
  },
  {
    id: 'autoDetect',
    label: 'autoDetect',
    hint: 'Enter/←/→ toggle',
    description: 'Auto-detect input language and flip nativeLang ⇄ secondaryLang (off: fixed secondary → native).',
  },
  {
    id: 'baseUrl',
    label: 'baseUrl',
    hint: 'Enter edit',
    description: 'Endpoint base URL for your provider or local gateway (e.g. Magpie, Ollama).',
  },
  {
    id: 'rexSplit',
    label: 'rex.split',
    hint: '←/→ placement',
    description: 'Where "ezdict --rex" opens the clipboard translation panel inside Rex.',
  },
  {
    id: 'saveHistory',
    label: 'saveHistory',
    hint: 'Enter/←/→ toggle',
    description: 'Store lookup history and cache results in local SQLite for instant re-queries.',
  },
  {
    id: 'ttsMode',
    label: 'tts.mode',
    hint: '←/→ system/api',
    description: 'Pronunciation engine ([p]): offline system TTS (default) or OpenAI-compatible /v1/audio/speech API.',
  },
  {
    id: 'ttsModel',
    label: 'tts.model',
    hint: 'Enter search picker',
    description: 'Speech model ID used when tts.mode is "api". Press Enter to pick from live/preset models.',
  },
  {
    id: 'ttsVoice',
    label: 'tts.voice',
    hint: '←/→ voice',
    description: 'Voice name used when tts.mode is "api" (override tts.baseUrl/apiKey in config.json).',
  },
  {
    id: 'update',
    label: 'update',
    hint: 'Enter check/update',
    description: 'Check GitHub Releases for a newer ezdict binary and self-update in place.',
  },
];

function cycle<T>(list: readonly T[], current: T, delta: number): T {
  const idx = list.indexOf(current);
  const start = idx === -1 ? 0 : idx;
  return list[(start + delta + list.length) % list.length]!;
}

interface ConfigPanelProps {
  config: EzdictConfig;
  theme: ThemePalette;
  onChange: (next: EzdictConfig, message: string) => void;
  onOpenModelPicker: () => void;
  onOpenTtsModelPicker?: () => void;
  onOpenLangPicker: (field: 'nativeLang' | 'secondaryLang') => void;
  onEditingChange?: (editing: boolean) => void;
  onStatus?: (message: string) => void;
}

export function ConfigPanel({
  config,
  theme,
  onChange,
  onOpenModelPicker,
  onOpenTtsModelPicker,
  onOpenLangPicker,
  onEditingChange,
  onStatus,
}: ConfigPanelProps) {
  const { columns, rows } = useTerminalSize();
  const visibleFields =
    config.tts.mode === 'api'
      ? FIELDS
      : FIELDS.filter((f) => f.id !== 'ttsModel' && f.id !== 'ttsVoice');
  const isCompact = columns < 72 || rows < 30;
  const isNarrow = columns < 62;
  const visibleRows = Math.max(4, Math.min(visibleFields.length, rows - (isCompact ? 9 : 11)));
  const [selectedIdx, setSelectedIdx] = useState(2); // start on model (most common)
  const [editingUrl, setEditingUrl] = useState(false);
  const [urlDraft, setUrlDraft] = useState(config.baseUrl);
  const [updateState, setUpdateState] = useState<'idle' | 'checking' | 'available' | 'updating' | 'done' | 'error'>(() => {
    const cached = readCachedUpdateInfo();
    return cached?.hasUpdate ? 'available' : 'idle';
  });
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(() => readCachedUpdateInfo());
  const [updateNote, setUpdateNote] = useState('');

  const handleUpdateAction = async () => {
    if (updateState === 'checking' || updateState === 'updating') return;
    if (updateState === 'available' && updateInfo?.hasUpdate) {
      setUpdateState('updating');
      setUpdateNote(`Downloading v${updateInfo.latestVersion}…`);
      onStatus?.(`Updating to v${updateInfo.latestVersion}…`);
      try {
        const res = await performSelfUpdate(updateInfo);
        setUpdateState('done');
        setUpdateNote(`Updated to v${res.updatedTo} — restart ezdict`);
        onStatus?.(`Updated to v${res.updatedTo} — restart ezdict`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setUpdateState('error');
        setUpdateNote(msg);
        onStatus?.('Update failed');
      }
      return;
    }

    setUpdateState('checking');
    setUpdateNote('Checking latest release…');
    onStatus?.('Checking for updates…');
    try {
      const info = await checkForUpdate(config.update.repo, { useCache: false });
      setUpdateInfo(info);
      if (info.hasUpdate) {
        setUpdateState('available');
        setUpdateNote(`v${info.latestVersion} available — press Enter to install`);
        onStatus?.(`Update available: v${info.latestVersion}`);
      } else {
        setUpdateState('idle');
        setUpdateNote(`Up to date (v${VERSION})`);
        onStatus?.(`Up to date (v${VERSION})`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setUpdateState('error');
      setUpdateNote(msg);
      onStatus?.('Update check failed');
    }
  };

  const startEditUrl = () => {
    setUrlDraft(config.baseUrl);
    setEditingUrl(true);
    onEditingChange?.(true);
  };

  const stopEditUrl = () => {
    setEditingUrl(false);
    onEditingChange?.(false);
  };

  const applyDelta = (field: FieldId, delta: number) => {
    switch (field) {
      case 'provider': {
        const nextProvider = cycle(PROVIDERS, config.provider, delta);
        const preset = PROVIDER_PRESETS[nextProvider];
        onChange(
          {
            ...config,
            provider: nextProvider,
            protocol: preset.protocol,
            baseUrl: preset.baseUrl,
            apiKeyEnv: preset.apiKeyEnv,
            apiKey: nextProvider === 'magpie' ? 'magpie-local' : nextProvider === 'ollama' ? 'ollama' : config.provider === 'magpie' || config.provider === 'ollama' ? '' : config.apiKey,
          },
          `Provider → ${nextProvider}`,
        );
        return;
      }
      case 'protocol': {
        const nextProtocol = cycle(PROTOCOLS, config.protocol, delta);
        let nextBaseUrl = config.baseUrl;
        if (config.provider === 'magpie') {
          const portMatch = config.baseUrl.match(/:(\d+)/);
          const port = portMatch ? portMatch[1] : '3425';
          nextBaseUrl = nextProtocol === 'anthropic' ? `http://127.0.0.1:${port}` : `http://127.0.0.1:${port}/v1`;
        }
        onChange({ ...config, protocol: nextProtocol, baseUrl: nextBaseUrl }, `Protocol → ${nextProtocol}`);
        return;
      }
      case 'reasoningEffort': {
        const nextEffort = cycle(REASONING_LEVELS, config.reasoningEffort, delta);
        onChange(
          { ...config, reasoningEffort: nextEffort },
          `Reasoning → ${nextEffort || 'auto'}`,
        );
        return;
      }
      case 'nativeLang': {
        const next = cycle(LANGS, config.nativeLang, delta);
        onChange({ ...config, nativeLang: next }, `nativeLang → ${next}`);
        return;
      }
      case 'secondaryLang': {
        const next = cycle(LANGS, config.secondaryLang, delta);
        onChange({ ...config, secondaryLang: next }, `secondaryLang → ${next}`);
        return;
      }
      case 'theme': {
        const next = cycle(THEMES, config.theme, delta);
        onChange({ ...config, theme: next }, `Theme → ${next}`);
        return;
      }
      case 'autoDetect': {
        const next = !config.autoDetect;
        onChange({ ...config, autoDetect: next }, `autoDetect → ${next ? 'on' : 'off'}`);
        return;
      }
      case 'rexSplit': {
        const next = cycle(REX_SPLITS, config.rex.split, delta);
        onChange(
          { ...config, rex: { ...config.rex, split: next } },
          `rex.split → ${next}`,
        );
        return;
      }
      case 'saveHistory': {
        const next = !config.storage.saveHistory;
        onChange(
          { ...config, storage: { ...config.storage, saveHistory: next } },
          `saveHistory → ${next ? 'on' : 'off'}`,
        );
        return;
      }
      case 'ttsMode': {
        const next = cycle(TTS_MODES, config.tts.mode, delta);
        onChange(
          { ...config, tts: { ...config.tts, mode: next } },
          `tts.mode → ${next}`,
        );
        return;
      }
      case 'ttsVoice': {
        const next = cycle(TTS_VOICES, config.tts.voice, delta);
        onChange(
          { ...config, tts: { ...config.tts, voice: next } },
          `tts.voice → ${next}`,
        );
        return;
      }
      default:
        return;
    }
  };

  useInput(
    (input, key) => {
      if (editingUrl) {
        if (key.escape) stopEditUrl();
        return;
      }
      if (key.downArrow || input === 'j') {
        setSelectedIdx((i) => Math.min(visibleFields.length - 1, i + 1));
        return;
      }
      if (key.upArrow || input === 'k') {
        setSelectedIdx((i) => Math.max(0, i - 1));
        return;
      }
      const current = visibleFields[Math.min(selectedIdx, visibleFields.length - 1)]!;
      if (key.leftArrow || input === 'h') {
        if (
          current.id !== 'model' &&
          current.id !== 'ttsModel' &&
          current.id !== 'baseUrl' &&
          current.id !== 'update'
        ) {
          applyDelta(current.id, -1);
        }
        return;
      }
      if (key.rightArrow || input === 'l' || input === ' ') {
        if (current.id === 'model') {
          onOpenModelPicker();
        } else if (current.id === 'ttsModel') {
          onOpenTtsModelPicker?.();
        } else if (current.id === 'baseUrl') {
          startEditUrl();
        } else if (current.id === 'update') {
          void handleUpdateAction();
        } else {
          applyDelta(current.id, 1);
        }
        return;
      }
      if (key.return) {
        if (current.id === 'model') {
          onOpenModelPicker();
        } else if (current.id === 'ttsModel') {
          onOpenTtsModelPicker?.();
        } else if (current.id === 'nativeLang' || current.id === 'secondaryLang') {
          onOpenLangPicker(current.id);
        } else if (current.id === 'baseUrl') {
          startEditUrl();
        } else if (current.id === 'update') {
          void handleUpdateAction();
        } else {
          applyDelta(current.id, 1);
        }
      }
    },
    { isActive: true },
  );

  const renderValue = (id: FieldId): string => {
    switch (id) {
      case 'provider':
        return config.provider;
      case 'protocol':
        return config.protocol;
      case 'model':
        return config.model;
      case 'reasoningEffort':
        return config.reasoningEffort || 'auto';
      case 'nativeLang':
        return `${config.nativeLang} (${langLabel(config.nativeLang)})`;
      case 'secondaryLang':
        return `${config.secondaryLang} (${langLabel(config.secondaryLang)})`;
      case 'theme':
        return config.theme;
      case 'autoDetect':
        return config.autoDetect ? 'on' : 'off';
      case 'baseUrl':
        return config.baseUrl;
      case 'rexSplit':
        return config.rex.split;
      case 'saveHistory':
        return config.storage.saveHistory ? 'on' : 'off';
      case 'ttsMode':
        return config.tts.mode;
      case 'ttsModel':
        return config.tts.model;
      case 'ttsVoice':
        return config.tts.voice;
      case 'update':
        if (updateState === 'checking') return `v${VERSION} · checking…`;
        if (updateState === 'updating') return `updating to v${updateInfo?.latestVersion ?? ''}…`;
        if (updateState === 'done') return `v${updateInfo?.latestVersion ?? VERSION} · restart ezdict`;
        if (updateState === 'available' && updateInfo?.hasUpdate) {
          return `v${VERSION} → v${updateInfo.latestVersion}`;
        }
        if (updateState === 'error') return `v${VERSION} · retry`;
        return updateNote ? updateNote : `v${VERSION} · check`;
    }
  };

  const safeSelectedIdx = Math.min(selectedIdx, visibleFields.length - 1);
  const windowStart = Math.max(
    0,
    Math.min(safeSelectedIdx - Math.floor(visibleRows / 2), Math.max(0, visibleFields.length - visibleRows)),
  );
  const windowFields = visibleFields.slice(windowStart, windowStart + visibleRows);

  return (
    <Box
      flexDirection="column"
      borderStyle="round"
      borderColor={editingUrl ? theme.borderFocus : theme.border}
      paddingX={isCompact ? 1 : 2}
      paddingY={isCompact ? 0 : 1}
    >
      <Box justifyContent="space-between" width="100%" gap={1}>
        <Box flexShrink={0}>
          <Text color={theme.accent} bold>
            Configuration
          </Text>
        </Box>
        {!isNarrow ? (
          <Text color={theme.dim} wrap="truncate-start">
            {getConfigPath()}
          </Text>
        ) : null}
      </Box>

      <Box flexDirection="column" marginTop={isCompact ? 0 : 1}>
        {windowFields.map((field, offset) => {
          const idx = windowStart + offset;
          const selected = idx === selectedIdx;
          const isEditingThis = editingUrl && field.id === 'baseUrl';
          return (
            <Box key={field.id} justifyContent="space-between" width="100%" gap={1}>
              <Box gap={1} flexShrink={1}>
                <Text color={selected ? theme.accent : theme.dim}>
                  {selected ? '▸' : ' '}
                </Text>
                <Text color={selected ? theme.text : theme.muted} bold={selected}>
                  {field.label.padEnd(isNarrow ? 11 : 14)}
                </Text>
                {isEditingThis ? (
                  <TextInput
                    value={urlDraft}
                    onChange={setUrlDraft}
                    focus
                    theme={theme}
                    placeholder="https://api.openai.com/v1"
                    onSubmit={(val) => {
                      const trimmed = val.trim();
                      if (trimmed) {
                        onChange({ ...config, baseUrl: trimmed }, `baseUrl updated`);
                      }
                      stopEditUrl();
                    }}
                  />
                ) : (
                  <Text
                    color={
                      selected
                        ? field.id === 'model' || field.id === 'ttsModel'
                          ? theme.success
                          : theme.accentSoft
                        : theme.dim
                    }
                    bold={selected}
                    wrap="truncate-end"
                  >
                    {field.id === 'model' ||
                    field.id === 'ttsModel' ||
                    field.id === 'baseUrl' ||
                    field.id === 'update'
                      ? renderValue(field.id)
                      : `‹ ${renderValue(field.id)} ›`}
                  </Text>
                )}
              </Box>
              {selected && !isEditingThis && !isNarrow ? (
                <Box flexShrink={0}>
                  <Text color={theme.dim} wrap="truncate-end">
                    {field.hint}
                  </Text>
                </Box>
              ) : null}
            </Box>
          );
        })}
      </Box>

      {visibleFields.length > visibleRows ? (
        <Text color={theme.dim}>
          {windowStart + 1}–{Math.min(windowStart + visibleRows, visibleFields.length)} of {visibleFields.length}
        </Text>
      ) : null}

      <Box marginTop={isCompact ? 0 : 1} flexDirection="column">
        <Text color={theme.info} wrap="truncate-end">
          {visibleFields[safeSelectedIdx]?.description}
        </Text>
        <Text color={theme.dim} wrap="truncate-end">
          {editingUrl
            ? '[Enter] save baseUrl · [Esc] cancel'
            : 'All changes auto-save to config.json immediately.'}
        </Text>
      </Box>
    </Box>
  );
}
