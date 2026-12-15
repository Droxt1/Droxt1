// Builds the SVG art for the profile README into assets/, in the look of late
// 80s / 90s anime tech screens: title cards in a heavy compressed serif,
// orange control-room panels, red warning cards, hard cuts.
// Two widths: 1200 for desktop and 600 for phones (README.md switches them
// with <picture media>). Text is outlined here, so the SVGs carry no fonts.
// Every entrance ends on the element's own style and every intro card is
// hidden outside its moment, so the still picture (reduced motion, or a
// renderer that ignores CSS) is the finished screen.
import opentype from 'opentype.js';
import { mkdirSync, writeFileSync } from 'node:fs';

const load = (file) => opentype.loadSync(new URL(`./fonts/${file}`, import.meta.url).pathname);
const FONTS = {
  serif: load('NotoSerif-ExtraCondensedBlack.ttf'), // big Latin title-card words
  mincho: load('ShipporiMinchoB1-ExtraBold.ttf'), // Japanese title-card lettering
  heavy: load('NotoSans-ExtraCondensedBlack.ttf'), // slams, ticker, big readouts
  cond: load('NotoSans-ExtraCondensedBold.ttf'), // labels and rows
  gothic: load('ZenKakuGothicNew-Black.ttf'), // Japanese panel labels
  mono: load('ShareTechMono-Regular.ttf'), // small readouts
};
const CAP = Object.fromEntries(Object.entries(FONTS).map(([k, f]) => [k, (f.tables.os2.sCapHeight || f.unitsPerEm * 0.7) / f.unitsPerEm]));

const WIDE = 1200;
const NARROW = 600;
const C = { black: '#000000', ink: '#f4f1ea', dim: '#8f897e', orange: '#ff7a00', ember: '#3d1e00', red: '#e4002b' };
const f1 = (n) => +n.toFixed(1);

// ---------------------------------------------------------------- per-SVG registries

// Each glyph is outlined once per SVG (at size 100) and placed with <use>.
// Keyframes, clip paths and gradients are collected the same way; svg() writes
// them out and empties every registry for the next file.
const GLYPH = 100;
const outlines = new Map();
let rules = [];
let defs = [];
let uid = 0;
const fresh = (prefix) => `${prefix}${uid++}`;
const def = (markup) => defs.push(markup);
function keyframes(body) {
  const name = fresh('k');
  rules.push(`@keyframes ${name}{${body}}`);
  return name;
}

// Anything that is shown only now and then is hidden with visibility, not
// opacity, so the browser skips drawing it while it is hidden.
const BASE_CSS = `
.win{visibility:hidden;animation-name:win;animation-timing-function:steps(1,end)}
@keyframes win{from,to{visibility:visible}}
.flick{animation:flick .32s steps(1,end) backwards}
@keyframes flick{0%{opacity:0}20%{opacity:1}35%{opacity:0}55%{opacity:1}70%{opacity:.25}85%{opacity:1}}
.slam{animation:slam .3s steps(1,end) backwards}
@keyframes slam{0%{opacity:0}8%{opacity:1;transform:translate(-22px,0)}30%{transform:translate(12px,0)}55%{transform:translate(-5px,0)}80%{transform:none}}
.type{animation-name:type;animation-fill-mode:backwards}
@keyframes type{from{clip-path:inset(-60% 100% -60% 0)}to{clip-path:inset(-60% 0 -60% 0)}}
.vtype{animation-name:vtype;animation-fill-mode:backwards}
@keyframes vtype{from{clip-path:inset(0 -60% 100% -60%)}to{clip-path:inset(0 -60% 0 -60%)}}
.blink{animation-name:blink;animation-timing-function:steps(1,end);animation-iteration-count:infinite}
@keyframes blink{50%{opacity:0}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;

function svg(W, H, body) {
  const paths = [...outlines.values()].filter(({ d }) => d).map(({ id, d }) => `<path id="${id}" d="${d}"/>`).join('');
  const out = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<defs>${paths}${defs.join('')}</defs>
<style>${BASE_CSS}${rules.join('')}</style>
<rect width="${W}" height="${H}" fill="${C.black}"/>
${body}
</svg>
`;
  outlines.clear();
  rules = [];
  defs = [];
  uid = 0;
  return out;
}

// ---------------------------------------------------------------- text

function measure(str, size, font, sx = 1, ls = 0) {
  const f = FONTS[font];
  const k = size / f.unitsPerEm;
  const placed = [];
  let x = 0;
  for (const ch of str) {
    const g = f.charToGlyph(ch);
    if (g.index === 0 && ch !== ' ') throw new Error(`"${ch}" is not in ${font}`);
    placed.push([g, x]);
    x += g.advanceWidth * k * sx + ls;
  }
  return { placed, width: placed.length ? x - ls : 0 };
}
const width = (str, size, font, sx = 1, ls = 0) => measure(str, size, font, sx, ls).width;
/** The size at which `str` is `w` wide. */
const fit = (str, w, font, sx = 1) => w / width(str, 1, font, sx);

function glyphId(font, g) {
  const key = `${font}:${g.index}`;
  if (!outlines.has(key)) {
    const path = g.getPath(0, 0, GLYPH);
    outlines.set(key, { id: `${font}${g.index}`, d: path.commands.length ? path.toPathData(1) : '' });
  }
  const { id, d } = outlines.get(key);
  return d ? id : null;
}

/** One line of text as a <g> of placed glyphs; sx squeezes it horizontally, ls adds letter spacing. */
function text(str, x, y, size, { font = 'cond', fill = C.ink, anchor = 'start', sx = 1, ls = 0, maxWidth } = {}) {
  const { placed, width: w } = measure(str, size, font, sx, ls);
  if (maxWidth && w > maxWidth + 0.5) throw new Error(`"${str}" is ${Math.round(w)} wide, over ${Math.round(maxWidth)}`);
  const x0 = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
  const k = size / GLYPH;
  const uses = placed
    .map(([g, gx]) => {
      const id = glyphId(font, g);
      return id ? `<use xlink:href="#${id}" transform="translate(${f1(x0 + gx)} ${f1(y)}) scale(${(k * sx).toFixed(4)} ${k.toFixed(4)})"/>` : '';
    })
    .join('');
  return `<g fill="${fill}">${uses}</g>`;
}

/** Japanese set top to bottom, one character per line, centred on x. */
const vtext = (str, x, top, size, { font = 'mincho', fill = C.ink, lead = 1.04 } = {}) =>
  [...str].map((ch, i) => text(ch, x, top + (i + 0.88) * size * lead, size, { font, fill, anchor: 'middle' })).join('');

// ---------------------------------------------------------------- motion

const at = (t) => `animation-delay:${t.toFixed(2)}s`;
/** Shown only from t to t + dur: a hard cut in and a hard cut out. */
const win = (t, dur, inner) => `<g class="win" style="${at(t)};animation-duration:${dur.toFixed(2)}s">${inner}</g>`;
/** Switches on like a monitor: a few hard blinks, then stays. */
const flick = (t, inner) => `<g class="flick" style="${at(t)}">${inner}</g>`;
/** Lands with a sideways shake, like an impact frame. */
const slam = (t, inner) => `<g class="slam" style="${at(t)}">${inner}</g>`;
/** Revealed one character at a time, left to right (or top to bottom). */
const type = (t, n, per, inner, vertical = false) =>
  `<g class="${vertical ? 'vtype' : 'type'}" style="${at(t)};animation-duration:${(n * per).toFixed(2)}s;animation-timing-function:steps(${n},end)">${inner}</g>`;
/** On and off forever; both halves are whole frames of the shared grid (see FPS). */
const blink = (dur, delay, inner) =>
  `<g class="blink" style="animation-duration:${(Math.max(2, Math.round((dur * FPS) / 2) * 2) / FPS).toFixed(4)}s;animation-delay:${(Math.round(delay * FPS) / FPS).toFixed(4)}s">${inner}</g>`;

/** Runs `frames` forever, one cycle every `dur` seconds from `delay`. hidden: invisible unless a frame shows it; style: e.g. a transform origin. */
function loop(frames, dur, inner, { delay = 0, timing = 'linear', hidden = false, style = '' } = {}) {
  const name = keyframes(frames);
  return `<g style="${style}animation:${name} ${dur.toFixed(4)}s ${timing} ${delay.toFixed(4)}s infinite"${hidden ? ' visibility="hidden"' : ''}>${inner}</g>`;
}
/** Transforms of the animated group turn or scale around (x, y) of the picture. */
const around = (x, y) => `transform-box:view-box;transform-origin:${f1(x)}px ${f1(y)}px;`;

