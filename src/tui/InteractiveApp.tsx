import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Box, Text, useApp, useInput } from 'ink';
import { readClipboard, writeClipboard } from '../core/clipboard';
import { loadRawConfig, saveConfig } from '../core/config';
import { detectQuery, langShort, pickTargetLang } from '../core/lang';
import { translateWithLLM } from '../core/llm';
import { VocabStore } from '../core/store';
import type { EzdictConfig, TranslationResult, VocabEntry } from '../core/types';
import { ConfigPanel } from './ConfigPanel';
import { Header } from './Header';
import { LangPicker } from './LangPicker';
import { ModelPicker } from './ModelPicker';
import { ResultCard } from './ResultCard';
import { TextInput } from './TextInput';
import { getTheme } from './theme';

type Tab = 'translate' | 'saved' | 'history' | 'config';

const TABS: Array<{ id: Tab; label: string; key: string }> = [
  { id: 'translate', label: 'Translate', key: '1' },
  { id: 'saved', label: 'Saved', key: '2' },
  { id: 'history', label: 'History', key: '3' },
  { id: 'config', label: 'Config', key: '4' },
];

interface InteractiveAppProps {
  config: EzdictConfig;
  store: VocabStore;
  initialQuery?: string;
  targetOverride?: string;
  updateBadge?: string;
}

