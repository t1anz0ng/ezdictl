import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT_DIR = '/tmp/ezdict-v2-frames';
const OUT_WEBP = 'assets/demo-ezdict-v2.webp';
const W = 1200;
const H = 690;

const C = {
  outerBg: '#11111B',
  winBg: '#1E1E2E',
  chromeBg: '#181825',
  paneBg: '#1E1E2E',
  border: '#313244',
  borderFocus: '#B4BEFE',
  text: '#CDD6F4',
  muted: '#A6ADC8',
  dim: '#6C7086',
  accent: '#CBA6F7',
  blue: '#89B4FA',
  green: '#A6E3A1',
  yellow: '#F9E2AF',
  red: '#F38BA8',
  teal: '#94E2D5',
  pink: '#F5C2E7',
};

const FONT = "'Menlo', 'SF Mono', 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', monospace";
const SPINNER = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧'];

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

interface CardSpec {
  id: 'ja' | 'de' | 'en';
  prompt: string;
  cmd: string;
  langBadge: string;
  detectBadge: string;
  headword: string;
  phonetic: string;
  phoneticX: number;
  kindBadge: string;
  kindColor: string;
  translation: string;
  enDef: [string, string];
  meanings: Array<{ pos: string; color: string; gloss: string; lit?: string }>;
  nuance: [string, string];
  warning?: string;
  examples: Array<{ src: string; tgt: string }>;
  syns: string;
  rel: string;
  latency: string;
  savedOnEnd?: boolean;
}

const CARDS: Record<'ja' | 'de' | 'en', CardSpec> = {
  ja: {
    id: 'ja',
    prompt: 'やばい what does this mean?',
    cmd: 'ezdict --rex --right "やばい"',
    langBadge: 'JA → EN',
    detectBadge: 'auto: ja',
    headword: 'やばい',
    phonetic: 'yabai',
    phoneticX: 80,
    kindBadge: '[slang] · casual',
    kindColor: C.pink,
    translation: 'insane; crazy good; oh no / YIKES',
    enDef: [
      'Slang for extreme intensity — amazingly good',
      'or alarmingly bad depending on context.',
    ],
    meanings: [
      { pos: 'slang', color: C.pink, gloss: 'amazing, wild, ridiculously good (positive)' },
      { pos: 'adj.', color: C.yellow, gloss: 'sketchy, terrible, or "I\'m screwed" (negative)', lit: 'lit. risky / shady (Edo-period slang)' },
    ],
    nuance: [
      'Tone does all the work — praise great ramen',
      'or panic about missing the last train.',
    ],
    warning: '⚠ Very casual — use すごい or 大変だ in polite Japanese.',
    examples: [
      { src: 'このラーメン、まじでやばい！', tgt: 'This ramen is seriously insane!' },
      { src: 'やばい、終電逃した。', tgt: 'Crap, I missed the last train.' },
    ],
    syns: 'insane · wild · crazy · no way',
    rel: 'まじやばい · ヤバみ · やばすぎる',
    latency: '264ms',
  },
  de: {
    id: 'de',
    prompt: 'fremdschämen?',
    cmd: 'ezdict --rex --right "fremdschämen"',
    langBadge: 'DE → EN',
    detectBadge: 'auto: de',
    headword: 'fremdschämen',
    phonetic: '/ˈfʁɛmtˌʃɛːmən/',
    phoneticX: 162,
    kindBadge: '[word] · casual',
    kindColor: C.teal,
    translation: 'secondhand embarrassment; cringe',
    enDef: [
      'To feel embarrassed on someone else\'s behalf',
      'when they do something awkward or clueless.',
    ],
    meanings: [
      { pos: 'v.', color: C.green, gloss: 'vicarious shame watching an awkward moment', lit: 'lit. foreign-shame (fremd + schämen)' },
    ],
    nuance: [
      'Classic German meme word for the visceral',
      'cringe you get from awkward TV or speeches.',
    ],
    examples: [
      { src: 'Ich muss mich dabei echt fremdschämen.', tgt: 'I\'m getting major secondhand embarrassment.' },
      { src: 'Das Interview war Fremdscham pur.', tgt: 'That interview was pure, uncut cringe.' },
    ],
    syns: 'cringe · vicarious shame · secondhand shame',
    rel: 'Fremdscham · peinlich · Cringe-Moment',
    latency: '248ms',
  },
  en: {
    id: 'en',
    prompt: 'no cap',
    cmd: 'ezdict --rex --right "no cap"',
    langBadge: 'EN → JA',
    detectBadge: 'auto: en → flip',
    headword: 'no cap',
    phonetic: '/noʊ kæp/',
    phoneticX: 88,
    kindBadge: '[slang] · internet',
    kindColor: C.pink,
    translation: 'マジで、ガチ、盛ってない',
    enDef: [
      'For real; not lying or exaggerating — used to',
      'emphasize that what you say is genuinely true.',
    ],
    meanings: [
      { pos: 'slang', color: C.pink, gloss: '本当、嘘じゃない、ガチで（強調表現）', lit: 'lit. 帽子なし（cap = 嘘・ホラ）' },
    ],
    nuance: [
      '"for real" より若者言葉・SNS寄りで、',
      '文頭や文末に置いて本気度を強める。',
    ],
    examples: [
      { src: 'That ramen spot is the best, no cap.', tgt: 'あのラーメン屋、ガチで一番うまい。' },
      { src: 'No cap, this CLI feels super fast.', tgt: 'マジで、この CLI 爆速すぎる。' },
    ],
    syns: 'マジで · ガチ · 本気で · 嘘じゃなく',
    rel: 'that\'s cap · all cap · frfr',
    latency: '231ms',
    savedOnEnd: true,
  },
};

