// A version of a song as a link, and the versions a song can be opened from.
// The link carries the moves, never the sound: where the discs lie, the arrangement, every knob that is not where it
// starts, packed into the part of the address after # (which is not sent anywhere). What was recorded with a
// microphone, and pieces cut from the tape, are sound, so they stay in the browser they were made in.
import { poster } from './lab.js';
import { h, api } from '../lib/util.js';
import { squeeze, unsqueeze } from '../lib/static.js';

const local = (src) => src && (src.rec || String(src.stem || src.id || '').startsWith('you'));
/** A project without what a link cannot (or should not) carry. → { data, left: what stayed behind, in words } */
export function slim(S) {
  const d = JSON.parse(JSON.stringify(S.projectData())), P = S.params, left = new Set();
  d.params = Object.fromEntries(Object.entries(d.params).filter(([k, v]) => P.def[k] !== v));
  const q = d.seq, used = new Set(q.arr.clips.map((c) => c.pat).filter(Boolean));
  q.vars = Object.fromEntries(Object.entries(q.vars).filter(([k, ev]) => ev.length && (used.has(k) || k.length === 1)));
  if (Object.keys(q.arr.voice || {}).length) left.add('microphone recordings'); delete q.arr.voice;
  if (q.arr.clips.some((c) => c.cap)) left.add('pieces cut from the tape');
  q.arr.clips = q.arr.clips.filter((c) => !c.cap && c.lane !== 'stem:you');
  for (const k of ['cloud', ...(d.forges || []).keys()]) { const o = k === 'cloud' ? d : d.forges; if (local(o[k])) { left.add('microphone recordings'); o[k] = null; } }
  if (q.mode === 'song') delete d.band;   // the arrangement says it all
  for (const k of ['snaps', 'mem', 'morph', 'mixMem', 'at']) if (!d[k] || (Array.isArray(d[k]) && !d[k].some(Boolean))) delete d[k];
  return { data: d, left: [...left] };
}
/** What a link brought, made safe to open here: the right song, and nothing that points anywhere else. */
function tidy(t, songId) {
  const d = t?.d; if (!d || d.song !== songId || !d.params || !Array.isArray(d.seq?.arr?.clips)) throw new Error('This link belongs to something else, or is not complete.');
  delete d.seq.arr.voice; d.seq.arr.clips = d.seq.arr.clips.filter((c) => !c.cap);
  if (local(d.cloud)) d.cloud = null; d.forges = (d.forges || []).map((s) => (local(s) ? null : s));
  return { data: d, title: String(t.t || '').slice(0, 60) };
}
export async function makeLink(S, title) {
  const { data, left } = slim(S), u = new URL('.', location.href);   // the start page sends phones and computers to their own pages
  return { url: `${u.href}?song=${S.song.id}#v=${await squeeze({ t: title, d: data })}`, left };
}
/** The version this page was opened with: from a link (#v=…), or one the song comes with (?version=0). Null when there is none. */
export async function readVisit(song) {
  const z = /[#&]v=([\w-]+)/.exec(location.hash)?.[1], n = new URLSearchParams(location.search).get('version');
  if (z) return tidy(await unsqueeze(z), song.id);
  const v = n === null ? null : song.versions?.[+n]; if (!v) return null;
  return { ...tidy(await unsqueeze(v.z), song.id), title: v.title };
}
/** The address of this page without the version in it. */
export function plainUrl() { const u = new URL(location.href); u.hash = ''; u.searchParams.delete('version'); return u; }

/** While someone else's version is open: what it is, and the two ways on from it. */
export function visitBar(S, visit, { own, mine }) {
  const b = h('div', { id: 'visit' }, h('span', { class: 'v-n' }, visit.title || 'A version'), h('span', { class: 'v-s' }, `a version of ${S.song.title}`), h('span', { class: 'sp' }),
    h('button', { type: 'button', title: own ? 'Go on from here. What you had made yourself stays under Versions' : 'Go on from here: your changes are kept in this browser', onclick: mine }, 'Make it mine'),
    h('button', { type: 'button', title: own ? 'Back to what you have made yourself' : 'The song as it was recorded', onclick: () => location.replace(plainUrl()) }, own ? 'Back to mine' : 'The record'));
  return b;
}

/** What is there to open: the songs, and the versions of this one. Fills a list; the same on phone and computer. */
export async function songList(S, page) {
  const songs = await api.get('/api/songs').catch(() => []), me = S.song, out = [], go = (q) => { const u = new URL(page, location.href); u.search = q; return u.href; };
  const now = S.visit ? new URLSearchParams(location.search).get('version') : 'own';
  const row = (on, href, name, sub) => h('a', { class: 'sl' + (on ? ' on' : ''), href, ...(on ? { 'aria-current': 'true' } : {}) }, poster(name, 58, 58), h('b', {}, name), h('small', {}, sub));
  if (me.versions?.length) {
    out.push(h('p', { class: 'sl-h' }, `Versions of ${me.title}`), row(now === 'own', go(`?song=${me.id}`), S.visit ? 'Mine, or the record' : 'This one', 'what is kept in this browser'));
    me.versions.forEach((v, i) => out.push(row(now === String(i), go(`?song=${me.id}&version=${i}`), v.title, v.by || me.artist)));
  }
  if (songs.length > 1 || !me.versions?.length) { out.push(h('p', { class: 'sl-h' }, 'Songs')); for (const s of songs) out.push(row(s.id === me.id, go(`?song=${s.id}`), s.title, `${s.artist} · ${s.stems} stems · ${s.bpm} bpm`)); }
  return h('div', { class: 'songlist' }, ...out);
}

/** The little form that makes the link. say(words) tells how it went. */
export function sendForm(S, say) {
  const name = h('input', { type: 'text', maxlength: 60, placeholder: 'Give it a name', 'aria-label': 'The name of your version', class: 'send-n' }), note = h('p', { class: 'send-i' });
  const b = h('button', { type: 'button', class: 'send-b', onclick: async () => {
    b.disabled = true;
    try {
      const { url, left } = await makeLink(S, name.value.trim()), title = name.value.trim() || `${S.song.title}, my version`;
      note.textContent = left.length ? `Not in the link: ${left.join(' and ')}. They are sound, and stay in this browser.` : '';
      let how = '';
      if (matchMedia('(pointer: coarse)').matches && navigator.share) { try { await navigator.share({ title, url }); how = 'shared'; } catch (e) { if (e?.name === 'AbortError') how = 'no'; } }
      if (!how) { await navigator.clipboard.writeText(url); say('The link is copied'); }
    } catch (e) { note.textContent = `The link could not be made: ${e.message}`; }
    b.disabled = false;
  } }, matchMedia('(pointer: coarse)').matches && navigator.share ? 'Share link' : 'Copy link');
  return h('div', { class: 'send' }, h('div', { class: 'send-r' }, name, b), note);
}
