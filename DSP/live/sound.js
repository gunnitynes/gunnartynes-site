// Runs in the browser's audio thread: the plugin's own engine, without its window.
import "./sound-first.js?v=b1ec8b22";
const WARM = 40, LIMIT = 0.94;
registerProcessor ("onto-plugin", class extends AudioWorkletProcessor {
  constructor ({ processorOptions: o }) {
    super(); this.on = false; this.gone = false; this.busy = this.blocks = this.turn = 0; this.warm = 0; this.gain = 1; this.held = [new Float32Array (128), new Float32Array (128)]; this.bad = this.limited = 0; this.last = 0;
    this.B = o.block || 128; this.settle = o.settle || 0; this.run = o.run || 0; this.trim = 10 ** ((o.trim || 0) / 20); this.fill = 0; this.phrase = null; this.roll = false; this.beat = 0; this.live = [];
    this.port.onmessage = ({ data }) => { if (data.stop) { this.gone = true; this.M = null; return; } if (this.on) try { this.hear (data); } catch (e) { this.fail (e); } };
    this.start (o).catch (e => this.fail (e));
  }
  fail (e) { this.gone = true; this.port.postMessage ({ error: String (e?.message || e) }); }
  put (bytes) { const M = this.M, u = new Uint8Array (bytes), p = M._web_alloc (u.length || 1); M.HEAPU8.set (u, p); return [p, u.length]; }
  file (path, bytes) { const F = this.M.FS; try { F.mkdir ("/drop"); } catch {} F.writeFile (path, new Uint8Array (bytes)); }
  restore (state) { const [p, n] = this.put (state); this.M._web_restore (p, n); this.M._web_free (p); }
  where() { const M = this.M; this.at = [0, 1].map (c => M._web_channel (c) >> 2); if (this.mate) this.mateAt = [100, 101].map (c => M._web_channel (c) >> 2); }
  async start ({ wasm, values, preset, state, files, mate, bpm, material, on, host }) {
    this.host = host ? new Set() : null; this.runs = 1;      // for one that plays by itself while the music program runs: it runs with the phrase or a held key, and stops with them
    const M = this.M = await globalThis.ontoMake ({ wasmBinary: new Uint8Array (wasm), print: () => {}, printErr: () => {} });
    const n = M._web_engine (sampleRate, this.B); if (values && n !== values.length) throw new Error ("not the same plugin");
    if (bpm) M._web_tempo (bpm, 0, 1);
    for (const [p, b] of files || []) this.file (p, b);
    const names = M.ccall ("web_programs", "string", [], []).split ("\n").map (s => s.trim().toLowerCase()), k = preset ? names.indexOf (preset.trim().toLowerCase()) : -1;
    if (k >= 0) M._web_program (k);
    if (state) this.restore (state);
    if (values) values.forEach ((v, i) => M._web_set (i, v));
    for (let i = 0; on && !values && i < on.length; i += 2) M._web_set (on[i], on[i + 1]);
    if (material) { this.file (material[0], material[1]); M.ccall ("web_file", null, ["string"], [material[0]]); }
    this.late = M._web_ready(); this.mate = !!mate; if (mate) M._web_mate (k, mate.gain ?? 0.6); this.where(); this.made = Date.now();      // the rest in process(): what the plugin reads or measures first
  }
  extra() { return (this.B > 128 ? this.B : 0) + 128; }      // what this file adds to the plugin's own delay
  ready() { this.on = true; const M = this.M, p = M._web_values() >> 2; this.port.postMessage ({ ready: true, latency: this.late + this.extra(), values: M.HEAPF32.slice (p, p + M._web_count()) }); }
  hear (d) {
    const M = this.M;
    if (d.files) for (const [p, b] of d.files) this.file (p, b);
    if (d.state) { this.restore (d.state); this.where(); }
    if (d.set) for (let i = 0; i < d.set.length; i += 2) M._web_set (d.set[i], d.set[i + 1]);
    if (d.program) { const k = M.ccall ("web_programs", "string", [], []).split ("\n").findIndex (s => s.trim().toLowerCase() === d.program.trim().toLowerCase()); if (k >= 0) M._web_program (k); }
    if (d.act) for (let a = 1; a < 32; ++a) if (d.act & (1 << a)) M._web_do (a);
    if (d.tell) for (let i = 0; i < d.tell.length; i += 2) M._web_hear (d.tell[i], d.tell[i + 1]);
    if (d.midi) for (const m of d.midi) { this.M._web_midi (...m); this.host?.[m[0] === 0x90 && m[2] ? "add" : "delete"] (m[1]); }
    if (d.tempo) M._web_tempo (d.tempo[0], d.tempo[1], d.tempo[2]);
    if (d.gain !== undefined) this.trim = 10 ** (d.gain / 20);
    if (d.material) { this.file (d.material[0], d.material[1]); M.ccall ("web_file", null, ["string"], [d.material[0]]); this.wait = 0; }
    if ("phrase" in d) { this.quiet(); this.phrase = d.phrase; this.beat = 0; this.next = 0; if (d.phrase) M._web_tempo (d.phrase.bpm, 0, 1); }
    if ("roll" in d) { this.roll = d.roll; if (!d.roll) this.quiet(); else if (d.from !== undefined) this.beat = d.from; }
  }
  quiet() { const off = this.live.map (([, n]) => [0x80, n, 0]); this.live = []; if (off.length) { off.forEach (m => this.M._web_midi (...m)); this.port.postMessage ({ played: off }); } }
  /** the notes of the phrase that fall into this block */
  play (n) {
    const P = this.phrase, len = P.beats, from = this.beat, to = from + n * P.bpm / 60 / sampleRate, out = [];
    this.live = this.live.filter (([end, k, turn]) => { if (end < to) { out.push ([0x80, k, 0]); return false; } return true; });
    for (const [b, k, v, d] of P.notes) if ((b >= from && b < to) || (b + len >= from && b + len < to)) { const at = b >= from ? b : b + len; const old = this.live.findIndex (x => x[1] === k); if (old >= 0) { this.live.splice (old, 1); out.push ([0x80, k, 0]); } out.push ([0x90, k, Math.max (1, Math.round (v * 127))]); this.live.push ([at + d, k]); }
    this.beat = to; if (to >= len) { this.beat -= len; this.live.forEach (x => x[0] -= len); }
    if (out.length) { out.forEach (m => this.M._web_midi (...m)); this.port.postMessage ({ played: out }); }
  }
  process (ins, [output]) {
    if (this.gone) return false; if (!this.made) return true;
    try {
      const M = this.M, t = Date.now(), n = output[0].length;
      if (!this.on) { const busy = M._web_idle(); if (++this.warm >= WARM && Date.now() - this.made >= this.settle && (!busy || this.warm > 15000)) { if (this.run > 0) { this.run--; for (const a of this.at) M.HEAPF32.fill (0, a, a + this.B); M._web_render(); return true; } this.late = M._web_latency(); this.ready(); } return true; }
      if (this.host) { if (this.host.size) this.more = 1.5 * sampleRate; else if (this.more > 0) this.more -= n; const go = this.roll || this.more > 0 ? 1 : 0; if (go !== this.runs) M._web_tempo (0, -1, this.runs = go); }
      if ((this.turn = (this.turn + 1) % 8) === 0) { const busy = M._web_idle(); if (this.wait !== undefined && ++this.wait > 4 && !busy) { this.wait = undefined; this.port.postMessage ({ loaded: true }); } }
      if (this.phrase && this.roll) this.play (n);
      const H = M.HEAPF32, two = this.mate ? 2 : 1;
      for (let k = 0; k < two; ++k) for (let c = 0; c < 2; ++c) { const x = ins[k] || [], s = x[c] || x[0], a = (k ? this.mateAt : this.at)[c] + (this.B > n ? this.fill : 0); if (this.B > n) { if (c === 0 && k === 0) this.old ??= [new Float32Array (this.B), new Float32Array (this.B)]; } if (s) H.set (s, a); else H.fill (0, a, a + n); }
      let L, R;
      if (this.B > n) { const f = this.fill; L = this.old[0].slice (f, f + n); R = this.old[1].slice (f, f + n); this.fill += n; if (this.fill >= this.B) { this.fill = 0; M._web_render(); for (let c = 0; c < 2; ++c) this.old[c].set (M.HEAPF32.subarray (this.at[c], this.at[c] + this.B)); } }
      else { M._web_render(); L = M.HEAPF32.slice (this.at[0], this.at[0] + n); R = M.HEAPF32.slice (this.at[1], this.at[1] + n); }
      this.guard (L, R, output, n);
      if (this.turn === 0 && this.phrase && this.roll) this.port.postMessage ({ beat: this.beat });
      const late = M._web_latency(); if (late !== this.late) this.port.postMessage ({ latency: (this.late = late) + this.extra() });      // a setting can change the plugin's delay: the dry sound must wait as long
      this.busy += Date.now() - t; if (++this.blocks * 128 >= sampleRate * 2) { this.port.postMessage ({ load: this.busy / (this.blocks * 128000 / sampleRate), limited: this.limited, bad: this.bad }); this.busy = this.blocks = this.limited = 0; }      // a clock of whole milliseconds is fair over many blocks
    } catch (e) { this.fail (e); return false; }
    return true;
  }
  /** never louder than full scale: one block ahead it sees a peak coming and turns down in time; otherwise nothing is touched */
  guard (L, R, out, n) {
    const T = this.trim; if (T !== 1) for (let i = 0; i < n; ++i) { L[i] *= T; R[i] *= T; }
    let pk = 0; for (let i = 0; i < n; ++i) { const a = Math.abs (L[i]), b = Math.abs (R[i]); if (!(a < 1e6 && b < 1e6)) { L[i] = R[i] = 0; this.bad++; continue; } if (a > pk) pk = a; if (b > pk) pk = b; }
    const need = pk > LIMIT ? LIMIT / pk : 1, g0 = this.gain, g1 = Math.min (need, this.last || 1, g0 + (1 - g0) * 0.02 + 1e-5), d = (g1 - g0) / n; if (g1 < 0.999) this.limited++;
    const l = out[0], r = out[1] || out[0], a = this.held[0], b = this.held[1];
    if (g0 === 1 && g1 === 1) { l.set (a); r.set (b); } else for (let i = 0; i < n; ++i) { const g = g0 + d * (i + 1); l[i] = a[i] * g; r[i] = b[i] * g; }
    this.gain = g1 > 0.99999 ? 1 : g1; this.last = need; this.held = [L, R];
  }
});
