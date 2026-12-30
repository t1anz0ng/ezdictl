import { Box, Text } from 'ink';
import { langShort } from '../core/lang';
import type { ThemePalette } from './theme';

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
  return (
    <Box justifyContent="space-between" width="100%" gap={2}>
      <Box gap={1} flexShrink={0}>
        <Text color={theme.accent} bold wrap="truncate-end">
          ◆ ezdict
        </Text>
        {sourceLang && targetLang ? (
          <Text color={theme.accentSoft} bold wrap="truncate-end">
            {langShort(sourceLang)} → {langShort(targetLang)}
          </Text>
        ) : null}
        {saved ? (
          <Text color={theme.warning} wrap="truncate-end">
            ★ saved
          </Text>
        ) : null}
        {cached ? (
          <Text color={theme.info} wrap="truncate-end">
            ⚡ cached
          </Text>
        ) : null}
      </Box>
      <Box gap={1} flexShrink={1}>
        {rightSlot ? (
          <Text color={theme.warning} wrap="truncate-end">
            {rightSlot}
          </Text>
        ) : null}
        {model ? (
          <Text color={theme.dim} wrap="truncate-start">
            {provider ? `${provider}/` : ''}
            {model}
          </Text>
        ) : null}
      </Box>
    </Box>
  );
}
