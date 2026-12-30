import { langShort } from '../core/lang';
import type { ThemeName, TranslationResult, VocabEntry } from '../core/types';
import { getTheme, hexToAnsiFg } from './theme';

const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
const DIM = '\x1b[2m';

function displayWidth(text: string): number {
  let width = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    const isWide =
      (code >= 0x1100 && code <= 0x115f) ||
      (code >= 0x2e80 && code <= 0xa4cf) ||
      (code >= 0xac00 && code <= 0xd7a3) ||
      (code >= 0xf900 && code <= 0xfaff) ||
      (code >= 0xfe10 && code <= 0xfe6f) ||
      (code >= 0xff00 && code <= 0xff60) ||
      (code >= 0xffe0 && code <= 0xffe6) ||
      (code >= 0x20000 && code <= 0x2fffd);
    width += isWide ? 2 : 1;
  }
  return width;
}

function padEndDisplay(text: string, targetWidth: number): string {
  const pad = Math.max(0, targetWidth - displayWidth(text));
  return text + ' '.repeat(pad);
}

function paint(text: string, hexOrName: string, enabled: boolean, extra = ''): string {
  if (!enabled) return text;
  const fg = hexOrName.startsWith('#') ? hexToAnsiFg(hexOrName) : '';
  return `${extra}${fg}${text}${RESET}`;
}

export function renderResultPlain(
  result: TranslationResult,
  opts: {
    color?: boolean;
    themeName?: ThemeName;
    saved?: boolean;
    cached?: boolean;
    lookupCount?: number;
    width?: number;
  } = {},
): string {
  const color = opts.color ?? Boolean(process.stdout.isTTY);
  const theme = getTheme(opts.themeName ?? 'catppuccin');
  const ruleWidth = Math.max(44, Math.min(68, opts.width ?? 56));
  const lines: string[] = [];

  const titleLeft = [
    paint('◆ ezdict', theme.accent, color, BOLD),
    paint(`${langShort(result.sourceLang)} → ${langShort(result.targetLang)}`, theme.accentSoft, color, BOLD),
    opts.saved ? paint('★ saved', theme.warning, color) : '',
    opts.cached ? paint('⚡ cached', theme.info, color) : '',
  ]
    .filter(Boolean)
    .join('  ');

  const metaTag = paint(
    `[${result.kind}]${result.register && result.register !== 'neutral' ? ` · ${result.register}` : ''}`,
    theme.posColors[result.kind] ?? theme.info,
    color,
    BOLD,
  );

  lines.push(`${titleLeft}  ${metaTag}`);
  lines.push(paint('─'.repeat(ruleWidth), theme.border, color));

  const headwordText = (result.normalized || result.query).trim();
  const showPhonetic =
    Boolean(result.phonetic?.trim()) &&
    result.phonetic!.trim().toLowerCase() !== headwordText.toLowerCase();
  const headword = [
    paint(headwordText, theme.text, color, BOLD),
    showPhonetic ? paint(result.phonetic!, theme.dim, color, color ? DIM : '') : '',
  ]
    .filter(Boolean)
    .join('  ');
  lines.push(headword);
  lines.push(
    `${paint('▎', theme.accent, color, BOLD)} ${paint(result.translation, theme.success, color, BOLD)}`,
  );
  if (result.definitionEn) {
    lines.push(
      `  ${paint('EN', theme.info, color, BOLD)} ${paint(result.definitionEn, theme.muted, color)}`,
    );
  }

  if (result.meanings.length > 0) {
    lines.push('');
    for (const m of result.meanings) {
      const posColor = theme.posColors[m.partOfSpeech.toLowerCase()] ?? theme.accentSoft;
      const pos = m.partOfSpeech ? paint(m.partOfSpeech.padEnd(6), posColor, color, BOLD) : '•     ';
      lines.push(`  ${pos} ${paint(m.gloss, theme.text, color)}`);
      if (m.literal) {
        lines.push(`         ${paint(`lit. ${m.literal}`, theme.dim, color, color ? DIM : '')}`);
      }
    }
  }

  if (result.nuance) {
    lines.push('');
    lines.push(
      `  ${paint('Nuance', theme.accentSoft, color, BOLD)}  ${paint(result.nuance, theme.muted, color)}`,
    );
  }
  if (result.origin) {
    lines.push(
      `  ${paint('Origin', theme.info, color, BOLD)}  ${paint(result.origin, theme.muted, color)}`,
    );
  }
  if (result.toneWarning) {
    lines.push(`  ${paint(`⚠ ${result.toneWarning}`, theme.warning, color)}`);
  }

  if (result.examples.length > 0) {
    lines.push('');
    lines.push(`  ${paint('Examples', theme.dim, color, BOLD)}`);
    result.examples.forEach((ex, i) => {
      lines.push(`  ${paint(`${i + 1}.`, theme.dim, color)} ${paint(ex.source, theme.text, color)}`);
      lines.push(`     ${paint(ex.target, theme.muted, color)}`);
      if (ex.note) {
        lines.push(`     ${paint(`↳ ${ex.note}`, theme.dim, color)}`);
      }
    });
  }

  if (result.synonyms.length > 0 || result.antonyms.length > 0 || result.related.length > 0) {
    lines.push('');
    if (result.synonyms.length > 0) {
      lines.push(`  ${paint('≈', theme.success, color)} ${paint(result.synonyms.join(' · '), theme.muted, color)}`);
    }
    if (result.antonyms.length > 0) {
      lines.push(`  ${paint('≠', theme.danger, color)} ${paint(result.antonyms.join(' · '), theme.muted, color)}`);
    }
    if (result.related.length > 0) {
      lines.push(`  ${paint('→', theme.accentSoft, color)} ${paint(result.related.join(' · '), theme.muted, color)}`);
    }
  }

  lines.push(paint('─'.repeat(ruleWidth), theme.border, color));
  const footerParts = [
    result.provider && result.model ? `${result.provider}/${result.model}` : result.model ?? '',
    opts.cached ? 'cached' : result.latencyMs ? `${result.latencyMs}ms` : '',
    opts.lookupCount && opts.lookupCount > 1 ? `×${opts.lookupCount}` : '',
  ].filter(Boolean);
  lines.push(paint(footerParts.join(' · '), theme.dim, color, color ? DIM : ''));

  return lines.join('\n');
}

