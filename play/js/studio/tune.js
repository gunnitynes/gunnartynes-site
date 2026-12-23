// What fits the song, now. The song's notes were measured bar by bar (features.json); from them, for every four bars,
// comes the scale the band is in (a song may move) and the notes it is playing just then. The keyboard marks them, the
// phone's pads are laid out from them, and "Only what fits" bends every key to the nearest one.
// An instrument made from a slice is tuned: the slice's own pitch is found, so that C sounds as a C.
import { srcBar } from './core.js';

export const NOTE = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
/** Notes are spelled as the key spells them: D♭ in B♭ minor, C♯ in B major. */
const FLAT = new Set([1, 3, 5, 8, 10]), FLATS = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'], SHARPS = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const MAJN = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'], MINN = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'];
// how much each step of a key is heard in it (Krumhansl and Kessler): tells a major key from the minor one with the same notes
const MAJP = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], MINP = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
const like = (c, p, r) => { const mc = c.reduce((a, v) => a + v, 0) / 12, mp = p.reduce((a, v) => a + v, 0) / 12; let d = 0, x = 0, y = 0; for (let i = 0; i < 12; i++) { const u = c[(i + r) % 12] - mc, v = p[i] - mp; d += u * v; x += u * u; y += v * v; } return d / Math.sqrt(x * y || 1); };
const MAJOR = [0, 2, 4, 5, 7, 9, 11], mod = (n) => ((n % 12) + 12) % 12;

/** The song's scales, one for every cell: { set: the major scale's root (0–11), c: the band's pitch classes there }. */
export function scalesOf(feat, song) {
  const cb = song.barsPerCell, n = song.numCells, cells = [];
  for (let c = 0; c < n; c++) {
    const sum = new Array(12).fill(0);
    for (const rows of Object.values(feat.stems)) for (let b = c * cb; b < (c + 1) * cb; b++) {
      const x = rows[b]; if (!x || x.d < -45) continue;
      const w = 10 ** (x.d / 20) * Math.max(0, 1 - x.n / 60), pk = Math.max(...x.c) || 1;   // drums say nothing about the key
      x.c.forEach((v, i) => { sum[i] += w * Math.max(0, v / pk - 0.12); });
    }
    const t = sum.reduce((a, v) => a + v, 0); cells.push(t > 1e-5 ? sum.map((v) => v / t) : null);
  }
  // the best path through the twelve scales: changing costs something, so a passing note does not move the key
  const fit = (c, k) => (c ? MAJOR.reduce((a, d) => a + c[mod(k + d)], 0) : 0.5), MOVE = 0.45, back = [];
  let cost = Array.from({ length: 12 }, (_, k) => -fit(cells[0], k));
  for (let c = 1; c < n; c++) {
    let best = 0; for (let k = 1; k < 12; k++) if (cost[k] < cost[best]) best = k;
    const from = []; cost = cost.map((v, k) => { const stay = v <= cost[best] + MOVE; from.push(stay ? k : best); return (stay ? v : cost[best] + MOVE) - fit(cells[c], k); }); back.push(from);
  }
  let k = cost.indexOf(Math.min(...cost)); const path = [k]; for (let c = n - 2; c >= 0; c--) { k = back[c][k]; path.unshift(k); }
  const out = path.map((set, c) => ({ set, c: cells[c] }));   // all: the notes of the whole stretch in this scale, so that a hand can stay where it is while it lasts
  for (let a = 0; a < n;) { let z = a; while (z < n && path[z] === path[a]) z++; const all = new Array(12).fill(0); for (let c = a; c < z; c++) cells[c]?.forEach((v, i) => { all[i] += v; }); for (let c = a; c < z; c++) out[c].all = all; a = z; }
  return out;
}

export class Tune extends EventTarget {
  constructor(S) { super(); this.S = S; this.cells = null; this.key = ''; }
  ready() { if (this.S.feat) this.cells = scalesOf(this.S.feat, this.S.song); this.tick(); }
  /** Which bar of the song the band is on. */
  songBar() {
    const S = this.S, q = S.seq, p = S.player, bpb = S.song.beatsPerBar, N = S.song.numBars;
    if (q.mode !== 'song') return Math.max(0, Math.floor(q.nowBeat() / bpb)) % N;
    const bar = Math.floor(q.tl(q.nowBeat() + (p.playing ? 0.05 : 0)) / bpb), cl = q.arr.clips.find((c) => c.lane === 'band' && bar >= c.start && bar < c.start + c.len);
    return cl ? srcBar(cl, bar - cl.start, N).bar : bar % N;
  }
  /** Now: { scale, five, now } as sets of pitch classes (what sounds, the song's own key change included), and the key's name. */
  get here() {
    if (!this.cells) return null; const i = Math.floor(this.songBar() / this.S.song.barsPerCell), semis = this.S.player.semis || 0, k = `${i}:${semis}`;
    if (this.hk === k) return this.h; this.hk = k;
    const x = this.cells[i] || this.cells[0], c = new Array(12).fill(0);
    for (const [j, w] of [[i, 1], [i + 1, 0.35], [i - 1, 0.35]]) this.cells[j]?.c?.forEach((v, n) => { c[n] += v * w; });
    const scale = MAJOR.map((d) => mod(x.set + d)), al = x.all, by = [...scale].sort((a, b) => c[b] - c[a]), sum = (a) => a.reduce((t, n) => t + al[n], 0),
      // five notes with no semitone between them, so that nothing you press grates: of the three such sets inside the scale, the one the band plays most
      most = [0, 5, 7].map((d) => [0, 2, 4, 7, 9].map((n) => mod(x.set + d + n))).sort((a, b) => sum(b) - sum(a))[0], up = (a) => a.map((n) => mod(n + semis));
    const minor = mod(x.set + 9), root = like(al, MINP, minor) >= like(al, MAJP, x.set) ? minor : x.set, top = c[by[0]] || 1;
    this.h = { scale: new Set(up(scale)), names: FLAT.has(mod(x.set + semis)) ? FLATS : SHARPS, five: up(most).sort((a, b) => a - b), now: new Set(up(by.filter((n) => c[n] > top * 0.42).slice(0, 4))), root: mod(root + semis), name: `${(root === minor ? MINN : MAJN)[mod(root + semis)]} ${root === minor ? 'minor' : 'major'}` };
    return this.h;
  }
  /** How far what an instrument sounds lies from the key that is pressed (0 when it is tuned); null: it has no pitch. */
  offset(slot) { const s = this.S.slots[slot]; return s?.pcOff ? s.pcOff() : 0; }
  fits(slot, note, which = 'scale') { const h = this.here, o = this.offset(slot); if (!h || o === null) return true; const pc = mod(Math.round(note + o)); return which === 'now' ? h.now.has(pc) : h.scale.has(pc); }
  /** The nearest key that fits (downwards when two are as near). */
  snap(slot, note) { for (const d of [0, -1, 1, -2, 2]) if (this.fits(slot, note + d)) return note + d; return note; }
  /** Call now and then: says when what fits has changed. */
  tick() { const h = this.here; if (!h) return; if (h !== this.last) { this.last = h; this.dispatchEvent(new Event('change')); } }
}

