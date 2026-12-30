import { describe, expect, test } from 'bun:test';
import { buildRexArgs } from '../src/core/rex';
import { compareSemver, parseChecksumForAsset } from '../src/core/updater';

describe('rex args & updater helpers', () => {
  test('builds rex split args when REX_BLOCK is present and window args otherwise', () => {
    const splitArgs = buildRexArgs(
      {
        query: 'no cap',
        rexConfig: { split: 'right', ratio: 38, focus: true, bin: '' },
      },
      'block-123',
    );
    expect(splitArgs[0]).toBe('split');
    expect(splitArgs).toContain('block-123');
    expect(splitArgs).toContain('--split=right');
    expect(splitArgs).toContain('--panel');
    expect(splitArgs).toContain('no cap');

    const tabArgs = buildRexArgs(
      {
        useClipboard: true,
        rexConfig: { split: 'right', ratio: 38, focus: true, bin: '' },
      },
      '',
    );
    expect(tabArgs.slice(0, 3)).toEqual(['window', 'new', 'ezdict']);
    expect(tabArgs).toContain('--clip');
  });

  test('compares semver and parses SHA256SUMS', () => {
    expect(compareSemver('0.2.0', '0.1.9')).toBe(1);
    expect(compareSemver('v1.0.0', '1.0.0')).toBe(0);
    expect(compareSemver('0.1.0', '0.2.0')).toBe(-1);

    const hash = 'a'.repeat(64);
    const parsed = parseChecksumForAsset(`${hash}  ezdict-darwin-arm64\n`, 'ezdict-darwin-arm64');
    expect(parsed).toBe(hash);
  });
});
