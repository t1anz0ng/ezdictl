import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT_DIR = '/tmp/ezdict-gif-frames';
const OUT_GIF = 'assets/demo-rex-ja.gif';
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

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

interface FrameState {
  promptChars: number;
  cursor: boolean;
  showSkill: boolean;
  showCmd: boolean;
  openingSpinner: number; // -1 hidden, 0..3 spinning
  splitRatio: number; // 0.0 -> 0.56 (right pane width fraction)
  showDone: boolean;
  revealStage: number; // 0..9 in right pane
  streamCursor: boolean;
}

const SPINNER_FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧'];
const PROMPT_TEXT = 'やばい what does this mean?';

function renderSvg(state: FrameState): string {
  const pad = 20;
  const winX = pad;
  const winY = pad;
  const winW = W - pad * 2;
  const winH = H - pad * 2;
  const titleH = 44;
  const bodyY = winY + titleH;
  const bodyH = winH - titleH;

  const rightRatio = state.splitRatio;
  const gap = rightRatio > 0.01 ? 2 : 0;
  const rightW = Math.round(winW * rightRatio);
  const leftW = winW - rightW - gap;
  const rightX = winX + leftW + gap;

  const promptShown = Array.from(PROMPT_TEXT).slice(0, state.promptChars).join('');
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

  // Outer backdrop
  parts.push(`<rect width="${W}" height="${H}" fill="${C.outerBg}"/>`);
  // Window shadow + body
  parts.push(`<rect x="${winX}" y="${winY}" width="${winW}" height="${winH}" rx="14" fill="${C.winBg}" filter="url(#shadow)"/>`);

  // Title bar
  parts.push(`<g clip-path="url(#winClip)">`);
  parts.push(`<rect x="${winX}" y="${winY}" width="${winW}" height="${titleH}" fill="${C.chromeBg}"/>`);
  parts.push(`<line x1="${winX}" y1="${bodyY}" x2="${winX + winW}" y2="${bodyY}" stroke="${C.border}" stroke-width="1"/>`);
  // Traffic lights
  parts.push(`<circle cx="${winX + 24}" cy="${winY + 22}" r="6.5" fill="#F38BA8"/>`);
  parts.push(`<circle cx="${winX + 46}" cy="${winY + 22}" r="6.5" fill="#F9E2AF"/>`);
  parts.push(`<circle cx="${winX + 68}" cy="${winY + 22}" r="6.5" fill="#A6E3A1"/>`);
  // Title center
  parts.push(`<text x="${winX + winW / 2}" y="${winY + 27}" text-anchor="middle" font-family="${FONT}" font-size="13.5" fill="${C.muted}">Rex  ·  workspace  ·  ${rightRatio > 0.05 ? 'agent  |  ezdict' : 'agent'}</text>`);

  // LEFT PANE (AI agent session)
  parts.push(`<g clip-path="url(#leftClip)">`);
  parts.push(`<rect x="${winX}" y="${bodyY}" width="${leftW}" height="${bodyH}" fill="${C.paneBg}"/>`);
  // Pane label bar
  const lpX = winX + 28;
  let y = bodyY + 34;
  parts.push(`<text x="${lpX}" y="${y}" font-family="${FONT}" font-size="12" font-weight="bold" fill="${C.dim}">AGENT SESSION</text>`);
  parts.push(`<line x1="${lpX}" y1="${y + 10}" x2="${winX + leftW - 28}" y2="${y + 10}" stroke="${C.border}" stroke-width="1"/>`);

  // Skill tip banner
  y += 42;
  parts.push(`<text x="${lpX}" y="${y}" font-family="${FONT}" font-size="12.5" fill="${C.dim}">skill loaded:</text>`);
  parts.push(`<text x="${lpX + 106}" y="${y}" font-family="${FONT}" font-size="12.5" fill="${C.accent}">ezdict</text>`);
  parts.push(`<text x="${lpX + 162}" y="${y}" font-family="${FONT}" font-size="12.5" fill="${C.dim}">(ezdict skill install)</text>`);

  // User prompt
  y += 44;
  parts.push(`<rect x="${lpX - 10}" y="${y - 24}" width="${Math.max(120, leftW - 36)}" height="40" rx="8" fill="#252538" stroke="${C.border}" stroke-width="1"/>`);
  parts.push(`<text x="${lpX + 4}" y="${y + 2}" font-family="${FONT}" font-size="15.5" font-weight="bold" fill="${C.blue}">❯</text>`);
  const cursorStr = state.cursor && !state.showSkill ? '▎' : '';
  parts.push(`<text x="${lpX + 26}" y="${y + 2}" font-family="${FONT}" font-size="15" fill="${C.text}">${esc(promptShown)}<tspan fill="${C.accent}">${cursorStr}</tspan></text>`);

  // Agent tool call
  if (state.showSkill) {
    y += 58;
    parts.push(`<text x="${lpX}" y="${y}" font-family="${FONT}" font-size="14" font-weight="bold" fill="${C.accent}">◆</text>`);
    parts.push(`<text x="${lpX + 20}" y="${y}" font-family="${FONT}" font-size="14" font-weight="bold" fill="${C.text}">Using skill</text>`);
    parts.push(`<text x="${lpX + 122}" y="${y}" font-family="${FONT}" font-size="14" font-weight="bold" fill="${C.accent}">ezdict</text>`);
  }

  if (state.showCmd) {
    y += 34;
    parts.push(`<rect x="${lpX + 4}" y="${y - 20}" width="${Math.max(120, leftW - 60)}" height="34" rx="6" fill="#181825" stroke="${C.border}" stroke-width="1"/>`);
    parts.push(`<text x="${lpX + 18}" y="${y + 2}" font-family="${FONT}" font-size="13.5" fill="${C.dim}">$</text>`);
    parts.push(`<text x="${lpX + 34}" y="${y + 2}" font-family="${FONT}" font-size="13.5" fill="${C.teal}">ezdict --rex --right "やばい"</text>`);
  }

  if (state.openingSpinner >= 0 && !state.showDone) {
    y += 42;
    const sp = SPINNER_FRAMES[state.openingSpinner % SPINNER_FRAMES.length];
    parts.push(`<text x="${lpX}" y="${y}" font-family="${FONT}" font-size="13.5" fill="${C.accent}">${sp} Opening Rex split panel…</text>`);
  }

  if (state.showDone) {
    y += 48;
    parts.push(`<text x="${lpX}" y="${y}" font-family="${FONT}" font-size="14.5" font-weight="bold" fill="${C.green}">✓</text>`);
    parts.push(`<text x="${lpX + 20}" y="${y}" font-family="${FONT}" font-size="14.5" fill="${C.text}">Opened "やばい" in a Rex panel →</text>`);
    y += 28;
    parts.push(`<text x="${lpX + 20}" y="${y}" font-family="${FONT}" font-size="12.5" fill="${C.dim}">Kept out of chat — read or save</text>`);
    y += 20;
    parts.push(`<text x="${lpX + 20}" y="${y}" font-family="${FONT}" font-size="12.5" fill="${C.dim}">directly beside your session.</text>`);

    // Ready prompt below
    y += 58;
    parts.push(`<rect x="${lpX - 10}" y="${y - 24}" width="${Math.max(120, leftW - 36)}" height="40" rx="8" fill="#252538" stroke="${C.border}" stroke-width="1"/>`);
    parts.push(`<text x="${lpX + 4}" y="${y + 2}" font-family="${FONT}" font-size="15.5" font-weight="bold" fill="${C.blue}">❯</text>`);
    if (state.cursor) {
      parts.push(`<text x="${lpX + 26}" y="${y + 2}" font-family="${FONT}" font-size="15" fill="${C.accent}">▎</text>`);
    }
  }

  // Bottom hint in left pane
  parts.push(`<text x="${lpX}" y="${bodyY + bodyH - 22}" font-family="${FONT}" font-size="11.5" fill="${C.dim}">Rex pane #1 · chat stays clean</text>`);
  parts.push(`</g>`);

  // Split divider
  if (rightRatio > 0.01) {
    parts.push(`<rect x="${winX + leftW}" y="${bodyY}" width="${gap}" height="${bodyH}" fill="${C.borderFocus}" opacity="0.65"/>`);
  }

  // RIGHT PANE (ezdict Rex split panel!)
  if (rightW > 40) {
    parts.push(`<g clip-path="url(#rightClip)">`);
    parts.push(`<rect x="${rightX}" y="${bodyY}" width="${rightW}" height="${bodyH}" fill="#1B1B2A"/>`);

    const rpX = rightX + 26;
    const rpW = Math.max(200, rightW - 52);
    let ry = bodyY + 34;

    // Header
    parts.push(`<text x="${rpX}" y="${ry}" font-family="${FONT}" font-size="14" font-weight="bold" fill="${C.accent}">◆ ezdict</text>`);
    parts.push(`<text x="${rpX + 86}" y="${ry}" font-family="${FONT}" font-size="14" font-weight="bold" fill="${C.blue}">JA → EN</text>`);
    parts.push(`<text x="${rpX + rpW}" y="${ry}" text-anchor="end" font-family="${FONT}" font-size="12.5" fill="${C.dim}">gpt-4o-mini</text>`);

    // Inner rounded card
    const cardY = ry + 16;
    const cardH = bodyH - 102;
    const isStreaming = state.revealStage > 0 && state.revealStage < 9;
    parts.push(`<rect x="${rpX}" y="${cardY}" width="${rpW}" height="${cardH}" rx="10" fill="${C.paneBg}" stroke="${isStreaming ? C.borderFocus : C.border}" stroke-width="1.2"/>`);

    const cx = rpX + 22;
    let cy = cardY + 36;

    // Headword + badge
    parts.push(`<text x="${cx}" y="${cy}" font-family="${FONT}" font-size="20" font-weight="bold" fill="${C.text}">やばい</text>`);
    parts.push(`<text x="${cx + 80}" y="${cy}" font-family="${FONT}" font-size="14" fill="${C.dim}">yabai</text>`);
    parts.push(`<text x="${rpX + rpW - 22}" y="${cy}" text-anchor="end" font-family="${FONT}" font-size="13" font-weight="bold" fill="${C.pink}">[slang] · casual</text>`);

    if (state.revealStage === 0) {
      cy += 42;
      parts.push(`<text x="${cx}" y="${cy}" font-family="${FONT}" font-size="14" fill="${C.accent}">⠋ Translating…</text>`);
    }

    if (state.revealStage >= 1) {
      cy += 38;
      parts.push(`<text x="${cx}" y="${cy}" font-family="${FONT}" font-size="16" font-weight="bold" fill="${C.accent}">▎</text>`);
      const transText =
        state.revealStage === 1
          ? 'insane; crazy good'
          : 'insane; crazy good; oh no / YIKES';
      const tail = state.revealStage < 9 && state.streamCursor ? ' ▎' : '';
      parts.push(`<text x="${cx + 16}" y="${cy}" font-family="${FONT}" font-size="16" font-weight="bold" fill="${C.green}">${esc(transText)}<tspan fill="${C.accent}">${tail}</tspan></text>`);
    }

    if (state.revealStage >= 2) {
      cy += 28;
      parts.push(`<text x="${cx}" y="${cy}" font-family="${FONT}" font-size="13" font-weight="bold" fill="${C.teal}">EN</text>`);
      parts.push(`<text x="${cx + 28}" y="${cy}" font-family="${FONT}" font-size="13" fill="${C.muted}">Slang for extreme intensity — amazingly good</text>`);
      cy += 20;
      parts.push(`<text x="${cx + 28}" y="${cy}" font-family="${FONT}" font-size="13" fill="${C.muted}">or alarmingly bad depending on context.</text>`);
    }

    if (state.revealStage >= 3) {
      cy += 34;
      parts.push(`<text x="${cx}" y="${cy}" font-family="${FONT}" font-size="13" font-weight="bold" fill="${C.pink}">slang</text>`);
      parts.push(`<text x="${cx + 56}" y="${cy}" font-family="${FONT}" font-size="13" fill="${C.text}">amazing, wild, ridiculously good (positive)</text>`);
      cy += 24;
      parts.push(`<text x="${cx}" y="${cy}" font-family="${FONT}" font-size="13" font-weight="bold" fill="${C.yellow}">adj.</text>`);
      parts.push(`<text x="${cx + 56}" y="${cy}" font-family="${FONT}" font-size="13" fill="${C.text}">sketchy, terrible, or "I'm screwed" (negative)</text>`);
      cy += 20;
      parts.push(`<text x="${cx + 56}" y="${cy}" font-family="${FONT}" font-size="12" fill="${C.dim}">lit. risky / shady (Edo-period underworld slang)</text>`);
    }

    if (state.revealStage >= 4) {
      cy += 32;
      parts.push(`<text x="${cx}" y="${cy}" font-family="${FONT}" font-size="13" font-weight="bold" fill="${C.blue}">Nuance</text>`);
      parts.push(`<text x="${cx + 60}" y="${cy}" font-family="${FONT}" font-size="13" fill="${C.muted}">Tone does all the work — praise great ramen</text>`);
      cy += 20;
      parts.push(`<text x="${cx + 60}" y="${cy}" font-family="${FONT}" font-size="13" fill="${C.muted}">or panic about missing the last train.</text>`);
    }

    if (state.revealStage >= 5) {
      cy += 28;
      parts.push(`<text x="${cx}" y="${cy}" font-family="${FONT}" font-size="13" fill="${C.yellow}">⚠ Very casual — use すごい or 大変だ in polite Japanese.</text>`);
    }

    if (state.revealStage >= 6) {
      cy += 34;
      parts.push(`<text x="${cx}" y="${cy}" font-family="${FONT}" font-size="12.5" font-weight="bold" fill="${C.dim}">Examples</text>`);
      cy += 24;
      parts.push(`<text x="${cx + 6}" y="${cy}" font-family="${FONT}" font-size="13.5" fill="${C.text}"><tspan fill="${C.dim}">1. </tspan>このラーメン、まじでやばい！</text>`);
      cy += 21;
      parts.push(`<text x="${cx + 26}" y="${cy}" font-family="${FONT}" font-size="13" fill="${C.muted}">This ramen is seriously insane!</text>`);
    }

    if (state.revealStage >= 7) {
      cy += 26;
      parts.push(`<text x="${cx + 6}" y="${cy}" font-family="${FONT}" font-size="13.5" fill="${C.text}"><tspan fill="${C.dim}">2. </tspan>やばい、終電逃した。</text>`);
      cy += 21;
      parts.push(`<text x="${cx + 26}" y="${cy}" font-family="${FONT}" font-size="13" fill="${C.muted}">Crap, I missed the last train.</text>`);
    }

    if (state.revealStage >= 8) {
      cy += 28;
      parts.push(`<text x="${cx}" y="${cy}" font-family="${FONT}" font-size="13" fill="${C.muted}"><tspan fill="${C.green}">≈ </tspan>insane · wild · crazy · no way</text>`);
      cy += 22;
      parts.push(`<text x="${cx}" y="${cy}" font-family="${FONT}" font-size="13" fill="${C.muted}"><tspan fill="${C.blue}">→ </tspan>まじやばい · ヤバみ · やばすぎる</text>`);
    }

    // Card footer
    const footY = cardY + cardH - 18;
    if (isStreaming) {
      const sp = SPINNER_FRAMES[state.revealStage % SPINNER_FRAMES.length];
      parts.push(`<text x="${cx}" y="${footY}" font-family="${FONT}" font-size="12" fill="${C.accent}">${sp} Streaming…</text>`);
    } else if (state.revealStage >= 9) {
      parts.push(`<text x="${cx}" y="${footY}" font-family="${FONT}" font-size="12" fill="${C.dim}">264ms</text>`);
      parts.push(`<text x="${rpX + rpW - 22}" y="${footY}" text-anchor="end" font-family="${FONT}" font-size="12" fill="${C.dim}">openrouter/gpt-4o-mini</text>`);
    }

    // Action bar under card
    parts.push(`<text x="${rpX}" y="${bodyY + bodyH - 22}" font-family="${FONT}" font-size="12" fill="${C.dim}"><tspan fill="${C.muted}">[s]</tspan> save  <tspan fill="${C.muted}">[y]</tspan> copy  <tspan fill="${C.muted}">[f]</tspan> flip  <tspan fill="${C.muted}">[r]</tspan> refresh  <tspan fill="${C.muted}">[q]</tspan> quit</text>`);

    parts.push(`</g>`);
  }

  parts.push(`</g>`);
  parts.push(`<rect x="${winX}" y="${winY}" width="${winW}" height="${winH}" rx="14" fill="none" stroke="${C.border}" stroke-width="1.2"/>`);
  parts.push(`</svg>`);
  return parts.join('\n');
}

