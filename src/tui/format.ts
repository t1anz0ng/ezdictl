/**
 * Shorten a provider/model string so it fits cleanly in narrow terminal panes
 * without clipping right against the border.
 */
export function fitModelLabel(provider: string | undefined, model: string | undefined, maxWidth: number): string {
  if (!model) return '';
  const limit = Math.max(0, Math.floor(maxWidth));
  if (limit === 0) return '';

  const full = provider ? `${provider}/${model}` : model;
  if (full.length <= limit) return full;

  if (model.length <= limit) return model;

  const segments = model.split('/').filter(Boolean);
  const tail = segments[segments.length - 1] ?? model;
  if (tail.length <= limit) return tail;

  if (limit <= 1) return '…';
  return `${tail.slice(0, limit - 1)}…`;
}

/**
 * Truncate a single-line string cleanly with an ellipsis when exceeding maxWidth.
 */
export function truncateLine(text: string, maxWidth: number): string {
  const limit = Math.max(0, Math.floor(maxWidth));
  if (limit === 0) return '';
  if (text.length <= limit) return text;
  if (limit <= 1) return '…';
  return `${text.slice(0, limit - 1)}…`;
}
