import { useEffect, useMemo, useState } from 'react';
import { Box, Text, useInput } from 'ink';
import {
  PROVIDER_PRESETS,
  createDefaultConfig,
  getConfigPath,
  maskSecret,
  saveConfig,
} from '../core/config';
import { probeMagpie } from '../core/magpie';
import { fetchAvailableModels } from '../core/models';
import type {
  EzdictConfig,
  MagpieStatus,
  Protocol,
  ProviderPreset,
  ThemeName,
} from '../core/types';
import { ModelPicker } from './ModelPicker';
import { Spinner } from './Spinner';
import { TextInput } from './TextInput';
import { getTheme } from './theme';

type Step = 'provider' | 'connection' | 'model' | 'prefs' | 'review';

const STEPS: Array<{ id: Step; label: string }> = [
  { id: 'provider', label: 'Provider' },
  { id: 'connection', label: 'Connect' },
  { id: 'model', label: 'Model' },
  { id: 'prefs', label: 'Style' },
  { id: 'review', label: 'Finish' },
];

const PROVIDER_ORDER: ProviderPreset[] = [
  'openai',
  'anthropic',
  'openrouter',
  'ollama',
  'magpie',
  'custom',
];

const LANG_PAIRS: Array<{ label: string; nativeLang: string; secondaryLang: string }> = [
  { label: 'Chinese (Simplified) ⇄ English', nativeLang: 'zh-CN', secondaryLang: 'en' },
  { label: 'Chinese (Traditional) ⇄ English', nativeLang: 'zh-TW', secondaryLang: 'en' },
  { label: 'Japanese ⇄ English', nativeLang: 'ja', secondaryLang: 'en' },
  { label: 'Korean ⇄ English', nativeLang: 'ko', secondaryLang: 'en' },
  { label: 'Chinese (Simplified) ⇄ Japanese', nativeLang: 'zh-CN', secondaryLang: 'ja' },
];

const THEMES: Array<{ id: ThemeName; desc: string }> = [
  { id: 'catppuccin', desc: 'Soft pastel dark (default)' },
  { id: 'tokyo', desc: 'Deep blue night palette' },
  { id: 'github', desc: 'Clean high-contrast dark' },
  { id: 'mono', desc: 'Minimal monochrome' },
];

interface SetupAppProps {
  initialConfig: EzdictConfig;
  pendingQuery?: string;
  onComplete: (config: EzdictConfig) => void;
  onCancel: () => void;
}

