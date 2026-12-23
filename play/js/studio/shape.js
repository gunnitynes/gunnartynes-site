// Shape: draw how the song should rise and fall, and it is arranged to follow the line. For every four bars there is
// the height you drew; a path through the song is found that has that much in it there and still goes on as naturally
// as it can (the same notes, whole phrases, not jumping about for nothing), and then musicians are left out, or asked
// in from elsewhere in the song, until it is as full as the line says. The answer is written as ordinary pieces on the
// Stems lanes: everything can be moved, cut and undone afterwards. Where nothing was drawn, nothing is touched.
import { srcBar } from './core.js';
import { cos } from './features.js';
import { h } from '../lib/util.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
/** Who leaves first when it grows quiet (the higher, the sooner), and so who comes in last when it builds. */
const LEAVES = { rhythm: 6, bass: 5, other: 4, guitar: 3.5, synth: 3, strings: 2, keys: 1.5, voice: 1 };
const rnd = (seed, a, b) => { const x = Math.sin(seed * 91.7 + a * 12.9898 + b * 78.233) * 43758.5453; return x - Math.floor(x); };

export class Shape extends EventTarget {
  constructor(S) {
    super(); this.S = S; const { song } = S; this.cb = song.barsPerCell; this.n = song.numCells;
    this.stems = song.stems.filter((s) => !s.voice && !s.chair);
    this.on = this.stems.map((st) => st.cells.map((c) => !!c && c.rms > -45)); this.pow = this.stems.map((st) => st.cells.map((c) => (c ? 10 ** ((c.rms ?? -90) / 10) : 0)));
    const all = Array.from({ length: this.n }, (_, c) => this.stems.map((_, i) => i).filter((i) => this.on[i][c]));
    this.maxN = Math.max(1, ...all.map((a) => a.length)); const db = all.map((a, c) => this.db(a.map((i) => this.pow[i][c]))).filter((v) => v > -80); this.hi = Math.max(...db, -20); this.lo = Math.min(this.hi - 14, ...db);
    this.all = all; this.e = all.map((a, c) => this.full(a.map((i) => this.pow[i][c])));
  }
  db(p) { const s = p.reduce((a, v) => a + v, 0); return s > 0 ? 10 * Math.log10(s) : -99; }
  /** How full it is, 0 to 1: how many play, and how loud they are together. */
  full(p) { return p.length ? clamp(0.55 * (p.length / this.maxN) + 0.45 * ((this.db(p) - this.lo) / (this.hi - this.lo)), 0.03, 1) : 0; }
  get blocks() { return Math.ceil(this.S.seq.arr.bars / this.cb); }
  get v() { return this.S.seq.arr.shape?.v || []; }
  get drawn() { return this.v.some((x) => x != null); }
  /** How full block t of the arrangement is now, as it stands. */
  now(t) { const cl = this.at(t); if (!cl) return 0; const c = Math.floor(srcBar(cl, t * this.cb - cl.start, this.S.song.numBars).bar / this.cb); return this.full(this.all[c].filter((i) => !cl.mute?.includes(this.stems[i].id)).map((i) => this.pow[i][c])); }
  at(t) { const b = t * this.cb; return this.S.seq.arr.clips.find((c) => c.lane === 'band' && b >= c.start && b < c.start + c.len); }
  srcCell(t) { if (t < 0 || t >= this.blocks) return null; const cl = this.at(t); return cl ? Math.floor(srcBar(cl, t * this.cb - cl.start, this.S.song.numBars).bar / this.cb) : null; }
  chroma(c) { this.ch ??= []; if (this.ch[c]) return this.ch[c]; const o = new Array(12).fill(0); this.stems.forEach((_, i) => { this.stemChroma(i, c)?.forEach((v, k) => { o[k] += v; }); }); return (this.ch[c] = o); }
  stemChroma(i, c) { const rows = this.S.feat?.stems[this.stems[i].id]; if (!rows) return null; const o = new Array(12).fill(0); let any = false; for (let b = c * this.cb; b < (c + 1) * this.cb; b++) { const x = rows[b]; if (!x || x.d < -48) continue; const w = 10 ** (x.d / 20) * Math.max(0, 1 - x.n / 70); any = true; x.c.forEach((v, k) => { o[k] += v * w; }); } return any ? o : null; }

