// Plays a recording (or keys) through the plugin itself. The engine runs in the browser's audio thread (sound.js); the window on
// the page is a second copy of the same plugin, which hears the same thing for its picture and passes on everything that is changed in it.
import { PHRASES } from "./phrases.js?v=b1ec8b22";
const RATE = 48000, REST = 12000, INK = "#1c1c1b", AMBER = "#e8a838", CREAM = "#f7f5ee", RED = "#d94e28";
export const able = () => !!(window.AudioWorkletNode && window.DecompressionStream && window.WebAssembly && window.OfflineAudioContext);
// a download that fails is tried again twice; after that it is the connection's fault (net), never the browser's
const get = async (url, left = 2) => { try { const r = await fetch (url); if (!r.ok) throw 0; return await r.arrayBuffer(); } catch { if (!left) throw Object.assign (new Error ("not loaded: " + url), { net: true }); await new Promise (ok => setTimeout (ok, 600)); return get (url, left - 1); } };
const unzip = b => new Response (new Blob ([b]).stream().pipeThrough (new DecompressionStream ("gzip"))).arrayBuffer();
const recordings = new Map();      // kept while the visitor goes from plugin to plugin
const peaksOf = b => { const d = b.getChannelData (0), step = Math.max (1, Math.floor (b.length / 480)), by = Math.min (4, step); return Float32Array.from ({ length: 480 }, (_, k) => { let m = 0; for (let j = k * step; j < Math.min (b.length, (k + 1) * step); j += by) m = Math.max (m, Math.abs (d[j])); return m; }); };

// ---- the visitor's own file: it is read here, in the browser, and goes nowhere else
let mine = null, given = 0; const LONGEST = 60, KEPT = 20;      // seconds: what is played, and what an instrument is made of
/** AIFF, which music programs on a Mac write and most browsers cannot read */
function aiff (b) {
  const v = new DataView (b), tag = o => String.fromCharCode (v.getUint8 (o), v.getUint8 (o + 1), v.getUint8 (o + 2), v.getUint8 (o + 3)); if (b.byteLength < 54 || tag (0) !== "FORM" || !/^AIF[FC]$/.test (tag (8))) return null;
  let ch = 0, n = 0, bits = 0, rate = 0, kind = "NONE", from = 0, size = 0;
  for (let o = 12; o + 8 <= b.byteLength;) { const t = tag (o), l = v.getUint32 (o + 4), d = o + 8; if (t === "COMM") { ch = v.getUint16 (d); n = v.getUint32 (d + 2); bits = v.getUint16 (d + 6); rate = v.getUint32 (d + 10) * 2 ** ((v.getUint16 (d + 8) & 0x7fff) - 16383 - 31); if (l >= 22) kind = tag (d + 18); } else if (t === "SSND") { from = d + 8 + v.getUint32 (d); size = l - 8; } o = d + l + (l & 1); }
  const little = kind === "sowt", float = /^fl32$/i.test (kind), w = Math.ceil (bits / 8); if (!ch || !from || !(rate >= 3000 && rate <= 768000) || !(little || float || kind === "NONE" || kind === "twos") || w < 1 || w > 4) return null;
  n = Math.min (n, Math.floor (Math.min (size, b.byteLength - from) / (ch * w)), Math.ceil (rate * 600)); if (n < 1) return null; const out = new AudioBuffer ({ numberOfChannels: Math.min (2, ch), length: n, sampleRate: rate });
  for (let c = 0; c < out.numberOfChannels; ++c) { const d = out.getChannelData (c); for (let i = 0; i < n; ++i) { const o = from + (i * ch + c) * w; if (float) d[i] = v.getFloat32 (o); else { let x = 0; for (let k = 0; k < w; ++k) x = x * 256 + v.getUint8 (little ? o + w - 1 - k : o + k); const top = 2 ** (8 * w); d[i] = (x >= top / 2 ? x - top : x) / (top / 2); } } }
  return out;
}
async function readOwn (f) {
  if (f.size > 250e6) throw Object.assign (new Error ("big"), { say: "That file is too large. Try one under 250 MB." });
  const raw = await f.arrayBuffer(); let b = aiff (raw); try { b ||= await new OfflineAudioContext (2, 1, RATE).decodeAudioData (raw); } catch {} if (!b || !b.length) throw Object.assign (new Error ("unread"), { say: "This browser cannot read that file as sound. Try a WAV, MP3 or M4A." });
  const L = b.getChannelData (0), R = b.getChannelData (b.numberOfChannels > 1 ? 1 : 0); let a = 0; while (a < L.length && Math.abs (L[a]) < .001 && Math.abs (R[a]) < .001) ++a; if (a >= L.length) throw Object.assign (new Error ("silent"), { say: "There is no sound in that file." });      // silence before the first sound is left out
  a = Math.max (0, a - Math.round (b.sampleRate * .01)); const secs = Math.min (LONGEST, (b.length - a) / b.sampleRate); if (secs < .05) throw Object.assign (new Error ("short"), { say: "That sound is too short to play." }); const cut = b.length - a > LONGEST * b.sampleRate;
  const o = new OfflineAudioContext (2, Math.floor (secs * RATE), RATE), s = o.createBufferSource(); s.buffer = b; s.connect (o.destination); s.start (0, a / b.sampleRate); const c = await o.startRendering();
  for (let k = 0; k < 2; ++k) { const d = c.getChannelData (k), e = Math.min (240, d.length >> 2); for (let i = 0; i < e; ++i) { d[i] *= i / e; d[d.length - 1 - i] *= i / e; } }      // it goes round and round: no click at the seam
  if (mine) recordings.delete (mine.src); mine = { name: f.name.replace (/\.[^.]+$/, "").slice (0, 60) || "Your audio", src: "own:" + ++given, bpm: 120, own: true, cut }; const e = { buf: c, peaks: peaksOf (c) }; e.ready = Promise.resolve (e); recordings.set (mine.src, e); return mine;
}
function recording (s, base) {
  if (!recordings.has (s.src)) {
    const e = {}; recordings.set (s.src, e);
    e.ready = get (new URL (s.src, base).href).then (b => new OfflineAudioContext (2, 1, RATE).decodeAudioData (b)).then (b => {
      const n = Math.round (s.length * b.sampleRate), from = Math.round (s.edge * b.sampleRate), c = e.buf = new AudioBuffer ({ numberOfChannels: 2, length: n, sampleRate: b.sampleRate });      // whole bars, so it goes round without a seam
      for (let k = 0; k < 2; ++k) c.copyToChannel (b.getChannelData (Math.min (k, b.numberOfChannels - 1)).subarray (from, from + n), k);
      e.peaks = peaksOf (c); return e;
    }).catch (x => { recordings.delete (s.src); throw x; });
  }
  return recordings.get (s.src).ready;
}
/** the recording as a small WAV file, for instruments that are made from one */
function wav (buf, from = 0, to = buf.duration) {
  const a = Math.round (from * buf.sampleRate), n = Math.min (buf.length, Math.round (to * buf.sampleRate)) - a, v = new DataView (new ArrayBuffer (44 + n * 4)), w = (o, s) => [...s].forEach ((c, i) => v.setUint8 (o + i, c.charCodeAt (0))), ch = [0, 1].map (c => buf.getChannelData (c)), fade = Math.min (n / 4, 960);
  w (0, "RIFF"); v.setUint32 (4, 36 + n * 4, true); w (8, "WAVEfmt "); v.setUint32 (16, 16, true); v.setUint16 (20, 1, true); v.setUint16 (22, 2, true); v.setUint32 (24, buf.sampleRate, true); v.setUint32 (28, buf.sampleRate * 4, true); v.setUint16 (32, 4, true); v.setUint16 (34, 16, true); w (36, "data"); v.setUint32 (40, n * 4, true);
  for (let i = 0; i < n; ++i) for (let c = 0; c < 2; ++c) v.setInt16 (44 + i * 4 + c * 2, Math.max (-1, Math.min (1, ch[c][a + i] * (to < buf.duration ? Math.min (1, (n - i) / fade) : 1))) * 32767, true);
  return v.buffer;
}

