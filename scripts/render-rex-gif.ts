import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT_DIR = '/tmp/ezdict-webp-frames';
const OUT_WEBP = 'assets/demo-rex-ja-hd.webp';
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

interface Frame {
  state: FrameState;
  durationMs: number;
}

interface FrameState {
  promptChars: number;
  cursor: boolean;
  showSkill: boolean;
  showCmd: boolean;
  openingSpinner: number; // -1 hidden
  splitRatio: number; // 0.0 -> 0.56
  showDone: boolean;
  transChars: number; // smooth char-by-char translation stream
  revealStage: number; // 0..9
  streamCursor: boolean;
  spinIdx: number;
}

const SPINNER_FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧'];
const PROMPT_TEXT = 'やばい what does this mean?';
const TRANS_TEXT = 'insane; crazy good; oh no / YIKES';

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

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
  const gap = rightRatio > 0.005 ? 2 : 0;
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

  parts.push(`<rect width="${W}" height="${H}" fill="${C.outerBg}"/>`);
  parts.push(`<rect x="${winX}" y="${winY}" width="${winW}" height="${winH}" rx="14" fill="${C.winBg}" filter="url(#shadow)"/>`);

  // Title bar
  parts.push(`<g clip-path="url(#winClip)">`);
  parts.push(`<rect x="${winX}" y="${winY}" width="${winW}" height="${titleH}" fill="${C.chromeBg}"/>`);
  parts.push(`<line x1="${winX}" y1="${bodyY}" x2="${winX + winW}" y2="${bodyY}" stroke="${C.border}" stroke-width="1"/>`);
  parts.push(`<circle cx="${winX + 24}" cy="${winY + 22}" r="6.5" fill="#F38BA8"/>`);
  parts.push(`<circle cx="${winX + 46}" cy="${winY + 22}" r="6.5" fill="#F9E2AF"/>`);
  parts.push(`<circle cx="${winX + 68}" cy="${winY + 22}" r="6.5" fill="#A6E3A1"/>`);
  parts.push(`<text x="${winX + winW / 2}" y="${winY + 27}" text-anchor="middle" font-family="${FONT}" font-size="13.5" fill="${C.muted}">Rex  ·  workspace  ·  ${rightRatio > 0.05 ? 'agent  |  ezdict' : 'agent'}</text>`);

  // LEFT PANE (AI agent session)
  parts.push(`<g clip-path="url(#leftClip)">`);
  parts.push(`<rect x="${winX}" y="${bodyY}" width="${leftW}" height="${bodyH}" fill="${C.paneBg}"/>`);
  const lpX = winX + 28;
  let y = bodyY + 34;
  parts.push(`<text x="${lpX}" y="${y}" font-family="${FONT}" font-size="12" font-weight="bold" fill="${C.dim}">AGENT SESSION</text>`);
  parts.push(`<line x1="${lpX}" y1="${y + 10}" x2="${winX + leftW - 28}" y2="${y + 10}" stroke="${C.border}" stroke-width="1"/>`);

  y += 42;
  parts.push(`<text x="${lpX}" y="${y}" font-family="${FONT}" font-size="12.5" fill="${C.dim}">skill loaded:</text>`);
  parts.push(`<text x="${lpX + 106}" y="${y}" font-family="${FONT}" font-size="12.5" fill="${C.accent}">ezdict</text>`);
  parts.push(`<text x="${lpX + 162}" y="${y}" font-family="${FONT}" font-size="12.5" fill="${C.dim}">(ezdict skill install)</text>`);

  y += 44;
  parts.push(`<rect x="${lpX - 10}" y="${y - 24}" width="${Math.max(120, leftW - 36)}" height="40" rx="8" fill="#252538" stroke="${C.border}" stroke-width="1"/>`);
  parts.push(`<text x="${lpX + 4}" y="${y + 2}" font-family="${FONT}" font-size="15.5" font-weight="bold" fill="${C.blue}">❯</text>`);
  const cursorStr = state.cursor && !state.showSkill ? '▎' : '';
  parts.push(`<text x="${lpX + 26}" y="${y + 2}" font-family="${FONT}" font-size="15" fill="${C.text}">${esc(promptShown)}<tspan fill="${C.accent}">${cursorStr}</tspan></text>`);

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

    y += 58;
    parts.push(`<rect x="${lpX - 10}" y="${y - 24}" width="${Math.max(120, leftW - 36)}" height="40" rx="8" fill="#252538" stroke="${C.border}" stroke-width="1"/>`);
    parts.push(`<text x="${lpX + 4}" y="${y + 2}" font-family="${FONT}" font-size="15.5" font-weight="bold" fill="${C.blue}">❯</text>`);
    if (state.cursor) {
      parts.push(`<text x="${lpX + 26}" y="${y + 2}" font-family="${FONT}" font-size="15" fill="${C.accent}">▎</text>`);
    }
  }

  parts.push(`<text x="${lpX}" y="${bodyY + bodyH - 22}" font-family="${FONT}" font-size="11.5" fill="${C.dim}">Rex pane #1 · chat stays clean</text>`);
  parts.push(`</g>`);

  // Split divider
  if (rightRatio > 0.005) {
    parts.push(`<rect x="${winX + leftW}" y="${bodyY}" width="${gap}" height="${bodyH}" fill="${C.borderFocus}" opacity="0.7"/>`);
  }

  // RIGHT PANE (ezdict)
  if (rightW > 30) {
    parts.push(`<g clip-path="url(#rightClip)">`);
    parts.push(`<rect x="${rightX}" y="${bodyY}" width="${rightW}" height="${bodyH}" fill="#1B1B2A"/>`);

    const rpX = rightX + 26;
    const rpW = Math.max(200, Math.round(winW * 0.56) - 52); // fixed layout width prevents jitter during slide!
    let ry = bodyY + 34;

    parts.push(`<text x="${rpX}" y="${ry}" font-family="${FONT}" font-size="14" font-weight="bold" fill="${C.accent}">◆ ezdict</text>`);
    parts.push(`<text x="${rpX + 86}" y="${ry}" font-family="${FONT}" font-size="14" font-weight="bold" fill="${C.blue}">JA → EN</text>`);
    parts.push(`<text x="${rpX + rpW}" y="${ry}" text-anchor="end" font-family="${FONT}" font-size="12.5" fill="${C.dim}">gpt-4o-mini</text>`);

    const cardY = ry + 16;
    const cardH = bodyH - 102;
    const isStreaming = state.revealStage > 0 && state.revealStage < 9;
    parts.push(`<rect x="${rpX}" y="${cardY}" width="${rpW}" height="${cardH}" rx="10" fill="${C.paneBg}" stroke="${isStreaming ? C.borderFocus : C.border}" stroke-width="1.2"/>`);

    const cx = rpX + 22;
    let cy = cardY + 36;

    parts.push(`<text x="${cx}" y="${cy}" font-family="${FONT}" font-size="20" font-weight="bold" fill="${C.text}">やばい</text>`);
    parts.push(`<text x="${cx + 80}" y="${cy}" font-family="${FONT}" font-size="14" fill="${C.dim}">yabai</text>`);
    parts.push(`<text x="${rpX + rpW - 22}" y="${cy}" text-anchor="end" font-family="${FONT}" font-size="13" font-weight="bold" fill="${C.pink}">[slang] · casual</text>`);

    if (state.revealStage === 0 && state.transChars === 0) {
      cy += 42;
      const sp = SPINNER_FRAMES[state.spinIdx % SPINNER_FRAMES.length];
      parts.push(`<text x="${cx}" y="${cy}" font-family="${FONT}" font-size="14" fill="${C.accent}">${sp} Translating…</text>`);
    }

    if (state.transChars > 0) {
      cy += 38;
      parts.push(`<text x="${cx}" y="${cy}" font-family="${FONT}" font-size="16" font-weight="bold" fill="${C.accent}">▎</text>`);
      const transText = TRANS_TEXT.slice(0, state.transChars);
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
      parts.push(`<text x="${cx}" y="${cy}" font-family="${FONT}" font-size="13" fill="${C.muted}"><tspan fill="${C.green}">≈ </tspan> insane · wild · crazy · no way</text>`);
      cy += 22;
      parts.push(`<text x="${cx}" y="${cy}" font-family="${FONT}" font-size="13" fill="${C.muted}"><tspan fill="${C.blue}">→ </tspan> まじやばい · ヤバみ · やばすぎる</text>`);
    }

    const footY = cardY + cardH - 18;
    if (isStreaming) {
      const sp = SPINNER_FRAMES[state.spinIdx % SPINNER_FRAMES.length];
      parts.push(`<text x="${cx}" y="${footY}" font-family="${FONT}" font-size="12" fill="${C.accent}">${sp} Streaming…</text>`);
    } else if (state.revealStage >= 9) {
      parts.push(`<text x="${cx}" y="${footY}" font-family="${FONT}" font-size="12" fill="${C.dim}">264ms</text>`);
      parts.push(`<text x="${rpX + rpW - 22}" y="${footY}" text-anchor="end" font-family="${FONT}" font-size="12" fill="${C.dim}">openrouter/gpt-4o-mini</text>`);
    }

    parts.push(`<text x="${rpX}" y="${bodyY + bodyH - 22}" font-family="${FONT}" font-size="12" fill="${C.dim}"><tspan fill="${C.muted}">[s]</tspan> save  <tspan fill="${C.muted}">[y]</tspan> copy  <tspan fill="${C.muted}">[f]</tspan> flip  <tspan fill="${C.muted}">[r]</tspan> refresh  <tspan fill="${C.muted}">[q]</tspan> quit</text>`);
    parts.push(`</g>`);
  }

  parts.push(`</g>`);
  parts.push(`<rect x="${winX}" y="${winY}" width="${winW}" height="${winH}" rx="14" fill="none" stroke="${C.border}" stroke-width="1.2"/>`);
  parts.push(`</svg>`);
  return parts.join('\n');
}

