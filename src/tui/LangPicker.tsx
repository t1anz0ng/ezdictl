import { useEffect, useMemo, useState } from 'react';
import { Box, Text, useInput } from 'ink';
import { filterLanguages, normalizeLangCode } from '../core/lang';
import type { ThemePalette } from './theme';
import { useTerminalSize } from './useTerminalSize';

const MAX_VISIBLE_ROWS = 10;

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
  const { columns, rows } = useTerminalSize();
  const isCompact = columns < 72 || rows < 28;
  const isNarrow = columns < 62;
  const visibleRows = Math.max(3, Math.min(MAX_VISIBLE_ROWS, rows - (isCompact ? 11 : 14)));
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
    Math.min(selectedIdx - Math.floor(visibleRows / 2), Math.max(0, items.length - visibleRows)),
  );
  const windowItems = items.slice(windowStart, windowStart + visibleRows);

  return (
    <Box
      flexDirection="column"
      borderStyle="round"
      borderColor={theme.borderFocus}
      paddingX={isCompact ? 1 : 2}
      paddingY={isCompact ? 0 : 1}
    >
      <Box justifyContent="space-between" width="100%" gap={1}>
        <Text color={theme.accent} bold wrap="truncate-end">
          ◆ {title}
        </Text>
        <Box flexShrink={0}>
          <Text color={theme.dim}>{items.length} matches</Text>
        </Box>
      </Box>

      {/* Search bar */}
      <Box
        marginTop={isCompact ? 0 : 1}
        borderStyle="round"
        borderColor={theme.border}
        paddingX={1}
        gap={1}
      >
        <Text color={theme.accent} bold>
          /
        </Text>
        {search ? (
          <Text color={theme.text} wrap="truncate-end">
            {search}
            <Text color={theme.accent}>▎</Text>
          </Text>
        ) : (
          <Text wrap="truncate-end">
            <Text color={theme.accent}>▎</Text>
            <Text color={theme.dim}>
              {isNarrow ? 'Search code or name…' : 'Search code or name… (e.g. zh, jp, japanese, 中文, 法语)'}
            </Text>
          </Text>
        )}
      </Box>

      {/* Options */}
      <Box flexDirection="column" marginTop={isCompact ? 0 : 1}>
        {windowItems.map((item, offset) => {
          const actualIdx = windowStart + offset;
          const selected = actualIdx === selectedIdx;

          if (item.kind === 'custom') {
            return (
              <Box key={`custom-${item.code}`} gap={1}>
                <Text color={selected ? theme.accent : theme.dim}>{selected ? '▸' : ' '}</Text>
                <Text color={selected ? theme.info : theme.muted} bold={selected} wrap="truncate-end">
                  ＋ Use custom language &quot;{item.code}&quot;
                </Text>
              </Box>
            );
          }

          const { lang } = item;
          const isCurrent = lang.code === currentCode;

          return (
            <Box key={lang.code} justifyContent="space-between" width="100%" gap={1}>
              <Box gap={1} flexShrink={1}>
                <Text color={selected ? theme.accent : theme.dim}>{selected ? '▸' : ' '}</Text>
                <Text color={selected ? theme.accentSoft : theme.muted} bold={selected}>
                  {lang.code.padEnd(7)}
                </Text>
                <Text color={selected ? theme.text : theme.muted} bold={selected} wrap="truncate-end">
                  {isNarrow ? lang.label : lang.label.padEnd(23)}
                </Text>
                {!isNarrow ? (
                  <Text color={theme.dim} wrap="truncate-end">
                    {lang.nativeName}
                  </Text>
                ) : null}
              </Box>
              {isCurrent ? (
                <Box flexShrink={0}>
                  <Text color={theme.success}>{isNarrow ? '●' : '● current'}</Text>
                </Box>
              ) : null}
            </Box>
          );
        })}
      </Box>

      {items.length > visibleRows ? (
        <Box marginTop={isCompact ? 0 : 1}>
          <Text color={theme.dim}>
            {windowStart + 1}–{Math.min(windowStart + visibleRows, items.length)} of {items.length}
          </Text>
        </Box>
      ) : null}

      <Box marginTop={isCompact ? 0 : 1}>
        <Text color={theme.dim} wrap="truncate-end">
          {isNarrow
            ? 'type · [↑/↓] · [Enter] · [Esc]'
            : 'type code/name to filter · [↑/↓] move · [Enter] select · [Esc] cancel'}
        </Text>
      </Box>
    </Box>
  );
}