// A picture shown with <img> is redrawn whole whenever anything in it moves,
// so every loop that never stops moves on one shared 30 fps grid, like video:
// the browser then redraws at most 30 times a second instead of at the
// screen's 60 or 120 (measured: the hero alone kept a slowed CPU 24% busy).
const FPS = 30;
const onGrid = (t) => Math.round(t * FPS) / FPS;
/** A constant-speed loop that moves in whole frames of the grid. */
function film(frames, dur, inner, delay = 0) {
  const d = onGrid(dur);
  return loop(frames, d, inner, { delay: onGrid(delay), timing: `steps(${Math.round(d * FPS)},end)` });
}

// Scenes: a cycle of a few seconds in which things happen at set moments,
// over and over. Each scene's moments sit on a grid of whole frames.
const pct = (t, cycle) => ((onGrid(t) / cycle) * 100).toFixed(3);
/** Visible only in the given [from, to] spans, in seconds, of every cycle. still: shown in the still picture. */
function shown(spans, cycle, inner, { still = false, delay = 0 } = {}) {
  let frames = spans[0][0] > 0 ? '0%{visibility:hidden}' : '';
  for (const [from, to] of spans) frames += `${pct(from, cycle)}%{visibility:visible}${to < cycle ? `${pct(to, cycle)}%{visibility:hidden}` : ''}`;
  frames += `100%{visibility:${spans[spans.length - 1][1] < cycle ? 'hidden' : 'visible'}}`;
  return loop(frames, cycle, inner, { delay: onGrid(delay), timing: 'steps(1,end)', hidden: !still });
}
/** The spans of a cycle that `spans` leaves out. */
const outside = (spans, cycle) =>
  [[0, spans[0][0]], ...spans.map(([, to], i) => [to, i + 1 < spans.length ? spans[i + 1][0] : cycle])].filter(([a, b]) => b > a);
/** Shown only in the still picture, hidden while animations run. */
const stillOnly = (inner) => loop('0%,100%{visibility:hidden}', 1, inner, { timing: 'steps(1,end)' });
/** A meter of `segs` segments that light one by one from `from` to `to` seconds of every cycle, then stay lit. */
function meter(x, y, w, h, segs, from, to, cycle) {
  const gap = 3;
  const sw = (w - gap * (segs - 1)) / segs;
  const row = (fill) => `<g fill="${fill}">${Array.from({ length: segs }, (_, i) => `<rect x="${f1(x + i * (sw + gap))}" y="${y}" width="${f1(sw)}" height="${h}"/>`).join('')}</g>`;
  const frames = `0%,${pct(from, cycle)}%{clip-path:inset(-50% 100% -50% 0)}${pct(to, cycle)}%,100%{clip-path:inset(-50% 0 -50% 0)}`;
  return row(C.ember) + loop(frames, cycle, row(C.orange), { timing: `steps(${segs},end)` });
}

/** A word that tears at the end of every cycle: a red copy jumps aside and two bands of it slip sideways. */
function glitch(draw, box, { cycle, delay }) {
  const s = 100 - (0.26 / cycle) * 100;
  const q = (p) => (s + (100 - s) * p).toFixed(3);
  const red = loop(
    `0%{visibility:hidden}${q(0)}%{visibility:visible;transform:translate(10px,0)}${q(0.3)}%{transform:translate(-8px,3px)}${q(0.6)}%{transform:translate(5px,-2px)}${q(0.9)}%{visibility:hidden;transform:none}`,
    cycle, `<g opacity=".9">${draw(C.red)}</g>`, { delay, timing: 'steps(1,end)', hidden: true },
  );
  const bands = [[0.16, 0.2, 24], [0.6, 0.15, -18]]
    .map(([top, h, dx], i) => {
      const id = fresh('c');
      def(`<clipPath id="${id}"><rect x="${f1(box.x - 60)}" y="${f1(box.y + box.h * top)}" width="${f1(box.w + 120)}" height="${f1(box.h * h)}"/></clipPath>`);
      const inner = `<rect x="${f1(box.x - 200)}" y="${f1(box.y)}" width="${f1(box.w + 400)}" height="${f1(box.h)}" fill="${C.black}"/>${draw(C.ink)}`;
      const frames = `0%{visibility:hidden}${q(0.1 + i * 0.2)}%{visibility:visible;transform:translate(${dx}px,0)}${q(0.55)}%{transform:translate(${-dx / 2}px,0)}${q(0.85)}%{visibility:hidden;transform:none}`;
      return `<g clip-path="url(#${id})">${loop(frames, cycle, inner, { delay, timing: 'steps(1,end)', hidden: true })}</g>`;
    })
    .join('');
  return red + draw(C.ink) + bands;
}

/** Words running right to left forever, separated by small squares. items: [[string, font], ...] */
function marquee(items, x, y, size, speed, span, { fill = C.ink, mark = C.black } = {}) {
  const gap = size * 1.1;
  let cx = 0;
  let seq = '';
  for (const [s, font] of items) {
    seq += text(s, cx, 0, size, { font, fill });
    cx += width(s, size, font) + gap;
    seq += `<rect x="${f1(cx - gap / 2 - 5)}" y="${f1(-size * 0.36 - 5)}" width="10" height="10" fill="${mark}"/>`;
  }
  const copies = Math.ceil(span / cx) + 1;
  const inner = Array.from({ length: copies }, (_, i) => `<g transform="translate(${f1(i * cx)} 0)">${seq}</g>`).join('');
  return `<g transform="translate(${x} ${y})">${film(`to{transform:translateX(${-f1(cx)}px)}`, cx / speed, inner)}</g>`;
}

/** Diagonal warning stripes, crawling to the right. */
function hazard(x, y, w, h, color = C.orange) {
  const p = 2 * h;
  const id = fresh('c');
  def(`<clipPath id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}"/></clipPath>`);
  let stripes = '';
  for (let sx = x - 2 * p; sx < x + w + p; sx += p) stripes += `<polygon points="${sx},${y + h} ${sx + h},${y} ${sx + h + p / 2},${y} ${sx + p / 2},${y + h}"/>`;
  return `<g clip-path="url(#${id})">${film(`to{transform:translateX(${p}px)}`, p / 40, `<g fill="${color}">${stripes}</g>`)}</g>`;
}

/** A red light trail that whips across the frame in half a second, once per cycle. */
function streak(y, len, thick, cycle, delay, W) {
  const id = fresh('g');
  def(`<linearGradient id="${id}" x1="0" x2="1"><stop offset="0" stop-color="${C.red}" stop-opacity="0"/><stop offset=".9" stop-color="${C.red}"/><stop offset="1" stop-color="#ffd9d9"/></linearGradient>`);
  const RUN = 0.5;
  const c = onGrid(cycle);
  const frames = `0%{transform:none}${((RUN / c) * 100).toFixed(3)}%,100%{transform:translateX(${W + len + 60}px)}`;
  const trail = `<rect x="${-len - 30}" y="${y}" width="${len}" height="${thick}" fill="url(#${id})"/>`;
  return loop(frames, c, trail, { delay: onGrid(delay), timing: `steps(${RUN * FPS},end)` });
}

// ---------------------------------------------------------------- panels

/** A label tab: Japanese then English, black on orange (or orange on black; or another colour). */
function tab(x, y, jp, en, { filled = true, size = 16, color = C.orange } = {}) {
  const pad = 10;
  const wj = jp ? width(jp, size, 'gothic') + 8 : 0;
  const w = pad + wj + width(en, size, 'cond', 1, 1.5) + pad;
  const h = size + 12;
  const fg = filled ? C.black : color;
  const base = y + h / 2 + size * 0.36;
  return {
    w,
    h,
    svg:
      `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${h}" fill="${filled ? color : C.black}" stroke="${color}" stroke-width="1.5"/>` +
      (jp ? text(jp, x + pad, base, size, { font: 'gothic', fill: fg }) : '') +
      text(en, x + pad + wj, base, size, { font: 'cond', fill: fg, ls: 1.5 }),
  };
}

const frame = (x, y, w, h, color = C.orange) => `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" fill="none" stroke="${color}" stroke-width="1.5"/>`;

/** A ruler line with ticks, as on a monitor's edge. */
function ruler(x, y, w) {
  let ticks = '';
  for (let tx = 0; tx <= w; tx += 20) ticks += `M${f1(x + tx)} ${y}v${tx % 100 === 0 ? 8 : 4}`;
  return `<path d="M${x} ${y}h${w}${ticks}" fill="none" stroke="${C.ember}" stroke-width="1.5"/>`;
}

const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };

