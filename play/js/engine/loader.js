import { cutLight, edges } from './light.js';
// Fetch + decode cells on demand, keep a bounded LRU of decoded buffers. A full song decoded is ~2 GB;
// the player only ever needs the next few bars of each track, so it pins what it wants and the rest can go.
export class CellLoader {
  constructor(ctx, { max = 96, concurrency = 6, light = 0 } = {}) {
    this.ctx = ctx; this.max = max; this.concurrency = concurrency;
    this.light = light;       // seconds per cell: fetch the lighter (AAC) copy of each cell; 0 = the lossless one
    this.cache = new Map();   // url → AudioBuffer (insertion order = recency)
    this.pending = new Map(); // url → Promise
    this.queue = []; this.active = 0;
    this.pinned = new Set();
    this.reversed = new WeakMap();
    this.onload = null;
    this.auto = null; this.slow = false; this.open = new Set(); this.seen = { b: 0, t: 0 }; this.last = 0; this.sizes = 0; this.sized = 0; this.lightOnes = new Set(); this.fine = new Map();
    this.own = new Map();     // url → AudioBuffer made in the browser (your voice): never fetched, never evicted
  }
  /** Keep a buffer that has no file behind it under a url of its own. */
  put(url, buf) { this.own.set(url, buf); }
  get(url) {
    if (this.own.has(url)) return this.own.get(url);
    const b = this.cache.get(url);
    if (b) { this.cache.delete(url); this.cache.set(url, b); }
    return b ?? null;
  }
  has(url) { return this.own.has(url) || this.cache.has(url); }
  ensure(url, urgent = false) {
    if (this.own.has(url)) return Promise.resolve(this.own.get(url));
    if (!url || this.cache.has(url)) return Promise.resolve(this.cache.get(url));
    let p = this.pending.get(url);
    if (p) return p;
    p = new Promise((resolve, reject) => {
      const job = { url, resolve, reject };
      urgent ? this.queue.unshift(job) : this.queue.push(job);
    });
    this.pending.set(url, p);
    this.pump();
    return p;
  }
  load(url) { return this.ensure(url, true); }
  pump() {
    while (this.active < this.concurrency && this.queue.length) {
      const job = this.queue.shift();
      this.active++;
      this.fetchCell(job.url)
        .then((buf) => { this.cache.set(job.url, buf); this.evict(); job.resolve(buf); this.onload?.(job.url); })
        .catch((e) => { console.warn('cell load failed', e); job.reject(e); })
        .finally(() => { this.pending.delete(job.url); this.active--; this.pump(); });
    }
  }
  /** seconds: how long the cell is (a guest's cells come from a song of another tempo). maker: makes the cells that no file holds (guests.js).
      fine: the full-quality file, whatever the connection is like (exports). */
  async fetchCell(url, seconds = this.light || this.auto?.seconds, fine = false) {
    if (this.maker?.is(url)) return this.maker.make(url, fine);
    if (!fine && this.lighter && /\.flac(\?|$)/.test(url)) return this.fetchLight(url, seconds);
    let ab; try { ab = await this.bytes(url, !fine && !!this.auto); } catch (e) { if (e.name !== 'AbortError') throw e; return this.fetchLight(url, seconds); }   // the connection turned out to be slow half way
    return this.ctx.decodeAudioData(ab);
  }
  async fetchLight(url, seconds) {
    try { const ab = await this.bytes(url.replace('.flac', '.m4a')), e = edges(ab), b = cutLight(this.ctx, await this.ctx.decodeAudioData(ab), seconds, e); this.lit = true; this.lightOnes.add(url); return b; }
    catch (e) { this.misses = (this.misses || 0) + 1; if (this.misses > 3 && !this.lit) { this.light = 0; this.auto = null; } console.warn('no light cell, taking the full one', e.message); }   // a browser that can't: lossless from here
    return this.ctx.decodeAudioData(await this.bytes(url));
  }

  /** The lighter copy's bytes, and what they decode to: for the Atlas, which wants many cells quickly and has its own shelf for them. */
  async lightBytes(url, signal) { const r = await fetch(url.replace('.flac', '.m4a'), { signal, priority: 'low' }); if (!r.ok) throw new Error(`${r.status} ${url}`); return r.arrayBuffer(); }
  async fromLight(ab, seconds) { const e = edges(ab); return cutLight(this.ctx, await this.ctx.decodeAudioData(ab.slice(0)), seconds, e); }