/** The pitch of a slice as a (fractional) MIDI note, or null when it has none: several looks across it, and what most of them say. */
export function pitchOf(sl) {
  const n = 2048, step = 2, len = sl.L.length, sr = sl.sr / step, got = [];
  for (let k = 0; k < 9; k++) {
    const s0 = Math.floor((len - n * step) * (0.08 + 0.09 * k)); if (s0 < 0) { if (len < 1400) return null; }
    const x = new Float32Array(n); let e = 0; for (let i = 0; i < n; i++) { const j = Math.max(0, s0) + i * step; x[i] = j + 1 < len ? (sl.L[j] + sl.R[j] + sl.L[j + 1] + sl.R[j + 1]) / 4 : 0; e += x[i] * x[i]; }
    if (Math.sqrt(e / n) < 0.0015) continue; const p = period(x, sr); if (p) got.push(p); if (s0 < 0) break;
  }
  if (!got.length) return null;
  // the pitch class most of them agree on (an octave out does not matter here)
  let best = null; for (const [m] of got) { const near = got.filter(([o]) => Math.abs(((o - m + 18) % 12 + 12) % 12 - 6) < 0.6), w = near.reduce((a, [, c]) => a + c, 0); if (!best || w > best.w) best = { m, w, near }; }
  if (best.near.length < Math.max(1, Math.ceil(got.length * 0.5))) return null;
  return best.m + best.near.reduce((a, [o]) => a + (((o - best.m + 18) % 12 + 12) % 12 - 6), 0) / best.near.length;
}
function period(x, sr) {
  const n = x.length, W = n >> 1, lo = Math.floor(sr / 1100), hi = Math.min(W - 2, Math.ceil(sr / 45)), r = new Float32Array(hi + 2); let m = 0; for (const v of x) m += v / n; for (let i = 0; i < n; i++) x[i] -= m;
  let e0 = 0; for (let i = 0; i < W; i++) e0 += x[i] * x[i]; if (e0 < 1e-7) return null; let e1 = 0; for (let i = lo; i < lo + W; i++) e1 += x[i] * x[i];
  let top = 0; for (let L = lo; L <= hi + 1; L++) { let s = 0; for (let i = 0; i < W; i++) s += x[i] * x[i + L]; r[L] = s / Math.sqrt(e0 * e1 + 1e-12); if (r[L] > top) top = r[L]; e1 += (x[L + W] || 0) ** 2 - x[L] ** 2; }
  if (top < 0.82) return null;
  for (let L = lo + 1; L <= hi; L++) if (r[L] > top * 0.93 && r[L] >= r[L - 1] && r[L] >= r[L + 1]) { const a = r[L - 1], b = r[L], c = r[L + 1], d = (a - c) / (2 * (a - 2 * b + c) || 1); return [69 + 12 * Math.log2(sr / (L + (Math.abs(d) < 1 ? d : 0)) / 440), top]; }
  return null;
}
/** Work made before instruments were tuned keeps sounding as it did: its notes were chosen by ear. */
export function asWritten(S, d, n) { if (d.tuned) return; const used = JSON.stringify(d.seq?.vars || {}); for (let i = 1; i <= n; i++) if (used.includes(`"slot":${i},`) || used.includes(`"slot":${i}}`)) S.params.set(`f${i}.fit`, false, { by: 'load' }); }
/** Where a sampler's root goes so that its keys are true: the note, near middle C, at which the slice sounds as it was recorded. */
export const rootFor = (pitch) => (pitch === null ? 60 : 60 + (((pitch - 60 + 6) % 12 + 12) % 12) - 6);
/** The strongest pitch class of a stretch of a stem, by the song's measurements; null when it is mostly noise. */
export function stemPc(feat, src, cb) {
  const rows = feat?.stems[src?.stemId]; if (!rows) return null; const c = new Array(12).fill(0); let noise = 0, w = 0;
  for (let b = src.a * cb; b < src.b * cb; b++) { const x = rows[b]; if (!x || x.d < -48) continue; const g = 10 ** (x.d / 20); x.c.forEach((v, i) => { c[i] += v * g; }); noise += x.n * g; w += g; }
  if (!w || noise / w > 55) return null; return c.indexOf(Math.max(...c));
}