/** One seven-segment numeral, w by h, segments t thick. */
function seg7(d, w, h, t) {
  const g = t * 0.2;
  const ht = t / 2;
  const hor = (x1, x2, yc) => [[x1, yc], [x1 + ht, yc - ht], [x2 - ht, yc - ht], [x2, yc], [x2 - ht, yc + ht], [x1 + ht, yc + ht]];
  const ver = (xc, y1, y2) => [[xc, y1], [xc + ht, y1 + ht], [xc + ht, y2 - ht], [xc, y2], [xc - ht, y2 - ht], [xc - ht, y1 + ht]];
  const S = {
    a: hor(ht + g, w - ht - g, ht),
    g: hor(ht + g, w - ht - g, h / 2),
    d: hor(ht + g, w - ht - g, h - ht),
    b: ver(w - ht, ht + g, h / 2 - g),
    c: ver(w - ht, h / 2 + g, h - ht - g),
    e: ver(ht, h / 2 + g, h - ht - g),
    f: ver(ht, ht + g, h / 2 - g),
  };
  return [...SEG[d]].map((s) => `<polygon points="${S[s].map(([px, py]) => `${f1(px)},${f1(py)}`).join(' ')}"/>`).join('');
}

/** Sizes for seven-segment numerals h tall: numeral width, segment thickness, advance, and the pitch of a wheel's strip. */
const segSize = (h) => ({ h, w: h * 0.5, t: h * 0.13, step: h * 0.66, pitch: h * 1.3 });
/** Seven-segment numerals side by side. */
const numeralRow = (s, ds) => ds.map((d, i) => `<g transform="translate(${f1(i * s.step)} 0)">${seg7(d, s.w, s.h, s.t)}</g>`).join('');

/**
 * A wheel of `cells` seven-segment numerals at x = cx, over unlit "8"s: a strip of n states (numerals(k) gives
 * the digits of state k) that moves on to the next state every turn / n seconds, the first time at turn / n + delay.
 */
function wheel(cx, s, cells, n, turn, delay, numerals) {
  const id = fresh('c');
  def(`<clipPath id="${id}"><rect x="${f1(cx - 3)}" y="-3" width="${f1(s.step * (cells - 1) + s.w + 6)}" height="${f1(s.h + 6)}"/></clipPath>`);
  const strip = Array.from({ length: n }, (_, k) => `<g transform="translate(0 ${f1(k * s.pitch)})">${numeralRow(s, numerals(k))}</g>`).join('');
  return (
    `<g transform="translate(${f1(cx)} 0)" fill="${C.ember}">${numeralRow(s, Array(cells).fill(8))}</g>` +
    `<g clip-path="url(#${id})"><g transform="translate(${f1(cx)} 0)" fill="${C.orange}">${loop(`to{transform:translateY(${-f1(n * s.pitch)}px)}`, turn, strip, { delay, timing: `steps(${n},end)` })}</g></g>`
  );
}

/** A running timecode, MM:SS:FF (FF counts the 30 frames of each second) in seven-segment numerals, from `start`. */
function timer(x, y, h, start) {
  const s = segSize(h);
  const colon = h * 0.3;
  // Each wheel: [cells, states, seconds per full turn, numerals shown at state k]; null is a colon.
  const WHEELS = [
    [1, 6, 6000, (k) => [k]],
    [1, 10, 600, (k) => [k]],
    null,
    [1, 6, 60, (k) => [k]],
    [1, 10, 10, (k) => [k]],
    null,
    [2, FPS, 1, (k) => [Math.floor(k / 10), k % 10]],
  ];
  let cx = 0;
  let out = '';
  for (const spec of WHEELS) {
    if (!spec) {
      const dot = (y) => `<rect x="${f1(cx + colon / 2 - s.t / 2 - h * 0.08)}" y="${f1(y)}" width="${f1(s.t)}" height="${f1(s.t)}" fill="${C.orange}"/>`;
      out += dot(h * 0.27) + dot(h * 0.66);
      cx += colon;
      continue;
    }
    const [cells, n, turn, numerals] = spec;
    out += wheel(cx, s, cells, n, turn, onGrid(start), numerals);
    cx += s.step * cells;
  }
  return { w: cx - s.step + s.w, svg: `<g transform="translate(${f1(x)} ${f1(y)}) skewX(-9)">${out}</g>` };
}

/** The width of n seven-segment numerals h tall. */
const numeralsWidth = (n, h) => (n - 1) * segSize(h).step + segSize(h).w;

/**
 * A count in seven-segment numerals, from 0, going up by one at `first` seconds and every `every` seconds after.
 * The still picture, where nothing has run, shows `still` instead.
 */
function counter(x, y, h, digits, first, every, still) {
  const s = segSize(h);
  let out = '';
  for (let i = 0; i < digits; i++) {
    // The digit worth p first changes at count p, at first + (p - 1) * every: one turn of 10 states is 10 * p counts.
    const p = 10 ** (digits - 1 - i);
    out += wheel(i * s.step, s, 1, 10, 10 * p * every, first - every, (k) => [k]);
  }
  const fixed = `<g fill="${C.ember}">${numeralRow(s, Array(digits).fill(8))}</g><g fill="${C.orange}">${numeralRow(s, [...String(still).padStart(digits, '0')].map(Number))}</g>`;
  return `<g transform="translate(${f1(x)} ${f1(y)}) skewX(-9)">${shown([[0, 1]], 1, out)}${stillOnly(fixed)}</g>`;
}

const hexPoints = (cx, cy, r) =>
  Array.from({ length: 6 }, (_, i) => `${f1(cx + r * Math.cos((Math.PI / 3) * i))},${f1(cy + r * Math.sin((Math.PI / 3) * i))}`).join(' ');

/** A honeycomb: a red centre and a ring of six that light up in turn, round and round. */
function hexCluster(cx, cy, r, centre, ring, t0) {
  const s = r + 4;
  const OFF = [[0, -1.732], [1.5, -0.866], [1.5, 0.866], [0, 1.732], [-1.5, 0.866], [-1.5, -0.866]];
  const size = r * 0.46;
  const label = (str, x, y, fill) => text(str, x, y + size * 0.36, size, { font: 'heavy', fill, anchor: 'middle', ls: 0.5 });
  const STEP = 8 / FPS;
  let out = flick(t0, `<polygon points="${hexPoints(cx, cy, r)}" fill="${C.red}"/>${label(centre, cx, cy, C.ink)}`);
  ring.forEach((name, i) => {
    const hx = cx + OFF[i][0] * s;
    const hy = cy + OFF[i][1] * s;
    const lit = `<polygon points="${hexPoints(hx, hy, r)}" fill="${C.orange}"/>${label(name, hx, hy, C.black)}`;
    out += flick(t0 + 0.05 * (i + 1), `<polygon points="${hexPoints(hx, hy, r)}" fill="none" stroke="${C.orange}" stroke-width="1.5"/>${label(name, hx, hy, C.orange)}`);
    out += loop(`0%{visibility:visible}${(100 / 6).toFixed(3)}%,100%{visibility:hidden}`, STEP * 6, lit, { delay: onGrid(t0 + 0.6) + STEP * i, timing: 'steps(1,end)', hidden: true });
  });
  return out;
}

// ---------------------------------------------------------------- hero

