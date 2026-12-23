// Guests: a musician from another song sits in with this one. Everything they play is stretched to this song's tempo
// and moved to where it agrees best with the band; then, four bars at a time, they choose from their own part what fits
// what the band is playing just then (the notes of every bar of every song are measured: features.json).
// A guest takes a "chair": a stem that is always there but empty, so every room, effect and lane already knows it.
// Their sound is made here in the browser, four bars at a time, when it is needed (the loader asks for it by name).
import { defaultTrack } from '../state/session.js';
import { api, h } from '../lib/util.js';
import { cos, rot } from './features.js';
import { paperOf } from './lab.js';

export const CHAIRS = 3, DRUMS = new Set(['rhythm']);
export function addChairs(song) { for (let i = 1; i <= CHAIRS; i++) if (!song.stems.some((s) => s.id === `guest${i}`)) song.stems.push({ id: `guest${i}`, name: 'Guest', chair: true, group: 'other', color: '#f7f5ee', order: 90 + i, gain: 1, cells: new Array(song.numCells).fill(null) }); }
/** The stems there is something of: everyone but the empty chairs. */
export const seated = (song) => song.stems.filter((s) => !s.chair || s.from);

const cellChroma = (rows, c, cb) => { const o = new Array(12).fill(0); let n = 0; for (let b = c * cb; b < (c + 1) * cb; b++) { const x = rows?.[b]; if (!x || x.d < -50) continue; const w = 10 ** (x.d / 20) * Math.max(0.05, 1 - x.n / 70); x.c.forEach((v, i) => { o[i] += v * w; }); n++; } return n ? o : null; };

/** A clip in which everyone who has something to play rests. */
export const allRest = (song, cl) => !!cl.mute?.length && seated(song).every((s) => cl.mute.includes(s.id) || !s.cells.some(Boolean));

/** What the guest plays at each cell of the song, and how many semitones they move. */
export function planGuest(host, hostFeat, man, feat, stem) {
  const drums = DRUMS.has(stem.group), hb = host.barsPerCell, gb = man.barsPerCell, rows = feat?.stems[stem.id];
  const own = stem.cells.map((c, i) => (c && c.rms > -46 ? i : -1)).filter((i) => i >= 0); if (!own.length) return null;
  const loud = Math.max(...own.map((i) => stem.cells[i].rms)), ch = Object.fromEntries(own.map((i) => [i, cellChroma(rows, i, gb)]));
  const band = Array.from({ length: host.numCells }, (_, c) => { if (!hostFeat) return null; const o = new Array(12).fill(0); let any = false; for (const st of host.stems) { if (st.chair || st.voice) continue; const x = cellChroma(hostFeat.stems[st.id], c, hb); if (x) { any = true; x.forEach((v, i) => { o[i] += v; }); } } return any ? o : null; });
  const sit = (c, g, s) => (band[c] && ch[g] ? cos(rot(ch[g], s), band[c]) : 0.4);
  let semis = 0;
  if (!drums) { let best = -1; for (let s = -5; s <= 6; s++) { let v = 0; for (let c = 0; c < host.numCells; c++) v += Math.max(...own.map((g) => sit(c, g, s))) * 0.5 + own.reduce((a, g) => a + sit(c, g, s), 0) / own.length * 0.5; v = v / host.numCells - Math.abs(s) * 0.008; if (v > best) { best = v; semis = s; } } }
  // the best path through their own part: going on is worth something, saying the same thing again costs a little
  // and what has been played a lot already is worth less the next time round, so that nobody plays the same four bars all night
  const used = {}, val = (c, g) => (drums ? 0 : sit(c, g, semis)) + Math.max(-0.5, (stem.cells[g].rms - loud) / 40) - (used[g] || 0);
  let path; for (let round = 0; round < 4; round++) { path = way(); if (own.length < 2) break; const n = {}; path.forEach((g) => { n[g] = (n[g] || 0) + 1; }); for (const g of own) used[g] = (used[g] || 0) * 0.5 + Math.max(0, ((n[g] || 0) * own.length) / path.length - 1.5) * 0.12; }
  return { semis, path };
  function way() {
  let sc = own.map((g) => val(0, g)); const back = [];
  for (let c = 1; c < host.numCells; c++) {
    const from = [], nx = own.map((g, j) => { let b = 0, bv = -1e9; own.forEach((p, i) => { const v = sc[i] + (g === p + 1 ? 0.35 : g === p ? -0.3 : 0); if (v > bv) { bv = v; b = i; } }); from[j] = b; return bv + val(c, g); }); back.push(from); sc = nx;
  }
  let k = sc.indexOf(Math.max(...sc)); const path = [own[k]]; for (let c = back.length - 1; c >= 0; c--) { k = back[c][k]; path.unshift(own[k]); }
  return path;
  }
}

