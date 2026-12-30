import { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Text, useApp, useInput } from 'ink';
import { writeClipboard } from '../core/clipboard';
import { detectQuery, pickTargetLang } from '../core/lang';
import { translateWithLLM } from '../core/llm';
import { VocabStore } from '../core/store';
import { speakText, stopSpeech } from '../core/tts';
import type { EzdictConfig, TranslationResult } from '../core/types';
import { Header } from './Header';
import { ResultCard } from './ResultCard';
import { Spinner } from './Spinner';
import { TextInput } from './TextInput';
import { getTheme } from './theme';
import { useTerminalSize } from './useTerminalSize';

interface LookupAppProps {
  initialQuery: string;
  config: EzdictConfig;
  store: VocabStore;
  sourceOverride?: string;
  targetOverride?: string;
  autoSave?: boolean;
  noCache?: boolean;
  fast?: boolean;
  interactive?: boolean;
  updateBadge?: string;
}

export function LookupApp({
  initialQuery,
  config,
  store,
  sourceOverride,
  targetOverride,
  autoSave = false,
  noCache = false,
  fast = false,
  interactive = false,
  updateBadge,
}: LookupAppProps) {
  const { exit } = useApp();
  const { columns, rows } = useTerminalSize();
  const isCompact = columns < 72 || rows < 32;
  const isNarrow = columns < 62;
  const theme = getTheme(config.theme);

  const [query, setQuery] = useState(initialQuery);
  const [targetLang, setTargetLang] = useState<string | undefined>(targetOverride);
  const [sourceLang, setSourceLang] = useState<string>('en');
  const [activeTarget, setActiveTarget] = useState<string>(targetOverride ?? config.nativeLang);
  const [result, setResult] = useState<TranslationResult | null>(null);
  const [partialResult, setPartialResult] = useState<Partial<TranslationResult> | null>(null);
  const [streamPreview, setStreamPreview] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [cached, setCached] = useState(false);
  const [lookupCount, setLookupCount] = useState(0);
  const [status, setStatus] = useState('');
  const [ttsState, setTtsState] = useState<'idle' | 'loading' | 'playing'>('idle');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  const runLookup = useCallback(
    async (text: string, opts: { target?: string; bypassCache?: boolean } = {}) => {
      const cleaned = text.trim();
      if (!cleaned) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const detection = detectQuery(cleaned, {
        nativeLang: config.nativeLang,
        secondaryLang: config.secondaryLang,
        sourceOverride: sourceOverride ?? (config.autoDetect ? undefined : config.secondaryLang),
        targetOverride: opts.target ?? (config.autoDetect ? undefined : config.nativeLang),
      });

      setQuery(cleaned);
      setSourceLang(detection.code);
      setActiveTarget(detection.targetLang);
      setError(null);
      setStreamPreview('');
      setPartialResult(null);
      setStatus('');

      if (!opts.bypassCache && !noCache) {
        const hit = store.getCached(cleaned, detection.targetLang);
        if (hit) {
          const updated = autoSave
            ? store.setSaved(hit.entry.id, true) ?? hit.entry
            : hit.entry;
          setResult(hit.result);
          setSaved(updated.saved);
          setCached(true);
          setLookupCount(updated.lookupCount);
          setLoading(false);
          if (!interactive) {
            setTimeout(() => exit(), 10);
          }
          return;
        }
      }

      setResult(null);
      setCached(false);
      setLoading(true);

      let lastFlush = 0;
      try {
        const res = await translateWithLLM({
          query: cleaned,
          sourceLang: detection.code,
          targetLang: detection.targetLang,
          kind: detection.kind,
          config,
          fast,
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

        let entrySaved = autoSave;
        let count = 1;
        if (config.storage.saveHistory || autoSave) {
          const entry = store.record(res, {
            saved: autoSave ? true : undefined,
            maxHistory: config.storage.maxHistory,
          });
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
        if (!interactive) {
          setTimeout(() => exit(), 10);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : String(err));
        setLoading(false);
        if (!interactive) {
          setTimeout(() => exit(), 10);
        }
      }
    },
    [autoSave, config, exit, interactive, noCache, sourceOverride, store],
  );

  useEffect(() => {
    void runLookup(initialQuery, { target: targetOverride });
    return () => {
      abortRef.current?.abort();
      stopSpeech();
    };
  }, [initialQuery, targetOverride, runLookup]);

  useInput(
    (input, key) => {
      if (!interactive || editing) return;
      if (input === 'q' || key.escape) {
        exit();
        return;
      }
      if (input === 's' && result) {
        const nextSaved = !saved;
        if (!store.find(result.query)) {
          store.record(result, { saved: nextSaved, maxHistory: config.storage.maxHistory });
        } else {
          store.setSaved(result.query, nextSaved);
        }
        setSaved(nextSaved);
        setStatus(nextSaved ? 'Saved to vocabulary book' : 'Removed from vocabulary book');
        return;
      }
      if (input === 'y' && result) {
        const ok = writeClipboard(result.translation);
        setStatus(ok ? 'Copied translation' : 'Clipboard copy failed');
        return;
      }
      if (input === 'p' && result) {
        const spoken = (result.normalized || result.query).trim();
        setTtsState('loading');
        setStatus('Loading audio…');
        void speakText(spoken, result.sourceLang, config, {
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
      if (input === 'r') {
        void runLookup(query, { target: targetLang, bypassCache: true });
        return;
      }
      if (input === 'f') {
        const flipped = pickTargetLang(activeTarget, config.nativeLang, config.secondaryLang);
        setTargetLang(flipped);
        void runLookup(query, { target: flipped });
        return;
      }
      if (input === '/' || input === 'n') {
        setDraft('');
        setEditing(true);
      }
    },
    { isActive: interactive && !editing },
  );

  return (
    <Box flexDirection="column" gap={0}>
      <Header
        theme={theme}
        sourceLang={sourceLang}
        targetLang={activeTarget}
        model={config.model}
        provider={config.provider}
        cached={cached}
        saved={saved}
        rightSlot={updateBadge}
      />

      <Box marginTop={0}>
        <ResultCard
          result={result}
          partialResult={partialResult}
          query={query}
          loading={loading}
          streamPreview={streamPreview}
          error={error}
          saved={saved}
          cached={cached}
          lookupCount={lookupCount}
          theme={theme}
          compact={isCompact}
        />
      </Box>

      {interactive ? (
        editing ? (
          <Box marginTop={isCompact ? 0 : 1} gap={1}>
            <Text color={theme.accent} bold>
              ❯
            </Text>
            <TextInput
              value={draft}
              onChange={setDraft}
              placeholder={isNarrow ? 'Word or phrase…' : 'Type a word, slang, or phrase… (Enter to lookup)'}
              theme={theme}
              onSubmit={(val) => {
                setEditing(false);
                if (val.trim()) void runLookup(val.trim(), { target: targetLang });
              }}
            />
          </Box>
        ) : (
          <Box marginTop={0} justifyContent="space-between" gap={1}>
            <Text color={theme.dim} wrap="truncate-end">
              {isNarrow
                ? `[p] speak · [s] ${saved ? 'unsave' : 'save'} · [y] copy · [/] new · [q] quit`
                : `[p] speak · [s] ${saved ? 'unsave' : 'save'} · [y] copy translation · [f] flip · [r] refresh · [/] new · [q] quit`}
            </Text>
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
        )
      ) : null}
    </Box>
  );
}
