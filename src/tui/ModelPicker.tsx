import { useEffect, useMemo, useState } from 'react';
import { Box, Text, useInput } from 'ink';
import { fetchAvailableModels, filterModels, type ModelMetadata } from '../core/models';
import type { EzdictConfig } from '../core/types';
import { Spinner } from './Spinner';
import { getTheme } from './theme';
import { useTerminalSize } from './useTerminalSize';

const MAX_VISIBLE_ROWS = 10;

interface ModelPickerProps {
  config: EzdictConfig;
  title?: string;
  currentModel?: string;
  initialSearch?: string;
  modelKind?: 'speech';
  onSelect: (model: string) => void;
  onCancel: () => void;
}

export function ModelPicker({
  config,
  title = '◆ Switch model',
  currentModel,
  initialSearch = '',
  modelKind,
  onSelect,
  onCancel,
}: ModelPickerProps) {
  const activeModel = currentModel ?? config.model;
  const theme = getTheme(config.theme);
  const { columns, rows } = useTerminalSize();
  const isCompact = columns < 72 || rows < 28;
  const isNarrow = columns < 62;
  const visibleRows = Math.max(3, Math.min(MAX_VISIBLE_ROWS, rows - (isCompact ? 11 : 14)));
  const [models, setModels] = useState<string[]>([activeModel]);
  const [meta, setMeta] = useState<Record<string, ModelMetadata>>({});
  const [source, setSource] = useState<'loading' | 'live' | 'preset'>('loading');
  const [note, setNote] = useState('');
  const [search, setSearch] = useState(initialSearch);
  const [selectedIdx, setSelectedIdx] = useState(0);

  useEffect(() => {
    let active = true;
    void fetchAvailableModels(config, 3000, modelKind).then((res) => {
      if (!active) return;
      setModels(res.models);
      setMeta(res.meta ?? {});
      setSource(res.source);
      setNote(res.error ?? '');
    });
    return () => {
      active = false;
    };
  }, [config, modelKind]);

  const items = useMemo(() => {
    const filtered = filterModels(models, search);
    const trimmed = search.trim();
    if (trimmed && !filtered.some((m) => m.toLowerCase() === trimmed.toLowerCase())) {
      return [...filtered, `__custom__:${trimmed}`];
    }
    return filtered;
  }, [models, search]);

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
      const modelName = picked.startsWith('__custom__:') ? picked.slice('__custom__:'.length) : picked;
      if (modelName.trim()) onSelect(modelName.trim());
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
        <Box gap={1} flexShrink={1}>
          <Text color={theme.accent} bold wrap="truncate-end">
            {title}
          </Text>
          {!isNarrow ? (
            <Text color={theme.dim} wrap="truncate-end">
              ({config.provider})
            </Text>
          ) : null}
        </Box>
        {source === 'loading' ? (
          <Spinner color={theme.accent} label="Loading…" />
        ) : (
          <Box flexShrink={0}>
            <Text color={source === 'live' ? theme.success : theme.warning} wrap="truncate-end">
              {source === 'live' ? `live · ${models.length}` : `preset · ${models.length}`}
            </Text>
          </Box>
        )}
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
              {isNarrow ? 'Search models…' : 'Search models… (e.g. flash, sonnet, 4o, qwen)'}
            </Text>
          </Text>
        )}
      </Box>

      {/* List */}
      <Box flexDirection="column" marginTop={isCompact ? 0 : 1}>
        {windowItems.length === 0 ? (
          <Text color={theme.dim}>No models matched.</Text>
        ) : (
          windowItems.map((item, offset) => {
            const actualIdx = windowStart + offset;
            const selected = actualIdx === selectedIdx;
            const isCustom = item.startsWith('__custom__:');
            const label = isCustom ? item.slice('__custom__:'.length) : item;
            const isCurrent = !isCustom && label === activeModel;

            const mInfo = !isCustom ? meta[label] : undefined;
            const detailParts: string[] = [];
            if (!isNarrow) {
              if (mInfo?.ownedBy) detailParts.push(mInfo.ownedBy);
              if (mInfo?.isRoutingGroup) detailParts.push('routing');
              if (mInfo?.promptPerM !== undefined && mInfo?.completionPerM !== undefined) {
                detailParts.push(`$${mInfo.promptPerM}/$${mInfo.completionPerM}`);
              }
            }
            const detail = detailParts.join(' · ');

            return (
              <Box key={item} justifyContent="space-between" width="100%" gap={1}>
                <Box gap={1} flexShrink={1}>
                  <Text color={selected ? theme.accent : theme.dim}>
                    {selected ? '▸' : ' '}
                  </Text>
                  {isCustom ? (
                    <Text color={selected ? theme.info : theme.muted} bold={selected} wrap="truncate-end">
                      ＋ Use custom model &quot;{label}&quot;
                    </Text>
                  ) : (
                    <Text color={selected ? theme.text : theme.muted} bold={selected} wrap="truncate-end">
                      {label}
                    </Text>
                  )}
                </Box>
                <Box gap={1} flexShrink={0}>
                  {detail ? (
                    <Text color={theme.dim} wrap="truncate-end">
                      {detail}
                    </Text>
                  ) : null}
                  {isCurrent ? <Text color={theme.success}>{isNarrow ? '●' : '● current'}</Text> : null}
                </Box>
              </Box>
            );
          })
        )}
      </Box>

      {items.length > visibleRows ? (
        <Box marginTop={isCompact ? 0 : 1}>
          <Text color={theme.dim}>
            {windowStart + 1}–{Math.min(windowStart + visibleRows, items.length)} of {items.length}
          </Text>
        </Box>
      ) : null}

      {note ? (
        <Box marginTop={isCompact ? 0 : 1}>
          <Text color={theme.dim} wrap="truncate-end">{note}</Text>
        </Box>
      ) : null}

      <Box marginTop={isCompact ? 0 : 1}>
        <Text color={theme.dim} wrap="truncate-end">
          {isNarrow
            ? 'type · [↑/↓] · [Enter] · [Esc]'
            : 'type to filter · [↑/↓] move · [Enter] select · [Esc] cancel'}
        </Text>
      </Box>
    </Box>
  );
}
