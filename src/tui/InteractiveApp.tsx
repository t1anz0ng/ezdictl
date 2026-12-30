import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Box, Text, useApp, useInput } from 'ink';
import { readClipboard, readClipboardImage, writeClipboard } from '../core/clipboard';
import { loadRawConfig, saveConfig } from '../core/config';
import { detectQuery, langShort, pickTargetLang } from '../core/lang';
import { translateWithLLM } from '../core/llm';
import { VocabStore } from '../core/store';
import { speakText, stopSpeech } from '../core/tts';
import type { EzdictConfig, ImageAttachment, TranslationResult, VocabEntry } from '../core/types';
import { ConfigPanel } from './ConfigPanel';
import { formatPastedBadge, truncateLine } from './format';
import { Header } from './Header';
import { LangPicker } from './LangPicker';
import { ModelPicker } from './ModelPicker';
import { ResultCard } from './ResultCard';
import { Spinner } from './Spinner';
import { TextInput } from './TextInput';
import { getTheme } from './theme';
import { useMouseClick } from './useMouseClick';
import { useTerminalSize } from './useTerminalSize';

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
  const { columns, rows } = useTerminalSize();
  const isCompact = columns < 72 || rows < 32;
  const isNarrow = columns < 62;
  const visibleListRows = Math.max(4, Math.min(12, rows - 11));
  const [cfg, setCfg] = useState<EzdictConfig>(initialConfig);
  const theme = getTheme(cfg.theme);

  const [tab, setTab] = useState<Tab>('translate');
  const [input, setInput] = useState(initialQuery);
  const [images, setImages] = useState<ImageAttachment[]>([]);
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
  const [ttsState, setTtsState] = useState<'idle' | 'loading' | 'playing'>('idle');
  const [entries, setEntries] = useState<VocabEntry[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [pickingModel, setPickingModel] = useState<'model' | 'ttsModel' | null>(null);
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
        tts: next.tts,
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
    async (
      raw: string,
      opts: { target?: string; bypassCache?: boolean; images?: ImageAttachment[] } = {},
    ) => {
      const cleaned = raw.trim();
      const attachedImages = opts.images ?? [];
      if (!cleaned && attachedImages.length === 0) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const detection = detectQuery(cleaned || 'image', {
        nativeLang: cfg.nativeLang,
        secondaryLang: cfg.secondaryLang,
        sourceOverride: cfg.autoDetect ? undefined : cfg.secondaryLang,
        targetOverride: opts.target ?? (cfg.autoDetect ? undefined : cfg.nativeLang),
      });

      const effectiveQuery =
        cleaned || attachedImages.map((img) => `[${img.id}]`).join(' ');

      setSourceLang(detection.code);
      setActiveTarget(detection.targetLang);
      setError(null);
      setStatus('');
      setStreamPreview('');
      setPartialResult(null);

      if (!opts.bypassCache && attachedImages.length === 0) {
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
          images: attachedImages.length > 0 ? attachedImages : undefined,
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

        const storedResult: TranslationResult = {
          ...res,
          query: res.query || effectiveQuery,
        };

        let entrySaved = false;
        let count = 1;
        if (cfg.storage.saveHistory && attachedImages.length === 0) {
          const entry = store.record(storedResult, { maxHistory: cfg.storage.maxHistory });
          entrySaved = entry.saved;
          count = entry.lookupCount;
        }
        setResult(storedResult);
        setPartialResult(null);
        setSourceLang(storedResult.sourceLang);
        setActiveTarget(storedResult.targetLang);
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
    return () => {
      abortRef.current?.abort();
      stopSpeech();
    };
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
      setPickingModel('model');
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
        setImages([]);
        setInputFocused(true);
        return;
      }
      if (keyChar === 'v') {
        try {
          const clip = readClipboard();
          if (clip) {
            setInput(clip);
            setImages([]);
            void runLookup(clip, { target: targetOverrideState });
            return;
          }
          const imgId = `image${images.length + 1}`;
          const img = readClipboardImage(imgId);
          if (img) {
            const nextImages = [...images, img];
            setImages(nextImages);
            setInputFocused(true);
            setStatus(`Attached [${img.id}] · press Enter`);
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
      if (keyChar === 'p' && result) {
        const spoken = (result.normalized || result.query).trim();
        setTtsState('loading');
        setStatus('Loading audio…');
        void speakText(spoken, result.sourceLang, cfg, {
          onEnded: () => setTtsState('idle'),
        })
          .then((msg) => {
            setTtsState('playing');
            setStatus(msg);
          })
          .catch((err) => {
            setTtsState('idle');
            setStatus(err instanceof Error ? err.message : 'TTS failed');
          });
        return;
      }
      if (keyChar === 'r' && (input.trim() || images.length > 0)) {
        void runLookup(input, { target: targetOverrideState, bypassCache: true, images });
        return;
      }
      if (keyChar === 'f' && (input.trim() || images.length > 0)) {
        const flipped = pickTargetLang(activeTarget, cfg.nativeLang, cfg.secondaryLang);
        setTargetOverrideState(flipped);
        void runLookup(input, { target: flipped, images });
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

  const tabGap = isNarrow ? 1 : 2;
  const maxTranslationWidth = Math.max(12, Math.min(36, Math.floor(columns * 0.42)));

  const triggerPaste = useCallback(() => {
    try {
      const clip = readClipboard();
      if (clip) {
        setInput(clip);
        setImages([]);
        void runLookup(clip, { target: targetOverrideState });
        return;
      }
      const imgId = `image${images.length + 1}`;
      const img = readClipboardImage(imgId);
      if (img) {
        const nextImages = [...images, img];
        setImages(nextImages);
        setInputFocused(true);
        setStatus(`Attached [${img.id}] · press Enter`);
      } else {
        setStatus('Clipboard is empty');
      }
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Clipboard read failed');
    }
  }, [images, runLookup, targetOverrideState]);

  const triggerSpeak = useCallback(() => {
    if (!result) return;
    const spoken = (result.normalized || result.query).trim();
    setTtsState('loading');
    setStatus('Loading audio…');
    void speakText(spoken, result.sourceLang, cfg, {
      onEnded: () => setTtsState('idle'),
    })
      .then((msg) => {
        setTtsState('playing');
        setStatus(msg);
      })
      .catch((err) => {
        setTtsState('idle');
        setStatus(err instanceof Error ? err.message : 'TTS failed');
      });
  }, [cfg, result]);

  const triggerSave = useCallback(() => {
    if (!result) return;
    const nextSaved = !saved;
    if (!store.find(result.query)) {
      store.record(result, { saved: nextSaved, maxHistory: cfg.storage.maxHistory });
    } else {
      store.setSaved(result.query, nextSaved);
    }
    setSaved(nextSaved);
    setStatus(nextSaved ? 'Saved ★' : 'Removed from Saved');
  }, [cfg.storage.maxHistory, result, saved, store]);

  const triggerCopy = useCallback(() => {
    if (!result) return;
    setStatus(writeClipboard(result.translation) ? 'Copied translation' : 'Copy failed');
  }, [result]);

  const triggerFlip = useCallback(() => {
    if (!input.trim() && images.length === 0) return;
    const flipped = pickTargetLang(activeTarget, cfg.nativeLang, cfg.secondaryLang);
    setTargetOverrideState(flipped);
    void runLookup(input, { target: flipped, images });
  }, [activeTarget, cfg.nativeLang, cfg.secondaryLang, images, input, runLookup]);

  const cycleTab = useCallback(() => {
    const idx = TABS.findIndex((t) => t.id === tab);
    const next = TABS[(idx + 1) % TABS.length]!.id;
    setTab(next);
    setInputFocused(next === 'translate' && !result);
  }, [result, tab]);

  const tabItems = useMemo(
    () =>
      TABS.map((t) => {
        const active = t.id === tab;
        const suffix =
          t.id === 'saved' ? `(${stats.saved})` : t.id === 'history' ? `(${stats.total})` : '';
        const text = `${active ? (isNarrow ? '●' : '● ') : isNarrow ? ' ' : '  '}${t.key}:${t.label}${suffix ? (isNarrow ? suffix : ` ${suffix}`) : ''}`;
        return { ...t, active, text };
      }),
    [isNarrow, stats.saved, stats.total, tab],
  );

  const keybarItems = useMemo<Array<{ label: string; onClick: () => void }>>(() => {
    if (tab === 'translate') {
      const items: Array<{ label: string; onClick: () => void }> = [
        { label: '[Tab] views', onClick: cycleTab },
        {
          label: isNarrow ? '[/] new' : '[/] search',
          onClick: () => {
            setInput('');
            setImages([]);
            setInputFocused(true);
          },
        },
        { label: '[m] model', onClick: () => setPickingModel('model') },
      ];
      if (!isNarrow) items.push({ label: '[v] paste', onClick: triggerPaste });
      items.push({
        label:
          ttsState === 'loading'
            ? '[p] loading…'
            : ttsState === 'playing'
              ? '[p] ♪ playing'
              : '[p] speak',
        onClick: triggerSpeak,
      });
      items.push({ label: '[s] save', onClick: triggerSave });
      items.push({ label: '[y] copy', onClick: triggerCopy });
      if (!isNarrow) items.push({ label: '[f] flip', onClick: triggerFlip });
      items.push({ label: '[q] quit', onClick: exit });
      return items;
    }
    if (tab === 'config') {
      return [
        { label: '[Tab] views', onClick: cycleTab },
        { label: '[m] model', onClick: () => setPickingModel('model') },
        { label: '[q] quit', onClick: exit },
      ];
    }
    return [
      { label: '[Tab] views', onClick: cycleTab },
      { label: '[m] model', onClick: () => setPickingModel('model') },
      {
        label: '[s] save',
        onClick: () => {
          const current = entries[selectedIdx];
          if (!current) return;
          store.setSaved(current.id, !current.saved);
          refreshList(tab);
          setStatus(!current.saved ? 'Saved ★' : 'Unsaved');
        },
      },
      {
        label: '[d] del',
        onClick: () => {
          const current = entries[selectedIdx];
          if (!current) return;
          store.remove(current.id);
          refreshList(tab);
          setStatus(`Deleted "${current.query}"`);
        },
      },
      { label: '[q] quit', onClick: exit },
    ];
  }, [
    cycleTab,
    entries,
    exit,
    isNarrow,
    refreshList,
    selectedIdx,
    store,
    tab,
    triggerCopy,
    triggerFlip,
    triggerPaste,
    triggerSave,
    triggerSpeak,
    ttsState,
  ]);

  useMouseClick(
    useCallback(
      ({ col, row }) => {
        if (pickingModel || pickingLang || editingConfig) return;
        // Clickable tab row (row 2 in compact mode, row 3 when gap=1)
        const tabRow = isCompact ? 2 : 3;
        if (row === tabRow) {
          let x = 1;
          for (const item of tabItems) {
            const width = item.text.length;
            if (col >= x && col < x + width) {
              setTab(item.id);
              setInputFocused(item.id === 'translate' && !result);
              return;
            }
            x += width + tabGap;
          }
          return;
        }
        // Clickable bottom keybar pinned to last row
        if (row === rows) {
          const sep = ' · ';
          let x = 1;
          for (let i = 0; i < keybarItems.length; i++) {
            const item = keybarItems[i]!;
            const width = item.label.length;
            if (col >= x && col < x + width) {
              item.onClick();
              return;
            }
            x += width + sep.length;
          }
        }
      },
      [editingConfig, isCompact, keybarItems, pickingLang, pickingModel, result, rows, tabGap, tabItems],
    ),
    { isActive: !pickingModel && !pickingLang && !editingConfig },
  );

  return (
    <Box flexDirection="column" justifyContent="space-between" minHeight={rows} width="100%">
      <Box flexDirection="column" gap={isCompact ? 0 : 1} width="100%">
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
          title={pickingModel === 'ttsModel' ? '◆ Switch TTS model' : '◆ Switch model'}
          currentModel={pickingModel === 'ttsModel' ? cfg.tts.model : cfg.model}
          modelKind={pickingModel === 'ttsModel' ? 'speech' : undefined}
          onSelect={(nextModel) => {
            if (pickingModel === 'ttsModel') {
              applyConfig(
                { ...cfg, tts: { ...cfg.tts, model: nextModel } },
                `TTS model → ${nextModel}`,
              );
            } else {
              applyConfig({ ...cfg, model: nextModel }, `Model → ${nextModel}`);
            }
            setPickingModel(null);
          }}
          onCancel={() => setPickingModel(null)}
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
      <Box gap={tabGap} marginTop={0}>
        {tabItems.map((t) => (
          <Text key={t.id} color={t.active ? theme.accent : theme.dim} bold={t.active} wrap="truncate-end">
            {t.text}
          </Text>
        ))}
      </Box>

      {/* Content */}
      {tab === 'translate' ? (
        <Box flexDirection="column" gap={isCompact ? 0 : 1}>
          <Box
            borderStyle="round"
            borderColor={inputFocused ? theme.borderFocus : theme.border}
            paddingX={1}
            gap={1}
          >
            <Text color={theme.accent} bold>
              ❯
            </Text>
            {images.length > 0 ? (
              <Box gap={1} flexShrink={0}>
                {images.map((img) => (
                  <Text key={img.id} color={theme.warning} bold>
                    [{img.id}]
                  </Text>
                ))}
              </Box>
            ) : null}
            <TextInput
              value={input}
              onChange={setInput}
              focus={inputFocused}
              theme={theme}
              displayOverride={formatPastedBadge(
                input,
                Math.max(18, columns - 10 - images.length * 9),
              )}
              placeholder={
                images.length > 0
                  ? 'Press Enter to translate image…'
                  : isNarrow
                    ? 'Word, slang, or phrase…'
                    : 'Word, slang, phrase, or sentence… (e.g. no cap, serendipity, 破防)'
              }
              onEmptyBackspace={() => {
                if (images.length > 0) {
                  setImages((prev) => prev.slice(0, -1));
                }
              }}
              onClearAttachments={() => {
                if (images.length > 0) setImages([]);
              }}
              onSubmit={(val) => {
                if (val.trim() || images.length > 0) {
                  void runLookup(val.trim(), { target: targetOverrideState, images });
                }
              }}
            />
          </Box>

          {result || loading || error ? (
            <ResultCard
              result={result}
              partialResult={partialResult}
              query={input.trim() || images.map((img) => `[${img.id}]`).join(' ')}
              loading={loading}
              streamPreview={streamPreview}
              error={error}
              saved={saved}
              cached={cached}
              lookupCount={lookupCount}
              theme={theme}
              compact={isCompact}
            />
          ) : (
            <Box flexDirection="column" paddingX={1}>
              <Text color={theme.muted} wrap="truncate-end">
                {isNarrow
                  ? 'Enter to translate · v paste · Tab views'
                  : 'Press Enter to translate · Press v to paste from clipboard · Tab to switch views'}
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
          paddingX={isCompact ? 1 : 2}
          paddingY={isCompact ? 0 : 1}
        >
          {entries.length === 0 ? (
            <Text color={theme.dim}>
              {tab === 'saved'
                ? 'No saved words yet. Press [s] after a lookup to bookmark one.'
                : 'No lookup history yet.'}
            </Text>
          ) : (() => {
            const windowStart = Math.max(
              0,
              Math.min(
                selectedIdx - Math.floor(visibleListRows / 2),
                Math.max(0, entries.length - visibleListRows),
              ),
            );
            const windowEntries = entries.slice(windowStart, windowStart + visibleListRows);
            return (
              <>
                {windowEntries.map((entry, offset) => {
                  const idx = windowStart + offset;
                  const selected = idx === selectedIdx;
                  return (
                    <Box key={entry.id} justifyContent="space-between" width="100%" gap={1}>
                      <Box gap={1} flexShrink={1}>
                        <Text color={selected ? theme.accent : theme.dim}>
                          {selected ? '▸' : ' '}
                        </Text>
                        <Text color={entry.saved ? theme.warning : theme.dim}>
                          {entry.saved ? '★' : '·'}
                        </Text>
                        <Text color={selected ? theme.text : theme.muted} bold={selected} wrap="truncate-end">
                          {entry.query}
                        </Text>
                        {!isNarrow ? (
                          <Text color={theme.dim} wrap="truncate-end">
                            [{entry.kind}] {langShort(entry.sourceLang)}→{langShort(entry.targetLang)}
                          </Text>
                        ) : null}
                      </Box>
                      <Text color={selected ? theme.success : theme.dim} wrap="truncate-end">
                        {truncateLine(entry.translation, maxTranslationWidth)}
                      </Text>
                    </Box>
                  );
                })}
                {entries.length > visibleListRows ? (
                  <Text color={theme.dim}>
                    {windowStart + 1}–{Math.min(windowStart + visibleListRows, entries.length)} of {entries.length}
                  </Text>
                ) : null}
              </>
            );
          })()}
        </Box>
      ) : null}

      {tab === 'config' ? (
        <ConfigPanel
          config={cfg}
          theme={theme}
          onChange={applyConfig}
          onOpenModelPicker={() => setPickingModel('model')}
          onOpenTtsModelPicker={() => setPickingModel('ttsModel')}
          onOpenLangPicker={(field) => setPickingLang(field)}
          onEditingChange={setEditingConfig}
          onStatus={setStatus}
        />
      ) : null}

      </>
      )}
      </Box>

      {/* Bottom clickable keybar (pinned to last row) */}
      {!pickingModel && !pickingLang ? (
        <Box justifyContent="space-between" gap={1} width="100%">
          <Box flexShrink={1}>
            <Text color={theme.dim} wrap="truncate-end">
              {keybarItems.map((item, idx) => (
                <Text key={item.label} color={theme.dim}>
                  {idx > 0 ? ' · ' : ''}
                  {item.label}
                </Text>
              ))}
            </Text>
          </Box>
          {ttsState === 'loading' ? (
            <Box flexShrink={0}>
              <Spinner color={theme.warning} label="Loading audio…" />
            </Box>
          ) : status ? (
            <Box flexShrink={0}>
              <Text color={ttsState === 'playing' ? theme.accentSoft : theme.success} wrap="truncate-end">
                {ttsState === 'playing' ? `♪ ${status}` : status}
              </Text>
            </Box>
          ) : null}
        </Box>
      ) : null}
    </Box>
  );
}
