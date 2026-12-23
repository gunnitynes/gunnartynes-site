// How a dot of the Atlas sounds. A voice is one bar (or a slice of it) going round for as long as it is held. Each
// round is a source of its own, faded in where the one before fades out, so nothing ever jumps from its end back to
// its beginning; over the rounds lies one envelope. All dots share a tone filter, a level and two sends.
import { onTick } from '../lib/ticker.js';

const scale = (lo, hi) => (v) => lo * (hi / lo) ** v;
export const envTimes = { a: scale(0.004, 2), d: scale(0.01, 3), r: scale(0.02, 6) };
export const ms = (t) => (t < 0.1 ? `${Math.round(t * 1000)}ms` : t < 1 ? `${Math.round(t * 100) * 10}ms` : `${t.toFixed(1)}s`);
const IN = Float32Array.from({ length: 33 }, (_, i) => Math.sin((i / 32) * Math.PI / 2)), OUT = Float32Array.from(IN).reverse(); OUT[32] = 0;
const FI = 0.005, FO = 0.016, AHEAD = 0.35;   // a round comes in quickly (its attack stays) and leaves a little slower

export class AtlasVoices {
  constructor(S) {
    this.S = S; const c = S.ctx, P = S.params, g = (v = 1) => { const n = c.createGain(); n.gain.value = v; return n; }, t = () => c.currentTime;
    this.want = []; this.voices = []; this.shelf = new Map(); this.bufs = new Map(); this.busy = new Map(); this.line = []; this.warm = false; this.onready = null;
    this.in = g(); const lp = c.createBiquadFilter(), hp = c.createBiquadFilter(), lv = g(), rev = g(0), dly = g(0); lp.type = 'lowpass'; lp.frequency.value = 20000; lp.Q.value = 0.6; hp.type = 'highpass'; hp.frequency.value = 18; hp.Q.value = 0.6;
    this.in.connect(lp).connect(hp).connect(lv).connect(S.strips.band.input); lv.connect(rev).connect(S.engine.revIn); lv.connect(dly).connect(S.engine.dlyIn);
    for (const [k, v] of Object.entries({ a: 0.25, d: 0.5, s: 1, r: 0.4, len: 1, sync: true, retrig: false, reverse: false, hold: false, voices: 1, pitch: 0 })) P.define('atlas.' + k, v);
    P.define('atlas.tone', 0, (v) => { lp.frequency.setTargetAtTime(20000 * 0.012 ** Math.max(0, -v), t(), 0.04); hp.frequency.setTargetAtTime(18 * 220 ** Math.max(0, v), t(), 0.04); });
    P.define('atlas.level', 0.8, (v) => lv.gain.setTargetAtTime(v * v * 1.5625, t(), 0.03));
    P.define('atlas.space', 0, (v) => rev.gain.setTargetAtTime(v * v, t(), 0.04)); P.define('atlas.echo', 0, (v) => dly.gain.setTargetAtTime(v * v, t(), 0.04));
    // what changes the sound itself is heard at once: the held dots come in again, across a short fade
    P.on(({ path }) => { if (/^atlas\.(len|sync|retrig|reverse|pitch)$/.test(path)) { clearTimeout(this.ag); this.ag = setTimeout(() => this.again(), 70); } });
    S.player.on('seek', () => this.again()); S.player.on('transport', () => this.again()); S.player.on('tempo', () => this.again());
    onTick(() => this.tick());
  }
  // ---- the cells, ahead of the hand: the lighter copies are kept as they came (small) and decoded when touched
  get canShelve() { return !!this.S.song.light && !this.noLight; }
  ready(pt) { const u = this.url(pt); return this.S.loader.has(u) || this.shelf.has(u) || this.bufs.has(u); }
  url(pt) { return pt.st.cells[Math.floor(pt.b / this.S.song.barsPerCell)].url; }
  /** all: everything on the map, little by little · near: what lies around the hand comes first. */
  ahead(urls, all = false) {
    if (!this.canShelve) return; const has = (u) => this.shelf.has(u) || this.busy.has(u) || this.S.loader.has(u), next = [...new Set(urls)].filter((u) => !has(u) && /\.flac(\?|$)/.test(u));
    if (all) { this.warm = true; const old = new Set(this.line); this.line.push(...next.filter((u) => !old.has(u))); } else { const s = new Set(next); this.line = [...next, ...this.line.filter((u) => !s.has(u))]; this.near = next.length; }
    this.pull();
  }
  pause() { this.warm = false; if (!this.S.phone) this.near = 0; else this.line = []; }
  pull() { while (this.line.length && (this.warm || this.near > 0) && this.busy.size < (this.S.loader.active > 1 && !(this.near > 0) ? 2 : 16)) { if (this.near > 0) this.near--; this.take(this.line.shift()).catch(() => {}); } }
  take(u) {
    if (this.shelf.has(u)) return Promise.resolve(this.shelf.get(u)); const b = this.busy.get(u); if (b) return b;
    const p = this.S.loader.lightBytes(u).then((ab) => { this.shelf.set(u, ab); if (this.S.phone && this.shelf.size > 60) this.shelf.delete(this.shelf.keys().next().value); this.onready?.(u); return ab; }).finally(() => { this.busy.delete(u); this.pull(); this.onbusy?.(); });
    this.busy.set(u, p); this.onbusy?.(); return p;
  }
  /** The sound of a cell: what the band already has, else the lighter copy, else the full one. */
  async cell(u) {
    const L = this.S.loader; if (L.has(u)) return L.get(u); const had = this.bufs.get(u); if (had) { this.bufs.delete(u); this.bufs.set(u, had); return had; }
    if (this.canShelve && /\.flac(\?|$)/.test(u)) { try { const b = await L.fromLight(await this.take(u), this.S.song.cellDur); this.bufs.set(u, b); this.fails = 0; if (this.bufs.size > (this.S.phone ? 10 : 40)) this.bufs.delete(this.bufs.keys().next().value); return b; } catch { if ((this.fails = (this.fails || 0) + 1) > 3) this.noLight = true; } }
    return L.load(u);
  }
  drop() { for (const v of this.voices) if (!v.end && !this.want.includes(v.pt)) this.release(v); }
  again() { const w = this.want; if (!w.length) return; for (const v of this.voices) if (!v.end) this.release(v, 0.06); this.want = []; this.hold(w); }
  /** These dots sound, the others let go. */
  hold(pts) {
    const old = this.want; this.want = pts; this.S.ctx.resume();
    if (!pts.length || pts.some((pt) => this.voices.some((v) => v.pt === pt && !v.end) || this.ready(pt))) this.drop();   // else the last sound goes on until the next one has arrived
    for (const pt of pts) if (!old.includes(pt)) this.start(pt, 1 / Math.sqrt(pts.length));
  }
  async start(pt, amp) {
    const { S } = this, cb = S.song.barsPerCell, cell = pt.st.cells[Math.floor(pt.b / cb)]; if (!cell) return;
    const raw = await this.cell(cell.url).catch(() => null); if (this.want.includes(pt)) this.drop(); if (!this.want.includes(pt) || this.voices.some((v) => v.pt === pt && !v.end)) return;
    const c = S.ctx, p = S.player, G = (k) => S.params.get('atlas.' + k), buf = raw && p.bufFor(cell.url, pt.st.id, raw); if (!buf) return;
    const bar = p.barDur, n = Math.round(G('len') * 16); let t = c.currentTime + 0.025, s0 = 0, off = 0;
    if (G('sync') && p.playing) { const k = Math.ceil((t - p.bar0) / p.stepDur - 1e-6), k16 = ((k % 16) + 16) % 16; t = p.bar0 + k * p.stepDur; s0 = Math.floor(k16 / n) * n; off = ((k16 - s0) / 16) * bar; s0 = (s0 / 16) * bar; }
    const env = c.createGain(); env.gain.value = 0; env.gain.setValueAtTime(0, t);
    const lvl = c.createGain(); lvl.gain.value = amp * (pt.st.gain ?? 1) * (S.params.get(`band.${pt.st.id}.gain`) ?? 0.85); env.connect(lvl).connect(this.in);
    const v = { pt, buf, env, lvl, amp, rm: p.rateFor(buf), a0: (pt.b % cb) * bar, s0, L: (n / 16) * bar, t0: t, next: t, off, rate: 2 ** (G('pitch') / 12), rev: G('reverse'), re: G('retrig'), A: envTimes.a(G('a')), D: envTimes.d(G('d')), Su: G('s'), srcs: new Set(), last: t };
    if (v.re) { v.A = Math.min(v.A, v.L * 0.6); } else this.shape(v, t);
    this.voices.push(v); const live = this.voices.filter((x) => !x.cut); if (live.length > 20) { const o = live.find((x) => x.end) || live[0]; o.cut = true; this.release(o, 0.03); }
    this.tick();
  }
  /** The envelope from t on; with an end, it is down again just before that. */
  shape(v, t, end = 0) {
    const g = v.env.gain, stop = end ? end - 0.008 : Infinity, at = (x) => this.level(v, t, x); v.last = t;
    for (const [x, y] of [[t + v.A, 1], [t + v.A + v.D, v.Su]]) { if (x < stop) g.linearRampToValueAtTime(y, x); else { break; } }
    if (end) { g.linearRampToValueAtTime(at(stop), stop); g.linearRampToValueAtTime(0, end); }
  }
  level(v, t0, x) { const d = x - t0; if (d <= 0) return 0; if (d < v.A) return d / v.A; if (d < v.A + v.D) return 1 + ((v.Su - 1) * (d - v.A)) / v.D; return v.Su; }
  now(v, x) {
    if (!v.re) return this.level(v, v.t0, x); const r = (v.rounds || []).findLast((k) => k[0] <= x); if (!r) return 0; const [t, e] = r, s = e - 0.008; return x < s ? this.level(v, t, x) : Math.max(0, this.level(v, t, s) * ((e - x) / 0.008));
  }
  release(v, quick) {
    const t = this.S.ctx.currentTime + 0.02, R = quick ?? envTimes.r(this.S.params.get('atlas.r')), g = v.env.gain;
    if (t <= v.t0) { v.end = t; v.gone = true; g.cancelScheduledValues(0); g.value = 0; return; }   // let go before it ever sounded
    if (v.end) { if (!quick || v.end <= t + R) return; g.cancelScheduledValues(t); const y = v.y * Math.exp(-(t - v.rt) / v.tc); v.y = y; g.setValueAtTime(y, t); } else { const y = this.now(v, t); g.cancelScheduledValues(t); g.linearRampToValueAtTime(y, t); v.y = y; }   // the line it was on is drawn up to here, then it falls
    v.rt = t; v.tc = R / 5; g.setTargetAtTime(0, t, v.tc); v.end = t + R * 1.7 + 0.03; for (const s of v.srcs) s.stop(v.end);
  }
  round(v, T, off) {
    const c = this.S.ctx, len = v.L - off, D = v.buf.duration, k = v.rm * v.rate, whole = (v.L + FO) * k; let s = (v.a0 + v.s0) * v.rm; if (s + whole > D) s = Math.max(0, Math.min(s, D - whole));
    const tail = s + whole <= D + 1e-6, buf = v.rev ? this.S.loader.reverse(v.buf) : v.buf, from = (v.rev ? Math.max(0, D - s - v.L * k) : s) + off * k, src = c.createBufferSource(), g = c.createGain(); src.buffer = buf; src.playbackRate.value = k; g.gain.value = 0;
    const room = Math.min(len + FO, (D - from) / k), end = Math.max(0.03, tail && room >= len + FO - 1e-4 ? len + FO : Math.min(len, room)), fi = Math.min(FI, end * 0.3), fo = Math.min(FO, end * 0.4);
    g.gain.setValueCurveAtTime(IN, T, fi); g.gain.setValueCurveAtTime(OUT, T + end - fo, fo);
    src.connect(g).connect(v.env); src.start(T, from); src.stop(T + end + 0.004); v.srcs.add(src); src.onended = () => { src.disconnect(); g.disconnect(); v.srcs.delete(src); };
    if (v.end) src.stop(Math.min(T + end + 0.004, v.end));
  }
  tick() {
    const now = this.S.ctx.currentTime; if (!this.voices.length) return;
    for (const v of this.voices) {
      if (v.gone) continue; if (v.next < now + 0.004 && v.off !== null && v.next === v.t0) { /* a moment late: it fades in where it should be */ v.off += now + 0.01 - v.next; v.next = now + 0.01; while (v.off >= v.L) v.off -= v.L; }
      while (v.next < now - 0.001) v.next += v.L;   // the page slept through a round
      while (v.next < now + AHEAD && (!v.end || v.next < v.end)) { const off = v.off || 0, e = v.next + v.L - off; this.round(v, v.next, off); if (v.re && !v.end) { v.env.gain.setValueAtTime(0, v.next); this.shape(v, v.next, e); (v.rounds ??= []).push([v.next, e]); if (v.rounds.length > 24) v.rounds.shift(); } v.next = e; v.off = null; }
    }
    this.voices = this.voices.filter((v) => { if (!v.gone && !(v.end && now > v.end + 0.05)) return true; for (const s of v.srcs) { try { s.stop(); } catch { /* done */ } } v.env.disconnect(); v.lvl.disconnect(); return false; });
  }
  /** For the picture: which dots sound, and where their envelope is. */
  view() { const t = this.S.ctx.currentTime; return this.voices.filter((v) => !v.gone).map((v) => [v.pt, v.end ? (t < v.rt ? v.y : v.y * Math.exp(-(t - v.rt) / v.tc)) : this.now(v, t)]); }
  /** The same on the arrangement, as far as a clip can do it: backwards, in slices, an octave or two away. */
  clipFx() { const G = (k) => this.S.params.get('atlas.' + k), s = { 12: 2, '-12': 0.5 }[G('pitch')] || 1, u = G('len') < 1 ? Math.round(1 / G('len')) : 0, r = G('reverse') ? 1 : 0; return r || u || s !== 1 ? { r, s, u, g: 1 } : null; }
}