export function InteractiveApp({
  config: initialConfig,
  store,
  initialQuery = '',
  targetOverride,
  updateBadge,
}: InteractiveAppProps) {
  const { exit } = useApp();
  const [cfg, setCfg] = useState<EzdictConfig>(initialConfig);
  const theme = getTheme(cfg.theme);

  const [tab, setTab] = useState<Tab>('translate');
  const [input, setInput] = useState(initialQuery);
  const [inputFocused, setInputFocused] = useState(true);
  const [targetOverrideState, setTargetOverrideState] = useState<string | undefined>(targetOverride);
  const [sourceLang, setSourceLang] = useState('en');
  const [activeTarget, setActiveTarget] = useState(targetOverride ?? initialConfig.nativeLang);
  const [result, setResult] = useState<TranslationResult | null>(null);
  const [partialResult, setPartialResult] = useState<Partial<TranslationResult> | null>(null);
  const [streamPreview, setStreamPreview] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [cached, setCached] = useState(false);
  const [lookupCount, setLookupCount] = useState(0);
  const [status, setStatus] = useState('');
  const [entries, setEntries] = useState<VocabEntry[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [pickingModel, setPickingModel] = useState(false);
  const [pickingLang, setPickingLang] = useState<'nativeLang' | 'secondaryLang' | null>(null);
  const [editingConfig, setEditingConfig] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const applyConfig = useCallback(
    (next: EzdictConfig, message: string) => {
      setCfg(next);
      const raw = loadRawConfig();
      const merged: EzdictConfig = {
        ...raw,
        provider: next.provider,
        protocol: next.protocol,
        baseUrl: next.baseUrl,
        apiKey: next.apiKey,
        apiKeyEnv: next.apiKeyEnv,
        model: next.model,
        reasoningEffort: next.reasoningEffort,
        nativeLang: next.nativeLang,
        secondaryLang: next.secondaryLang,
        autoDetect: next.autoDetect,
        theme: next.theme,
        rex: next.rex,
        storage: next.storage,
      };
      saveConfig(merged);
      if (!targetOverrideState) {
        setActiveTarget(next.nativeLang);
      }
      setStatus(message);
    },
    [targetOverrideState],
  );

  const refreshList = useCallback(
    (which: Tab = tab) => {
      if (which === 'saved') {
        const list = store.list({ savedOnly: true, limit: 30 });
        setEntries(list);
        setSelectedIdx((prev) => Math.min(prev, Math.max(0, list.length - 1)));
      } else if (which === 'history') {
        const list = store.list({ savedOnly: false, limit: 30 });
        setEntries(list);
        setSelectedIdx((prev) => Math.min(prev, Math.max(0, list.length - 1)));
      }
    },
    [store, tab],
  );

  useEffect(() => {
    refreshList(tab);
  }, [tab, refreshList]);

  const runLookup = useCallback(
    async (raw: string, opts: { target?: string; bypassCache?: boolean } = {}) => {
      const cleaned = raw.trim();
      if (!cleaned) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const detection = detectQuery(cleaned, {
        nativeLang: cfg.nativeLang,
        secondaryLang: cfg.secondaryLang,
        sourceOverride: cfg.autoDetect ? undefined : cfg.secondaryLang,
        targetOverride: opts.target ?? (cfg.autoDetect ? undefined : cfg.nativeLang),
      });

      setSourceLang(detection.code);
      setActiveTarget(detection.targetLang);
      setError(null);
      setStatus('');
      setStreamPreview('');
      setPartialResult(null);

      if (!opts.bypassCache) {
        const hit = store.getCached(cleaned, detection.targetLang);
        if (hit) {
          setResult(hit.result);
          setSaved(hit.entry.saved);
          setCached(true);
          setLookupCount(hit.entry.lookupCount);
          setLoading(false);
          setInputFocused(false);
          return;
        }
      }

      setResult(null);
      setCached(false);
      setLoading(true);
      setInputFocused(false);

      let lastFlush = 0;
      try {
        const res = await translateWithLLM({
          query: cleaned,
          sourceLang: detection.code,
          targetLang: detection.targetLang,
          kind: detection.kind,
          config: cfg,
          signal: controller.signal,
          onStreamText: (_full, preview, partial) => {
            const now = performance.now();
            if (now - lastFlush < 65) return;
            lastFlush = now;
            if (preview) setStreamPreview(preview);
            if (partial) {
              setPartialResult(partial);
              if (partial.sourceLang) setSourceLang(partial.sourceLang);
              if (partial.targetLang) setActiveTarget(partial.targetLang);
            }
          },
        });
        if (controller.signal.aborted) return;

        let entrySaved = false;
        let count = 1;
        if (cfg.storage.saveHistory) {
          const entry = store.record(res, { maxHistory: cfg.storage.maxHistory });
          entrySaved = entry.saved;
          count = entry.lookupCount;
        }
        setResult(res);
        setPartialResult(null);
        setSourceLang(res.sourceLang);
        setActiveTarget(res.targetLang);
        setSaved(entrySaved);
        setLookupCount(count);
        setLoading(false);
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : String(err));
        setLoading(false);
      }
    },
    [cfg, store],
  );

  useEffect(() => {
    if (initialQuery.trim()) {
      void runLookup(initialQuery, { target: targetOverride });
    }
    return () => abortRef.current?.abort();
  }, [initialQuery, targetOverride, runLookup]);

  const stats = useMemo(() => store.stats(), [store, entries, saved, result]);

  useInput((keyChar, key) => {
    if (pickingModel || pickingLang || editingConfig) return;
    if (key.ctrl && keyChar === 'c') {
      exit();
      return;
    }

    if (tab === 'translate' && inputFocused) {
      if (key.escape) {
        if (result) setInputFocused(false);
        else exit();
        return;
      }
      if (key.tab) {
        const idx = TABS.findIndex((t) => t.id === tab);
        setTab(TABS[(idx + 1) % TABS.length]!.id);
        setInputFocused(false);
        return;
      }
      return;
    }

    if (keyChar === 'm') {
      setPickingModel(true);
      return;
    }
    if (keyChar === 'q' || (key.escape && tab !== 'translate')) {
      exit();
      return;
    }
    if (key.tab) {
      const idx = TABS.findIndex((t) => t.id === tab);
      const next = TABS[(idx + 1) % TABS.length]!.id;
      setTab(next);
      setInputFocused(next === 'translate' && !result);
      return;
    }
    if (keyChar === '1' || keyChar === '2' || keyChar === '3' || keyChar === '4') {
      const targetTab = TABS[Number(keyChar) - 1]!.id;
      setTab(targetTab);
      setInputFocused(targetTab === 'translate' && !result);
      return;
    }

    if (tab === 'translate') {
      if (keyChar === '/' || keyChar === 'i' || keyChar === 'n') {
        setInput('');
        setInputFocused(true);
        return;
      }
      if (keyChar === 'v') {
        try {
          const clip = readClipboard();
          if (clip) {
            setInput(clip);
            void runLookup(clip, { target: targetOverrideState });
          } else {
            setStatus('Clipboard is empty');
          }
        } catch (err) {
          setStatus(err instanceof Error ? err.message : 'Clipboard read failed');
        }
        return;
      }
      if (keyChar === 's' && result) {
        const nextSaved = !saved;
        if (!store.find(result.query)) {
          store.record(result, { saved: nextSaved, maxHistory: cfg.storage.maxHistory });
        } else {
          store.setSaved(result.query, nextSaved);
        }
        setSaved(nextSaved);
        setStatus(nextSaved ? 'Saved ★' : 'Removed from Saved');
        return;
      }
      if (keyChar === 'y' && result) {
        setStatus(writeClipboard(result.translation) ? 'Copied translation' : 'Copy failed');
        return;
      }
      if (keyChar === 'r' && input.trim()) {
        void runLookup(input, { target: targetOverrideState, bypassCache: true });
        return;
      }
      if (keyChar === 'f' && input.trim()) {
        const flipped = pickTargetLang(activeTarget, cfg.nativeLang, cfg.secondaryLang);
        setTargetOverrideState(flipped);
        void runLookup(input, { target: flipped });
        return;
      }
    }

    if (tab === 'saved' || tab === 'history') {
      if (key.downArrow || keyChar === 'j') {
        setSelectedIdx((i) => Math.min(Math.max(0, entries.length - 1), i + 1));
        return;
      }
      if (key.upArrow || keyChar === 'k') {
        setSelectedIdx((i) => Math.max(0, i - 1));
        return;
      }
      const current = entries[selectedIdx];
      if (!current) return;
      if (key.return) {
        try {
          const parsed = JSON.parse(current.resultJson) as TranslationResult;
          setResult(parsed);
          setInput(current.query);
          setSourceLang(current.sourceLang);
          setActiveTarget(current.targetLang);
          setSaved(current.saved);
          setCached(true);
          setLookupCount(current.lookupCount);
          setTab('translate');
          setInputFocused(false);
        } catch {
          setInput(current.query);
          setTab('translate');
          void runLookup(current.query);
        }
        return;
      }
      if (keyChar === 's') {
        store.setSaved(current.id, !current.saved);
        refreshList(tab);
        setStatus(!current.saved ? 'Saved ★' : 'Unsaved');
        return;
      }
      if (keyChar === 'd') {
        store.remove(current.id);
        refreshList(tab);
        setStatus(`Deleted "${current.query}"`);
        return;
      }
      if (keyChar === 'y') {
        setStatus(writeClipboard(current.translation) ? 'Copied translation' : 'Copy failed');
      }
    }
  });

  return (
    <Box flexDirection="column" gap={1}>
      <Header
        theme={theme}
        sourceLang={tab === 'translate' ? sourceLang : undefined}
        targetLang={tab === 'translate' ? activeTarget : undefined}
        model={cfg.model}
        provider={cfg.provider}
        saved={tab === 'translate' && saved}
        cached={tab === 'translate' && cached}
        rightSlot={updateBadge}
      />

      {pickingModel ? (
        <ModelPicker
          config={cfg}
          onSelect={(nextModel) => {
            applyConfig({ ...cfg, model: nextModel }, `Model → ${nextModel}`);
            setPickingModel(false);
          }}
          onCancel={() => setPickingModel(false)}
        />
      ) : pickingLang ? (
        <LangPicker
          title={pickingLang === 'nativeLang' ? 'Choose native language' : 'Choose secondary language'}
          currentCode={cfg[pickingLang]}
          theme={theme}
          onSelect={(code) => {
            applyConfig({ ...cfg, [pickingLang]: code }, `${pickingLang} → ${code}`);
            setPickingLang(null);
          }}
          onCancel={() => setPickingLang(null)}
        />
      ) : (
        <>

      {/* Tabs */}
      <Box gap={2}>
        {TABS.map((t) => {
          const active = t.id === tab;
          const suffix =
            t.id === 'saved' ? ` (${stats.saved})` : t.id === 'history' ? ` (${stats.total})` : '';
          return (
            <Text key={t.id} color={active ? theme.accent : theme.dim} bold={active}>
              {active ? '● ' : '  '}
              {t.key}:{t.label}
              {suffix}
            </Text>
          );
        })}
      </Box>

      {/* Content */}
      {tab === 'translate' ? (
        <Box flexDirection="column" gap={1}>
          <Box
            borderStyle="round"
            borderColor={inputFocused ? theme.borderFocus : theme.border}
            paddingX={1}
            gap={1}
          >
            <Text color={theme.accent} bold>
              ❯
            </Text>
            <TextInput
              value={input}
              onChange={setInput}
              focus={inputFocused}
              theme={theme}
              placeholder="Word, slang, phrase, or sentence… (e.g. no cap, serendipity, 破防)"
              onSubmit={(val) => {
                if (val.trim()) void runLookup(val.trim(), { target: targetOverrideState });
              }}
            />
          </Box>

          {result || loading || error ? (
            <ResultCard
              result={result}
              partialResult={partialResult}
              query={input}
              loading={loading}
              streamPreview={streamPreview}
              error={error}
              saved={saved}
              cached={cached}
              lookupCount={lookupCount}
              theme={theme}
            />
          ) : (
            <Box flexDirection="column" paddingX={1}>
              <Text color={theme.muted}>
                Press Enter to translate · Press <Text color={theme.accentSoft}>v</Text> to paste from clipboard · <Text color={theme.accentSoft}>Tab</Text> to switch views
              </Text>
            </Box>
          )}
        </Box>
      ) : null}

      {tab === 'saved' || tab === 'history' ? (
        <Box
          flexDirection="column"
          borderStyle="round"
          borderColor={theme.border}
          paddingX={2}
          paddingY={1}
        >
          {entries.length === 0 ? (
            <Text color={theme.dim}>
              {tab === 'saved'
                ? 'No saved words yet. Press [s] after a lookup to bookmark one.'
                : 'No lookup history yet.'}
            </Text>
          ) : (
            entries.slice(0, 12).map((entry, idx) => {
              const selected = idx === selectedIdx;
              return (
                <Box key={entry.id} justifyContent="space-between" width="100%">
                  <Box gap={1}>
                    <Text color={selected ? theme.accent : theme.dim}>
                      {selected ? '▸' : ' '}
                    </Text>
                    <Text color={entry.saved ? theme.warning : theme.dim}>
                      {entry.saved ? '★' : '·'}
                    </Text>
                    <Text color={selected ? theme.text : theme.muted} bold={selected}>
                      {entry.query}
                    </Text>
                    <Text color={theme.dim}>
                      [{entry.kind}] {langShort(entry.sourceLang)}→{langShort(entry.targetLang)}
                    </Text>
                  </Box>
                  <Text color={selected ? theme.success : theme.dim}>
                    {entry.translation.length > 36
                      ? `${entry.translation.slice(0, 35)}…`
                      : entry.translation}
                  </Text>
                </Box>
              );
            })
          )}
        </Box>
      ) : null}

      {tab === 'config' ? (
        <ConfigPanel
          config={cfg}
          theme={theme}
          onChange={applyConfig}
          onOpenModelPicker={() => setPickingModel(true)}
          onOpenLangPicker={(field) => setPickingLang(field)}
          onEditingChange={setEditingConfig}
        />
      ) : null}

      {/* Keybar */}
      <Box justifyContent="space-between">
        <Text color={theme.dim}>
          {tab === 'translate'
            ? '[Tab] views · [/] search · [m] model · [v] paste clipboard · [s] save · [y] copy translation · [f] flip · [q] quit'
            : tab === 'config'
              ? '[↑/↓] field · [←/→] change · [Enter] select/edit · [m] model · [Tab] views · [q] quit'
              : '[j/k] move · [Enter] open · [s] save · [d] delete · [y] copy translation · [m] model · [q] quit'}
        </Text>
        {status ? <Text color={theme.success}>{status}</Text> : null}
      </Box>
        </>
      )}
    </Box>
  );
}