  /** The line between two places (bars, 0–1 heights) was drawn. */
  draw(b0, y0, b1, y1) {
    const q = this.S.seq, n = this.blocks, sh = (q.arr.shape ??= { v: [], seed: 1 }); if (b1 < b0) [b0, y0, b1, y1] = [b1, y1, b0, y0];
    const t0 = clamp(Math.floor(b0 / this.cb), 0, n - 1), t1 = clamp(Math.floor(b1 / this.cb), 0, n - 1); let ch = false;
    for (let t = t0; t <= t1; t++) { const u = b1 - b0 < 0.01 ? 1 : clamp(((t + 0.5) * this.cb - b0) / (b1 - b0), 0, 1), y = +clamp(t0 === t1 ? y1 : y0 + (y1 - y0) * u, 0, 1).toFixed(3); if (sh.v[t] !== y) { sh.v[t] = y; ch = true; } }
    if (ch) this.solve(t0, t1);
  }
  /** A whole line at once. f(0…1) → height. */
  whole(f) { const q = this.S.seq, n = this.blocks; q.snapshot(); q.arr.shape = { v: Array.from({ length: n }, (_, t) => +clamp(f(n > 1 ? t / (n - 1) : 0), 0, 1).toFixed(3)), seed: 1 + Math.floor(Math.random() * 1e4) }; this.solve(0, n - 1); }
  again() { const q = this.S.seq; if (!this.drawn) return; q.snapshot(); q.arr.shape = { ...q.arr.shape, v: [...this.v], seed: (q.arr.shape.seed || 1) + 1 }; this.solve(0, this.blocks - 1); }
  /** Take the line away: where it was drawn, the song is as it was written. */
  clear() {
    const q = this.S.seq, { song } = this.S, N = song.numBars; if (!this.drawn) return; q.snapshot();
    const name = (b) => song.sections.find((s) => b >= s.startCell * this.cb && b < s.endCell * this.cb)?.name || '';
    this.v.forEach((y, t) => { if (y == null || t >= this.blocks) return; const start = t * this.cb, len = Math.min(this.cb, q.arr.bars - start); this.wipe(start, len); q.arr.clips = this.cut('band', start, len); if (start < N) this.lay([{ lane: 'band', start, len: Math.min(len, N - start), src: start, name: name(start) }]); });
    delete q.arr.shape; this.join(); q.changed(); this.emit();
  }
  cut(lane, start, len) { if (len <= 0) return this.S.seq.arr.clips; const q = this.S.seq, tmp = q.place({ lane, start, len, src: 0 }); return q.arr.clips.filter((c) => c !== tmp); }
  /** Only the pieces the line itself put on the stems' lanes. */
  wipe(start, len) { const q = this.S.seq, mine = q.arr.clips.filter((c) => c.shape && c.lane !== 'band' && c.start < start + len && c.start + c.len > start); for (const c of mine) { q.arr.clips = q.arr.clips.filter((x) => x !== c); if (c.start < start) q.arr.clips.push({ ...c, id: q.uid++, len: start - c.start }); const z = c.start + c.len, e = start + len; if (z > e) q.arr.clips.push({ ...c, id: q.uid++, start: e, len: z - e, src: c.src + (e - c.start) }); } }
  lay(list) { for (const c of list) this.S.seq.place(c); }

