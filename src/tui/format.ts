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

/**
 * Fold long or multi-line pasted text into a compact single-line badge for display
 * while keeping the original text intact for translation.
 */
export function formatPastedBadge(text: string, maxWidth: number): string | null {
  const normalized = text.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const isMultiLine = lines.length > 1;
  const isLong = normalized.length > 80;
  if (!isMultiLine && !isLong) return null;

  const meta = isMultiLine ? `${lines.length} lines` : `${normalized.length} chars`;
  const base = `[Pasted · ${meta}]`;
  const limit = Math.max(0, Math.floor(maxWidth));
  if (limit === 0 || limit <= base.length + 6) {
    return limit > 0 ? truncateLine(base, limit) : '';
  }

  const firstLine = (lines.find((l) => l.trim().length > 0) ?? '').trim().replace(/\s+/g, ' ');
  if (!firstLine) return base;

  const prefix = `[Pasted · ${meta} · "`;
  const suffix = '"]';
  const snippetBudget = limit - prefix.length - suffix.length;
  if (snippetBudget <= 3) return base;

  return `${prefix}${truncateLine(firstLine, snippetBudget)}${suffix}`;
}

/**
 * Format a headword query safely on a single line for ResultCard headers.
 */
export function formatHeadword(query: string, maxWidth: number): string {
  const badge = formatPastedBadge(query, maxWidth);
  if (badge) return badge;
  const single = query.replace(/\s+/g, ' ').trim();
  return truncateLine(single, maxWidth);
}