function buildFrames(): FrameState[] {
  const frames: FrameState[] = [];
  const totalChars = Array.from(PROMPT_TEXT).length;

  // Initial pause
  for (let i = 0; i < 4; i++) {
    frames.push({
      promptChars: 0,
      cursor: i % 2 === 0,
      showSkill: false,
      showCmd: false,
      openingSpinner: -1,
      splitRatio: 0,
      showDone: false,
      revealStage: 0,
      streamCursor: false,
    });
  }

  // Type query naturally
  for (let c = 1; c <= totalChars; c += 2) {
    frames.push({
      promptChars: c,
      cursor: true,
      showSkill: false,
      showCmd: false,
      openingSpinner: -1,
      splitRatio: 0,
      showDone: false,
      revealStage: 0,
      streamCursor: false,
    });
  }
  frames.push({
    promptChars: totalChars,
    cursor: true,
    showSkill: false,
    showCmd: false,
    openingSpinner: -1,
    splitRatio: 0,
    showDone: false,
    revealStage: 0,
    streamCursor: false,
  });

  // Agent calls skill
  for (let i = 0; i < 3; i++) {
    frames.push({
      promptChars: totalChars,
      cursor: false,
      showSkill: true,
      showCmd: false,
      openingSpinner: -1,
      splitRatio: 0,
      showDone: false,
      revealStage: 0,
      streamCursor: false,
    });
  }

  // Shows ezdict --rex command + spinner
  for (let i = 0; i < 5; i++) {
    frames.push({
      promptChars: totalChars,
      cursor: false,
      showSkill: true,
      showCmd: true,
      openingSpinner: i,
      splitRatio: 0,
      showDone: false,
      revealStage: 0,
      streamCursor: false,
    });
  }

  // Smoothly open Rex right split pane (eased 0 -> 0.56)
  const ratios = [0.14, 0.30, 0.44, 0.52, 0.56];
  for (const r of ratios) {
    frames.push({
      promptChars: totalChars,
      cursor: false,
      showSkill: true,
      showCmd: true,
      openingSpinner: -1,
      splitRatio: r,
      showDone: r >= 0.52,
      revealStage: 0,
      streamCursor: true,
    });
  }

  // Progressive streaming card stages
  for (let stage = 1; stage <= 8; stage++) {
    const repeats = stage === 1 || stage === 3 ? 3 : 2;
    for (let k = 0; k < repeats; k++) {
      frames.push({
        promptChars: totalChars,
        cursor: false,
        showSkill: true,
        showCmd: true,
        openingSpinner: -1,
        splitRatio: 0.56,
        showDone: true,
        revealStage: stage,
        streamCursor: k % 2 === 0,
      });
    }
  }

  // Final crisp completed hold (~3.5s at 10fps)
  for (let i = 0; i < 32; i++) {
    frames.push({
      promptChars: totalChars,
      cursor: Math.floor(i / 4) % 2 === 0,
      showSkill: true,
      showCmd: true,
      openingSpinner: -1,
      splitRatio: 0.56,
      showDone: true,
      revealStage: 9,
      streamCursor: false,
    });
  }

  return frames;
}