export class Guests extends EventTarget {
  constructor(S) {
    super(); this.S = S; this.who = {}; this.mans = new Map(); this.busy = 0;
    S.loader.maker = { is: (u) => u.startsWith('guest:'), make: (u, fine) => this.make(u, fine) };
  }
  chair(id) { return this.S.song.stems.find((s) => s.id === id); }
  get list() { return Object.entries(this.who).map(([id, g]) => ({ id, ...g, st: this.chair(id) })); }
  async song(id) {
    if (!/^[\w-]{1,40}$/.test(id)) throw new Error('No such song');
    if (!this.mans.has(id)) this.mans.set(id, Promise.all([api.get(`/api/songs/${id}`), fetch(`media/songs/${id}/features.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null)]).then(([man, feat]) => ({ man, feat })).catch((e) => { this.mans.delete(id); throw e; }));
    return this.mans.get(id);
  }
  async others() { const l = (await api.get('/api/songs')).filter((s) => s.id !== this.S.song.id); return Promise.all(l.map(async (s) => (await this.song(s.id)).man)); }
  /** A saved or shared project brings its guests; one that cannot come leaves the chair empty. */
  async restore(who) {
    for (const id of Object.keys(this.who)) if (!who?.[id]) this.empty(id);
    await Promise.all(Object.entries(who || {}).map(([id, g]) => (this.chair(id)?.chair && g && typeof g.song === 'string' && typeof g.stem === 'string' ? this.seat(id, g).catch((e) => { console.warn('guest', e); this.empty(id); }) : null)));
    this.changed();
  }
  dump() { return Object.keys(this.who).length ? JSON.parse(JSON.stringify(this.who)) : undefined; }
  /** The session needs a track for every chair (an older saved one has none). */
  ensureTracks() { const ss = this.S.session, P = this.S.params; for (const st of this.S.song.stems) if (st.chair && !ss.state.tracks[st.id]) { ss.dispatch({ t: 'track/add', track: defaultTrack(st.id) }, { log: false }); for (const k of ['gain', 'mute', 'solo', 'pan', 'rev']) P.apply[`band.${st.id}.${k}`]?.(P.get(`band.${st.id}.${k}`)); } }
  async seat(id, { song, stem }) {
    const S = this.S, { man, feat } = await this.song(song), from = man.stems.find((s) => s.id === stem); if (!from) throw new Error('That stem is gone');
    const plan = planGuest(S.song, S.feat, man, feat, from); if (!plan) throw new Error(`${from.name} is silent`);
    const st = this.chair(id); this.who[id] = { song, stem };
    Object.assign(st, { name: from.name, group: from.group, color: paperOf(from.group), gain: from.gain ?? 1, from: man.title, bpm: man.bpm, semis: plan.semis });
    plan.path.forEach((g, c) => { st.cells[c] = { url: `guest:${song}/${stem}/${g}/${plan.semis}`, rms: from.cells[g].rms }; });
    S.player.addSource(id, { id, kind: 'stem', name: st.name, cells: st.cells, gain: st.gain, cut: true });   // cut: its cells do not run on into each other
    return st;
  }
  /** Ask someone in: the first free chair, or the one that has been taken longest. */
  async invite(song, stem) {
    const S = this.S, free = S.song.stems.find((s) => s.chair && !this.who[s.id]) || this.chair(Object.keys(this.who)[0]); this.busy++; const out = free.from ? free.name : '';
    try {
      this.empty(free.id);
      const st = await this.seat(free.id, { song, stem }); const w = S.player.resolve({ id: st.id, mode: 'follow' }, S.player.playing ? S.player.nextBar : S.player.pausedBar); if (w) await S.loader.load(w.url).catch(() => {});
      return Object.assign(st, { out });
    } finally { this.busy--; this.changed(); }
  }
  empty(id) { const st = this.chair(id); delete this.who[id]; if (!st) return; const P = this.S.params; for (const k of Object.keys(P.def)) if (k.startsWith(`band.${id}.`) && P.v[k] !== P.def[k]) P.set(k, P.def[k], { by: 'ui' }); st.cells.fill(null); Object.assign(st, { name: 'Guest', from: null, group: 'other', color: '#f7f5ee' }); }
  leave(id) { const q = this.S.seq; this.empty(id); if (q.arr.clips.some((c) => c.lane === `stem:${id}`)) q.arr.clips = q.arr.clips.filter((c) => c.lane !== `stem:${id}`); if (q.arr.own) delete q.arr.own[id]; this.changed(); }
  changed() { this.S.seq.changed(); this.dispatchEvent(new Event('change')); }

  // ---- their sound: four bars of theirs, as long as four bars of ours
  async make(url, fine = false) {
    const [song, stem, g, semis] = url.slice(6).split('/'), { man } = await this.song(song), cell = man.stems.find((s) => s.id === stem)?.cells[+g]; if (!cell) throw new Error('no such cell');
    const S = this.S, src = await S.loader.fetchCell(cell.url, man.cellDur, fine), sr = S.ctx.sampleRate, N = Math.round(S.song.cellDur * sr), p = 2 ** (+semis / 12), L = src.length, alpha = (N * p) / L;
    const chans = Array.from({ length: src.numberOfChannels }, (_, i) => src.getChannelData(i).slice()), out = Math.abs(alpha - 1) < 1e-3 ? chans : await this.stretch(chans, alpha), M = out[0].length;
    const oc = new OfflineAudioContext(2, N, sr), b = oc.createBuffer(out.length, M, sr); out.forEach((c, i) => b.copyToChannel(c, i));
    const s = oc.createBufferSource(); s.buffer = b; s.playbackRate.value = M / N; s.connect(oc.destination); s.start(); return oc.startRendering();
  }
  stretch(chans, alpha) {
    if (!this.w) { this.w = new Worker(new URL('../engine/stretch.js', import.meta.url)); this.jobs = new Map(); this.n = 0; this.w.onmessage = ({ data }) => { this.jobs.get(data.id)?.(data.chans); this.jobs.delete(data.id); }; }
    return new Promise((res) => { const id = ++this.n; this.jobs.set(id, res); this.w.postMessage({ id, chans, alpha }, chans.map((c) => c.buffer)); });
  }
}

const FAM = { rhythm: 'Rhythm', bass: 'Bass', keys: 'Keys', guitar: 'Guitar', synth: 'Synths', strings: 'Strings', voice: 'Voices', other: 'Other' };
/** The list of who could come, laid over the table. */
export function guestSheet(S, { say = () => {}, onClose = () => {} } = {}) {
  const G = S.guests, body = h('div', { class: 'guest-in' }), el = h('div', { class: 'guestpick' }, body), close = () => { G.removeEventListener('change', show); el.remove(); onClose(); };
  let songs = null, coming = '', fail = '';
  const sign = (n) => `${n > 0 ? '+' : ''}${n}`;
  const show = () => {
    const here = G.list, taken = new Set(here.map((g) => `${g.song}/${g.stem}`));
    body.replaceChildren(h('header', {}, h('h3', {}, 'Guests'), h('button', { type: 'button', class: 'g-x', 'aria-label': 'Close', onclick: close }, '×')),
      h('p', { class: 'g-lede' }, `Ask someone from another song to play along. They come in at ${S.song.bpm} bpm, in the band's key.`),
      ...(here.length ? [h('div', { class: 'g-here' }, ...here.map((g) => h('div', { class: 'g-row', style: { '--c': g.st.color } }, h('i'), h('b', {}, g.st.name), h('span', {}, `${g.st.from} · ${g.st.bpm} → ${S.song.bpm} bpm${g.st.semis ? ` · ${sign(g.st.semis)} st` : ''}`), h('button', { type: 'button', onclick: () => { G.leave(g.id); show(); } }, 'Send home'))))] : []),
      ...(fail ? [h('p', { class: 'g-lede', role: 'alert' }, fail)] : []),
      ...(songs ? songs.map((m) => h('section', {}, h('h4', {}, m.title), ...Object.entries(FAM).map(([k, l]) => [l, m.stems.filter((s) => (s.group || 'other') === k && s.cells.some((c) => c && c.rms > -46))]).filter(([, a]) => a.length).map(([l, a]) => h('div', { class: 'g-fam' }, h('span', {}, l), h('div', {}, ...a.map((s) => { const id = `${m.id}/${s.id}`; return h('button', { type: 'button', class: taken.has(id) ? 'on' : coming === id ? 'coming' : '', style: { '--c': paperOf(s.group) }, disabled: !!coming || taken.has(id), onclick: () => ask(m, s) }, h('i'), s.name); })))))) : [h('p', { class: 'g-lede' }, fail ? '' : 'Looking for them…')]));
  };
  const ask = async (m, s) => { coming = `${m.id}/${s.id}`; fail = ''; show(); try { const st = await G.invite(m.id, s.id); say(`${st.name} from ${m.title} is on the table${st.out ? `, and ${st.out} went home` : ''}`); } catch (e) { fail = `${s.name} could not come: ${e.message}`; } coming = ''; show(); };
  for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel', 'dblclick']) el.addEventListener(t, (e) => e.stopPropagation());
  el.addEventListener('click', (e) => { if (e.target === el) close(); }); el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  G.addEventListener('change', show); show(); G.others().then((x) => { songs = x; show(); }).catch(() => { fail = 'The other songs could not be reached'; songs = []; show(); });
  return el;
}