function hero(W) {
  const wide = W === WIDE;
  const M = wide ? 48 : 28;
  const T0 = 2.15; // the intro cards end and the file screen cuts in

  // The title lockup: episode number, the name, the role in Japanese and English.
  const epY = wide ? 104 : 96;
  const titleW = wide ? 640 : 470;
  const tSize = fit('DROXT', titleW, 'serif', 0.84);
  const cap = CAP.serif * tSize;
  const tY = epY + 22 + cap;
  const jpSize = wide ? 48 : 42;
  const jpY = tY + (wide ? 70 : 60);
  const enY = jpY + (wide ? 46 : 40);
  const drawName = (fill) => text('DROXT', M, tY, tSize, { font: 'serif', fill, sx: 0.84 });
  const lockup =
    flick(T0 + 0.08, text('第壱話', M, epY, wide ? 34 : 30, { font: 'mincho' })) +
    slam(T0 + 0.12, glitch(drawName, { x: M, y: tY - cap, w: titleW, h: cap }, { cycle: 5.2, delay: T0 + 1.5 - 4.94 })) +
    type(T0 + 0.3, 14, 0.03, text('シニアソフトウェアエンジニア', M, jpY, jpSize, { font: 'mincho', sx: 0.8, maxWidth: titleW })) +
    flick(T0 + 0.52, text('SENIOR SOFTWARE ENGINEER  —  BAGHDAD, IRAQ', M, enY, wide ? 26 : 20, { font: 'cond', fill: C.dim, ls: wide ? 2 : 1.5, maxWidth: W - 2 * M - 40 }));

  // The name in katakana, set vertically at the right edge, with a red rule under it.
  const kx = W - (wide ? 40 : 30);
  const kSize = wide ? 34 : 28;
  const kTop = wide ? 86 : 76;
  const kana =
    type(T0 + 0.2, 5, 0.06, vtext('ドロクスト', kx, kTop, kSize, { fill: C.red }), true) +
    flick(T0 + 0.5, `<rect x="${kx - 1}" y="${f1(kTop + kSize * 5.4)}" width="2" height="${wide ? 300 : 160}" fill="${C.red}"/>`);

  // Panels: main language, second language, the stack honeycomb and a stopwatch.
  const px = wide ? 740 : M;
  const pw = wide ? 370 : W - 2 * M - 26;
  const p1 = wide ? 86 : enY + 40;
  const t1 = tab(px, p1, '主言語', 'PRIMARY LANGUAGE');
  const goCap = wide ? 130 : 118;
  const goSize = goCap / CAP.heavy;
  const goY = p1 + t1.h + 18 + goCap;
  const f1h = goY + 22 - (p1 + t1.h / 2);
  const dx = px + pw - 16;
  const primary =
    flick(T0 + 0.18, frame(px, p1 + t1.h / 2, pw, f1h) + t1.svg) +
    slam(T0 + 0.28, text('GO', px + 22, goY, goSize, { font: 'heavy', fill: C.orange })) +
    flick(T0 + 0.42, text('ROLE', dx, goY - goCap + 14, 15, { font: 'cond', fill: C.dim, anchor: 'end', ls: 2 }) +
      text('MAIN', dx, goY - goCap + 46, 30, { font: 'heavy', anchor: 'end' }) +
      text('STATUS', dx, goY - 42, 15, { font: 'cond', fill: C.dim, anchor: 'end', ls: 2 }) +
      text('稼働中', dx, goY - 8, 24, { font: 'gothic', fill: C.orange, anchor: 'end' }) +
      blink(0.9, T0 + 0.8, `<rect x="${f1(dx - width('稼働中', 24, 'gothic') - 20)}" y="${goY - 26}" width="10" height="10" fill="${C.red}"/>`));

  const p2 = p1 + t1.h / 2 + f1h + 22;
  const t2 = tab(px, p2, '副言語', 'SECOND LANGUAGE', { filled: false });
  const netCap = wide ? 46 : 44;
  const netY = p2 + t2.h + 14 + netCap;
  const secondary =
    flick(T0 + 0.36, frame(px, p2 + t2.h / 2, pw, netY + 20 - (p2 + t2.h / 2)) + t2.svg) +
    flick(T0 + 0.44, text('C# / .NET', px + 22, netY, netCap / CAP.heavy, { font: 'heavy' }));

  const r = 28;
  const below = netY + 20;
  const hexCy = wide ? (below + 592) / 2 : below + 30 + 2.6 * r;
  const hexCx = wide ? px + pw / 2 + 70 : M + 2.5 * r + 6;
  const hexes = hexCluster(hexCx, hexCy, r, 'GO', ['GRPC', 'PG', 'REDIS', 'MQ', 'OTEL', 'DOCKER'], T0 + 0.5);
  const hexLabel = flick(T0 + 0.5, wide
    ? text('構成', px, hexCy - 22, 22, { font: 'gothic', fill: C.orange }) + text('CORE STACK', px, hexCy + 6, 15, { font: 'cond', fill: C.dim, ls: 2 })
    : '');

  const clockH = wide ? 64 : 56;
  const clockX = wide ? M + 12 : hexCx + 2.5 * r + 44;
  const clockLabelY = wide ? enY + 58 : hexCy - clockH / 2 - 16;
  const clock = timer(clockX, clockLabelY + 16, clockH, T0 + 0.6);
  const stopwatch = flick(T0 + 0.6,
    text('稼働時間', clockX - 12 + (wide ? 0 : 6), clockLabelY, 18, { font: 'gothic', fill: C.orange }) +
      text('UPTIME', clockX - 12 + (wide ? 0 : 6) + width('稼働時間', 18, 'gothic') + 10, clockLabelY, 15, { font: 'cond', fill: C.dim, ls: 2 }) +
      clock.svg);

  // The bottom: warning stripes over a red band with the headline running through it.
  const H = wide ? 675 : Math.round(hexCy + 2.6 * r + 110);
  const band =
    flick(T0 + 0.66, hazard(0, H - 76, W, 12)) +
    flick(T0 + 0.7, `<rect x="0" y="${H - 58}" width="${W}" height="58" fill="${C.red}"/>` +
      marquee([['GO FIRST', 'heavy'], ['C# / .NET SECOND', 'heavy'], ['シニアエンジニア', 'gothic'], ['SENIOR SOFTWARE ENGINEER', 'heavy'], ['BAGHDAD, IRAQ', 'heavy']], 0, H - 17, 30, 70, W));

  // The top bar.
  const status = wide ? 'ONLINE   33.31N 44.36E   UTC+3' : 'ONLINE   UTC+3';
  const small = wide ? 15 : 13;
  const top =
    flick(T0, text('DRX-01  //  PERSONNEL FILE', M, 32, small, { font: 'mono', fill: C.orange }) +
      text(status, W - M, 32, small, { font: 'mono', fill: C.orange, anchor: 'end' }) +
      blink(1.2, T0, `<rect x="${f1(W - M - width(status, small, 'mono') - 18)}" y="22" width="10" height="10" fill="${C.red}"/>`)) +
    flick(T0 + 0.04, ruler(M, 46, W - 2 * M));

  const streaks =
    streak(H - 92, wide ? 420 : 260, 3, 4.6, T0 + 1.2, W) + streak(f1(tY - cap * 0.45), wide ? 300 : 200, 2, 6.1, T0 + 2.9, W);

  return svg(W, H, `${streaks}${top}${lockup}${kana}${primary}${secondary}${hexLabel}${hexes}${stopwatch}${band}${cards(W, H, M)}`);
}

/** The intro: hard cuts between title cards before the file screen appears. */
function cards(W, H, M) {
  const wide = W === WIDE;
  const full = (fill) => `<rect width="${W}" height="${H}" fill="${fill}"/>`;

  const kSize = wide ? 210 : 200;
  const k1 = H / 2 - (wide ? 10 : 40);
  const title =
    full(C.black) +
    text('第壱話', M, wide ? 110 : 120, wide ? 40 : 36, { font: 'mincho' }) +
    text('ドロ', M - 8, k1, kSize, { font: 'mincho', sx: 0.72 }) +
    win(0.3, 0.65, text('クスト', M - 8, k1 + kSize * 0.98, kSize, { font: 'mincho', sx: 0.72 })) +
    win(0.55, 0.4, text('EPISODE:1', W - M, H - 56, wide ? 34 : 30, { font: 'heavy', anchor: 'end', ls: 1 }));

  const goSize = wide ? 230 : fit('GO FIRST', W - 2 * M, 'heavy');
  const goCap = CAP.heavy * goSize;
  const goY = H / 2 + goCap / 2 - 20;
  const goW = width('GO FIRST', goSize, 'heavy');
  const rule = (y) => `<rect x="${f1(W / 2 - goW / 2)}" y="${f1(y)}" width="${f1(goW)}" height="3" fill="${C.ink}"/>`;
  const first =
    full(C.black) +
    slam(1.01, text('GO FIRST', W / 2, goY, goSize, { font: 'heavy', anchor: 'middle' }) + rule(goY - goCap - 34) + rule(goY + 30)) +
    text('C# / .NET SECOND', W / 2, goY + 84, wide ? 30 : 26, { font: 'cond', anchor: 'middle', ls: 3 });

  const kiSize = wide ? 300 : 230;
  const start =
    full(C.red) +
    text('起動', W / 2, H / 2 + kiSize * 0.3, kiSize, { font: 'gothic', fill: C.black, anchor: 'middle' }) +
    text('SYSTEM START', W / 2, H / 2 + kiSize * 0.3 + 70, wide ? 34 : 30, { font: 'heavy', fill: C.black, anchor: 'middle', ls: 8 });

  return (
    win(0, 0.06, full(C.ink)) +
    win(0.06, 0.89, title) +
    win(0.95, 0.06, full(C.red)) +
    win(1.01, 0.64, first) +
    win(1.65, 0.05, full(C.ink)) +
    win(1.7, 0.45, start)
  );
}

// ---------------------------------------------------------------- section title cards

