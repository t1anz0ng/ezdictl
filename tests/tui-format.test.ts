import { describe, expect, test } from 'bun:test';
import { fitModelLabel, formatHeadword, formatPastedBadge, truncateLine } from '../src/tui/format';

describe('tui formatting helpers', () => {
  test('fitModelLabel keeps full provider/model when there is space', () => {
    expect(fitModelLabel('magpie', 'deepseek-v4', 30)).toBe('magpie/deepseek-v4');
  });

  test('fitModelLabel strips provider and path segments in narrow panes', () => {
    const model = 'openrouter/deepseek/deepseek-v4.1-flash-1234';
    expect(fitModelLabel('magpie', model, 46)).toBe(model);
    expect(fitModelLabel('magpie', model, 30)).toBe('deepseek-v4.1-flash-1234');
    expect(fitModelLabel('magpie', model, 16)).toBe('deepseek-v4.1-f…');
    expect(fitModelLabel('magpie', model, 0)).toBe('');
  });

  test('truncateLine adds ellipsis when exceeding max width', () => {
    expect(truncateLine('short', 10)).toBe('short');
    expect(truncateLine('a very long translation text', 10)).toBe('a very lo…');
    expect(truncateLine('abc', 1)).toBe('…');
    expect(truncateLine('abc', 0)).toBe('');
  });

  test('formatPastedBadge folds long and multi-line inputs with CJK display width', () => {
    expect(formatPastedBadge('hello world', 40)).toBeNull();
    expect(formatPastedBadge('line one\nline two\nline three', 50)).toBe(
      '[Pasted · 3 lines · "line one"]',
    );
    expect(formatPastedBadge('line one\nline two\nline three', 22)).toBe(
      '[Pasted · 3 lines]',
    );
    const longLine = 'a'.repeat(120);
    expect(formatPastedBadge(longLine, 26)).toBe('[Pasted · 120 chars]');
    // Headword stays clean without "[Pasted]" prefix and truncates CJK by display width
    expect(formatHeadword('line one\nline two', 40)).toBe('line one line two');
    expect(formatHeadword('流水线能省一半：同样10面墙', 16)).toBe('流水线能省一半…');
    expect(formatHeadword('serendipity', 20)).toBe('serendipity');
  });
});
