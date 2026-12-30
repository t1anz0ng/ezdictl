import { useEffect, useMemo, useState } from 'react';
import { Box, Text, useInput } from 'ink';
import { fetchAvailableModels, filterModels, type ModelMetadata } from '../core/models';
import type { EzdictConfig } from '../core/types';
import { Spinner } from './Spinner';
import { getTheme } from './theme';

const VISIBLE_ROWS = 10;

interface ModelPickerProps {
  config: EzdictConfig;
  onSelect: (model: string) => void;
  onCancel: () => void;
}

export function ModelPicker({ config, onSelect, onCancel }: ModelPickerProps) {
  const theme = getTheme(config.theme);
  const [models, setModels] = useState<string[]>([config.model]);
  const [meta, setMeta] = useState<Record<string, ModelMetadata>>({});
  const [source, setSource] = useState<'loading' | 'live' | 'preset'>('loading');
  const [note, setNote] = useState('');
  const [search, setSearch] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);

  useEffect(() => {
    let active = true;
    void fetchAvailableModels(config).then((res) => {
      if (!active) return;
      setModels(res.models);
      setMeta(res.meta ?? {});
      setSource(res.source);
      setNote(res.error ?? '');
    });
    return () => {
      active = false;
    };
  }, [config]);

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
        <Box gap={1}>
          <Text color={theme.accent} bold>
            ◆ Switch model
          </Text>
          <Text color={theme.dim}>
            ({config.provider})
          </Text>
        </Box>
        {source === 'loading' ? (
          <Spinner color={theme.accent} label="Loading…" />
        ) : (
          <Text color={source === 'live' ? theme.success : theme.warning}>
            {source === 'live' ? `live · ${models.length} models` : `preset · ${models.length} models`}
          </Text>
        )}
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
            <Text color={theme.dim}>Search models… (e.g. flash, sonnet, 4o, qwen)</Text>
          </Text>
        )}
      </Box>

      {/* List */}
      <Box flexDirection="column" marginTop={1}>
        {windowItems.length === 0 ? (
          <Text color={theme.dim}>No models matched.</Text>
        ) : (
          windowItems.map((item, offset) => {
            const actualIdx = windowStart + offset;
            const selected = actualIdx === selectedIdx;
            const isCustom = item.startsWith('__custom__:');
            const label = isCustom ? item.slice('__custom__:'.length) : item;
            const isCurrent = !isCustom && label === config.model;

            const mInfo = !isCustom ? meta[label] : undefined;
            const detailParts: string[] = [];
            if (mInfo?.ownedBy) detailParts.push(mInfo.ownedBy);
            if (mInfo?.isRoutingGroup) detailParts.push('routing');
            if (mInfo?.promptPerM !== undefined && mInfo?.completionPerM !== undefined) {
              detailParts.push(`$${mInfo.promptPerM}/$${mInfo.completionPerM}`);
            }
            const detail = detailParts.join(' · ');

            return (
              <Box key={item} justifyContent="space-between" width="100%" gap={2}>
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
                  {isCurrent ? <Text color={theme.success}>● current</Text> : null}
                </Box>
              </Box>
            );
          })
        )}
      </Box>

      {items.length > VISIBLE_ROWS ? (
        <Box marginTop={1}>
          <Text color={theme.dim}>
            {windowStart + 1}–{Math.min(windowStart + VISIBLE_ROWS, items.length)} of {items.length}
          </Text>
        </Box>
      ) : null}

      {note ? (
        <Box marginTop={1}>
          <Text color={theme.dim}>{note}</Text>
        </Box>
      ) : null}

      <Box marginTop={1}>
        <Text color={theme.dim}>
          type to filter · [↑/↓] move · [Enter] select · [Esc] cancel
        </Text>
      </Box>
    </Box>
  );
}