/** A title card heading a section: episode number, the word, its Japanese, and a file tag. */
function titleCard(ep, word, jp, file, W, { seed = 0 } = {}) {
  const wide = W === WIDE;
  const M = wide ? 36 : 24;
  const H = wide ? 150 : 122;
  const cap = wide ? 74 : 56;
  const size = cap / CAP.serif;
  const y = H - 24;
  const ww = width(word, size, 'serif', 0.9);
  const drawWord = (fill) => text(word, M, y, size, { font: 'serif', fill, sx: 0.9 });
  const body =
    text(ep, M, wide ? 44 : 36, wide ? 26 : 22, { font: 'mincho' }) +
    glitch(drawWord, { x: M, y: y - cap, w: ww, h: cap }, { cycle: 6.3 + seed * 0.7, delay: 1.2 + seed * 0.9 }) +
    blink(1, 0, `<rect x="${f1(M + ww + 14)}" y="${f1(y - cap * 0.32)}" width="${wide ? 16 : 12}" height="${f1(cap * 0.32)}" fill="${C.orange}"/>`) +
    text(file, W - M, wide ? 40 : 32, wide ? 14 : 12, { font: 'mono', fill: C.orange, anchor: 'end' }) +
    text(jp, W - M, y, wide ? 72 : 52, { font: 'mincho', anchor: 'end', sx: 0.8 }) +
    `<rect x="0" y="${H - 6}" width="${W}" height="1.5" fill="${C.ember}"/><rect x="0" y="${H - 8}" width="${wide ? 140 : 90}" height="5" fill="${C.red}"/>`;
  return svg(W, H, body);
}

// ---------------------------------------------------------------- standing orders

// How I work, as four directive cards: [watermark kanji, key phrase lines, detail lines].
const DIRECTIVES = [
  ['簡', ['SIMPLE', 'DESIGNS'], ['ONE SMALL MODULE,', 'NO EXTRA LAYERS.']],
  ['証', ['TESTS', 'PROVE IT'], ['END TO END,', 'CHECKED ON THE WIRE.']],
  ['流', ['PIPELINE', 'ALWAYS'], ['EVERY CHANGE,', 'STAGING FIRST.']],
  ['疑', ['BUGS ARE', 'CLAIMS'], ['REPRODUCE FIRST,', 'THEN FIX THE CAUSE.']],
];

/** Directive cards in a row (or two), and a scene in which each takes its turn as the one executing. */
function directives(W) {
  const wide = W === WIDE;
  const M = wide ? 36 : 24;
  const gap = wide ? 16 : 12;
  const cols = wide ? 4 : 2;
  const cw = (W - 2 * M - gap * (cols - 1)) / cols;
  const ch = 222;
  const TURN = 2;
  const CYCLE = TURN * DIRECTIVES.length;
  const small = wide ? 15 : 16;

  let body =
    flick(0, text('STANDING ORDERS  //  04 ACTIVE', M, 28, small, { font: 'mono', fill: C.orange }) +
      text('PROTOCOL 03', W - M, 28, small, { font: 'mono', fill: C.orange, anchor: 'end' }) +
      blink(1.2, 0, `<rect x="${f1(W - M - width('PROTOCOL 03', small, 'mono') - 18)}" y="18" width="10" height="10" fill="${C.red}"/>`)) +
    flick(0.04, ruler(M, 40, W - 2 * M));

  DIRECTIVES.forEach(([kanji, head, detail], i) => {
    const x = M + (i % cols) * (cw + gap);
    const y = 56 + Math.floor(i / cols) * (14 + ch + gap + 8);
    const no = `DIRECTIVE ${String(i + 1).padStart(2, '0')}`;
    const t = tab(x, y, '指令', no);
    const ft = y + t.h / 2;
    const ix = x + 20;
    const cap = 38;
    const size = cap / CAP.heavy;
    const l1 = ft + 32 + cap;
    const l2 = l1 + cap + 10;
    const sy = ft + ch - 18;
    const line = (s, yy, fill) => text(s, ix, yy, size, { font: 'heavy', fill, maxWidth: cw - 40 });
    const statusX = ix + width('STATUS', 14, 'cond', 1, 2) + 12;
    const on = TURN * i;
    const turn = [[on, on + 0.1], [on + 0.2, on + TURN]];

    const card =
      text(kanji, x + cw - 12, ft + ch - 14, 168, { font: 'mincho', fill: C.ember, anchor: 'end' }) +
      frame(x, ft, cw, ch) +
      t.svg +
      line(head[0], l1, C.ink) +
      line(head[1], l2, C.orange) +
      text(detail[0], ix, l2 + 38, 19, { font: 'cond', fill: C.dim, ls: 1, maxWidth: cw - 40 }) +
      text(detail[1], ix, l2 + 62, 19, { font: 'cond', fill: C.dim, ls: 1, maxWidth: cw - 40 }) +
      text('STATUS', ix, sy, 14, { font: 'cond', fill: C.dim, ls: 2 }) +
      shown(
        outside(turn, CYCLE),
        CYCLE,
        text('有効', statusX, sy + 1, 18, { font: 'gothic', fill: C.orange }) + text('ACTIVE', statusX + width('有効', 18, 'gothic') + 8, sy, 16, { font: 'cond', fill: C.orange, ls: 2 }),
        { still: true, delay: 1 },
      );

    // Its turn: red frame and tab, lock brackets, the phrase in red, EXECUTING; it blinks on.
    const b = 7;
    const arm = 18;
    const corner = (cx, cy, sx, sy2) => `M${f1(cx + sx * arm)} ${f1(cy)}H${f1(cx)}V${f1(cy + sy2 * arm)}`;
    const brackets = [corner(x - b, ft - b, 1, 1), corner(x + cw + b, ft - b, -1, 1), corner(x - b, ft + ch + b, 1, -1), corner(x + cw + b, ft + ch + b, -1, -1)].join('');
    const active =
      `<rect x="${f1(x)}" y="${f1(ft)}" width="${f1(cw)}" height="${ch}" fill="none" stroke="${C.red}" stroke-width="3"/>` +
      `<path d="${brackets}" fill="none" stroke="${C.red}" stroke-width="3"/>` +
      tab(x, y, '指令', no, { color: C.red }).svg +
      line(head[1], l2, C.red) +
      text('実行中', statusX, sy + 1, 18, { font: 'gothic', fill: C.red }) +
      text('EXECUTING', statusX + width('実行中', 18, 'gothic') + 8, sy, 16, { font: 'cond', fill: C.red, ls: 2 }) +
      `<rect x="${f1(x + cw - 26)}" y="${f1(sy - 11)}" width="10" height="10" fill="${C.red}"/>`;

    body +=
      flick(0.12 + 0.12 * i, card) +
      shown(turn, CYCLE, active, { delay: 1 });
  });
  const rows = Math.ceil(DIRECTIVES.length / cols);
  return svg(W, 56 + rows * (14 + ch) + (rows - 1) * (gap + 8) + 24, body);
}

// ---------------------------------------------------------------- the target scanner

/** A wireframe icosahedron turned by `a` about its upright axis and tipped towards the viewer: the edges in front and behind. */
function icosahedron(cx, cy, r, a) {
  const p = (1 + Math.sqrt(5)) / 2;
  const V = [[-1, p, 0], [1, p, 0], [-1, -p, 0], [1, -p, 0], [0, -1, p], [0, 1, p], [0, -1, -p], [0, 1, -p], [p, 0, -1], [p, 0, 1], [-p, 0, -1], [-p, 0, 1]];
  const k = r / Math.hypot(1, p);
  const TIP = 0.45;
  const at = V.map(([x, y, z]) => {
    const x1 = x * Math.cos(a) + z * Math.sin(a);
    const z1 = -x * Math.sin(a) + z * Math.cos(a);
    return [cx + x1 * k, cy + (y * Math.cos(TIP) - z1 * Math.sin(TIP)) * k, y * Math.sin(TIP) + z1 * Math.cos(TIP)];
  });
  let front = '';
  let back = '';
  for (let i = 0; i < V.length; i++) {
    for (let j = i + 1; j < V.length; j++) {
      if (Math.abs(Math.hypot(V[i][0] - V[j][0], V[i][1] - V[j][1], V[i][2] - V[j][2]) - 2) > 0.01) continue; // not an edge
      const seg = `M${f1(at[i][0])} ${f1(at[i][1])}L${f1(at[j][0])} ${f1(at[j][1])}`;
      if (at[i][2] + at[j][2] >= 0) front += seg;
      else back += seg;
    }
  }
  return { front, back };
}