  // ---- full quality while the connection keeps up, the lighter copies while it does not
  get lighter() { return !!(this.light || (this.auto && this.slow)); }
  /** seconds: of one cell · stems: how many of them sound at once, on average. */
  adapt({ seconds, stems, onchange = null }) { this.auto = { seconds, stems, onchange }; this.slow = false; }
  /** A file's bytes, timed as they arrive. switchable: may be given up for the lighter copy. */
  async bytes(url, switchable = false) {
    const ac = new AbortController(), r = await fetch(url, { signal: ac.signal }); if (!r.ok) throw new Error(`${r.status} ${url}`);
    if (!this.auto || !r.body) return r.arrayBuffer();
    const size = +r.headers.get('content-length') || 0, one = { ac, size, got: 0, switchable }, parts = [], rd = r.body.getReader();
    if (switchable && size) { this.sizes += size; this.sized++; }
    this.meter(0); this.open.add(one); this.timer ??= setInterval(() => this.meter(0), 250);
    try { for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); one.got += value.length; this.meter(value.length); } }
    finally { this.open.delete(one); if (!this.open.size) { clearInterval(this.timer); this.timer = null; } }
    const out = new Uint8Array(one.got); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
    return out.buffer;
  }
  /** The speed of the last few seconds in which something was arriving, against what the song needs. */
  meter(n) {
    const t = performance.now() / 1000, dt = this.open.size ? t - this.last : 0, keep = Math.exp(-dt / 3);
    this.last = t; this.seen.b = this.seen.b * keep + n; this.seen.t = this.seen.t * keep + dt;
    if (!this.auto || this.seen.t < 1) return;
    const cell = this.sized > 3 ? this.sizes / this.sized : 5e4 * this.auto.seconds, need = (cell * this.auto.stems) / this.auto.seconds;
    this.rate = this.seen.b / this.seen.t; this.need = need;
    if (!this.slow && this.rate < need * 1.3) this.turn(true);
    else if (this.slow && this.rate > need * 2.5) { this.good ??= t; if (t - this.good > 5) this.turn(false); }   // and back, once it has been fast for a while
    else this.good = null;
  }
  turn(slow) {
    this.slow = slow; this.good = null;
    if (slow) for (const o of this.open) if (o.switchable && o.size && (o.size - o.got) > o.size * 0.35) o.ac.abort();   // the light copy is there sooner than the rest of this one
    this.auto.onchange?.(slow);
  }
  /** What is needed soonest comes first in the queue. */
  sort(wanted) { if (this.queue.length < 2) return; const at = new Map([...wanted].map((u, i) => [u, i])); this.queue.sort((a, b) => (at.get(a.url) ?? 1e9) - (at.get(b.url) ?? 1e9)); }
  /** A cell in full quality, for a file that leaves the page. (A phone has the light ones only.) */
  async full(url) {
    const known = this.fine.get(url); if (known) return known;
    if (this.light || !this.auto || this.own.has(url) || (this.cache.has(url) && !this.isLight(url))) return this.ensure(url);
    const b = await this.fetchCell(url, undefined, true).catch(() => this.ensure(url));
    this.fine.set(url, b); if (this.fine.size > 3) this.fine.delete(this.fine.keys().next().value);
    return b;
  }
  isLight(url) { return this.lightOnes.has(url) || !!(this.maker?.is(url) && this.lit); }
  evict() {
    if (this.cache.size <= this.max) return;
    for (const url of this.cache.keys()) {
      if (this.cache.size <= this.max) break;
      if (!this.pinned.has(url)) this.cache.delete(url);
    }
  }
  /** Reversed copy of a buffer (for reverse pads), cached alongside it. */
  reverse(buf) {
    let r = this.reversed.get(buf);
    if (r) return r;
    r = this.ctx.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);
    for (let c = 0; c < buf.numberOfChannels; c++) { const s = buf.getChannelData(c), d = r.getChannelData(c); for (let i = 0, n = s.length; i < n; i++) d[i] = s[n - 1 - i]; }
    this.reversed.set(buf, r);
    return r;
  }
  get stats() { return { decoded: this.cache.size, loading: this.pending.size }; }
}
