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
    <Box justifyContent="space-between" width="100%">
      <Box gap={1}>
        <Text color={theme.accent} bold>
          ◆ ezdict
        </Text>
        {sourceLang && targetLang ? (
          <Text color={theme.accentSoft} bold>
            {langShort(sourceLang)} → {langShort(targetLang)}
          </Text>
        ) : null}
        {saved ? <Text color={theme.warning}>★ saved</Text> : null}
        {cached ? <Text color={theme.info}>⚡ cached</Text> : null}
      </Box>
      <Box gap={1}>
        {rightSlot ? <Text color={theme.warning}>{rightSlot}</Text> : null}
        {model ? (
          <Text color={theme.dim}>
            {provider ? `${provider}/` : ''}
            {model}
          </Text>
        ) : null}
      </Box>
    </Box>
  );
}