export function SetupApp({ initialConfig, pendingQuery, onComplete, onCancel }: SetupAppProps) {
  const [step, setStep] = useState<Step>('provider');
  const [magpie, setMagpie] = useState<MagpieStatus | null>(null);
  const [probingMagpie, setProbingMagpie] = useState(true);

  const [providerIdx, setProviderIdx] = useState(0);
  const [provider, setProvider] = useState<ProviderPreset>(initialConfig.provider);
  const [protocol, setProtocol] = useState<Protocol>(initialConfig.protocol);
  const [baseUrl, setBaseUrl] = useState(initialConfig.baseUrl);
  const [apiKey, setApiKey] = useState(initialConfig.apiKey);
  const [apiKeyEnv, setApiKeyEnv] = useState(initialConfig.apiKeyEnv);
  const [model, setModel] = useState(initialConfig.model);
  const [langIdx, setLangIdx] = useState(() => {
    const found = LANG_PAIRS.findIndex(
      (p) => p.nativeLang === initialConfig.nativeLang && p.secondaryLang === initialConfig.secondaryLang,
    );
    return found >= 0 ? found : 0;
  });
  const [themeIdx, setThemeIdx] = useState(() => {
    const found = THEMES.findIndex((t) => t.id === initialConfig.theme);
    return found >= 0 ? found : 0;
  });

  // Sub-field focus for connection & prefs steps
  const [connField, setConnField] = useState<'protocol' | 'baseUrl' | 'apiKey'>('baseUrl');
  const [prefSection, setPrefSection] = useState<'lang' | 'theme'>('lang');

  // Review step connectivity probe
  const [checkState, setCheckState] = useState<'idle' | 'checking' | 'ok' | 'warn'>('idle');
  const [checkNote, setCheckNote] = useState('');

  const activeTheme = getTheme(THEMES[themeIdx]?.id ?? 'catppuccin');
  const configPath = getConfigPath();

  useEffect(() => {
    let alive = true;
    void probeMagpie(900).then((status) => {
      if (!alive) return;
      setMagpie(status);
      setProbingMagpie(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  const orderedProviders = useMemo<ProviderPreset[]>(() => {
    if (magpie?.reachable) {
      return ['magpie', ...PROVIDER_ORDER.filter((p) => p !== 'magpie')];
    }
    return PROVIDER_ORDER;
  }, [magpie?.reachable]);

  const draftConfig = useMemo<EzdictConfig>(() => {
    const lang = LANG_PAIRS[langIdx] ?? LANG_PAIRS[0]!;
    const theme = THEMES[themeIdx]?.id ?? 'catppuccin';
    return {
      ...initialConfig,
      provider,
      protocol,
      baseUrl: baseUrl.trim(),
      apiKey: apiKey.trim(),
      apiKeyEnv,
      model: model.trim(),
      nativeLang: lang.nativeLang,
      secondaryLang: lang.secondaryLang,
      theme,
    };
  }, [apiKey, apiKeyEnv, baseUrl, initialConfig, langIdx, model, protocol, provider, themeIdx]);

  const selectProvider = (p: ProviderPreset) => {
    const preset = createDefaultConfig(p);
    setProvider(p);
    setProtocol(preset.protocol);
    if (p === 'magpie' && magpie) {
      setBaseUrl(magpie.baseUrl);
      setApiKey('magpie-local');
      setApiKeyEnv('MAGPIE_API_KEY');
      if (magpie.models.length > 0) setModel(magpie.models[0]!);
      else setModel(preset.model);
      setConnField('protocol');
    } else if (p === 'ollama') {
      setBaseUrl(preset.baseUrl);
      setApiKey('ollama');
      setApiKeyEnv('OLLAMA_API_KEY');
      setModel(preset.model);
      setConnField('baseUrl');
    } else {
      setBaseUrl(preset.baseUrl);
      setApiKey('');
      setApiKeyEnv(preset.apiKeyEnv);
      setModel(preset.model);
      setConnField(p === 'custom' ? 'protocol' : 'baseUrl');
    }
    setStep('connection');
  };

  const runConnectionCheck = async (cfg: EzdictConfig) => {
    setCheckState('checking');
    setCheckNote('');
    const res = await fetchAvailableModels(cfg, 3500);
    if (res.source === 'live') {
      setCheckState('ok');
      setCheckNote(`Endpoint reachable (${res.models.length} models listed)`);
    } else {
      setCheckState('warn');
      setCheckNote(res.error || 'Could not verify endpoint (you can still save)');
    }
  };

  const saveAndFinish = () => {
    saveConfig(draftConfig, configPath);
    onComplete(draftConfig);
  };

  useEffect(() => {
    if (step === 'review') {
      void runConnectionCheck(draftConfig);
    }
  }, [step]);

  const needsApiKey = provider !== 'magpie' && provider !== 'ollama';
  const showProtocolToggle = provider === 'magpie' || provider === 'custom';

  const getConnFields = (): Array<'protocol' | 'baseUrl' | 'apiKey'> => {
    const fields: Array<'protocol' | 'baseUrl' | 'apiKey'> = [];
    if (showProtocolToggle) fields.push('protocol');
    fields.push('baseUrl');
    if (needsApiKey) fields.push('apiKey');
    return fields;
  };

  useInput((input, key) => {
    if (step === 'model') return; // ModelPicker owns input

    if (key.ctrl && input === 'c') {
      onCancel();
      return;
    }

    if (step === 'provider') {
      if (key.escape) {
        onCancel();
        return;
      }
      if (key.downArrow || input === 'j') {
        setProviderIdx((i) => Math.min(orderedProviders.length - 1, i + 1));
        return;
      }
      if (key.upArrow || input === 'k') {
        setProviderIdx((i) => Math.max(0, i - 1));
        return;
      }
      if (key.return) {
        selectProvider(orderedProviders[providerIdx]!);
      }
      return;
    }

    if (step === 'connection') {
      const fields = getConnFields();
      const idx = Math.max(0, fields.indexOf(connField));

      if (key.escape) {
        setStep('provider');
        return;
      }
      if (key.tab || key.downArrow) {
        if (idx < fields.length - 1) setConnField(fields[idx + 1]!);
        else if (key.tab) setConnField(fields[0]!);
        return;
      }
      if (key.upArrow) {
        if (idx > 0) setConnField(fields[idx - 1]!);
        return;
      }
      if (connField === 'protocol') {
        if (key.leftArrow || key.rightArrow || input === ' ') {
          const next: Protocol = protocol === 'openai' ? 'anthropic' : 'openai';
          setProtocol(next);
          if (provider === 'magpie' && magpie) {
            setBaseUrl(next === 'anthropic' ? `http://127.0.0.1:${magpie.port}` : magpie.baseUrl);
          }
          return;
        }
        if (key.return) {
          setConnField('baseUrl');
        }
      }
      return;
    }

    if (step === 'prefs') {
      if (key.escape) {
        setStep('model');
        return;
      }
      if (key.tab) {
        setPrefSection((s) => (s === 'lang' ? 'theme' : 'lang'));
        return;
      }
      if (prefSection === 'lang') {
        if (key.downArrow || input === 'j') {
          setLangIdx((i) => Math.min(LANG_PAIRS.length - 1, i + 1));
          return;
        }
        if (key.upArrow || input === 'k') {
          setLangIdx((i) => Math.max(0, i - 1));
          return;
        }
        if (key.return) {
          setPrefSection('theme');
          return;
        }
      } else {
        if (key.downArrow || input === 'j') {
          setThemeIdx((i) => Math.min(THEMES.length - 1, i + 1));
          return;
        }
        if (key.upArrow || input === 'k') {
          setThemeIdx((i) => Math.max(0, i - 1));
          return;
        }
        if (key.return) {
          setStep('review');
        }
      }
      return;
    }

    if (step === 'review') {
      if (key.escape || key.leftArrow) {
        setStep('prefs');
        return;
      }
      if (input === 't' || input === 'r') {
        void runConnectionCheck(draftConfig);
        return;
      }
      if (key.return) {
        saveAndFinish();
      }
    }
  });

  const stepIndex = STEPS.findIndex((s) => s.id === step);
  const envDetectedKey = apiKeyEnv ? Boolean(process.env[apiKeyEnv]) : false;

  return (
    <Box flexDirection="column" gap={1}>
      {/* Top header & step indicator */}
      <Box justifyContent="space-between" width="100%">
        <Box gap={1}>
          <Text color={activeTheme.accent} bold>
            ◆ ezdict setup
          </Text>
          {pendingQuery ? (
            <Text color={activeTheme.dim}>→ then lookup &quot;{pendingQuery}&quot;</Text>
          ) : null}
        </Box>
        <Box gap={1}>
          {STEPS.map((s, idx) => {
            const done = idx < stepIndex;
            const current = idx === stepIndex;
            return (
              <Text
                key={s.id}
                color={current ? activeTheme.accent : done ? activeTheme.success : activeTheme.dim}
                bold={current}
              >
                {done ? '●' : current ? '◉' : '○'} {s.label}
              </Text>
            );
          })}
        </Box>
      </Box>

      {/* Step 1: Provider */}
      {step === 'provider' ? (
        <Box
          flexDirection="column"
          borderStyle="round"
          borderColor={activeTheme.borderFocus}
          paddingX={2}
          paddingY={1}
        >
          <Box justifyContent="space-between" width="100%">
            <Text color={activeTheme.text} bold>
              Choose your LLM provider
            </Text>
            {probingMagpie ? <Spinner color={activeTheme.accent} label="Checking local…" /> : null}
          </Box>
          <Text color={activeTheme.dim}>
            No Magpie required — use any API directly, local Ollama, or Magpie as an optional gateway.
          </Text>

          <Box flexDirection="column" marginTop={1}>
            {orderedProviders.map((p, idx) => {
              const selected = idx === providerIdx;
              const info = PROVIDER_PRESETS[p];
              const hasEnv =
                p !== 'magpie' && p !== 'ollama' && Boolean(process.env[info.apiKeyEnv]);
              let badge = '';
              let badgeColor = activeTheme.dim;

              if (p === 'magpie' && magpie?.reachable) {
                badge = `★ recommended · online :${magpie.port}`;
                badgeColor = activeTheme.success;
              } else if (p === 'magpie' && magpie?.installed) {
                badge = 'optional · installed (offline)';
                badgeColor = activeTheme.warning;
              } else if (p === 'magpie') {
                badge = 'optional';
              } else if (hasEnv) {
                badge = `● $${info.apiKeyEnv} detected`;
                badgeColor = activeTheme.success;
              } else if (p === 'ollama') {
                badge = 'local · no key';
                badgeColor = activeTheme.info;
              }

              return (
                <Box key={p} justifyContent="space-between" width="100%">
                  <Box gap={1}>
                    <Text color={selected ? activeTheme.accent : activeTheme.dim}>
                      {selected ? '▸' : ' '}
                    </Text>
                    <Text
                      color={selected ? activeTheme.text : activeTheme.muted}
                      bold={selected}
                    >
                      {p.padEnd(11)}
                    </Text>
                    <Text color={selected ? activeTheme.muted : activeTheme.dim}>
                      {info.description}
                    </Text>
                  </Box>
                  {badge ? <Text color={badgeColor}>{badge}</Text> : null}
                </Box>
              );
            })}
          </Box>

          <Box marginTop={1}>
            <Text color={activeTheme.dim}>[↑/↓] move · [Enter] next · [Esc] cancel</Text>
          </Box>
        </Box>
      ) : null}

      {/* Step 2: Connection */}
      {step === 'connection' ? (
        <Box
          flexDirection="column"
          borderStyle="round"
          borderColor={activeTheme.borderFocus}
          paddingX={2}
          paddingY={1}
          gap={1}
        >
          <Text color={activeTheme.text} bold>
            Configure connection ({provider})
          </Text>

          {showProtocolToggle ? (
            <Box gap={2}>
              <Text color={connField === 'protocol' ? activeTheme.accent : activeTheme.dim} bold>
                Protocol:
              </Text>
              <Text
                color={protocol === 'openai' ? activeTheme.success : activeTheme.dim}
                bold={protocol === 'openai'}
              >
                {protocol === 'openai' ? '● openai (/v1/chat/completions)' : '○ openai'}
              </Text>
              <Text
                color={protocol === 'anthropic' ? activeTheme.success : activeTheme.dim}
                bold={protocol === 'anthropic'}
              >
                {protocol === 'anthropic' ? '● anthropic (/v1/messages)' : '○ anthropic'}
              </Text>
            </Box>
          ) : null}

          <Box gap={1}>
            <Text color={connField === 'baseUrl' ? activeTheme.accent : activeTheme.dim} bold>
              Base URL:
            </Text>
            <TextInput
              value={baseUrl}
              onChange={setBaseUrl}
              focus={connField === 'baseUrl'}
              theme={activeTheme}
              placeholder="https://api.openai.com/v1"
              onSubmit={() => {
                if (needsApiKey) setConnField('apiKey');
                else setStep('model');
              }}
            />
          </Box>

          {needsApiKey ? (
            <Box flexDirection="column">
              <Box gap={1}>
                <Text color={connField === 'apiKey' ? activeTheme.accent : activeTheme.dim} bold>
                  API Key :
                </Text>
                <TextInput
                  value={apiKey}
                  onChange={setApiKey}
                  focus={connField === 'apiKey'}
                  mask
                  theme={activeTheme}
                  placeholder={
                    envDetectedKey
                      ? `Leave blank to use $${apiKeyEnv} from environment`
                      : `Paste key, or leave blank to read $${apiKeyEnv}`
                  }
                  onSubmit={() => setStep('model')}
                />
              </Box>
              <Text color={activeTheme.dim}>
                {envDetectedKey
                  ? `  ✓ $${apiKeyEnv} is already set in your environment (recommended to leave blank).`
                  : `  Key is optional here if you export ${apiKeyEnv} in your shell.`}
              </Text>
            </Box>
          ) : (
            <Text color={activeTheme.success}>
              ✓ No API key required for {provider}.
            </Text>
          )}

          <Text color={activeTheme.dim}>
            [Tab/↑/↓] switch field · {showProtocolToggle ? '[←/→] protocol · ' : ''}[Enter] next · [Esc] back
          </Text>
        </Box>
      ) : null}

      {/* Step 3: Model Picker (reuses searchable ModelPicker!) */}
      {step === 'model' ? (
        <ModelPicker
          config={draftConfig}
          onSelect={(picked) => {
            setModel(picked);
            setStep('prefs');
          }}
          onCancel={() => setStep('connection')}
        />
      ) : null}

      {/* Step 4: Language & Theme */}
      {step === 'prefs' ? (
        <Box
          flexDirection="column"
          borderStyle="round"
          borderColor={activeTheme.borderFocus}
          paddingX={2}
          paddingY={1}
          gap={1}
        >
          <Box flexDirection="column">
            <Text
              color={prefSection === 'lang' ? activeTheme.accent : activeTheme.muted}
              bold
            >
              1. Default language pair (auto-detects & flips direction)
            </Text>
            {LANG_PAIRS.map((pair, idx) => {
              const selected = idx === langIdx;
              return (
                <Text
                  key={pair.label}
                  color={selected ? activeTheme.text : activeTheme.dim}
                  bold={selected}
                >
                  {selected && prefSection === 'lang' ? '▸ ' : selected ? '● ' : '  '}
                  {pair.label}
                </Text>
              );
            })}
          </Box>

          <Box flexDirection="column">
            <Text
              color={prefSection === 'theme' ? activeTheme.accent : activeTheme.muted}
              bold
            >
              2. Color theme (live preview)
            </Text>
            {THEMES.map((t, idx) => {
              const selected = idx === themeIdx;
              return (
                <Text
                  key={t.id}
                  color={selected ? activeTheme.text : activeTheme.dim}
                  bold={selected}
                >
                  {selected && prefSection === 'theme' ? '▸ ' : selected ? '● ' : '  '}
                  {t.id.padEnd(11)} {t.desc}
                </Text>
              );
            })}
          </Box>

          <Text color={activeTheme.dim}>
            [↑/↓] move · [Tab] section · [Enter] next · [Esc] back
          </Text>
        </Box>
      ) : null}

      {/* Step 5: Review & Test */}
      {step === 'review' ? (
        <Box
          flexDirection="column"
          borderStyle="round"
          borderColor={checkState === 'ok' ? activeTheme.success : activeTheme.borderFocus}
          paddingX={2}
          paddingY={1}
          gap={1}
        >
          <Text color={activeTheme.text} bold>
            Ready to save your configuration
          </Text>

          <Box flexDirection="column">
            <Text color={activeTheme.muted}>file     {configPath}</Text>
            <Text color={activeTheme.muted}>
              provider {draftConfig.provider} ({draftConfig.protocol})
            </Text>
            <Text color={activeTheme.muted}>baseUrl  {draftConfig.baseUrl}</Text>
            <Text color={activeTheme.muted}>
              apiKey   {draftConfig.apiKey ? maskSecret(draftConfig.apiKey) : `env $${draftConfig.apiKeyEnv}`}
            </Text>
            <Text color={activeTheme.success} bold>
              model    {draftConfig.model}
            </Text>
            <Text color={activeTheme.muted}>
              langs    {draftConfig.nativeLang} ⇄ {draftConfig.secondaryLang}
            </Text>
            <Text color={activeTheme.muted}>theme    {draftConfig.theme}</Text>
          </Box>

          <Box>
            {checkState === 'checking' ? (
              <Spinner color={activeTheme.accent} label="Checking endpoint connectivity…" />
            ) : checkState === 'ok' ? (
              <Text color={activeTheme.success}>✓ {checkNote}</Text>
            ) : checkState === 'warn' ? (
              <Text color={activeTheme.warning}>⚠ {checkNote}</Text>
            ) : null}
          </Box>

          <Text color={activeTheme.dim}>
            [Enter] save &amp; start · [t] re-check · [Esc] back
          </Text>
        </Box>
      ) : null}
    </Box>
  );
}
