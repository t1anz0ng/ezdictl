import { Box, Text } from 'ink';
import type { TranslationResult } from '../core/types';
import { formatHeadword } from './format';
import { Spinner } from './Spinner';
import type { ThemePalette } from './theme';
import { useTerminalSize } from './useTerminalSize';

interface ResultCardProps {
  result: TranslationResult | null;
  partialResult?: Partial<TranslationResult> | null;
  query: string;
  loading?: boolean;
  streamPreview?: string;
  error?: string | null;
  saved?: boolean;
  cached?: boolean;
  lookupCount?: number;
  theme: ThemePalette;
  compact?: boolean;
}

export function ResultCard({
  result,
  partialResult = null,
  query,
  loading = false,
  streamPreview = '',
  error = null,
  saved = false,
  cached = false,
  lookupCount = 0,
  theme,
  compact = false,
}: ResultCardProps) {
  const { columns } = useTerminalSize();
  const maxHeadwordWidth = Math.max(16, columns - (compact ? 18 : 24));
  const safeQuery = formatHeadword(query, maxHeadwordWidth);

  if (error) {
    return (
      <Box
        flexDirection="column"
        borderStyle="round"
        borderColor={theme.danger}
        paddingX={compact ? 1 : 2}
        paddingY={compact ? 0 : 1}
      >
        <Text color={theme.danger} bold>
          ✕ Translation failed
        </Text>
        <Box marginTop={compact ? 0 : 1}>
          <Text color={theme.text}>{error}</Text>
        </Box>
      </Box>
    );
  }

  const activeResult: TranslationResult | null =
    result ??
    (partialResult?.translation || (partialResult?.meanings && partialResult.meanings.length > 0)
      ? {
          query,
          sourceLang: partialResult.sourceLang ?? 'en',
          targetLang: partialResult.targetLang ?? 'zh-CN',
          kind: partialResult.kind ?? 'word',
          register: partialResult.register,
          phonetic: partialResult.phonetic,
          translation: partialResult.translation || streamPreview || '…',
          definitionEn: partialResult.definitionEn,
          meanings: partialResult.meanings ?? [],
          nuance: partialResult.nuance,
          origin: partialResult.origin,
          toneWarning: partialResult.toneWarning,
          examples: partialResult.examples ?? [],
          synonyms: partialResult.synonyms ?? [],
          antonyms: partialResult.antonyms ?? [],
          related: partialResult.related ?? [],
        }
      : null);

  if (loading && !activeResult) {
    return (
      <Box
        flexDirection="column"
        borderStyle="round"
        borderColor={theme.borderFocus}
        paddingX={compact ? 1 : 2}
        paddingY={compact ? 0 : 1}
      >
        <Box gap={1}>
          <Text color={theme.text} bold wrap="truncate-end">
            {safeQuery}
          </Text>
          <Spinner color={theme.accent} label={streamPreview ? 'Streaming…' : 'Translating…'} />
        </Box>
        {streamPreview ? (
          <Box marginTop={compact ? 0 : 1}>
            <Text color={theme.accentSoft} bold>
              {streamPreview}
            </Text>
          </Box>
        ) : null}
      </Box>
    );
  }

  if (!activeResult) return null;

  const isStreaming = loading && !result;
  const shown = activeResult;
  const rawHeadword = (shown.normalized || shown.query).trim();
  const headwordText = formatHeadword(rawHeadword, maxHeadwordWidth);
  const showPhonetic =
    Boolean(shown.phonetic?.trim()) &&
    shown.phonetic!.trim().toLowerCase() !== rawHeadword.toLowerCase();

  const kindColor =
    shown.kind === 'slang'
      ? theme.posColors.slang ?? theme.accent
      : shown.kind === 'idiom'
        ? theme.posColors.idiom ?? theme.accentSoft
        : theme.info;

  return (
    <Box
      flexDirection="column"
      borderStyle="round"
      borderColor={isStreaming ? theme.borderFocus : saved ? theme.warning : theme.border}
      paddingX={compact ? 1 : 2}
      paddingY={compact ? 0 : 1}
      gap={compact ? 0 : 1}
    >
      {/* Headword + badges */}
      <Box flexDirection="column">
        <Box justifyContent="space-between" width="100%" gap={2}>
          <Box gap={1} flexShrink={1}>
            <Text color={theme.text} bold wrap="truncate-end">
              {headwordText}
            </Text>
            {showPhonetic ? (
              <Text color={theme.dim} wrap="truncate-end">
                {shown.phonetic}
              </Text>
            ) : null}
          </Box>
          <Box gap={1} flexShrink={0}>
            <Text color={kindColor} bold wrap="truncate-end">
              [{shown.kind}]
            </Text>
            {shown.register && shown.register !== 'neutral' ? (
              <Text color={theme.muted} wrap="truncate-end">
                · {shown.register}
              </Text>
            ) : null}
          </Box>
        </Box>

        {/* Primary translation */}
        <Box marginTop={compact ? 0 : 1} gap={1}>
          <Box flexShrink={0}>
            <Text color={theme.accent} bold>
              ▎
            </Text>
          </Box>
          <Box flexShrink={1}>
            <Text color={theme.success} bold>
              {shown.translation}
              {isStreaming ? ' ▎' : ''}
            </Text>
          </Box>
        </Box>
        {shown.definitionEn ? (
          <Box marginTop={0} gap={1}>
            <Box flexShrink={0}>
              <Text color={theme.info} bold>
                EN
              </Text>
            </Box>
            <Box flexShrink={1}>
              <Text color={theme.muted}>{shown.definitionEn}</Text>
            </Box>
          </Box>
        ) : null}
      </Box>

      {/* Definitions */}
      {shown.meanings.length > 0 ? (
        <Box flexDirection="column" marginTop={compact ? 1 : 0}>
          {shown.meanings.map((m, idx) => {
            const posColor = theme.posColors[m.partOfSpeech.toLowerCase()] ?? theme.accentSoft;
            return (
              <Box key={`${idx}-${m.partOfSpeech}`} gap={1}>
                {m.partOfSpeech ? (
                  <Text color={posColor} bold>
                    {m.partOfSpeech.padEnd(6)}
                  </Text>
                ) : (
                  <Text color={theme.dim}>•</Text>
                )}
                <Box flexDirection="column" flexShrink={1}>
                  <Text color={theme.text}>{m.gloss}</Text>
                  {m.literal ? <Text color={theme.dim}>lit. {m.literal}</Text> : null}
                </Box>
              </Box>
            );
          })}
        </Box>
      ) : null}

      {/* Nuance & Origin */}
      {shown.nuance || shown.origin || shown.toneWarning ? (
        <Box flexDirection="column" marginTop={compact ? 1 : 0}>
          {shown.nuance ? (
            <Box gap={1}>
              <Box flexShrink={0}>
                <Text color={theme.accentSoft} bold>
                  Nuance
                </Text>
              </Box>
              <Box flexShrink={1}>
                <Text color={theme.muted}>{shown.nuance}</Text>
              </Box>
            </Box>
          ) : null}
          {shown.origin ? (
            <Box gap={1}>
              <Box flexShrink={0}>
                <Text color={theme.info} bold>
                  Origin
                </Text>
              </Box>
              <Box flexShrink={1}>
                <Text color={theme.muted}>{shown.origin}</Text>
              </Box>
            </Box>
          ) : null}
          {shown.toneWarning ? (
            <Box gap={1}>
              <Box flexShrink={0}>
                <Text color={theme.warning}>⚠</Text>
              </Box>
              <Box flexShrink={1}>
                <Text color={theme.warning}>{shown.toneWarning}</Text>
              </Box>
            </Box>
          ) : null}
        </Box>
      ) : null}

      {/* Examples */}
      {shown.examples.length > 0 ? (
        <Box flexDirection="column" marginTop={compact ? 1 : 0}>
          <Text color={theme.dim} bold>
            Examples
          </Text>
          {shown.examples.map((ex, idx) => (
            <Box key={idx} flexDirection="column" marginLeft={1}>
              <Text color={theme.text}>
                <Text color={theme.dim}>{idx + 1}. </Text>
                {ex.source}
              </Text>
              <Text color={theme.muted}>   {ex.target}</Text>
              {ex.note ? <Text color={theme.dim}>   ↳ {ex.note}</Text> : null}
            </Box>
          ))}
        </Box>
      ) : null}

      {/* Synonyms / Antonyms / Related */}
      {shown.synonyms.length > 0 || shown.antonyms.length > 0 || shown.related.length > 0 ? (
        <Box flexDirection="column" marginTop={compact ? 1 : 0}>
          {shown.synonyms.length > 0 ? (
            <Box gap={1}>
              <Box flexShrink={0}>
                <Text color={theme.success}>≈</Text>
              </Box>
              <Box flexShrink={1}>
                <Text color={theme.muted}>{shown.synonyms.join(' · ')}</Text>
              </Box>
            </Box>
          ) : null}
          {shown.antonyms.length > 0 ? (
            <Box gap={1}>
              <Box flexShrink={0}>
                <Text color={theme.danger}>≠</Text>
              </Box>
              <Box flexShrink={1}>
                <Text color={theme.muted}>{shown.antonyms.join(' · ')}</Text>
              </Box>
            </Box>
          ) : null}
          {shown.related.length > 0 ? (
            <Box gap={1}>
              <Box flexShrink={0}>
                <Text color={theme.accentSoft}>→</Text>
              </Box>
              <Box flexShrink={1}>
                <Text color={theme.muted}>{shown.related.join(' · ')}</Text>
              </Box>
            </Box>
          ) : null}
        </Box>
      ) : null}

      {/* Footer metadata */}
      <Box justifyContent="space-between" gap={1} marginTop={compact ? 1 : 0}>
        {isStreaming ? (
          <Spinner color={theme.accent} label="Streaming…" />
        ) : (
          <Box flexShrink={0}>
            <Text color={theme.dim} wrap="truncate-end">
              {cached ? 'cached' : `${shown.latencyMs ?? 0}ms`}
              {lookupCount > 1 ? ` · ×${lookupCount}` : ''}
            </Text>
          </Box>
        )}
        <Text color={theme.dim} wrap="truncate-end">
          {shown.model ?? ''}
        </Text>
      </Box>
    </Box>
  );
}
