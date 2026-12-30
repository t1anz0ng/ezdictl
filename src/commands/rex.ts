import { openRexPanel, renderRexSetupGuide } from '../core/rex';
import type { EzdictConfig, RexSplitMode } from '../core/types';

export function runRexCommand(args: string[], config: EzdictConfig): number {
  const sub = args[0] ?? 'open';
  if (sub === 'setup' || sub === 'guide' || sub === 'shortcut') {
    console.log(renderRexSetupGuide(config.rex.bin));
    return 0;
  }

  const queryArgs = sub === 'open' ? args.slice(1) : args;
  const split: RexSplitMode | undefined = queryArgs.includes('--tab')
    ? 'tab'
    : queryArgs.includes('--below')
      ? 'below'
      : queryArgs.includes('--right')
        ? 'right'
        : undefined;

  const query = queryArgs
    .filter((a) => a !== '--tab' && a !== '--below' && a !== '--right' && a !== '--clip')
    .join(' ')
    .trim();

  const res = openRexPanel({
    query: query || undefined,
    useClipboard: !query,
    split,
    rexConfig: config.rex,
  });

  if (!res.ok) {
    console.error(`✕ ${res.error}`);
    return 1;
  }
  console.log(`✓ Opened Rex panel for ${query ? `"${query}"` : 'clipboard'}`);
  return 0;
}
