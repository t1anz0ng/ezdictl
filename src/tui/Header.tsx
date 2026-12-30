import { Box, Text } from 'ink';
import { langShort } from '../core/lang';
import { fitModelLabel } from './format';
import type { ThemePalette } from './theme';
import { useTerminalSize } from './useTerminalSize';

interface HeaderProps {
  theme: ThemePalette;
  sourceLang?: string;
  targetLang?: string;
  model?: string;
  provider?: string;
  cached?: boolean;
  saved?: boolean;
  rightSlot?: string;
}

export function Header({
  theme,
  sourceLang,
  targetLang,
  model,
  provider,
  cached,
  saved,
  rightSlot,
}: HeaderProps) {
  const { columns } = useTerminalSize();
  const compact = columns < 72;

  const langText = sourceLang && targetLang ? `${langShort(sourceLang)} → ${langShort(targetLang)}` : '';
  const leftWidth =
    8 + // "◆ ezdict"
    (langText ? 1 + langText.length : 0) +
    (saved ? (compact ? 2 : 8) : 0) +
    (cached ? (compact ? 2 : 9) : 0);
  const rightSlotWidth = rightSlot ? rightSlot.length + 1 : 0;
  const availableModelWidth = Math.max(0, columns - leftWidth - rightSlotWidth - 2);
  const modelLabel = fitModelLabel(provider, model, availableModelWidth);

  return (
    <Box justifyContent="space-between" width="100%" gap={1}>
      <Box gap={1} flexShrink={0}>
        <Text color={theme.accent} bold wrap="truncate-end">
          ◆ ezdict
        </Text>
        {langText ? (
          <Text color={theme.accentSoft} bold wrap="truncate-end">
            {langText}
          </Text>
        ) : null}
        {saved ? (
          <Text color={theme.warning} wrap="truncate-end">
            {compact ? '★' : '★ saved'}
          </Text>
        ) : null}
        {cached ? (
          <Text color={theme.info} wrap="truncate-end">
            {compact ? '⚡' : '⚡ cached'}
          </Text>
        ) : null}
      </Box>
      <Box gap={1} flexShrink={1}>
        {rightSlot ? (
          <Text color={theme.warning} wrap="truncate-end">
            {rightSlot}
          </Text>
        ) : null}
        {modelLabel ? (
          <Text color={theme.dim} wrap="truncate-end">
            {modelLabel}
          </Text>
        ) : null}
      </Box>
    </Box>
  );
}