function buildTimeline(): Frame[] {
  const frames: Frame[] = [];
  const totalChars = Array.from(PROMPT_TEXT).length;
  let spin = 0;

  // Initial idle blink
  frames.push({
    durationMs: 420,
    state: { promptChars: 0, cursor: true, showSkill: false, showCmd: false, openingSpinner: -1, splitRatio: 0, showDone: false, transChars: 0, revealStage: 0, streamCursor: false, spinIdx: 0 },
  });
  frames.push({
    durationMs: 280,
    state: { promptChars: 0, cursor: false, showSkill: false, showCmd: false, openingSpinner: -1, splitRatio: 0, showDone: false, transChars: 0, revealStage: 0, streamCursor: false, spinIdx: 0 },
  });

  // Crisp per-character typing (~28fps feel)
  for (let c = 1; c <= totalChars; c++) {
    frames.push({
      durationMs: c <= 3 ? 85 : 36,
      state: { promptChars: c, cursor: true, showSkill: false, showCmd: false, openingSpinner: -1, splitRatio: 0, showDone: false, transChars: 0, revealStage: 0, streamCursor: false, spinIdx: 0 },
    });
  }
  frames.push({
    durationMs: 240,
    state: { promptChars: totalChars, cursor: true, showSkill: false, showCmd: false, openingSpinner: -1, splitRatio: 0, showDone: false, transChars: 0, revealStage: 0, streamCursor: false, spinIdx: 0 },
  });

  // Agent invokes skill
  frames.push({
    durationMs: 260,
    state: { promptChars: totalChars, cursor: false, showSkill: true, showCmd: false, openingSpinner: -1, splitRatio: 0, showDone: false, transChars: 0, revealStage: 0, streamCursor: false, spinIdx: 0 },
  });

  // Command + smooth spinner (~15fps spinner)
  for (let i = 0; i < 7; i++) {
    frames.push({
      durationMs: 70,
      state: { promptChars: totalChars, cursor: false, showSkill: true, showCmd: true, openingSpinner: i, splitRatio: 0, showDone: false, transChars: 0, revealStage: 0, streamCursor: false, spinIdx: spin++ },
    });
  }

  // Buttery smooth 30fps cubic-eased Rex split-pane slide reveal (18 frames × 33ms)
  const slideSteps = 18;
  for (let i = 1; i <= slideSteps; i++) {
    const ratio = 0.56 * easeOutCubic(i / slideSteps);
    frames.push({
      durationMs: 33,
      state: {
        promptChars: totalChars,
        cursor: false,
        showSkill: true,
        showCmd: true,
        openingSpinner: -1,
        splitRatio: ratio,
        showDone: i >= slideSteps - 4,
        transChars: 0,
        revealStage: 0,
        streamCursor: true,
        spinIdx: i % 2 === 0 ? spin++ : spin,
      },
    });
  }

  // Brief translating spinner beat
  for (let i = 0; i < 4; i++) {
    frames.push({
      durationMs: 75,
      state: { promptChars: totalChars, cursor: false, showSkill: true, showCmd: true, openingSpinner: -1, splitRatio: 0.56, showDone: true, transChars: 0, revealStage: 0, streamCursor: true, spinIdx: spin++ },
    });
  }

  // Smooth streaming of primary translation (~30fps!)
  for (let t = 2; t <= TRANS_TEXT.length; t += 2) {
    frames.push({
      durationMs: 33,
      state: { promptChars: totalChars, cursor: false, showSkill: true, showCmd: true, openingSpinner: -1, splitRatio: 0.56, showDone: true, transChars: Math.min(TRANS_TEXT.length, t), revealStage: 1, streamCursor: true, spinIdx: t % 4 === 0 ? spin++ : spin },
    });
  }

  // Progressive field reveals with smooth spinner motion
  for (let stage = 2; stage <= 8; stage++) {
    const beats = stage === 3 ? 3 : 2;
    for (let b = 0; b < beats; b++) {
      frames.push({
        durationMs: 110,
        state: { promptChars: totalChars, cursor: false, showSkill: true, showCmd: true, openingSpinner: -1, splitRatio: 0.56, showDone: true, transChars: TRANS_TEXT.length, revealStage: stage, streamCursor: b % 2 === 0, spinIdx: spin++ },
      });
    }
  }

  // Clean static reading hold (~3.6s with gentle cursor blink using only 6 frames!)
  for (let i = 0; i < 6; i++) {
    frames.push({
      durationMs: 600,
      state: { promptChars: totalChars, cursor: i % 2 === 0, showSkill: true, showCmd: true, openingSpinner: -1, splitRatio: 0.56, showDone: true, transChars: TRANS_TEXT.length, revealStage: 9, streamCursor: false, spinIdx: spin },
    });
  }

  return frames;
}

rmSync(OUT_DIR, { recursive: true, force: true });
mkdirSync(OUT_DIR, { recursive: true });
mkdirSync('assets', { recursive: true });

const frames = buildTimeline();
console.log(`Rendering ${frames.length} SVG frames for smooth 30fps animated WebP...`);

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
  img2webpArgs.push('-d', String(frames[i]!.durationMs), '-lossless', '-q', '85', '-m', '4', pngPath);
}

console.log('Encoding animated WebP with img2webp...');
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