/**
 * A targeting screen that hunts a production bug, locks on, and stamps it out, every CYCLE seconds:
 * searching until LOCK, locked until KILL, neutralised until the cycle restarts. The still picture is the end.
 * Everything that moves without stopping moves at 10 frames a second, as anime is drawn "on threes".
 */
function scanner(W) {
  const wide = W === WIDE;
  const M = wide ? 36 : 24;
  const CYCLE = 8;
  const LOCK = 2.9;
  const KILL = 4.4;
  const SLOW = 10;

  // The sight.
  const bw = wide ? 420 : W - 2 * M;
  const bh = wide ? 324 : 300;
  const bt = tab(M, 16, '照準', 'TRACKING');
  const bft = 16 + bt.h / 2;
  const cx = M + bw / 2;
  const cy = bft + bh / 2;
  const R = 124;
  let ticks = '';
  let major = '';
  for (let deg = 0; deg < 360; deg += 10) {
    const a = (deg * Math.PI) / 180;
    const len = deg % 30 ? 6 : 12;
    const seg = `M${f1(cx + R * Math.cos(a))} ${f1(cy + R * Math.sin(a))}L${f1(cx + (R - len) * Math.cos(a))} ${f1(cy + (R - len) * Math.sin(a))}`;
    if (deg % 30) ticks += seg;
    else major += seg;
  }
  const cross = `M${M + 12} ${cy}H${f1(cx - R - 8)}M${f1(cx + R + 8)} ${cy}H${M + bw - 12}M${cx} ${bft + 10}V${f1(cy - R - 8)}M${cx} ${f1(cy + R + 8)}V${bft + bh - 10}`;
  const arc = (r, from, to) => {
    const p = (d) => `${f1(cx + r * Math.cos((d * Math.PI) / 180))} ${f1(cy + r * Math.sin((d * Math.PI) / 180))}`;
    return `M${p(from)}A${r} ${r} 0 0 1 ${p(to)}`;
  };
  const arcs = [0, 120, 240].map((d) => arc(106, d, d + 50)).join('');
  const turning = loop('to{transform:rotate(360deg)}', 6, `<path d="${arcs}" fill="none" stroke="${C.orange}" stroke-width="3"/>`, { timing: `steps(${6 * SLOW},end)`, style: around(cx, cy) });
  const small = wide ? 14 : 16;
  const readout = (s, x, y, anchor = 'start') => text(s, x, y, small, { font: 'mono', fill: C.orange, anchor });

  // The target: a spinning wireframe until the kill, then a still red one. It turns half a turn per strip.
  const r = 68;
  const FRAMES = 16;
  const pitch = 2 * r + 40;
  const strip = Array.from({ length: FRAMES }, (_, k) => {
    const { front, back } = icosahedron(cx, cy + k * pitch, r, (k * Math.PI) / FRAMES);
    return `<path d="${back}" stroke="${C.ember}" stroke-width="1.5"/><path d="${front}" stroke="${C.orange}" stroke-width="2"/>`;
  }).join('');
  const clip = fresh('c');
  def(`<clipPath id="${clip}"><circle cx="${cx}" cy="${cy}" r="${r + 10}"/></clipPath>`);
  const spin = `<g clip-path="url(#${clip})" fill="none">${loop(`to{transform:translateY(${-FRAMES * pitch}px)}`, FRAMES / SLOW, strip, { timing: `steps(${FRAMES},end)` })}</g>`;
  const dead = icosahedron(cx, cy, r, 0.3);
  const target =
    shown([[0, KILL]], CYCLE, spin) +
    shown([[KILL, CYCLE]], CYCLE, `<g fill="none"><path d="${dead.back}" stroke="${C.red}" stroke-opacity=".35" stroke-width="1.5"/><path d="${dead.front}" stroke="${C.red}" stroke-width="2"/></g>`, { still: true });

  // Lock brackets: orange ones hunt for the target, then snap shut; red ones hold it.
  const L = 90;
  const arm = 24;
  const bracket = (sx, sy) => `M${f1(cx + sx * (L - arm))} ${f1(cy + sy * L)}H${f1(cx + sx * L)}V${f1(cy + sy * (L - arm))}`;
  // [time, spread, shared jitter x, y]
  const HUNT = [[0, 32, 0, 0], [0.4, 38, 8, -5], [0.9, 24, -6, 4], [1.4, 34, 5, 6], [1.8, 20, -5, -3], [2.2, 28, 3, 2], [2.5, 14, 0, 0], [2.6, 8, 0, 0], [2.7, 3, 0, 0], [2.8, -3, 0, 0]];
  const hunting = [[-1, -1], [1, -1], [-1, 1], [1, 1]]
    .map(([sx, sy]) => {
      const frames =
        HUNT.map(([t, s, jx, jy]) => `${pct(t, CYCLE)}%{visibility:visible;transform:translate(${sx * s + jx}px,${sy * s + jy}px)}`).join('') +
        `${pct(LOCK, CYCLE)}%,100%{visibility:hidden;transform:none}`;
      return loop(frames, CYCLE, `<path d="${bracket(sx, sy)}" fill="none" stroke="${C.orange}" stroke-width="3"/>`, { timing: 'steps(1,end)', hidden: true });
    })
    .join('');
  const locked = shown(
    [[LOCK, CYCLE]],
    CYCLE,
    `<path d="${[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sy]) => bracket(sx, sy)).join('')}" fill="none" stroke="${C.red}" stroke-width="3"/>` +
      `<path d="${cross}" fill="none" stroke="${C.red}" stroke-width="1.5"/>` +
      text('LOCK', cx - L - 8, cy - L + 14, small, { font: 'mono', fill: C.red, anchor: 'end' }),
    { still: true },
  );

  // The stamp lands at the kill: a red seal, too big for a frame, then a hair small, then set.
  const sw = 250;
  const sh = 92;
  const seal =
    `<g transform="rotate(-8 ${cx} ${cy})"><rect x="${f1(cx - sw / 2)}" y="${f1(cy - sh / 2)}" width="${sw}" height="${sh}" fill="${C.black}" stroke="${C.red}" stroke-width="5"/>` +
    `<rect x="${f1(cx - sw / 2 + 8)}" y="${f1(cy - sh / 2 + 8)}" width="${sw - 16}" height="${sh - 16}" fill="none" stroke="${C.red}" stroke-width="1.5"/>` +
    text('無力化', cx, cy - 2, 34, { font: 'gothic', fill: C.red, anchor: 'middle' }) +
    text('NEUTRALISED', cx, cy + 32, 24, { font: 'heavy', fill: C.red, anchor: 'middle', ls: 3 }) +
    '</g>';
  const stamp = loop(
    `0%{visibility:hidden}${pct(KILL, CYCLE)}%{visibility:visible;transform:scale(1.3)}${pct(KILL + 0.1, CYCLE)}%{transform:scale(.94)}${pct(KILL + 0.2, CYCLE)}%,100%{visibility:visible;transform:none}`,
    CYCLE, seal, { timing: 'steps(1,end)', style: around(cx, cy) },
  );

  const sight =
    flick(0, frame(M, bft, bw, bh) + bt.svg) +
    flick(0.08, `<path d="${cross}" fill="none" stroke="${C.ember}" stroke-width="1.5"/>` +
      `<path d="${ticks}" fill="none" stroke="${C.ember}" stroke-width="1.5"/><path d="${major}" fill="none" stroke="${C.orange}" stroke-width="2"/>` +
      readout('AZM 044.36', M + 14, bft + 30) + readout('ELV 033.31', M + bw - 14, bft + bh - 16, 'end')) +
    flick(0.16, turning + target) +
    hunting + locked + stamp;

  // The readout panel.
  const rx = wide ? M + bw + 24 : M;
  const rw = W - M - rx;
  const ry = wide ? 16 : bft + bh + 22;
  const rt = tab(rx, ry, '標的', 'TARGET');
  const rft = ry + rt.h / 2;
  const ix = rx + 24;
  const titleCap = wide ? 42 : 44;
  const titleY = rft + 32 + titleCap;
  const tSize = titleCap / CAP.heavy;
  const title = text('PRODUCTION', ix, titleY, tSize, { font: 'heavy' }) + text('BUG', ix + width('PRODUCTION ', tSize, 'heavy'), titleY, tSize, { font: 'heavy', fill: C.red });
  const titleW = width('PRODUCTION BUG', tSize, 'heavy');

  const rowY = titleY + (wide ? 50 : 46);
  const rowGap = wide ? 34 : 36;
  const vx = ix + (wide ? 170 : 150);
  const label = (s, y) => text(s, ix, y, 16, { font: 'cond', fill: C.dim, ls: 2 });
  const value = (s, y, fill = C.ink, dx = 0) => text(s, vx + dx, y, 22, { font: 'cond', fill, ls: 1 });
  const mw = wide ? 240 : 200;
  const rows =
    label('CLASS', rowY) + value('REGRESSION', rowY) +
    label('SOURCE', rowY + rowGap) + value('USER REPORT', rowY + rowGap) +
    label('REPRO', rowY + 2 * rowGap) + meter(vx, rowY + 2 * rowGap - 15, mw, 14, 20, 0.6, 2.6, CYCLE) +
    shown([[0, 2.6]], CYCLE, value('RUNNING', rowY + 2 * rowGap, C.dim, mw + 14)) +
    shown([[2.6, CYCLE]], CYCLE, value('CONFIRMED', rowY + 2 * rowGap, C.orange, mw + 14), { still: true }) +
    label('FIX', rowY + 3 * rowGap) +
    shown([[0, KILL]], CYCLE, value('PENDING', rowY + 3 * rowGap, C.dim)) +
    shown([[KILL, CYCLE]], CYCLE, value('ROOT CAUSE', rowY + 3 * rowGap), { still: true });

  // Bugs stamped out since the page opened, one per cycle.
  const ch = wide ? 56 : 48;
  const cLabelW = width('撃破数', 18, 'gothic') + 8 + width('THIS VISIT', 15, 'cond', 1, 2);
  const cx0 = wide ? rx + rw - 24 - Math.max(numeralsWidth(3, ch), cLabelW) : ix;
  const cy0 = wide ? rft + 40 : rowY + 3 * rowGap + 44;
  if (wide && cx0 < ix + titleW + 24) throw new Error('the counter runs into the title');
  const tally =
    text('撃破数', cx0, cy0, 18, { font: 'gothic', fill: C.orange }) +
    text('THIS VISIT', cx0 + width('撃破数', 18, 'gothic') + 8, cy0, 15, { font: 'cond', fill: C.dim, ls: 2 }) +
    counter(cx0 + 6, cy0 + 12, ch, 3, KILL, CYCLE, 1);

  // The status bar: searching, locked, neutralised. On the wide screen it sits at the panel's foot.
  const sbh = 46;
  const sy = wide ? bft + bh - 20 - sbh : cy0 + 12 + ch + 22;
  if (sy < rowY + 3 * rowGap + 16) throw new Error('the status bar runs into the rows');
  const sbw = rw - 48;
  const status = (jp, en, fg, fill) =>
    `<rect x="${ix}" y="${f1(sy)}" width="${f1(sbw)}" height="${sbh}" fill="${fill || C.black}" stroke="${fill || fg}" stroke-width="2"/>` +
    text(jp, ix + 16, sy + 33, 26, { font: 'gothic', fill: fill ? C.black : fg }) +
    text(en, ix + 26 + width(jp, 26, 'gothic'), sy + 33, 26, { font: 'heavy', fill: fill ? C.black : fg, ls: 3 });
  const lamp = `<rect x="${f1(ix + sbw - 28)}" y="${f1(sy + sbh / 2 - 6)}" width="12" height="12" fill="${C.orange}"/>`;
  const bar =
    shown([[0, LOCK]], CYCLE, status('捜索中', 'SEARCHING', C.orange) + blink(0.6, 0, lamp)) +
    shown([[LOCK, KILL]], CYCLE, status('捕捉', 'TARGET LOCKED', C.red)) +
    shown([[KILL, CYCLE]], CYCLE, status('無力化', 'NEUTRALISED', C.black, C.red), { still: true });
  const rh = sy + sbh + 20 - rft;

  const panel =
    flick(0.1, frame(rx, rft, rw, rh) + rt.svg) +
    slam(0.2, title) +
    flick(0.3, rows + tally) +
    bar;

  const H = Math.round(Math.max(bft + bh, rft + rh) + 20);
  return svg(W, H, sight + panel);
}