interface FrameState {
  scene: 'ja' | 'de' | 'en';
  promptChars: number;
  cursor: boolean;
  showSkill: boolean;
  showCmd: boolean;
  openingSpinner: number;
  splitRatio: number;
  showDone: boolean;
  transChars: number;
  revealStage: number;
  streamCursor: boolean;
  spinIdx: number;
  saved: boolean;
  history: Array<{ prompt: string; doneLabel: string }>;
}

interface Frame {
  state: FrameState;
  durationMs: number;
}

function renderSvg(state: FrameState): string {
  const card = CARDS[state.scene];
  const pad = 20;
  const winX = pad;
  const winY = pad;
  const winW = W - pad * 2;
  const winH = H - pad * 2;
  const titleH = 44;
  const bodyY = winY + titleH;
  const bodyH = winH - titleH;

  const rightRatio = state.splitRatio;
  const gap = rightRatio > 0.005 ? 2 : 0;
  const rightW = Math.round(winW * rightRatio);
  const leftW = winW - rightW - gap;
  const rightX = winX + leftW + gap;

  const promptShown = Array.from(card.prompt).slice(0, state.promptChars).join('');
  const parts: string[] = [];

  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`);
  parts.push(`<defs>
    <clipPath id="winClip"><rect x="${winX}" y="${winY}" width="${winW}" height="${winH}" rx="14"/></clipPath>
    <clipPath id="leftClip"><rect x="${winX}" y="${bodyY}" width="${leftW}" height="${bodyH}"/></clipPath>
    <clipPath id="rightClip"><rect x="${rightX}" y="${bodyY}" width="${Math.max(0, rightW)}" height="${bodyH}"/></clipPath>
    <filter id="shadow" x="-5%" y="-5%" width="110%" height="115%">
      <feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#000000" flood-opacity="0.5"/>
    </filter>
  </defs>`);

  parts.push(`<rect width="${W}" height="${H}" fill="${C.outerBg}"/>`);
  parts.push(`<rect x="${winX}" y="${winY}" width="${winW}" height="${winH}" rx="14" fill="${C.winBg}" filter="url(#shadow)"/>`);

  parts.push(`<g clip-path="url(#winClip)">`);
  parts.push(`<rect x="${winX}" y="${winY}" width="${winW}" height="${titleH}" fill="${C.chromeBg}"/>`);
  parts.push(`<line x1="${winX}" y1="${bodyY}" x2="${winX + winW}" y2="${bodyY}" stroke="${C.border}" stroke-width="1"/>`);
  parts.push(`<circle cx="${winX + 24}" cy="${winY + 22}" r="6.5" fill="#F38BA8"/>`);
  parts.push(`<circle cx="${winX + 46}" cy="${winY + 22}" r="6.5" fill="#F9E2AF"/>`);
  parts.push(`<circle cx="${winX + 68}" cy="${winY + 22}" r="6.5" fill="#A6E3A1"/>`);
  parts.push(`<text x="${winX + winW / 2}" y="${winY + 27}" text-anchor="middle" font-family="${FONT}" font-size="13.5" fill="${C.muted}">Rex  ·  workspace  ·  ${rightRatio > 0.05 ? 'agent  |  ezdict' : 'agent'}</text>`);

  // LEFT PANE
  parts.push(`<g clip-path="url(#leftClip)">`);
  parts.push(`<rect x="${winX}" y="${bodyY}" width="${leftW}" height="${bodyH}" fill="${C.paneBg}"/>`);
  const lpX = winX + 28;
  let y = bodyY + 34;
  parts.push(`<text x="${lpX}" y="${y}" font-family="${FONT}" font-size="12" font-weight="bold" fill="${C.dim}">AGENT SESSION</text>`);
  parts.push(`<line x1="${lpX}" y1="${y + 10}" x2="${winX + leftW - 28}" y2="${y + 10}" stroke="${C.border}" stroke-width="1"/>`);

  y += 38;
  parts.push(`<text x="${lpX}" y="${y}" font-family="${FONT}" font-size="12.5" fill="${C.dim}">skill:</text>`);
  parts.push(`<text x="${lpX + 54}" y="${y}" font-family="${FONT}" font-size="12.5" fill="${C.accent}">ezdict</text>`);
  parts.push(`<text x="${lpX + 112}" y="${y}" font-family="${FONT}" font-size="12" fill="${C.dim}">(auto-opens Rex panel)</text>`);

  // Previous completed turns (compact!)
  for (const h of state.history) {
    y += 38;
    parts.push(`<text x="${lpX}" y="${y}" font-family="${FONT}" font-size="13" fill="${C.dim}">❯ ${esc(h.prompt)}</text>`);
    y += 22;
    parts.push(`<text x="${lpX + 14}" y="${y}" font-family="${FONT}" font-size="12.5" fill="${C.green}">✓</text>`);
    parts.push(`<text x="${lpX + 30}" y="${y}" font-family="${FONT}" font-size="12.5" fill="${C.dim}">${esc(h.doneLabel)}</text>`);
  }

  // Active user prompt
  y += 46;
  parts.push(`<rect x="${lpX - 10}" y="${y - 24}" width="${Math.max(120, leftW - 36)}" height="40" rx="8" fill="#252538" stroke="${C.border}" stroke-width="1"/>`);
  parts.push(`<text x="${lpX + 4}" y="${y + 2}" font-family="${FONT}" font-size="15.5" font-weight="bold" fill="${C.blue}">❯</text>`);
  const cursorStr = state.cursor && !state.showSkill ? '▎' : '';
  parts.push(`<text x="${lpX + 26}" y="${y + 2}" font-family="${FONT}" font-size="15" fill="${C.text}">${esc(promptShown)}<tspan fill="${C.accent}">${cursorStr}</tspan></text>`);

  if (state.showSkill) {
    y += 54;
    parts.push(`<text x="${lpX}" y="${y}" font-family="${FONT}" font-size="14" font-weight="bold" fill="${C.accent}">◆</text>`);
    parts.push(`<text x="${lpX + 20}" y="${y}" font-family="${FONT}" font-size="14" font-weight="bold" fill="${C.text}">Using skill</text>`);
    parts.push(`<text x="${lpX + 122}" y="${y}" font-family="${FONT}" font-size="14" font-weight="bold" fill="${C.accent}">ezdict</text>`);
  }

  if (state.showCmd) {
    y += 34;
    parts.push(`<rect x="${lpX + 4}" y="${y - 20}" width="${Math.max(120, leftW - 60)}" height="34" rx="6" fill="#181825" stroke="${C.border}" stroke-width="1"/>`);
    parts.push(`<text x="${lpX + 16}" y="${y + 2}" font-family="${FONT}" font-size="13" fill="${C.dim}">$</text>`);
    parts.push(`<text x="${lpX + 32}" y="${y + 2}" font-family="${FONT}" font-size="12.5" fill="${C.teal}">${esc(card.cmd)}</text>`);
  }

  if (state.openingSpinner >= 0 && !state.showDone) {
    y += 40;
    const sp = SPINNER[state.openingSpinner % SPINNER.length];
    parts.push(`<text x="${lpX}" y="${y}" font-family="${FONT}" font-size="13.5" fill="${C.accent}">${sp} Opening Rex split panel…</text>`);
  }

  if (state.showDone) {
    y += 44;
    parts.push(`<text x="${lpX}" y="${y}" font-family="${FONT}" font-size="14" font-weight="bold" fill="${C.green}">✓</text>`);
    parts.push(`<text x="${lpX + 20}" y="${y}" font-family="${FONT}" font-size="14" fill="${C.text}">Opened "${esc(card.headword)}" (${esc(card.langBadge)}) →</text>`);
  }

  parts.push(`<text x="${lpX}" y="${bodyY + bodyH - 22}" font-family="${FONT}" font-size="11.5" fill="${C.dim}">Auto-detect: JA → EN  ·  DE → EN  ·  EN → JA</text>`);
  parts.push(`</g>`);

  // Split divider
  if (rightRatio > 0.005) {
    parts.push(`<rect x="${winX + leftW}" y="${bodyY}" width="${gap}" height="${bodyH}" fill="${C.borderFocus}" opacity="0.7"/>`);
  }

  // RIGHT PANE
  if (rightW > 30) {
    // While the user is still typing a follow-up query, keep showing the previous completed card!
    const isTypingNext = !state.showSkill && !state.showCmd && state.history.length > 0;
    const rightCard = isTypingNext
      ? state.scene === 'de'
        ? CARDS.ja
        : CARDS.de
      : card;
    const rightDone = isTypingNext;

    parts.push(`<g clip-path="url(#rightClip)">`);
    parts.push(`<rect x="${rightX}" y="${bodyY}" width="${rightW}" height="${bodyH}" fill="#1B1B2A"/>`);

    const rpX = rightX + 26;
    const rpW = Math.max(200, Math.round(winW * 0.56) - 52);
    const ry = bodyY + 34;

    parts.push(`<text x="${rpX}" y="${ry}" font-family="${FONT}" font-size="14" font-weight="bold" fill="${C.accent}">◆ ezdict</text>`);
    parts.push(`<text x="${rpX + 86}" y="${ry}" font-family="${FONT}" font-size="14" font-weight="bold" fill="${C.blue}">${esc(rightCard.langBadge)}</text>`);
    const pillX = rpX + 162;
    const pillW = rightCard.detectBadge.length * 7.6 + 18;
    parts.push(`<rect x="${pillX}" y="${ry - 14}" width="${pillW}" height="20" rx="5" fill="#25253A" stroke="${C.blue}" stroke-width="0.9" opacity="0.9"/>`);
    parts.push(`<text x="${pillX + pillW / 2}" y="${ry}" text-anchor="middle" font-family="${FONT}" font-size="11" fill="${C.teal}">${esc(rightCard.detectBadge)}</text>`);
    if (!isTypingNext && state.saved) {
      parts.push(`<text x="${rpX + rpW - 92}" y="${ry}" text-anchor="end" font-family="${FONT}" font-size="12.5" font-weight="bold" fill="${C.yellow}">★ saved</text>`);
    }
    parts.push(`<text x="${rpX + rpW}" y="${ry}" text-anchor="end" font-family="${FONT}" font-size="12" fill="${C.dim}">gpt-4o-mini</text>`);

    const cardY = ry + 16;
    const cardH = bodyH - 102;
    const effectiveStage = rightDone ? 9 : state.revealStage;
    const effectiveTransChars = rightDone ? Array.from(rightCard.translation).length : state.transChars;
    const isStreaming = effectiveStage > 0 && effectiveStage < 9;
    parts.push(`<rect x="${rpX}" y="${cardY}" width="${rpW}" height="${cardH}" rx="10" fill="${C.paneBg}" stroke="${!isTypingNext && state.saved ? C.yellow : isStreaming ? C.borderFocus : C.border}" stroke-width="1.2"/>`);

    const cx = rpX + 22;
    let cy = cardY + 36;

    parts.push(`<text x="${cx}" y="${cy}" font-family="${FONT}" font-size="20" font-weight="bold" fill="${C.text}">${esc(rightCard.headword)}</text>`);
    parts.push(`<text x="${cx + rightCard.phoneticX}" y="${cy}" font-family="${FONT}" font-size="13.5" fill="${C.dim}">${esc(rightCard.phonetic)}</text>`);
    parts.push(`<text x="${rpX + rpW - 22}" y="${cy}" text-anchor="end" font-family="${FONT}" font-size="13" font-weight="bold" fill="${rightCard.kindColor}">${esc(rightCard.kindBadge)}</text>`);

    if (effectiveStage === 0 && effectiveTransChars === 0) {
      cy += 42;
      const sp = SPINNER[state.spinIdx % SPINNER.length];
      parts.push(`<text x="${cx}" y="${cy}" font-family="${FONT}" font-size="14" fill="${C.accent}">${sp} Detecting language &amp; translating…</text>`);
    }

    if (effectiveTransChars > 0) {
      cy += 38;
      parts.push(`<text x="${cx}" y="${cy}" font-family="${FONT}" font-size="16" font-weight="bold" fill="${C.accent}">▎</text>`);
      const transText = Array.from(rightCard.translation).slice(0, effectiveTransChars).join('');
      const tail = effectiveStage < 9 && state.streamCursor ? ' ▎' : '';
      parts.push(`<text x="${cx + 16}" y="${cy}" font-family="${FONT}" font-size="16" font-weight="bold" fill="${C.green}">${esc(transText)}<tspan fill="${C.accent}">${tail}</tspan></text>`);
    }

    if (effectiveStage >= 2) {
      cy += 28;
      parts.push(`<text x="${cx}" y="${cy}" font-family="${FONT}" font-size="13" font-weight="bold" fill="${C.teal}">EN</text>`);
      parts.push(`<text x="${cx + 28}" y="${cy}" font-family="${FONT}" font-size="13" fill="${C.muted}">${esc(rightCard.enDef[0])}</text>`);
      cy += 20;
      parts.push(`<text x="${cx + 28}" y="${cy}" font-family="${FONT}" font-size="13" fill="${C.muted}">${esc(rightCard.enDef[1])}</text>`);
    }

    if (effectiveStage >= 3) {
      cy += 34;
      for (const m of rightCard.meanings) {
        parts.push(`<text x="${cx}" y="${cy}" font-family="${FONT}" font-size="13" font-weight="bold" fill="${m.color}">${esc(m.pos)}</text>`);
        parts.push(`<text x="${cx + 56}" y="${cy}" font-family="${FONT}" font-size="13" fill="${C.text}">${esc(m.gloss)}</text>`);
        cy += 22;
        if (m.lit) {
          parts.push(`<text x="${cx + 56}" y="${cy}" font-family="${FONT}" font-size="12" fill="${C.dim}">${esc(m.lit)}</text>`);
          cy += 20;
        }
      }
    }

    if (effectiveStage >= 4) {
      cy += 14;
      parts.push(`<text x="${cx}" y="${cy}" font-family="${FONT}" font-size="13" font-weight="bold" fill="${C.blue}">Nuance</text>`);
      parts.push(`<text x="${cx + 60}" y="${cy}" font-family="${FONT}" font-size="13" fill="${C.muted}">${esc(rightCard.nuance[0])}</text>`);
      cy += 20;
      parts.push(`<text x="${cx + 60}" y="${cy}" font-family="${FONT}" font-size="13" fill="${C.muted}">${esc(rightCard.nuance[1])}</text>`);
    }

    if (effectiveStage >= 5 && rightCard.warning) {
      cy += 28;
      parts.push(`<text x="${cx}" y="${cy}" font-family="${FONT}" font-size="13" fill="${C.yellow}">${esc(rightCard.warning)}</text>`);
    }

    if (effectiveStage >= 6) {
      cy += 32;
      parts.push(`<text x="${cx}" y="${cy}" font-family="${FONT}" font-size="12.5" font-weight="bold" fill="${C.dim}">Examples</text>`);
      cy += 24;
      parts.push(`<text x="${cx + 6}" y="${cy}" font-family="${FONT}" font-size="13.5" fill="${C.text}"><tspan fill="${C.dim}">1. </tspan>${esc(rightCard.examples[0]!.src)}</text>`);
      cy += 21;
      parts.push(`<text x="${cx + 26}" y="${cy}" font-family="${FONT}" font-size="13" fill="${C.muted}">${esc(rightCard.examples[0]!.tgt)}</text>`);
    }

    if (effectiveStage >= 7 && rightCard.examples[1]) {
      cy += 26;
      parts.push(`<text x="${cx + 6}" y="${cy}" font-family="${FONT}" font-size="13.5" fill="${C.text}"><tspan fill="${C.dim}">2. </tspan>${esc(rightCard.examples[1].src)}</text>`);
      cy += 21;
      parts.push(`<text x="${cx + 26}" y="${cy}" font-family="${FONT}" font-size="13" fill="${C.muted}">${esc(rightCard.examples[1].tgt)}</text>`);
    }

    if (effectiveStage >= 8) {
      cy += 28;
      parts.push(`<text x="${cx}" y="${cy}" font-family="${FONT}" font-size="13" fill="${C.muted}"><tspan fill="${C.green}">≈ </tspan> ${esc(rightCard.syns)}</text>`);
      cy += 22;
      parts.push(`<text x="${cx}" y="${cy}" font-family="${FONT}" font-size="13" fill="${C.muted}"><tspan fill="${C.blue}">→ </tspan> ${esc(rightCard.rel)}</text>`);
    }

    const footY = cardY + cardH - 18;
    if (isStreaming) {
      const sp = SPINNER[state.spinIdx % SPINNER.length];
      parts.push(`<text x="${cx}" y="${footY}" font-family="${FONT}" font-size="12" fill="${C.accent}">${sp} Streaming…</text>`);
    } else if (effectiveStage >= 9) {
      parts.push(`<text x="${cx}" y="${footY}" font-family="${FONT}" font-size="12" fill="${C.dim}">${esc(rightCard.latency)}</text>`);
      parts.push(`<text x="${rpX + rpW - 22}" y="${footY}" text-anchor="end" font-family="${FONT}" font-size="12" fill="${C.dim}">openrouter/gpt-4o-mini</text>`);
    }

    const saveHint = !isTypingNext && state.saved ? 'unsave' : 'save';
    parts.push(`<text x="${rpX}" y="${bodyY + bodyH - 22}" font-family="${FONT}" font-size="12" fill="${C.dim}"><tspan fill="${C.muted}">[s]</tspan> ${saveHint}  <tspan fill="${C.muted}">[y]</tspan> copy  <tspan fill="${C.muted}">[f]</tspan> flip  <tspan fill="${C.muted}">[r]</tspan> refresh  <tspan fill="${C.muted}">[q]</tspan> quit</text>`);
    parts.push(`</g>`);
  }

  parts.push(`</g>`);
  parts.push(`<rect x="${winX}" y="${winY}" width="${winW}" height="${winH}" rx="14" fill="none" stroke="${C.border}" stroke-width="1.2"/>`);
  parts.push(`</svg>`);
  return parts.join('\n');
}

function addCardStreamFrames(
  frames: Frame[],
  scene: 'ja' | 'de' | 'en',
  history: Array<{ prompt: string; doneLabel: string }>,
  spinRef: { v: number },
  opts: { slideOpen?: boolean; holdMs: number },
) {
  const card = CARDS[scene];
  const pChars = Array.from(card.prompt).length;
  const tChars = Array.from(card.translation).length;

  // Type prompt smoothly
  for (let c = 1; c <= pChars; c++) {
    frames.push({
      durationMs: c <= 3 ? 65 : 33,
      state: {
        scene,
        promptChars: c,
        cursor: true,
        showSkill: false,
        showCmd: false,
        openingSpinner: -1,
        splitRatio: opts.slideOpen ? 0 : 0.56,
        showDone: false,
        transChars: 0,
        revealStage: 0,
        streamCursor: false,
        spinIdx: spinRef.v,
        saved: false,
        history,
      },
    });
  }

  // Skill + command
  frames.push({
    durationMs: 220,
    state: {
      scene,
      promptChars: pChars,
      cursor: false,
      showSkill: true,
      showCmd: false,
      openingSpinner: -1,
      splitRatio: opts.slideOpen ? 0 : 0.56,
      showDone: false,
      transChars: 0,
      revealStage: 0,
      streamCursor: false,
      spinIdx: spinRef.v,
      saved: false,
      history,
    },
  });

  if (opts.slideOpen) {
    for (let i = 0; i < 4; i++) {
      frames.push({
        durationMs: 70,
        state: { scene, promptChars: pChars, cursor: false, showSkill: true, showCmd: true, openingSpinner: i, splitRatio: 0, showDone: false, transChars: 0, revealStage: 0, streamCursor: false, spinIdx: spinRef.v++, saved: false, history },
      });
    }
    const steps = 16;
    for (let i = 1; i <= steps; i++) {
      frames.push({
        durationMs: 33,
        state: { scene, promptChars: pChars, cursor: false, showSkill: true, showCmd: true, openingSpinner: -1, splitRatio: 0.56 * easeOutCubic(i / steps), showDone: i >= steps - 3, transChars: 0, revealStage: 0, streamCursor: true, spinIdx: i % 2 === 0 ? spinRef.v++ : spinRef.v, saved: false, history },
      });
    }
  } else {
    frames.push({
      durationMs: 140,
      state: { scene, promptChars: pChars, cursor: false, showSkill: true, showCmd: true, openingSpinner: -1, splitRatio: 0.56, showDone: true, transChars: 0, revealStage: 0, streamCursor: true, spinIdx: spinRef.v++, saved: false, history },
    });
  }

  // Stream translation text smoothly
  const step = Math.max(1, Math.ceil(tChars / 10));
  for (let t = step; t < tChars; t += step) {
    frames.push({
      durationMs: 36,
      state: { scene, promptChars: pChars, cursor: false, showSkill: true, showCmd: true, openingSpinner: -1, splitRatio: 0.56, showDone: true, transChars: t, revealStage: 1, streamCursor: true, spinIdx: spinRef.v++, saved: false, history },
    });
  }

  // Progressive field reveals
  for (let stage = 2; stage <= 8; stage++) {
    frames.push({
      durationMs: stage === 3 ? 160 : 100,
      state: { scene, promptChars: pChars, cursor: false, showSkill: true, showCmd: true, openingSpinner: -1, splitRatio: 0.56, showDone: true, transChars: tChars, revealStage: stage, streamCursor: stage % 2 === 0, spinIdx: spinRef.v++, saved: false, history },
    });
  }

  // Completed hold
  frames.push({
    durationMs: card.savedOnEnd ? Math.round(opts.holdMs * 0.4) : opts.holdMs,
    state: { scene, promptChars: pChars, cursor: true, showSkill: true, showCmd: true, openingSpinner: -1, splitRatio: 0.56, showDone: true, transChars: tChars, revealStage: 9, streamCursor: false, spinIdx: spinRef.v, saved: false, history },
  });

  if (card.savedOnEnd) {
    frames.push({
      durationMs: Math.round(opts.holdMs * 0.65),
      state: { scene, promptChars: pChars, cursor: false, showSkill: true, showCmd: true, openingSpinner: -1, splitRatio: 0.56, showDone: true, transChars: tChars, revealStage: 9, streamCursor: false, spinIdx: spinRef.v, saved: true, history },
    });
  }
}

function buildTimeline(): Frame[] {
  const frames: Frame[] = [];
  const spin = { v: 0 };

  frames.push({
    durationMs: 350,
    state: { scene: 'ja', promptChars: 0, cursor: true, showSkill: false, showCmd: false, openingSpinner: -1, splitRatio: 0, showDone: false, transChars: 0, revealStage: 0, streamCursor: false, spinIdx: 0, saved: false, history: [] },
  });

  // Scene 1: JA -> EN (with Rex panel slide open!)
  addCardStreamFrames(frames, 'ja', [], spin, { slideOpen: true, holdMs: 2200 });

  // Scene 2: DE -> EN (auto-detect switches direction!)
  addCardStreamFrames(
    frames,
    'de',
    [{ prompt: 'やばい what does this mean?', doneLabel: 'Opened "やばい" (JA → EN)' }],
    spin,
    { slideOpen: false, holdMs: 2000 },
  );

  // Scene 3: EN -> JA (auto-detect flips back + [s] bookmark!)
  addCardStreamFrames(
    frames,
    'en',
    [
      { prompt: 'やばい what does this mean?', doneLabel: 'Opened "やばい" (JA → EN)' },
      { prompt: 'fremdschämen?', doneLabel: 'Opened "fremdschämen" (DE → EN)' },
    ],
    spin,
    { slideOpen: false, holdMs: 2600 },
  );

  return frames;
}

rmSync(OUT_DIR, { recursive: true, force: true });
mkdirSync(OUT_DIR, { recursive: true });
mkdirSync('assets', { recursive: true });

const frames = buildTimeline();
console.log(`Rendering ${frames.length} 2x Retina SVG frames...`);

const img2webpArgs: string[] = [];
for (let i = 0; i < frames.length; i++) {
  const num = String(i).padStart(4, '0');
  const svgPath = join(OUT_DIR, `frame-${num}.svg`);
  const pngPath = join(OUT_DIR, `frame-${num}.png`);
  writeFileSync(svgPath, renderSvg(frames[i]!.state), 'utf8');
  const proc = Bun.spawnSync(['rsvg-convert', '-z', '2', '-o', pngPath, svgPath], {
    stdout: 'ignore',
    stderr: 'pipe',
  });
  if (proc.exitCode !== 0) {
    console.error(`rsvg-convert failed on frame ${num}:`, proc.stderr.toString('utf8'));
    process.exit(1);
  }
  img2webpArgs.push('-d', String(frames[i]!.durationMs), '-lossless', '-q', '80', '-m', '4', pngPath);
}

console.log('Encoding lossless animated WebP...');
const enc = Bun.spawnSync(['img2webp', '-loop', '0', ...img2webpArgs, '-o', OUT_WEBP], {
  stdout: 'ignore',
  stderr: 'pipe',
});
if (enc.exitCode !== 0) {
  console.error('img2webp failed:', enc.stderr.toString('utf8'));
  process.exit(1);
}

const totalMs = frames.reduce((sum, f) => sum + f.durationMs, 0);
const size = Bun.file(OUT_WEBP).size;
console.log(`Wrote ${OUT_WEBP} (${(size / 1024).toFixed(1)} KiB, ${frames.length} frames, ${(totalMs / 1000).toFixed(1)}s loop)`);