export function renderVocabList(
  entries: VocabEntry[],
  opts: { color?: boolean; themeName?: ThemeName; title?: string } = {},
): string {
  const color = opts.color ?? Boolean(process.stdout.isTTY);
  const theme = getTheme(opts.themeName ?? 'catppuccin');
  const lines: string[] = [];

  if (opts.title) {
    lines.push(paint(`◆ ${opts.title}`, theme.accent, color, BOLD));
    lines.push(paint('─'.repeat(56), theme.border, color));
  }

  if (entries.length === 0) {
    lines.push(paint('  (empty)', theme.dim, color));
    return lines.join('\n');
  }

  for (const e of entries) {
    const star = e.saved ? paint('●', theme.warning, color) : paint('○', theme.dim, color);
    const id = paint(`#${String(e.id).padEnd(3)}`, theme.dim, color);
    const word = paint(padEndDisplay(e.query, 16), theme.text, color, BOLD);
    const lang = paint(`${langShort(e.sourceLang)}→${langShort(e.targetLang)}`, theme.accentSoft, color);
    const trans = paint(
      e.translation.length > 34 ? `${e.translation.slice(0, 33)}…` : e.translation,
      theme.success,
      color,
    );
    const tags = e.tags.length > 0 ? ` ${paint(e.tags.map((t) => `#${t}`).join(' '), theme.info, color)}` : '';
    lines.push(`  ${star} ${id} ${word} ${lang}  ${trans}${tags}`);
  }

  return lines.join('\n');
}
