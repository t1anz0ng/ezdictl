import { useEffect, useMemo, useState } from 'react';
import { Box, Text, useInput } from 'ink';
import { filterLanguages, normalizeLangCode } from '../core/lang';
import type { ThemePalette } from './theme';

const VISIBLE_ROWS = 10;

interface LangPickerProps {
  title: string;
  currentCode: string;
  theme: ThemePalette;
  onSelect: (code: string) => void;
  onCancel: () => void;
}

export function LangPicker({
  title,
  currentCode,
  theme,
  onSelect,
  onCancel,
}: LangPickerProps) {
  const [search, setSearch] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);

  const items = useMemo(() => {
    const filtered = filterLanguages(search);
    const trimmed = search.trim();
    const hasExact = filtered.some(
      (l) => l.code.toLowerCase() === trimmed.toLowerCase() || l.short.toLowerCase() === trimmed.toLowerCase(),
    );
    if (trimmed && !hasExact && filtered.length === 0) {
      return [{ kind: 'custom' as const, code: normalizeLangCode(trimmed) }];
    }
    return filtered.map((lang) => ({ kind: 'preset' as const, lang }));
  }, [search]);

  useEffect(() => {
    setSelectedIdx((prev) => Math.min(prev, Math.max(0, items.length - 1)));
  }, [items.length]);

  useInput((input, key) => {
    if (key.escape || (key.ctrl && input === 'c')) {
      onCancel();
      return;
    }
    if (key.downArrow || (key.ctrl && input === 'n')) {
      setSelectedIdx((i) => Math.min(Math.max(0, items.length - 1), i + 1));
      return;
    }
    if (key.upArrow || (key.ctrl && input === 'p')) {
      setSelectedIdx((i) => Math.max(0, i - 1));
      return;
    }
    if (key.return) {
      const picked = items[selectedIdx];
      if (!picked) return;
      onSelect(picked.kind === 'custom' ? picked.code : picked.lang.code);
      return;
    }
    if (key.backspace || key.delete) {
      setSearch((s) => s.slice(0, -1));
      setSelectedIdx(0);
      return;
    }
    if (key.ctrl && input === 'u') {
      setSearch('');
      setSelectedIdx(0);
      return;
    }
    if (!key.ctrl && !key.meta && !key.tab && !key.leftArrow && !key.rightArrow && input) {
      setSearch((s) => s + input);
      setSelectedIdx(0);
    }
  });

  const windowStart = Math.max(
    0,
    Math.min(selectedIdx - Math.floor(VISIBLE_ROWS / 2), Math.max(0, items.length - VISIBLE_ROWS)),
  );
  const windowItems = items.slice(windowStart, windowStart + VISIBLE_ROWS);

  return (
    <Box
      flexDirection="column"
      borderStyle="round"
      borderColor={theme.borderFocus}
      paddingX={2}
      paddingY={1}
    >
      <Box justifyContent="space-between" width="100%">
        <Text color={theme.accent} bold>
          ◆ {title}
        </Text>
        <Text color={theme.dim}>{items.length} matches</Text>
      </Box>

      {/* Search bar */}
      <Box
        marginTop={1}
        borderStyle="round"
        borderColor={theme.border}
        paddingX={1}
        gap={1}
      >
        <Text color={theme.accent} bold>
          /
        </Text>
        {search ? (
          <Text color={theme.text}>
            {search}
            <Text color={theme.accent}>▎</Text>
          </Text>
        ) : (
          <Text>
            <Text color={theme.accent}>▎</Text>
            <Text color={theme.dim}>Search code or name… (e.g. zh, jp, japanese, 中文, 法语)</Text>
          </Text>
        )}
      </Box>

      {/* Options */}
      <Box flexDirection="column" marginTop={1}>
        {windowItems.map((item, offset) => {
          const actualIdx = windowStart + offset;
          const selected = actualIdx === selectedIdx;

          if (item.kind === 'custom') {
            return (
              <Box key={`custom-${item.code}`} gap={1}>
                <Text color={selected ? theme.accent : theme.dim}>{selected ? '▸' : ' '}</Text>
                <Text color={selected ? theme.info : theme.muted} bold={selected}>
                  ＋ Use custom language &quot;{item.code}&quot;
                </Text>
              </Box>
            );
          }

          const { lang } = item;
          const isCurrent = lang.code === currentCode;

          return (
            <Box key={lang.code} justifyContent="space-between" width="100%">
              <Box gap={1}>
                <Text color={selected ? theme.accent : theme.dim}>{selected ? '▸' : ' '}</Text>
                <Text color={selected ? theme.accentSoft : theme.muted} bold={selected}>
                  {lang.code.padEnd(7)}
                </Text>
                <Text color={selected ? theme.text : theme.muted} bold={selected}>
                  {lang.label.padEnd(23)}
                </Text>
                <Text color={theme.dim}>{lang.nativeName}</Text>
              </Box>
              {isCurrent ? <Text color={theme.success}>● current</Text> : null}
            </Box>
          );
        })}
      </Box>

      {items.length > VISIBLE_ROWS ? (
        <Box marginTop={1}>
          <Text color={theme.dim}>
            {windowStart + 1}–{Math.min(windowStart + VISIBLE_ROWS, items.length)} of {items.length}
          </Text>
        </Box>
      ) : null}

      <Box marginTop={1}>
        <Text color={theme.dim}>
          type code/name to filter · [↑/↓] move · [Enter] select · [Esc] cancel
        </Text>
      </Box>
    </Box>
  );
}
