import { describe, expect, test } from 'bun:test';
import { fitModelLabel, truncateLine } from '../src/tui/format';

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
});