// ---------------------------------------------------------------- next episode

/** The next-episode preview: a 次回予告 card, four fast cuts, then the next episode's title, every CYCLE seconds. */
function nextEpisode(W) {
  const wide = W === WIDE;
  const M = wide ? 36 : 24;
  const H = wide ? 300 : 340;
  const CYCLE = 10;
  const full = (fill) => `<rect width="${W}" height="${H}" fill="${fill}"/>`;
  const small = wide ? 15 : 16;

  // The title, which is also the still picture.
  const titleW = wide ? 760 : W - 2 * M;
  const tSize = fit('YOUR PULL REQUEST', titleW, 'serif', 0.84);
  const cap = CAP.serif * tSize;
  const epY = wide ? 96 : 92;
  const tY = epY + 20 + cap;
  const jpY = tY + (wide ? 56 : 52);
  const drawTitle = (fill) => text('YOUR PULL REQUEST', M, tY, tSize, { font: 'serif', fill, sx: 0.84 });
  const jp = text('君のプルリクエスト', M, jpY, wide ? 40 : 36, { font: 'mincho', sx: 0.85 });
  const typeIn = loop(`0%,${pct(3, CYCLE)}%{clip-path:inset(-60% 100% -60% 0)}${pct(3.6, CYCLE)}%,100%{clip-path:inset(-60% 0 -60% 0)}`, CYCLE, jp, { timing: 'steps(9,end)' });
  const tuned = wide
    ? { x: W - M - 280, y: 76, w: 280, h: 150 }
    : { x: M, y: jpY + 26, w: W - 2 * M, h: 64 };
  const sign = wide
    ? text('乞うご期待', tuned.x + tuned.w / 2, tuned.y + 72, 44, { font: 'gothic', fill: C.black, anchor: 'middle' }) +
      text('STAY TUNED', tuned.x + tuned.w / 2, tuned.y + 120, 30, { font: 'heavy', fill: C.black, anchor: 'middle', ls: 5 })
    : text('乞うご期待', tuned.x + 18, tuned.y + 44, 32, { font: 'gothic', fill: C.black }) +
      text('STAY TUNED', tuned.x + tuned.w - 18, tuned.y + 43, 28, { font: 'heavy', fill: C.black, anchor: 'end', ls: 4 });
  const final =
    text('NEXT  //  EPISODE 04', M, 36, small, { font: 'mono', fill: C.orange }) +
    text('PREVIEW', W - M, 36, small, { font: 'mono', fill: C.orange, anchor: 'end' }) +
    blink(1, 0, `<rect x="${f1(W - M - width('PREVIEW', small, 'mono') - 18)}" y="26" width="10" height="10" fill="${C.red}"/>`) +
    text('第肆話', M, epY, wide ? 34 : 30, { font: 'mincho' }) +
    // It tears once a cycle, just after it is revealed (a glitch tears in the last 0.26 s of its own cycle).
    glitch(drawTitle, { x: M, y: tY - cap, w: titleW, h: cap }, { cycle: CYCLE, delay: 4 + 0.26 - CYCLE }) +
    typeIn +
    `<rect x="${tuned.x}" y="${f1(tuned.y)}" width="${tuned.w}" height="${tuned.h}" fill="${C.red}"/>` +
    sign +
    `<rect x="0" y="${H - 6}" width="${W}" height="1.5" fill="${C.ember}"/><rect x="0" y="${H - 8}" width="${wide ? 140 : 90}" height="5" fill="${C.red}"/>`;

  // The preview card.
  const yoSize = wide ? 150 : 116;
  const preview =
    full(C.black) +
    text('次回予告', M - 6, H / 2 + yoSize * 0.38, yoSize, { font: 'mincho', sx: 0.8 }) +
    text('NEXT EPISODE', W - M, H - 34, wide ? 34 : 26, { font: 'heavy', anchor: 'end', ls: 3 }) +
    text('PREVIEW', W - M, 36, small, { font: 'mono', fill: C.orange, anchor: 'end' });

  // The cuts: how a pull request goes, one word a cut.
  const CUTS = [['ISSUE', '課題', C.orange, C.black], ['BRANCH', '分岐', C.black, C.ink], ['REVIEW', '審査', C.red, C.black], ['MERGE', '統合', C.black, C.orange]];
  const CUT = 0.3;
  const cuts = CUTS.map(([word, kanji, bg, fg], i) => {
    const size = Math.min((H * 0.42) / CAP.heavy, fit(word, W - 2 * M - 40, 'heavy'));
    const card =
      full(bg) +
      text(word, W / 2, H / 2 + (CAP.heavy * size) / 2, size, { font: 'heavy', fill: fg, anchor: 'middle' }) +
      text(kanji, M, 52, 34, { font: 'gothic', fill: fg }) +
      text(`CUT ${String(i + 1).padStart(2, '0')}`, W - M, 40, small, { font: 'mono', fill: fg, anchor: 'end' });
    return shown([[1.6 + CUT * i, 1.6 + CUT * (i + 1)]], CYCLE, card);
  }).join('');

  return svg(W, H, final + shown([[0, 1.6]], CYCLE, preview) + cuts);
}

