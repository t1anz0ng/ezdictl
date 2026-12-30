/**
 * Approximate terminal column width for a character (CJK/fullwidth = 2, others = 1).
 */
export function charDisplayWidth(ch: string): number {
  const code = ch.codePointAt(0);
  if (code === undefined) return 0;
  if (code <= 0x1f || (code >= 0x7f && code <= 0x9f)) return 0;
  if (
    (code >= 0x1100 && code <= 0x115f) ||
    (code >= 0x2e80 && code <= 0x303e) ||
    (code >= 0x3040 && code <= 0x33ff) ||
    (code >= 0x3400 && code <= 0x4dbf) ||
    (code >= 0x4e00 && code <= 0x9fff) ||
    (code >= 0xa000 && code <= 0xa4cf) ||
    (code >= 0xac00 && code <= 0xd7a3) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xfe10 && code <= 0xfe19) ||
    (code >= 0xfe30 && code <= 0xfe6f) ||
    (code >= 0xff00 && code <= 0xff60) ||
    (code >= 0xffe0 && code <= 0xffe6) ||
    (code >= 0x20000 && code <= 0x2fffd) ||
    (code >= 0x30000 && code <= 0x3fffd)
  ) {
    return 2;
  }
  return 1;
}

export function displayWidth(text: string): number {
  let width = 0;
  for (const ch of text) {
    width += charDisplayWidth(ch);
  }
  return width;
}

/**
 * Truncate a single-line string cleanly by terminal display columns (handles CJK wide chars).
 */
export function truncateLine(text: string, maxWidth: number): string {
  const limit = Math.max(0, Math.floor(maxWidth));
  if (limit === 0) return '';
  if (displayWidth(text) <= limit) return text;
  if (limit <= 1) return '…';

  let out = '';
  let used = 0;
  for (const ch of text) {
    const w = charDisplayWidth(ch);
    if (used + w > limit - 1) break;
    out += ch;
    used += w;
  }
  return `${out}…`;
}

/**
 * Shorten a provider/model string so it fits cleanly in narrow terminal panes
 * without clipping right against the border.
 */
export function fitModelLabel(provider: string | undefined, model: string | undefined, maxWidth: number): string {
  if (!model) return '';
  const limit = Math.max(0, Math.floor(maxWidth));
  if (limit === 0) return '';

  const full = provider ? `${provider}/${model}` : model;
  if (displayWidth(full) <= limit) return full;

  if (displayWidth(model) <= limit) return model;

  const segments = model.split('/').filter(Boolean);
  const tail = segments[segments.length - 1] ?? model;
  if (displayWidth(tail) <= limit) return tail;

  return truncateLine(tail, limit);
}

/**
 * Fold long or multi-line pasted text into a compact single-line badge for the input box
 * while keeping the original text intact for translation.
 */
export function formatPastedBadge(text: string, maxWidth: number): string | null {
  const normalized = text.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const isMultiLine = lines.length > 1;
  const isLong = normalized.length > 80 || displayWidth(normalized) > 96;
  if (!isMultiLine && !isLong) return null;

  const meta = isMultiLine ? `${lines.length} lines` : `${normalized.length} chars`;
  const base = `[Pasted · ${meta}]`;
  const limit = Math.max(0, Math.floor(maxWidth));
  if (limit === 0) return '';
  if (limit <= displayWidth(base) + 8) return truncateLine(base, limit);

  const firstLine = (lines.find((l) => l.trim().length > 0) ?? '').trim().replace(/\s+/g, ' ');
  if (!firstLine) return base;

  const prefix = `[Pasted · ${meta} · "`;
  const suffix = '"]';
  const snippetBudget = Math.min(28, limit - displayWidth(prefix) - displayWidth(suffix));
  if (snippetBudget <= 6) return base;

  return `${prefix}${truncateLine(firstLine, snippetBudget)}${suffix}`;
}

/**
 * Format a headword query cleanly on a single line for ResultCard headers (no noisy "[Pasted]" prefix).
 */
export function formatHeadword(query: string, maxWidth: number): string {
  const single = query.replace(/\s+/g, ' ').trim();
  return truncateLine(single, maxWidth);
}