  /** Arrange blocks t0…t1 after the line; the blocks around them stay, and are listened to. */
  solve(t0, t1) {
    const { S, cb, n } = this, q = S.seq, N = S.song.numBars, sh = q.arr.shape, V = sh.v, seed = sh.seed || 1;
    let a = t0; while (a <= t1) {
      if (V[a] == null) { a++; continue; } let z = a; while (z < t1 && V[z + 1] != null) z++;
      const before = this.srcCell(a - 1), after = this.srcCell(z + 1), path = this.path(a, z, before, after, seed); let prev = {};
      for (let t = a; t <= z; t++) {
        const c = path[t - a], start = t * cb, len = Math.min(cb, q.arr.bars - start), { mute, add } = this.fill(c, V[t], t, seed, prev); this.wipe(start, len);
        this.lay([{ lane: 'band', start, len: Math.min(len, N - c * cb), src: c * cb, name: S.song.sections.find((s) => c >= s.startCell && c < s.endCell)?.name || '', shape: 1, ...(mute.length ? { mute } : {}) }]);
        prev = {}; for (const [i, k] of add) { prev[i] = k; this.lay([{ lane: 'stem:' + this.stems[i].id, start, len, src: k * cb, name: `${k * cb + 1}`, shape: 1 }]); }
      }
      a = z + 1;
    }
    this.join(); q.changed(); this.emit();
  }
  /** The way through the song: which four bars of it to play at each block. */
  path(a, z, before, after, seed) {
    const { n, e } = this, V = this.v, cells = e.map((x, c) => (this.all[c].length ? c : -1)).filter((c) => c >= 0);
    const step = (p, c, t) => { if (p == null || c === p + 1) return 0; const x = this.chroma(Math.min(n - 1, p + 1)), y = this.chroma(c), same = this.S.feat ? cos(x, y) : 0.6; return 0.22 + (1 - same) * 0.7 + (t % 2 ? 0.22 : 0) + (c === p ? 0.12 : 0); };
    // full enough by itself is best; too full is easily thinned out, too empty is hard to fill
    const here = (t, c) => { const d = V[t] - e[c]; return (d > 0 ? 2.6 : 0.7) * d * d + (c === t ? 0 : 0.06) + 0.16 * rnd(seed, t, c) * (seed > 1 ? 1 : 0.3); };
    let cost = cells.map((c) => here(a, c) + step(before, c, a)); const back = [];
    for (let t = a + 1; t <= z; t++) { const from = []; cost = cells.map((c, j) => { let b = 0, bv = 1e9; cells.forEach((p, i) => { const v = cost[i] + step(p, c, t); if (v < bv) { bv = v; b = i; } }); from[j] = b; return bv + here(t, c); }); back.push(from); }
    if (after != null) cost = cost.map((v, i) => v + step(cells[i], after, z + 1));
    let k = cost.indexOf(Math.min(...cost)); const out = [cells[k]]; for (let i = back.length - 1; i >= 0; i--) { k = back[i][k]; out.unshift(cells[k]); } return out;
  }
  /** Who rests, and who is asked in, so that cell c is as full as `want`. */
  fill(c, want, t, seed, prev) {
    const q = this.S.seq, P = this.S.params, lanes = q.arr.own || {}; let on = [...this.all[c]]; const e = (l) => this.full(l.map((x) => (Array.isArray(x) ? this.pow[x[0]][x[1]] : this.pow[x][c])));
    if (want <= 0.02) return { mute: this.stems.map((s) => s.id), add: [] };
    const phrase = Math.floor(t / 4), order = (i) => (LEAVES[this.stems[i].group] ?? 4) + rnd(seed, i, phrase * 0.13) * 1.6;   // the same people for a phrase or so, not others every four bars
    const out = [], leave = [...on].sort((x, y) => order(y) - order(x));
    while (on.length > 1 && e(on) > want + 0.05) { const i = leave.shift(), rest = on.filter((x) => x !== i); if (want - e(rest) > e(on) - want) break; out.push(i); on = rest; }
    const add = []; if (e(on) < want - 0.05 && !out.length) {
      const sum = this.chroma(c), start = t * this.cb, busy = (i) => lanes[this.stems[i].id] || P.get(`band.${this.stems[i].id}.mute`) || q.arr.clips.some((k) => k.lane === 'stem:' + this.stems[i].id && !k.shape && k.start < start + this.cb && k.start + k.len > start);
      const best = (i) => { const st = this.stems[i], drum = st.group === 'rhythm', top = Math.max(...st.cells.map((x) => x?.rms ?? -99)); let b = -1, bv = drum || !this.S.feat ? 0.2 : 0.62; for (let k = 0; k < this.n; k++) { if (!this.on[i][k]) continue; const ch = drum ? null : this.stemChroma(i, k), v = (ch ? cos(ch, sum) : 0.5) + (prev[i] === k - 1 ? 0.3 : 0) - (top - st.cells[k].rms) * 0.012 - (Math.abs(k - c) * 0.1) / this.n; if (v > bv) { bv = v; b = k; } } return b; };
      const cand = this.stems.map((_, i) => i).filter((i) => !on.includes(i) && !busy(i)).sort((x, y) => (prev[y] != null) - (prev[x] != null) || order(x) - order(y));
      let l = [...on]; for (const i of cand) { if (add.length >= 7 || e(l) >= want - 0.03) break; const k = best(i); if (k < 0) continue; l = [...l, [i, k]]; add.push([i, k]); }
    }
    return { mute: out.map((i) => this.stems[i].id), add };
  }
  /** Pieces that simply go on become one piece. */
  join() {
    const q = this.S.seq, N = this.S.song.numBars, by = {}; for (const c of q.arr.clips) if (c.src !== undefined && (c.shape || c.lane === 'band')) (by[c.lane] ??= []).push(c);
    const plain = (c) => !c.loop && !c.fx && !c.mut && !c.gen, gone = new Set();
    for (const l of Object.values(by)) { l.sort((a, b) => a.start - b.start); let p = null; for (const c of l) { if (p && plain(p) && plain(c) && !!p.shape === !!c.shape && p.start + p.len === c.start && p.src + p.len === c.src && c.src < N && (p.mute || []).join() === (c.mute || []).join() && (p.name || '') === (c.name || '')) { p.len += c.len; gone.add(c); } else p = c; } }
    q.arr.clips = q.arr.clips.filter((c) => !gone.has(c) && !(c.lane === 'band' && c.start >= q.arr.bars && c.src >= N && !c.loop));   // (what hung over the end of the song goes too)
  }
  emit() { this.dispatchEvent(new Event('change')); }
}