// ---------------------------------------------------------------- the stack board

const STACK = [
  ['言語', 'LANGUAGES', [['GO', 'main'], ['C# / .NET', 'second'], ['PYTHON'], ['TYPESCRIPT']]],
  ['通信', 'SERVICES', [['REST'], ['GRPC · PROTOBUF'], ['MTLS'], ['ASP.NET CORE'], ['CONSUL']]],
  ['データ', 'DATA', [['POSTGRESQL'], ['REDIS'], ['RABBITMQ'], ['MASSTRANSIT'], ['EF CORE']]],
  ['運用', 'OPS', [['DOCKER'], ['CI / CD'], ['OPENTELEMETRY'], ['PROMETHEUS'], ['GRAFANA'], ['PLAYWRIGHT']]],
];
const ROWS = Math.max(...STACK.map(([, , rows]) => rows.length));

/** One board panel: a tab, numbered rows with lamps, and a scan line sweeping down it. */
function board([jp, en, rows], x, y, w, n0, seed) {
  const t = tab(x, y, jp, en);
  const top = y + t.h / 2;
  const rowH = 38;
  const h = t.h / 2 + 12 + ROWS * rowH + 10;
  let out = frame(x, top, w, h) + t.svg;
  rows.forEach(([name, role], i) => {
    const ry = top + t.h / 2 + 12 + i * rowH;
    const base = ry + rowH / 2 + 8;
    const no = String(n0 + i).padStart(2, '0');
    if (role === 'main') out += `<rect x="${x + 6}" y="${ry + 3}" width="${w - 12}" height="${rowH - 6}" fill="${C.red}"/>`;
    out += text(no, x + 14, base - 1, 13, { font: 'mono', fill: role === 'main' ? C.ink : C.dim });
    out += text(name, x + 46, base, 22, { font: 'cond', fill: C.ink, maxWidth: w - 110 });
    if (role) {
      out += text(role === 'main' ? '主' : '副', x + w - 16, base, 20, { font: 'gothic', fill: role === 'main' ? C.ink : C.orange, anchor: 'end' });
    } else {
      const lamp = `<rect x="${x + w - 26}" y="${f1(base - 12)}" width="9" height="9" fill="${C.orange}"/>`;
      out += blink(0.7 + ((seed * 7 + i * 5) % 9) * 0.13, ((seed + i * 3) % 5) * 0.21, lamp);
    }
  });
  // The scan line: a hairline sweeping top to bottom, clipped to the panel.
  const id = fresh('c');
  def(`<clipPath id="${id}"><rect x="${x}" y="${top}" width="${w}" height="${h}"/></clipPath>`);
  out += `<g clip-path="url(#${id})">${film(`to{transform:translateY(${f1(h)}px)}`, 3.2, `<rect x="${x}" y="${top}" width="${w}" height="1.5" fill="${C.orange}" opacity=".6"/>`, -seed * 0.8)}</g>`;
  return { h: t.h / 2 + h, svg: out };
}

/** A waveform panel: two signals rolling left across a grid with plus marks. */
function scope(x, y, w, h) {
  const t = tab(x, y, '信号', 'SIGNAL');
  const top = y + t.h / 2;
  const ih = h - t.h / 2;
  let grid = '';
  for (let gx = x + 40; gx < x + w; gx += 40) for (let gy = top + 20; gy < top + ih; gy += 20) grid += `M${gx - 3} ${gy}h6M${gx} ${gy - 3}v6`;
  const wave = (amp, cycles, phase, mid) => {
    let d = '';
    for (let px = 0; px <= 2 * w; px += 4) {
      const a = (px / w) * Math.PI * 2;
      const v = Math.sin(a * cycles + phase) * 0.7 + Math.sin(a * cycles * 3 + phase * 2) * 0.3;
      d += `${px ? 'L' : 'M'}${f1(x + px)} ${f1(mid + v * amp)}`;
    }
    return d;
  };
  const id = fresh('c');
  def(`<clipPath id="${id}"><rect x="${x + 2}" y="${top + 2}" width="${w - 4}" height="${ih - 4}"/></clipPath>`);
  const mid = top + ih / 2 + 6;
  const roll = (d, color, dur) => film(`to{transform:translateX(${-w}px)}`, dur, `<path d="${d}" fill="none" stroke="${color}" stroke-width="2"/>`);
  return (
    frame(x, top, w, ih) +
    `<path d="${grid}" fill="none" stroke="${C.ember}" stroke-width="1.2"/>` +
    `<g clip-path="url(#${id})">${roll(wave(ih * 0.28, 3, 0, mid), C.orange, 6)}${roll(wave(ih * 0.18, 5, 1.3, mid), C.red, 4.2)}</g>` +
    t.svg +
    // The channel key sits on the top border, out of the waves' way.
    `<rect x="${x + w - 150}" y="${top - 9}" width="136" height="18" fill="${C.black}"/>` +
    `<rect x="${x + w - 142}" y="${top - 4}" width="8" height="8" fill="${C.orange}"/>` +
    text('CH-01', x + w - 128, top + 4.5, 12, { font: 'mono', fill: C.orange }) +
    `<rect x="${x + w - 76}" y="${top - 4}" width="8" height="8" fill="${C.red}"/>` +
    text('CH-02', x + w - 62, top + 4.5, 12, { font: 'mono', fill: C.red })
  );
}

function stack(W) {
  const wide = W === WIDE;
  const M = wide ? 36 : 24;
  const gap = wide ? 16 : 12;
  const cols = wide ? 4 : 2;
  const pw = (W - 2 * M - gap * (cols - 1)) / cols;
  let body = '';
  let y = 24;
  let n = 1;
  let rowH = 0;
  STACK.forEach((group, i) => {
    const col = i % cols;
    if (col === 0 && i) {
      y += rowH + gap + 8;
      rowH = 0;
    }
    const b = board(group, M + col * (pw + gap), y, pw, n, i);
    n += group[2].length;
    rowH = Math.max(rowH, b.h);
    body += b.svg;
  });
  y += rowH + gap + 8;
  const sh = wide ? 110 : 100;
  body += scope(M, y, W - 2 * M, sh);
  return svg(W, y + sh + 20, body);
}

// ---------------------------------------------------------------- the end card

function outro(W) {
  const wide = W === WIDE;
  const M = wide ? 36 : 24;
  const H = wide ? 210 : 180;
  const size = wide ? 108 : 84;
  const y = H - 58;
  const thanks = 'THANKS FOR STOPPING BY';
  const small = wide ? 14 : 12;
  const body =
    text('つづく', M, y, size, { font: 'mincho', sx: 0.8 }) +
    text('TO BE CONTINUED', W - M, y - (wide ? 40 : 34), wide ? 30 : 24, { font: 'heavy', anchor: 'end', ls: 2 }) +
    text(thanks, W - M, y - 4, small, { font: 'mono', fill: C.orange, anchor: 'end' }) +
    blink(1, 0, `<rect x="${f1(W - M - width(thanks, small, 'mono') - 18)}" y="${f1(y - 13)}" width="10" height="10" fill="${C.red}"/>`) +
    hazard(0, H - 34, W, 12) +
    `<rect x="0" y="${H - 18}" width="${W}" height="18" fill="${C.red}"/>` +
    streak(H - 44, wide ? 360 : 220, 3, 5.4, 1.8, W);
  return svg(W, H, body);
}

// ---------------------------------------------------------------- write

const PIECES = {
  hero,
  about: (W) => titleCard('第弐話', 'ABOUT', '概要', 'FILE 02  //  ABOUT', W, { seed: 0 }),
  'how-i-work': (W) => titleCard('第参話', 'HOW I WORK', '流儀', 'FILE 03  //  METHOD', W, { seed: 1 }),
  directives,
  scanner,
  stack,
  next: nextEpisode,
  outro,
};
const out = new URL('./assets/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
for (const [name, draw] of Object.entries(PIECES)) {
  for (const [W, suffix] of [[WIDE, ''], [NARROW, '-narrow']]) {
    const file = `${name}${suffix}.svg`;
    const content = draw(W);
    writeFileSync(out + file, content);
    console.log(`assets/${file.padEnd(24)} ${(content.length / 1024).toFixed(0)} KB`);
  }
}