/** root: the Listen panel. id, live: this plugin's entry; sources: the four recordings; preset: the one it starts on; stage.current(): the open window, if any */
export function player (root, { id, live, sources, preset, stage, base, giveUp }) {
  sources = [...sources]; const OWN = sources.length; if (mine) sources[OWN] = mine;
  const $ = s => root.querySelector (s), how = live.sound, keys = how.keys, phrases = keys ? PHRASES[keys] : null, list = phrases || sources, cv = $ ("#demoWave"), mt = $ ("#demoMeter"), play = $ ("#demoPlay"), timeEl = $ ("#demoTime"), dryEl = $ ("#demoDry"), say = $ ("#liveSay"), type = $ ("#typeKeys"), tabs = [...root.querySelectorAll ("[data-src]")], mats = [...root.querySelectorAll ("[data-mat]")];
  const file = new URL ("live/" + id, base).href, v = "?v=" + live.v, watchers = new Set(), held = new Map();
  let ctx, rig = null, making = null, src = null, sel = Math.max (0, how.first || 0), at = 0, t0 = 0, dry = false, slow = 0, rest = 0, fading = false, over = false, want = false, mat = -1, beat = 0, rolling = false, needle = 0, raf = 0, note = "";
  let sent = null, fed = null, fedTake = -1, seenExtra = 0, touched = 0, looked = 0, gaveFiles = new Set(), kept = null, matBytes = null, matBusy = null;
  const here = x => new URL (x, base).href, second = i => how.mate ? sources[how.mate[i] ?? 0] : null, item = () => list[sel];
  const context = () => { if (!ctx) { try { ctx = new AudioContext ({ sampleRate: RATE, latencyHint: keys ? "interactive" : 0.05 }); } catch { ctx = new AudioContext(); } try { navigator.audioSession.type = "playback"; } catch {} } return ctx; };
  const buf = () => keys ? null : recordings.get (item().src)?.buf, dur = () => keys ? item().beats * 60 / item().bpm : buf()?.duration || 0;
  const pos = () => keys ? beat * 60 / item().bpm : src && dur() ? (at + Math.max (0, ctx.currentTime - t0)) % dur() : at;
  const fetchTake = i => keys ? Promise.resolve() : Promise.all ([recording (sources[i], base), second (i) && recording (second (i), base)]);
  const read = M => { const p = M._web_values() >> 2; return M.HEAPF32.slice (p, p + M._web_count()); };
  const stateOf = M => { const p = M._web_state(), n = M._web_state_size(); return M.HEAPU8.slice (p, p + n).buffer; };
  const newFiles = (M, all) => { const o = []; try { for (const f of M.FS.readdir ("/drop")) { const p = "/drop/" + f; if (f[0] !== "." && (all || !gaveFiles.has (p))) { gaveFiles.add (p); o.push ([p, M.FS.readFile (p).slice().buffer]); } } } catch {} return o; };
  const touch = () => { touched = performance.now(); };

  /** the browser does not say why code for the audio thread failed to load: fetch the same files to find out */
  async function module (c, left = 2) {
    try { await c.audioWorklet.addModule (file + "-sound.js" + v); }
    catch (e) { if (!left) throw e; await get (file + "-sound.js" + v); await get (file + ".js" + v); await new Promise (ok => setTimeout (ok, 300)); return module (c, left - 1); }
  }
  async function make() {
    const c = context(), [wasm] = await Promise.all ([get (file + ".wasm.gz" + v).then (unzip), module (c)]); if (over) throw new Error ("gone");
    if (mat >= 0 && !matBytes) { const m = mat, b = await piece (m); if (over) throw new Error ("gone"); if (mat === m && !matBytes) { matBytes = b; const W = stage.current()?.M; if (W) giveWindow (W); } }
    const run = stage.current(), M = run?.M; let values = null, state = null, files = null;
    if (M) { for (let i = 0; how.on && i < how.on.length; i += 2) M._web_set (how.on[i], how.on[i + 1]); values = read (M); state = stateOf (M); files = newFiles (M, true); seenExtra = M._web_extra(); sent = values; } else if (kept) ({ state, files, values } = kept);
    const node = new AudioWorkletNode (c, "onto-plugin", { numberOfInputs: 2, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: "explicit", processorOptions: { wasm, values, state, files, preset, block: how.block, trim: matBytes ? how.matTrim ?? how.trim : how.trim, on: how.on, settle: how.settle, run: how.run, host: how.host, bpm: item().bpm, mate: how.mate ? { gain: how.gain ?? .6 } : null, material: matBytes ? [matPath(), matBytes] : undefined } });
    const latency = await new Promise ((ok, no) => { const t = setTimeout (() => no (new Error ("too slow to start")), 40000); node.onprocessorerror = () => no (new Error ("stopped")); node.port.onmessage = ({ data }) => { if (data.ready) { clearTimeout (t); if (!sent) sent = Float32Array.from (data.values); ok (data.latency); } else if (data.error) no (new Error (data.error)); }; });
    const G = g => { const x = c.createGain(); x.gain.value = g; return x; }, into = G (1), into2 = G (1), wet = G (dry ? 0 : 1), raw = c.createDelay (3), dryG = G (dry ? 1 : 0), out = G (1), an = c.createAnalyser(); an.fftSize = 1024; raw.delayTime.value = Math.min (2.9, latency / c.sampleRate);
    into.connect (node, 0, 0); into2.connect (node, 0, 1); node.connect (wet).connect (out); into.connect (raw); if (how.mate) { const g = G (how.gain ?? .6); into2.connect (g).connect (raw); } raw.connect (dryG).connect (out); out.connect (an); an.connect (c.destination);
    node.onprocessorerror = () => fail ("error");
    node.port.onmessage = ({ data }) => {
      if (data.error) { console.warn (data.error); fail ("error"); }
      if (data.latency !== undefined) raw.delayTime.setTargetAtTime (Math.min (2.9, data.latency / c.sampleRate), c.currentTime, .005);
      if (data.played) { const N = stage.current()?.M; for (const m of data.played) { if (N && fed) N._web_midi (...m); light (m[1], m[0] === 0x90); } }
      if (data.beat !== undefined) beat = data.beat;
      if (data.loaded) { matBusy?.(); matBusy = null; }
      if (data.load !== undefined) { root.dataset.load = data.load.toFixed (3); root.dataset.bad = data.bad; slow = data.load > .85 ? slow + 1 : 0; if (slow >= 2) fail ("slow"); }
    };
    if (keys) node.port.postMessage ({ phrase: item(), from: 0 });
    return { node, into, into2, wet, dryG, out, an };
  }
  const ready = () => rig ? Promise.resolve() : (making ||= make().then (r => { if (over) { r.node.port.postMessage ({ stop: true }); throw new Error ("gone"); } rig = r; }, e => { making = null; throw e; }));

  /** once per picture: what was changed in the window goes to the sound, the recording's place goes to the window */
  function phoned (T) { const rest = []; for (let i = 0; i < T.length; i += 2) if (T[i] === 900) key (T[i + 1] % 128, T[i + 1] >= 128, Math.floor (T[i + 1] / 128)); else rest.push (T[i], T[i + 1]); return rest; }      // keys played on the phone
  function carry() {
    const run = stage.current(), M = run?.M; if (!M) return; if (!rig) { if (keys) { const n = M._web_told(); if (n) { const p = M._web_telling() >> 2; phoned ([...M.HEAPF32.slice (p, p + n)]); } } return; }
    if (fed !== run) {      // a window opened later takes over what you hear
      fed = run; fedTake = -1; M._web_outside(); if (how.mate) { const k = M.ccall ("web_programs", "string", [], []).split ("\n").findIndex (s => s.trim().toLowerCase() === preset.toLowerCase()); M._web_mate (k, how.gain ?? .6); }
      if (kept) { for (const [p, b] of kept.files) { try { M.FS.mkdir ("/drop"); } catch {} M.FS.writeFile (p, new Uint8Array (b)); } const u = new Uint8Array (kept.state), p = M._web_alloc (u.length); M.HEAPU8.set (u, p); M._web_restore (p, u.length); M._web_free (p); kept = null; }
      else if (matBytes && mat >= 0) giveWindow (M);
      if (sent) sent.forEach ((x, i) => { M._web_set (i, x); }); M._web_actions(); M._web_told(); seenExtra = M._web_extra(); sent = read (M);
    }
    if (fedTake !== sel) {
      fedTake = sel; M._web_tempo (item().bpm, 0, 1);
      if (!keys && buf()) [buf(), second (sel) && recordings.get (second (sel).src)?.buf].forEach ((b, k) => { if (b) for (let c = 0; c < 2; c++) { const p = M._web_loop (k * 2 + c, b.length, b.sampleRate) >> 2; M.HEAPF32.set (b.getChannelData (c), p); } });
    }
    const now = read (M), set = [], msg = {}; now.forEach ((x, i) => { if (!sent || Math.abs (x - sent[i]) > 1e-7) set.push (i, x); }); sent = now;
    const act = M._web_actions(), told = M._web_told(), t = performance.now(); if (set.length) msg.set = set; if (act) msg.act = act; if (told) { const p = M._web_telling() >> 2; const rest = phoned ([...M.HEAPF32.slice (p, p + told)]); if (rest.length) msg.tell = rest; }
    if (set.length || act || told) touch();
    if (t - touched < 6000 && t - looked > 350) { looked = t; const x = M._web_extra(); if (x !== seenExtra) { seenExtra = x; const f = newFiles (M); if (f.length) msg.files = f; msg.state = stateOf (M); delete msg.set; root.dataset.states = +(root.dataset.states || 0) + 1; } }      // a file, a drawn pattern, a kit: whatever a song would keep
    if (Object.keys (msg).length) { rig.node.port.postMessage (msg); if (!src && !rolling && (msg.act || msg.tell || !fading)) wake(); }
    if (!keys) M._web_follow (pos() * (buf()?.sampleRate || RATE), src ? 1 : 0);
  }
  /** the window is about to close: what was set in it stays */
  function keep() { const M = stage.current()?.M; if (M && fed) { try { kept = { state: stateOf (M), files: newFiles (M, true), values: read (M) }; sent = kept.values; } catch {} fed = null; } }
  const louder = (g, t) => { const p = rig?.out.gain; if (!p) return; p.cancelScheduledValues (0); p.setTargetAtTime (g, ctx.currentTime, t); };
  function wake() { clearTimeout (rest); fading = false; louder (1, .01); ctx.resume(); if (!src && !rolling && !held.size) sleep(); }
  function sleep() { clearTimeout (rest); rest = setTimeout (() => { if (src || rolling || held.size || !rig || over) return; fading = true; louder (0, .8); rest = setTimeout (() => { if (!src && !rolling && !over) ctx.suspend(); }, 6000); }, REST); }      // the echo may ring out first, but a held loop or tape hiss must not go on for ever
  function roll() {
    if (keys) { rolling = true; rig.node.port.postMessage ({ roll: true }); return; }
    const one = (b, to) => { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; g.gain.setTargetAtTime (1, t0, .005); s.connect (g).connect (to); s.start (t0, at % b.duration); return { s, g }; };
    at = Math.min (at, dur() - .05); t0 = ctx.currentTime + .03; src = [one (buf(), rig.into)]; const b2 = second (sel) && recordings.get (second (sel).src)?.buf; if (b2) src.push (one (b2, rig.into2));
    rig.node.port.postMessage ({ tempo: [item().bpm, at, 1] });
  }
  function halt() { if (keys) { if (rolling) { rolling = false; rig?.node.port.postMessage ({ roll: false }); sleep(); } return; } if (!src) return; at = pos(); const o = src; src = null; o.forEach (({ s, g }) => { g.gain.setTargetAtTime (0, ctx.currentTime, .008); s.stop (ctx.currentTime + .08); }); sleep(); }
  const NET = "The sound could not be loaded. Check your connection and " + (keys ? "play a note again." : "press play again.");
  const tell = t => { note = t; say.textContent = t; say.hidden = !t; };
  async function start() {
    if (over) return; want = true; context().resume(); label();      // inside the click, or the browser keeps it silent
    try { await Promise.all ([fetchTake (sel), ready()]); } catch (e) { if (over) return; console.warn (e); want = false; if (!e?.net) return fail ("error"); tell (NET); label(); return; }
    if (!want || src || rolling || over) return; wake(); roll(); if (note === NET) tell (""); label();
  }
  function stop() { want = false; halt(); label(); }
  function end() { if (over) return; over = true; want = false; clearTimeout (rest); clearInterval (behind); cancelAnimationFrame (raf); try { src?.forEach (x => x.s.stop()); } catch {} src = null; rolling = false; try { rig?.node.port.postMessage ({ stop: true }); rig?.out.disconnect(); } catch {} try { ctx?.close(); } catch {} rig = null; for (const [t, f, o] of ears) t.removeEventListener (f[0], f[1], o); if (midi) for (const i of midi.inputs.values()) i.onmidimessage = null; }
  function fail (why) { if (over) return; stop(); end(); giveUp (why); }
  function label() { const on = !!src || rolling || want; root.classList.toggle ("playing", on); play.classList.toggle ("busy", want && !src && !rolling); play.setAttribute ("aria-label", on ? "Pause" : "Play"); watchers.forEach (f => f()); }
  const toggle = () => src || rolling || want ? stop() : start();
  function choose (i, again) { if (i === sel && !again || over) return; const on = !!src || rolling || want; halt(); at = 0; beat = 0; sel = i; fedTake = -1; tabs.forEach ((x, k) => x.setAttribute ("aria-pressed", k === i)); if (keys) rig?.node.port.postMessage ({ phrase: item() }); label(); if (on) start(); else fetchTake (i).catch (() => {}); }
  function setDry (d) { dry = d; dryEl?.setAttribute ("aria-checked", d); if (rig) { rig.wet.gain.setTargetAtTime (d ? 0 : 1, ctx.currentTime, .015); rig.dryG.gain.setTargetAtTime (d ? 1 : 0, ctx.currentTime, .015); } watchers.forEach (f => f()); }

  // ---- an instrument made from a recording
  const matPath = () => "/drop/" + (sources[mat].own ? "Your audio " + sources[mat].src.slice (4) : sources[mat].name) + ".wav";
  const giveWindow = M => { try { M.FS.mkdir ("/drop"); } catch {} M.FS.writeFile (matPath(), new Uint8Array (matBytes)); gaveFiles.add (matPath()); M.ccall ("web_file", null, ["string"], [matPath()]); };
  const piece = async i => { const e = await recording (sources[i], base), s = sources[i].note; return how.material === "note" && s ? wav (e.buf, s[0], s[1]) : how.material === "piece" ? wav (e.buf, 0, Math.min (4, e.buf.duration)) : wav (e.buf, 0, Math.min (sources[i].own ? KEPT : 1e9, e.buf.duration)); };      // "piece": its first four seconds, for one that studies a recording slowly
       // "note": one note of it, for an instrument that wants a single tone
  if (how.start !== undefined) { mat = how.start; mats[mat]?.setAttribute ("aria-pressed", true); }      // it has nothing to sound with until it is given something
  async function material (i, again) {
    if (over || i === mat && !again) return; mats.forEach ((b, k) => { b.setAttribute ("aria-pressed", k === i); }); mat = i; tell ("Loading " + (sources[i].own ? sources[i].name : sources[i].name.toLowerCase()) + "…");
    try {
      const b = await piece (i); if (mat !== i || over) return; matBytes = b; const M = stage.current()?.M; if (M) giveWindow (M);
      if (rig) { const on = rolling || src; louder (0, .01); await new Promise (ok => setTimeout (ok, 60)); await new Promise (ok => { matBusy = ok; rig.node.port.postMessage ({ gain: how.matTrim ?? how.trim ?? 0, material: [matPath(), matBytes.slice (0)] }); setTimeout (ok, 30000); }); if (over) return; louder (1, .02); if (M) { seenExtra = M._web_extra(); looked = performance.now() + 1500; } if (!on) sleep(); }
      if (mat === i) tell ("");
    } catch (e) { console.warn (e); if (mat === i) { mat = -1; mats[i].setAttribute ("aria-pressed", false); tell (NET); } }
  }
  mats.forEach ((b, i) => b.onclick = () => material (i));

  // ---- the visitor's own file: chosen or dropped here; the button carries its name, and pressed again it asks for another
  const own = $ ("#ownFile"), ownBtn = $ ("[data-own]"), ownSay = $ ("#ownSay"), forMat = ownBtn?.dataset.own === "mat", ownText = ownSay?.textContent;
  if (own && ownBtn) {
    const set = forMat ? mats : tabs, on = () => forMat ? mat === OWN : sel === OWN, name = () => { ownBtn.lastChild.textContent = mine ? mine.name : "Your own audio"; ownBtn.title = mine ? mine.name + ". Press again to choose another file" : ""; }; set.push (ownBtn); name();
    const take = async f => {
      if (!f || over) return; ownSay.classList.remove ("bad"); ownSay.textContent = "Reading " + f.name + "…"; ownBtn.disabled = true;
      try { const m = await readOwn (f); if (over) return; sources[OWN] = m; name(); ownSay.textContent = m.cut && !forMat ? "Playing the first " + LONGEST + " seconds. The file stays on this device." : ownText; if (forMat) material (OWN, true); else { choose (OWN, true); if (!src && !want) start(); } }
      catch (e) { if (over) return; if (!e.say) console.warn (e); ownSay.classList.add ("bad"); ownSay.textContent = e.say || "That file could not be read."; }
      ownBtn.disabled = false;
    };
    // the sound is woken inside the click: by the time a file is chosen a browser may no longer allow it
    ownBtn.onclick = () => { if (mine && !on()) { if (forMat) material (OWN); else choose (OWN); } else { context().resume(); own.click(); } }; own.onchange = () => { take (own.files[0]); own.value = ""; };
    const area = ownBtn.closest (".panel"), over1 = x => area.classList.toggle ("over", x), files = e => [...(e.dataTransfer?.types || [])].includes ("Files");
    area.ondragover = e => { if (files (e)) { e.preventDefault(); over1 (true); } }; area.ondragleave = e => { if (!area.contains (e.relatedTarget)) over1 (false); }; area.ondrop = e => { if (!files (e)) return; e.preventDefault(); over1 (false); take (e.dataTransfer.files[0]); };
  }

  // ---- keys: the drawn ones, the computer's, and a MIDI keyboard if one is allowed
  const ears = [], boards = []; let midi = null, octave = 0, last = -1, letters = false; const listen = (t, n, f, o) => { t.addEventListener (n, f, o); ears.push ([t, [n, f], o]); };
  const caps = new Map ([...root.querySelectorAll ("[data-cap]")].map (b => [b.dataset.cap, b]));
  const light = (n, on) => { caps.get (LETTERS[n - 48 - octave * 12])?.classList.toggle ("down", on); boards.forEach (b => b.querySelector (`[data-n="${n}"]`)?.classList.toggle ("down", on)); };
  async function key (n, on, vel = 100) {
    if (over || n < 0 || n > 127) return; if (on) { if (held.has (n)) return; held.set (n, vel); last = n; light (n, true); context().resume(); if (!rig) { tell ("Loading…"); try { await ready(); tell (""); } catch (e) { if (over) return; if (!e?.net) return fail ("error"); tell (NET); return; } if (over) return; if (!held.has (n)) { if (last === n) { wake(); play1 (n, vel); } return; } } wake(); } else { if (!held.delete (n)) return; light (n, false); if (!held.size) sleep(); }
    const m = [on ? 0x90 : 0x80, n, on ? vel : 0]; rig?.node.port.postMessage ({ midi: [m] }); if (fed) stage.current()?.M._web_midi (...m);
  }
  const play1 = (n, vel) => { rig.node.port.postMessage ({ midi: [[0x90, n, vel]] }); setTimeout (() => { if (!held.has (n)) rig?.node.port.postMessage ({ midi: [[0x80, n, 0]] }); }, 350); };
  const LETTERS = "awsedftgyhujkolp";
  function board (box, octaves, lettered) {
    const lo = 48, black = [1, 3, 6, 8, 10], whites = [...Array (octaves * 12 + 1).keys()].filter (i => !black.includes (i % 12)); box.className = "keys"; box.setAttribute ("role", "group"); box.setAttribute ("aria-label", "Keyboard"); boards.push (box);
    const draw = () => { box.innerHTML = [...Array (octaves * 12 + 1).keys()].map (i => { const b = black.includes (i % 12), w = whites.filter (x => x < i).length, l = lettered && letters && LETTERS[i]; return `<button type="button" data-n="${lo + octave * 12 + i}" class="${b ? "black" : "white"}" style="left:${(b ? w - .3 : w) / whites.length * 100}%;width:${(b ? .6 : 1) / whites.length * 100}%" aria-label="${"C,C sharp,D,D sharp,E,F,F sharp,G,G sharp,A,A sharp,B".split (",")[i % 12]}${4 + octave + Math.floor (i / 12) - 1}">${l ? `<span>${l.toUpperCase()}</span>` : ""}</button>`; }).join (""); }; draw(); box.redraw = draw;
    const fingers = new Map(), under = e => { const b = document.elementFromPoint (e.clientX, e.clientY)?.closest?.("[data-n]"); return b && box.contains (b) ? +b.dataset.n : -1; };
    box.onpointerdown = e => { e.preventDefault(); const n = under (e); if (n < 0) return; try { box.setPointerCapture (e.pointerId); } catch {} fingers.set (e.pointerId, n); key (n, true); };
    box.onpointermove = e => { if (!fingers.has (e.pointerId)) return; const n = under (e), o = fingers.get (e.pointerId); if (n !== o) { if (o >= 0) key (o, false); fingers.set (e.pointerId, n); if (n >= 0) key (n, true); } };
    box.onpointerup = box.onpointercancel = e => { const o = fingers.get (e.pointerId); fingers.delete (e.pointerId); if (o >= 0) key (o, false); };
    box.onkeydown = e => { if ((e.key === "Enter" || e.key === " ") && e.target.dataset.n) { e.preventDefault(); if (!e.repeat) key (+e.target.dataset.n, true); } }; box.onkeyup = e => { if ((e.key === "Enter" || e.key === " ") && e.target.dataset.n) key (+e.target.dataset.n, false); };
  }
  const allUp = () => [...held.keys()].forEach (n => key (n, false));
  function shift (d) { allUp(); octave = Math.max (-2, Math.min (3, octave + d)); boards.forEach (b => b.redraw()); }
  if (keys) {
    // on from the start wherever there is a real keyboard (a touch screen hides the switch); nothing is loaded or stopped until the first letter
    let used = false; if (type && !matchMedia ("(pointer: coarse)").matches) { letters = true; type.setAttribute ("aria-checked", true); root.classList.add ("typing"); }
    board ($ ("#keys"), 2, true); const typed = new Map(), busy = e => !letters || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.("input, textarea, select, [contenteditable]") || stage.current()?.S.writing;
    // the computer's keyboard plays only while its switch is on; then it plays wherever the visitor has clicked last, the plugin's window too (so: before anything else hears the key)
    const lettersOn = async on => {
      if (over || on === letters) return; letters = on; type.setAttribute ("aria-checked", on); root.classList.toggle ("typing", on); allUp(); typed.clear(); boards.forEach (b => b.redraw());
      if (!on) return; if (rolling || want) stop(); context().resume(); if (rig) return wake(); tell ("Loading…"); try { await ready(); if (over) return; tell (""); wake(); } catch (e) { if (over) return; if (!e?.net) return fail ("error"); tell (NET); lettersOn (false); }
    }; if (type) type.onclick = () => { used = true; lettersOn (!letters); };
    listen (document, "keydown", e => { if (busy (e)) return; if (e.key === "Escape") { if (!used) return; e.preventDefault(); e.stopPropagation(); return lettersOn (false); } const k = e.key.toLowerCase(), i = LETTERS.indexOf (k); if (k.length !== 1) return; if (i >= 0) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) { used = true; const n = 48 + octave * 12 + i; typed.set (k, n); key (n, true); } } else if (k === "z" || k === "x") { e.stopPropagation(); if (!e.repeat) shift (k === "z" ? -1 : 1); } }, true);
    listen (document, "keyup", e => { const k = e.key.toLowerCase(); if (typed.has (k)) { key (typed.get (k), false); typed.delete (k); } }, true); listen (window, "blur", allUp);
    root.querySelectorAll ("[data-shift]").forEach (b => b.onclick = () => shift (+b.dataset.shift));
    const mb = $ ("#useMidi"); if (mb && navigator.requestMIDIAccess) { mb.hidden = false; mb.onclick = async () => { try { midi = await navigator.requestMIDIAccess(); const plug = () => { let n = 0; for (const i of midi.inputs.values()) { n++; i.onmidimessage = ({ data: [s, a, b] }) => { const c = s & 0xf0; if (c === 0x90 && b) key (a, true, b); else if (c === 0x80 || c === 0x90) key (a, false); else if (c === 0xb0 || c === 0xe0 || c === 0xd0) { rig?.node.port.postMessage ({ midi: [[c, a, b || 0]] }); } }; } mb.textContent = n ? "MIDI keyboard connected" : "No MIDI keyboard found"; }; plug(); midi.onstatechange = plug; } catch { mb.textContent = "MIDI is not allowed"; } }; }
  }

  // ---- the glass and the needle
  function sheet (c) { const d = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round (w * d) || c.height !== Math.round (h * d)) { c.width = Math.round (w * d); c.height = Math.round (h * d); } const g = c.getContext ("2d"); g.setTransform (d, 0, 0, d, 0, 0); g.clearRect (0, 0, w, h); return [g, w, h]; }
  let drawn = "";
  function draw() {
    const w0 = cv.clientWidth; if (!w0) return meter(); const p = pos(), D = dur(), k = [w0, cv.clientHeight, sel, dry, Math.round (p * 25), !!buf(), devicePixelRatio].join(); if (k !== drawn) {
      drawn = k; const [g, w, h] = sheet (cv), x1 = D ? p / D * w : 0, mid = h / 2; g.fillStyle = AMBER; g.globalAlpha = .16; for (let x = 0; x < w; x += w / 8) g.fillRect (x, 0, 1, h); g.fillRect (0, mid, w, 1); g.globalAlpha = 1;
      if (keys) { const P = item(), ns = P.notes.map (n => n[1]), lo = Math.min (...ns) - 2, hi = Math.max (...ns) + 2; for (const [b, n, , d] of P.notes) { const x = b / P.beats * w, on = beat >= b && beat < b + d; g.fillStyle = on && rolling ? CREAM : x < x1 ? AMBER : "#7a5a24"; g.fillRect (x + 1, h - 12 - (n - lo) / (hi - lo) * (h - 24) - 3, Math.max (3, d / P.beats * w - 2), 6); } }
      else { const e = recordings.get (item().src), n = Math.floor (w / 5); if (e?.peaks) for (let i = 0; i < n; i++) { let m = 0; for (let q = Math.floor (i / n * 480), z = Math.max (q + 1, Math.floor ((i + 1) / n * 480)); q < z; q++) m = Math.max (m, e.peaks[q]); const a = Math.max (1.5, m ** .8 * (mid - 6)), j = ((i * 37) % 7 - 3) * .4; g.fillStyle = i * 5 < x1 ? (dry ? CREAM : AMBER) : (dry ? "#6d6c66" : "#7a5a24"); g.beginPath(); g.moveTo (i * 5, mid - a + j); g.lineTo (i * 5 + 3.4, mid - a - j); g.lineTo (i * 5 + 3.4, mid + a + j); g.lineTo (i * 5, mid + a - j); g.fill(); } }
      g.fillStyle = RED; g.fillRect (x1 - 1, 0, 2, h); const m = s => Math.floor (s / 60) + ":" + String (Math.floor (s % 60)).padStart (2, "0"); timeEl.textContent = D ? m (p) + " / " + m (D) : "";
    }
    meter();
  }
  const bits = new Float32Array (1024); let shown = -1;
  function meter() {
    let lvl = 0; if (rig && ctx.state === "running") { rig.an.getFloatTimeDomainData (bits); let s = 0; for (const x of bits) s += x * x; lvl = Math.min (1, Math.sqrt (s / 1024) * 3.6) ** .6; root.dataset.level = lvl.toFixed (3); }
    if (!mt.clientWidth) return; needle += (lvl - needle) * (lvl > needle ? .22 : .1); if (Math.abs (needle - shown) < .002 && shown >= 0) return; shown = needle;
    const [g, w, h] = sheet (mt), cx = w / 2, cy = h * .98, R = h * .74, A = -.72, B = .72, pt = (t, r) => [cx + Math.sin (t) * r, cy - Math.cos (t) * r];
    g.fillStyle = INK; g.beginPath(); g.roundRect ? g.roundRect (0, 0, w, h, 8) : g.rect (0, 0, w, h); g.fill(); g.fillStyle = CREAM; g.fillRect (6, 6, w - 12, h - 26);
    g.lineWidth = 2; g.strokeStyle = INK; g.beginPath(); g.arc (cx, cy, R, A - Math.PI / 2, .3 - Math.PI / 2); g.stroke(); g.lineWidth = 6; g.strokeStyle = RED; g.beginPath(); g.arc (cx, cy, R + 2, .3 - Math.PI / 2, B - Math.PI / 2); g.stroke();
    g.lineWidth = 1.5; g.strokeStyle = INK; for (let i = 0; i < 9; i++) { const t = A + (B - A) * i / 8; g.beginPath(); g.moveTo (...pt (t, R)); g.lineTo (...pt (t, R + 7)); g.stroke(); }
    g.save(); g.beginPath(); g.rect (6, 6, w - 12, h - 26); g.clip(); g.lineWidth = 2; g.beginPath(); g.moveTo (cx, cy); g.lineTo (...pt (A + (B - A) * needle, R + 5)); g.stroke(); g.restore(); g.fillStyle = "#c9c6bd"; g.beginPath(); g.arc (cx, h - 11, 4.5, 0, 7); g.fill();
  }
  const frame = () => { if (over) return; try { carry(); } catch (e) { console.warn (e); } draw(); raf = requestAnimationFrame (frame); };
  const behind = setInterval (() => { if (!over && document.hidden && stage.current()?.phones?.()) try { carry(); } catch (e) { console.warn (e); } }, 50);      // a phone goes on playing while this page is behind another one
  play.onclick = toggle; tabs.forEach ((b, i) => { if (!b.dataset.own) b.onclick = () => choose (i); b.setAttribute ("aria-pressed", i === sel); }); if (dryEl) dryEl.onclick = () => setDry (!dry);
  cv.onclick = e => { if (keys || !dur()) return; const r = cv.getBoundingClientRect(), on = !!src; halt(); at = Math.max (0, Math.min (dur() - .1, (e.clientX - r.left) / r.width * dur())); if (on) { wake(); roll(); label(); } };
  for (const n of ["pointerdown", "pointerup", "keydown", "drop"]) listen (document, n, touch, true); listen (document, "pointerup", () => { if ((src || rolling) && ctx.state !== "running") ctx.resume(); });      // some browsers want one more touch before they give sound
  listen (window, "pagehide", stop);
  const near = new IntersectionObserver (e => { if (e.some (x => x.isIntersecting)) { near.disconnect(); if (!over) fetchTake (sel).catch (() => {}); } }, { rootMargin: "200px" }); near.observe (root); frame();
  return {
    toggle, stop, end, keep, choose, setDry, board,
    /** an instrument made ready inside a click, without a note: the visitor plays the first one */
    async arm() { if (over || rig) return; context().resume(); tell ("Loading…"); try { await ready(); if (over) return; tell (""); wake(); } catch (e) { if (over) return; if (!e?.net) return fail ("error"); tell (NET); } },
    /** a preset chosen below the glass: the open window takes it and passes it on; with no window open the sound takes it itself */
    preset (name) { preset = name; touch(); if (!stage.current() && rig) { kept = null; rig.node.port.postMessage ({ program: name }); sent = null; } else if (!stage.current()) kept = null; },
    now: () => ({ on: !!src || rolling || want, busy: want && !src && !rolling, name: item().name, sel, n: list.length, dry, keys: !!keys }), watch (f) { watchers.add (f); f(); return () => watchers.delete (f); }, unboard (b) { boards.splice (boards.indexOf (b), 1); },
  };
}
