import { useEffect, useState } from 'react';
import { Text, useInput } from 'ink';
import type { ThemePalette } from './theme';

interface TextInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (value: string) => void;
  placeholder?: string;
  displayOverride?: string | null;
  focus?: boolean;
  mask?: boolean;
  theme: ThemePalette;
  onEmptyBackspace?: () => void;
  onClearAttachments?: () => void;
}

export function TextInput({
  value,
  onChange,
  onSubmit,
  placeholder = '',
  displayOverride = null,
  focus = true,
  mask = false,
  theme,
  onEmptyBackspace,
  onClearAttachments,
}: TextInputProps) {
  const [cursor, setCursor] = useState(value.length);

  useEffect(() => {
    if (cursor > value.length) setCursor(value.length);
  }, [value, cursor]);

  useInput(
    (input, key) => {
      if (key.return) {
        onSubmit(value);
        return;
      }
      if (key.leftArrow) {
        setCursor((c) => Math.max(0, c - 1));
        return;
      }
      if (key.rightArrow) {
        setCursor((c) => Math.min(value.length, c + 1));
        return;
      }
      if (key.ctrl && input === 'a') {
        setCursor(0);
        return;
      }
      if (key.ctrl && input === 'e') {
        setCursor(value.length);
        return;
      }
      if (key.ctrl && input === 'u') {
        if (displayOverride) {
          onChange('');
          setCursor(0);
          return;
        }
        onChange(value.slice(cursor));
        setCursor(0);
        if (!value) onClearAttachments?.();
        return;
      }
      if (key.ctrl && input === 'w') {
        if (displayOverride) {
          onChange('');
          setCursor(0);
          return;
        }
        const before = value.slice(0, cursor).replace(/\s+$/, '');
        const cut = before.lastIndexOf(' ') + 1;
        onChange(value.slice(0, cut) + value.slice(cursor));
        setCursor(cut);
        return;
      }
      if (key.backspace || key.delete) {
        if (displayOverride) {
          onChange('');
          setCursor(0);
          return;
        }
        if (cursor > 0) {
          const next = value.slice(0, cursor - 1) + value.slice(cursor);
          onChange(next);
          setCursor(cursor - 1);
        } else if (!value) {
          onEmptyBackspace?.();
        }
        return;
      }
      if (key.ctrl || key.meta || key.escape || key.tab || key.upArrow || key.downArrow) {
        return;
      }
      if (input) {
        const next = value.slice(0, cursor) + input + value.slice(cursor);
        onChange(next);
        setCursor(cursor + input.length);
      }
    },
    { isActive: focus },
  );

  if (!value) {
    return (
      <Text wrap="truncate-end">
        {focus ? <Text color={theme.accent}>▎</Text> : null}
        <Text color={theme.dim}>{placeholder}</Text>
      </Text>
    );
  }

  if (displayOverride) {
    return (
      <Text wrap="truncate-end">
        <Text color={theme.info} bold>
          {displayOverride}
        </Text>
        {focus ? <Text color={theme.accent}>▎</Text> : null}
      </Text>
    );
  }

  const displayValue = mask ? '•'.repeat(value.length) : value;
  const before = displayValue.slice(0, cursor);
  const current = displayValue[cursor] ?? '';
  const after = displayValue.slice(cursor + (current ? 1 : 0));

  return (
    <Text color={theme.text}>
      {before}
      {focus ? (
        <Text inverse={Boolean(current)} color={current ? theme.text : theme.accent}>
          {current || '▎'}
        </Text>
      ) : (
        current
      )}
      {after}
    </Text>
  );
}