export const LINES = [
  ['Rise', 'M2 14C10 14 12 4 22 3', (u) => 0.08 + 0.92 * u ** 1.4],
  ['Arch', 'M2 14C7 14 7 3 12 3s5 11 10 11', (u) => 0.1 + 0.9 * Math.sin(Math.PI * Math.min(1, u * 1.02)) ** 1.5],
  ['Waves', 'M2 13c3 0 3-7 6-7s3 7 5 7 3-10 9-10', (u) => 0.12 + (0.38 + 0.5 * u) * (0.5 - 0.5 * Math.cos(u * Math.PI * 7))],
  ['Drop', 'M2 12 11 5v9h2V3h9', (u) => (u < 0.42 ? 0.2 + 1.35 * u : u < 0.5 ? 0.06 : u < 0.82 ? 1 : 1 - (u - 0.82) * 4.6)],
];
/** A row of ready lines, another way through, and back to the song as written. */
export function shapeButtons(S, cls = 'pill') {
  const sh = S.shape, svg = (d) => { const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', '0 0 24 17'); s.setAttribute('class', 'sh-i'); p.setAttribute('d', d); s.append(p); return s; };
  const go = (fn) => () => { if (S.seq.mode !== 'song') S.seq.setMode('song'); fn(); };
  const lines = LINES.map(([n, d, f]) => h('button', { type: 'button', class: cls + ' sh-l', title: `${n}: arrange the whole song after this line`, onclick: go(() => sh.whole(f)) }, svg(d), h('span', {}, n)));
  const again = h('button', { type: 'button', class: cls, title: 'The same line, another way through the song', onclick: go(() => sh.again()) }, 'Another way'), back = h('button', { type: 'button', class: cls, title: 'Take the line away: the song as it was written', onclick: go(() => sh.clear()) }, 'As written');
  const show = () => { again.disabled = back.disabled = !sh.drawn; }; S.seq.addEventListener('change', show); show();
  return h('div', { class: 'sh-row' }, ...lines, again, back);
}
/** The surface the line is drawn on. xOf/barOf: how bars lie across it. */
export function shapeField(S, el, { xOf, barOf, top = 6, say = '' }) {
  const sh = S.shape, cv = h('canvas'), g = cv.getContext('2d'); el.append(cv); let W = 0, H = 0, p = null, hov = null;
  new ResizeObserver(() => { const r = el.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; cv.width = Math.max(1, W * d); cv.height = Math.max(1, H * d); cv.style.width = W + 'px'; cv.style.height = H + 'px'; g.setTransform(d, 0, 0, d, 0, 0); }).observe(el);
  const at = (e) => { const r = el.getBoundingClientRect(); return [clamp(barOf(e.clientX - r.left), 0, S.seq.arr.bars - 0.01), clamp(1 - (e.clientY - r.top - top) / (H - top - 3), 0, 1)]; };
  el.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch { /* fine */ } if (S.seq.mode !== 'song') S.seq.setMode('song'); S.seq.snapshot(); p = { id: e.pointerId, at: at(e) }; sh.draw(...p.at, ...p.at); });
  el.addEventListener('pointermove', (e) => { const a = at(e); hov = e.pointerType === 'mouse' ? a : null; if (p?.id !== e.pointerId) return; if (Math.abs(a[0] - p.at[0]) < 0.6 && Math.abs(a[1] - p.at[1]) < 0.02) return; sh.draw(...p.at, ...a); p.at = a; });
  for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, (e) => { if (p?.id === e.pointerId) p = null; }); el.addEventListener('pointerleave', () => { hov = null; });
  return { draw() {
    if (!W) return; const cb = sh.cb, n = sh.blocks, Y = (v) => top + (1 - v) * (H - top - 3), V = sh.v; g.clearRect(0, 0, W, H);
    for (let t = 0; t < n; t++) { const x = xOf(t * cb), w = xOf(Math.min(S.seq.arr.bars, (t + 1) * cb)) - x; if (x > W || x + w < 0) continue; const y = Y(sh.now(t)); g.fillStyle = V[t] != null ? '#e8a838' : '#4a4e48'; g.fillRect(x + 0.5, y, Math.max(1, w - 1), H - y); }
    g.strokeStyle = '#f7f5ee'; g.lineWidth = 3; g.lineJoin = 'round'; let open = false; g.beginPath();
    for (let t = 0; t < n; t++) { if (V[t] == null) { open = false; continue; } const x0 = xOf(t * cb), x1 = xOf(Math.min(S.seq.arr.bars, (t + 1) * cb)), y = Y(V[t]); if (!open) { g.moveTo(x0, y); open = true; } g.lineTo((x0 + x1) / 2, y); if (V[t + 1] == null) g.lineTo(x1, y); } g.stroke();
    if (!sh.drawn && say) { g.font = '11px "DIN Alternate", Barlow, "Arial Narrow", sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'center'; const tw = g.measureText(say).width + 16; g.fillStyle = '#12130fd0'; g.fillRect(W / 2 - tw / 2, top + 3, tw, 18); g.fillStyle = '#f7f5ee'; g.fillText(say, W / 2, top + 12); g.textAlign = 'left'; }
    if (hov && !p) { g.fillStyle = '#e8a838'; g.beginPath(); g.arc(xOf(hov[0]), Y(hov[1]), 3, 0, 7); g.fill(); }
    if (S.seq.mode === 'song') { const x = xOf(S.seq.tl(S.seq.nowBeat()) / S.song.beatsPerBar); g.fillStyle = S.seq.rec ? '#d94e28' : '#f7f5ee'; g.fillRect(x - 0.75, 0, 1.5, H); }
  } };
}
