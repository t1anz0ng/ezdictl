import { Box, Text } from 'ink';
import type { TranslationResult } from '../core/types';
import { Spinner } from './Spinner';
import type { ThemePalette } from './theme';

interface ResultCardProps {
  result: TranslationResult | null;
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
  if (error) {
    return (
      <Box
        flexDirection="column"
        borderStyle="round"
        borderColor={theme.danger}
        paddingX={2}
        paddingY={1}
      >
        <Text color={theme.danger} bold>
          ✕ Translation failed
        </Text>
        <Box marginTop={1}>
          <Text color={theme.text}>{error}</Text>
        </Box>
      </Box>
    );
  }

  if (loading && !result) {
    return (
      <Box
        flexDirection="column"
        borderStyle="round"
        borderColor={theme.borderFocus}
        paddingX={2}
        paddingY={1}
      >
        <Box gap={1}>
          <Text color={theme.text} bold>
            {query}
          </Text>
          <Spinner color={theme.accent} label={streamPreview ? 'Refining…' : 'Translating…'} />
        </Box>
        {streamPreview ? (
          <Box marginTop={1}>
            <Text color={theme.accentSoft} bold>
              {streamPreview}
            </Text>
          </Box>
        ) : null}
      </Box>
    );
  }

  if (!result) return null;

  const kindColor =
    result.kind === 'slang'
      ? theme.posColors.slang ?? theme.accent
      : result.kind === 'idiom'
        ? theme.posColors.idiom ?? theme.accentSoft
        : theme.info;

  return (
    <Box
      flexDirection="column"
      borderStyle="round"
      borderColor={saved ? theme.warning : theme.border}
      paddingX={2}
      paddingY={1}
      gap={compact ? 0 : 1}
    >
      {/* Headword + badges */}
      <Box flexDirection="column">
        <Box justifyContent="space-between" width="100%">
          <Box gap={1} flexWrap="wrap">
            <Text color={theme.text} bold>
              {result.normalized || result.query}
            </Text>
            {result.phonetic ? <Text color={theme.dim}>{result.phonetic}</Text> : null}
          </Box>
          <Box gap={1}>
            <Text color={kindColor} bold>
              [{result.kind}]
            </Text>
            {result.register && result.register !== 'neutral' ? (
              <Text color={theme.muted}>· {result.register}</Text>
            ) : null}
          </Box>
        </Box>

        {/* Primary translation */}
        <Box marginTop={1}>
          <Text color={theme.accent} bold>
            ▎{' '}
          </Text>
          <Text color={theme.success} bold>
            {result.translation}
          </Text>
        </Box>
      </Box>

      {/* Definitions */}
      {result.meanings.length > 0 ? (
        <Box flexDirection="column" marginTop={compact ? 1 : 0}>
          {result.meanings.map((m, idx) => {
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
      {result.nuance || result.origin || result.toneWarning ? (
        <Box flexDirection="column" marginTop={compact ? 1 : 0}>
          {result.nuance ? (
            <Text color={theme.muted}>
              <Text color={theme.accentSoft} bold>
                Nuance  
              </Text>
              {result.nuance}
            </Text>
          ) : null}
          {result.origin ? (
            <Text color={theme.muted}>
              <Text color={theme.info} bold>
                Origin  
              </Text>
              {result.origin}
            </Text>
          ) : null}
          {result.toneWarning ? (
            <Text color={theme.warning}>
              ⚠ {result.toneWarning}
            </Text>
          ) : null}
        </Box>
      ) : null}

      {/* Examples */}
      {result.examples.length > 0 ? (
        <Box flexDirection="column" marginTop={compact ? 1 : 0}>
          <Text color={theme.dim} bold>
            Examples
          </Text>
          {result.examples.map((ex, idx) => (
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
      {result.synonyms.length > 0 || result.antonyms.length > 0 || result.related.length > 0 ? (
        <Box flexDirection="column" marginTop={compact ? 1 : 0}>
          {result.synonyms.length > 0 ? (
            <Text color={theme.muted}>
              <Text color={theme.success}>≈ </Text>
              {result.synonyms.join(' · ')}
            </Text>
          ) : null}
          {result.antonyms.length > 0 ? (
            <Text color={theme.muted}>
              <Text color={theme.danger}>≠ </Text>
              {result.antonyms.join(' · ')}
            </Text>
          ) : null}
          {result.related.length > 0 ? (
            <Text color={theme.muted}>
              <Text color={theme.accentSoft}>→ </Text>
              {result.related.join(' · ')}
            </Text>
          ) : null}
        </Box>
      ) : null}

      {/* Footer metadata */}
      <Box justifyContent="space-between" marginTop={compact ? 1 : 0}>
        <Text color={theme.dim}>
          {cached ? 'cached' : `${result.latencyMs ?? 0}ms`}
          {lookupCount > 1 ? ` · ×${lookupCount}` : ''}
        </Text>
        <Text color={theme.dim}>
          {result.model ?? ''}
        </Text>
      </Box>
    </Box>
  );
}