rmSync(OUT_DIR, { recursive: true, force: true });
mkdirSync(OUT_DIR, { recursive: true });
mkdirSync('assets', { recursive: true });

const frames = buildFrames();
console.log(`Rendering ${frames.length} SVG frames...`);

for (let i = 0; i < frames.length; i++) {
  const num = String(i).padStart(4, '0');
  const svgPath = join(OUT_DIR, `frame-${num}.svg`);
  const pngPath = join(OUT_DIR, `frame-${num}.png`);
  writeFileSync(svgPath, renderSvg(frames[i]!), 'utf8');
  const proc = Bun.spawnSync(['rsvg-convert', '-o', pngPath, svgPath], {
    stdout: 'ignore',
    stderr: 'pipe',
  });
  if (proc.exitCode !== 0) {
    console.error(`rsvg-convert failed on frame ${num}:`, proc.stderr.toString('utf8'));
    process.exit(1);
  }
}

console.log('Encoding high-quality GIF with ffmpeg...');
const palette = join(OUT_DIR, 'palette.png');
const p1 = Bun.spawnSync(
  [
    'ffmpeg',
    '-y',
    '-framerate',
    '10',
    '-i',
    join(OUT_DIR, 'frame-%04d.png'),
    '-vf',
    'palettegen=max_colors=192:stats_mode=diff',
    palette,
  ],
  { stdout: 'ignore', stderr: 'pipe' },
);
if (p1.exitCode !== 0) {
  console.error(p1.stderr.toString('utf8'));
  process.exit(1);
}

const p2 = Bun.spawnSync(
  [
    'ffmpeg',
    '-y',
    '-framerate',
    '10',
    '-i',
    join(OUT_DIR, 'frame-%04d.png'),
    '-i',
    palette,
    '-lavfi',
    'paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle',
    '-loop',
    '0',
    OUT_GIF,
  ],
  { stdout: 'ignore', stderr: 'pipe' },
);
if (p2.exitCode !== 0) {
  console.error(p2.stderr.toString('utf8'));
  process.exit(1);
}

// Keep a final keyframe PNG for quick visual inspection
const lastPng = join(OUT_DIR, `frame-${String(frames.length - 1).padStart(4, '0')}.png`);
const lastSize = Bun.file(OUT_GIF).size;
console.log(`Wrote ${OUT_GIF} (${(lastSize / 1024).toFixed(1)} KiB, ${frames.length} frames @ 10fps)`);
console.log(`Final frame preview: ${lastPng}`);
