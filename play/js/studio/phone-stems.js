// Stems: a table with every instrument on it as a disc, to be pushed about with all ten fingers, thrown, and rolled by
// tilting the phone. In the middle the song is as it is. Each of the four edges is an effect you choose: the nearer a
// disc lies to it, the more it takes on, and between two edges it takes on both. The handle on an edge slides along it
// and changes the effect's character for everyone. Pinch a disc and it grows louder or shrinks away. With Orbit on, a
// disc keeps making the movement you made with it, in time. Along the near edge are five pools: whatever lies in one is
// held, reversed, halved, stuttered or sent wandering, for as long as it stays. With ● on it all goes onto the tape.
import { h, $ } from '../lib/util.js';
import { clamp, buzz, surface, POOLS, songBar, MotionLoop } from './phone-kit.js';
import { FX } from './phone-fx.js';
import { guestSheet, seated } from './guests.js';
import { paintTable, cornerHit, along as alongEdge, signSvg } from './look.js';

const ORDER = ['rhythm', 'bass', 'keys', 'guitar', 'synth', 'strings', 'voice', 'other'];
export function buildStems(S, U, { room: el = null } = {}) {
  const room = el || $('#p-stems'), desk = !!el, { song, params: P, player, seq: q } = S, cb = song.barsPerCell, { toast, askSensors, Motion, srcAt, bpb } = U;
  ['dark', 'echo', 'space', 'pulse'].forEach((n, i) => P.define(`edge.${i}`, n));   // 0 left · 1 right · 2 top · 3 bottom
  const edgeFx = (i) => (FX[P.get(`edge.${i}`)] ? P.get(`edge.${i}`) : 'echo');
  player.over ??= new Map();

  // ---- the song as a strip: tap or drag to go there
  const map = h('div', { class: 'songmap' }), m = surface(map);
  const seekTo = (e) => { const r = map.getBoundingClientRect(), b = clamp(Math.floor(((e.clientX - r.left) / r.width) * q.arr.bars), 0, q.arr.bars - 1); if (b !== seekTo.b) { seekTo.b = b; S.seek(b); buzz(4); } };
  let mapDown = false; map.addEventListener('pointerdown', (e) => { mapDown = true; seekTo.b = -1; try { map.setPointerCapture(e.pointerId); } catch { /* fine */ } seekTo(e); });
  map.addEventListener('pointermove', (e) => mapDown && seekTo(e)); for (const t of ['pointerup', 'pointercancel']) map.addEventListener(t, () => { mapDown = false; });
  const busy = (bar) => { const c = Math.floor(srcAt(bar) / cb); let n = 0; for (const st of song.stems) if (st.cells[c] && st.cells[c].rms > -45) n++; return n; };

  // ---- the table
  const box = h('div', { class: 'table', 'aria-label': 'The instruments on a table' }), T = surface(box), g = T.g; let PH = 84;   // PH: how tall the pools are
  const E = 25;   // how wide the edges are
  let discs = [], R = 25, roll = false, orbit = false, edgeNow = null, grav = [0, 0], quietAt = 0, tiltAt = 0, stir = 0;
  const TH = () => T.H - PH, rad = (d) => R * d.z, poolOf = (d) => (d.y > TH() + 2 ? clamp(Math.floor((d.x / T.W) * POOLS.length), 0, POOLS.length - 1) : -1);
  const words = (n) => { const w = n.split(' '); return (w.length > 1 ? [w[0], w.slice(1).join(' ')] : [n]); };
  /** A name in its disc, smaller if it must be; cut off only when it would be too small to read. */
  const fit = (w, fs, max) => { const f = (s) => `${s}px Futura, Jost, sans-serif`; g.font = f(fs); let tw = g.measureText(w).width; if (tw <= max) return w; const s = Math.max(desk ? 8.5 : 7, (fs * max) / tw); g.font = f(s); while (w.length > 3 && g.measureText(w).width > max + 1) w = w.slice(0, -2).replace(/\W$/, '') + '…'; return w; };
  const zOf = (gain) => clamp((gain / 0.85) ** (1 / 2.4), 0.42, 1.34), gainOf = (z) => (z <= 0.43 ? 0 : +(0.85 * z ** 2.4).toFixed(3));
  P.on(({ path, by }) => { if (by === 'user' || !/^band\..+\.gain$/.test(path)) return; const d = discs.find((x) => path === `band.${x.st.id}.gain`); if (d && !d.pinch) d.z = zOf(P.get(path)); });
  /** As large as the discs may be and still lie, all rows of them, inside the middle of the table, where nothing touches them. */
  const perRow = (r) => Math.max(3, Math.floor((T.W * 0.58) / (r * 2 + 2)));
  const here = () => seated(song).filter((st) => !st.voice || st.cells.some(Boolean));
  function fitR() {
    PH = desk && T.H < 360 ? 64 : 84; const n = here().length; let r = clamp(T.W / 15, 20, desk ? 52 : 30);
    for (; r > 13; r--) { const rows = Math.ceil(n / perRow(r)); if ((rows - 1) * (r * 2 + 4) <= TH() * 0.56 && rows * (r * 2 + 4) <= TH() - E * 2 + 4) break; }
    return r;
  }
  function home() {
    // rows by family, in the middle of the table
    const list = [...discs].sort((a, b) => ORDER.indexOf(a.st.group) - ORDER.indexOf(b.st.group) || a.st.order - b.st.order);
    const per = perRow(R), rows = Math.ceil(list.length / per), gap = Math.min(R * 2 + 4, (TH() * 0.56) / Math.max(1, rows - 1));
    list.forEach((d, i) => { const r = Math.floor(i / per), n = Math.min(per, list.length - r * per), c = i % per; d.hx = T.W / 2 + (c - (n - 1) / 2) * (R * 2 + 3); d.hy = TH() / 2 + (r - (rows - 1) / 2) * gap; });
  }
  function populate() {
    const want = here(), saved = S.tablePos || {};
    R = fitR();
    for (const st of want) if (!discs.some((d) => d.st === st)) discs.push({ st, x: 0, y: 0, vx: 0, vy: 0, pool: -1, held: 0, z: zOf(P.get(`band.${st.id}.gain`) ?? 0.85), name: words(st.name), who: st.from + st.name, fresh: true, lv: 0, ml: new MotionLoop(S) });
    for (const d of discs.filter((x) => !want.includes(x.st))) setPool(d, -1);
    discs = discs.filter((d) => want.includes(d.st)); home();
    for (const d of discs) if (d.fresh) { d.fresh = false; const s = saved[d.st.id]; d.x = s ? s[0] * T.W : d.hx; d.y = s ? s[1] * T.H : d.hy; if (s?.length > 2) place(d, s.slice(2, 6), s[6], Math.abs(s[7] / (T.W / T.H) - 1) < 0.12); setPool(d, poolOf(d), true); }
    untangle(); seenR = R;
  }
  /** After the table changes size the discs may lie on each other: push them apart, gently, where they are. */
  function untangle() {
    for (let n = 0; n < 40; n++) { let moved = false; for (let i = 0; i < discs.length; i++) for (let j = i + 1; j < discs.length; j++) { const a = discs[i], b = discs[j], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 0.01, min = rad(a) + rad(b) + 1; if (l >= min || a.pool >= 0 || b.pool >= 0) continue; const o = (min - l) / 2; a.x -= (dx / l) * o; a.y -= (dy / l) * o; b.x += (dx / l) * o; b.y += (dy / l) * o; moved = true; } if (!moved) break; }
    for (const d of discs) if (d.pool < 0) { const r = rad(d); d.x = clamp(d.x, r, T.W - r); d.y = clamp(d.y, r, TH() - r); }
  }
  /** A disc on a table of another shape (a phone's, a computer's, a window made smaller): it goes where it means the same,
   *  as much of each edge as before, in the pool it was in. One that took on nothing stays in the middle. */
  function place(d, n, pool, same) {
    const th = TH(), lim = E + R * 0.6, inv = (v, z) => z - v * (z - lim);
    if (pool >= 0) { d.x = (T.W * (pool + 0.5)) / POOLS.length + (d.x - d.hx) * 0.001; d.y = th + PH * 0.45; return; }
    if (same && !n.some(Boolean)) { d.x = clamp(d.x, T.W * 0.2 + 1, T.W * 0.8 - 1); d.y = clamp(d.y, th * 0.2 + 1, th * 0.8 - 1); return; }
    if (!n.some(Boolean)) { d.x = d.hx; d.y = d.hy; return; }
    d.x = n[0] ? inv(n[0], T.W * 0.2) : n[1] ? T.W - inv(n[1], T.W * 0.2) : clamp(d.x, T.W * 0.2 + 1, T.W * 0.8 - 1);
    d.y = n[2] ? inv(n[2], th * 0.2) : n[3] ? th - inv(n[3], th * 0.2) : clamp(d.y, th * 0.2 + 1, th * 0.8 - 1);
  }
  // someone came to sit in, or left: a chair taken by someone else is a new disc
  S.guests.addEventListener('change', () => { if (!T.W) return; for (const d of discs) if (d.st.chair && d.who !== d.st.from + d.st.name) setPool(d, -1); discs = discs.filter((d) => !d.st.chair || d.who === d.st.from + d.st.name); const had = new Set(discs); populate(); for (const d of discs) if (!had.has(d)) { d.x = T.W / 2; d.y = R; d.line = performance.now(); d.to = null; } else if (!handled && d.pool < 0 && !d.ml.pts) { d.line = performance.now(); d.to = null; } });
  let lastW = 0, lastH = 0, seenR = 0, handled = !!Object.keys(S.tablePos || {}).length;   // until someone moves a disc, a new size lays them out afresh
  T.on = () => { if (discs.length && lastW && (Math.abs(lastW - T.W) > 1 || Math.abs(lastH - T.H) > 1)) { for (const d of discs) { d.x *= T.W / lastW; d.y *= T.H / lastH; } const same = Math.abs((T.W / T.H) / (lastW / lastH) - 1) < 0.12; R = fitR(); home(); if (handled) for (const d of discs) if (d.nb && !d.held) place(d, d.nb, d.pool, same); if (!handled) for (const d of discs) if (d.pool < 0) { d.x = d.hx; d.y = d.hy; } untangle(); seenR = R; stir = performance.now() + 500; } lastW = T.W; lastH = T.H; if (!discs.length) populate(); };
  S.tableDump = () => (T.W && discs.length && handled ? Object.fromEntries(discs.map((d) => [d.st.id, [+(d.x / T.W).toFixed(3), +(d.y / T.H).toFixed(3), ...near(d).map((v) => +v.toFixed(2)), d.pool, +(T.W / T.H).toFixed(2)]])) : S.tablePos);

  // undo: how the table lay before a hand came down on it (places, pools, levels, who is off or alone, the edges)
  const EDGES = () => [...[0, 1, 2, 3].map((i) => `edge.${i}`), ...Object.keys(FX).map((n) => `edge.k.${n}`)];
  S.tableState = () => ({ at: Object.fromEntries(discs.map((d) => [d.st.id, [d.x / T.W, d.y / T.H, d.z]])), own: handled, p: Object.fromEntries([...EDGES(), ...song.stems.flatMap((st) => ['mute', 'solo', 'gain'].map((k) => `band.${st.id}.${k}`))].map((k) => [k, P.get(k)])) });
  S.tableApply = (t) => {
    for (const [k, v] of Object.entries(t.p)) if (v !== undefined && P.get(k) !== v) P.set(k, v);
    for (const d of discs) { const a = t.at[d.st.id]; if (!a) continue; d.ml.clear(); d.z = a[2]; d.to = [a[0] * T.W, a[1] * T.H]; d.line = performance.now(); d.own = true; d.vx = d.vy = 0; } handled = t.own;
  };
  let before = null;
  const hold = () => { if (!before && T.W) before = S.tableState(); };
  const done = (did = true) => { const b = before; before = null; if (b && did && !q.rec) q.snapshotTable(b); };   // (while recording, undo takes back the whole take)

  /** What a place on the table means: how much of each edge. Nothing inside the middle; all of it against the edge. */
  function near(d) {
    if (d.pool >= 0 || !T.W) return [0, 0, 0, 0]; const th = TH(), inX = T.W * 0.2, inY = th * 0.2, lim = E + R * 0.6, f = (v, z) => clamp((z - v) / (z - lim), 0, 1);
    return [f(d.x, inX), f(T.W - d.x, inX), f(d.y, inY), f(th - d.y, inY)];
  }
  function commit(d, step = 0.03) {
    const n = near(d), want = {}; for (let i = 0; i < 4; i++) { const e = edgeFx(i); want[e] = Math.max(want[e] || 0, n[i]); }
    for (const e of Object.keys(FX)) { const p = `band.${d.st.id}.fx.${e}`, v = +(want[e] || 0).toFixed(2), c = P.get(p) || 0; if (v !== c && (Math.abs(v - c) >= step || v === 0 || step === 0)) P.set(p, v); }
  }
  function setPool(d, i, quiet) {
    if (d.pool === i) return; d.pool = i;
    if (i < 0) player.over.delete(d.st.id);
    else { const tr = S.session.state.tracks[d.st.id], B = player.playing ? player.nextBar : player.pausedBar, w = tr && player.resolveSrc(tr, Math.max(0, B - 1)); player.over.set(d.st.id, POOLS[i][1](S, d.st, B, w)); }
    d.run = null; if (!quiet) { buzz(i >= 0 ? [12, 30, 18] : 8); d.splash = performance.now(); }
  }
  // the pools on the tape: what each stem in one really played, bar by bar
  player.on('bar', ({ bar }) => {
    if (!q.rec || q.mode !== 'song') return; const t = Math.floor(q.tl(bar * bpb()) / bpb()); let wrote = false;
    for (const d of discs) {
      if (d.pool < 0) { d.run = null; continue; }
      const w = player.resolve(S.session.state.tracks[d.st.id], bar); if (!w) { d.run = null; continue; }
      const f = w.fx || {}, src = songBar(S, w) + (f.o || 0), fx = w.fx ? { r: f.r ? 1 : 0, s: f.s || 1, u: f.u || 0, g: f.g ?? 1 } : undefined, key = JSON.stringify(fx || 0), sp = fx?.s || 1;
      const run = d.run;
      if (run && q.arr.clips.includes(run.cl) && run.cl.start + run.cl.len === t && run.key === key && Math.abs(run.cl.src + run.cl.len * sp - src) < 1e-3) run.cl.len++;
      else d.run = { key, cl: q.place({ lane: 'stem:' + d.st.id, start: t, len: 1, src, fx, name: POOLS[d.pool][0].toLowerCase() }) };
      if (t + 1 > q.arr.bars) q.arr.bars = t + 1; wrote = true;
    }
    if (wrote) q.changed();
  });

  // ---- fingers: on a disc, drag and throw it (as many at once as you like); on the bare table, a finger pushes; two
  // fingers on the bare table gather, spread and turn everyone
  const fingers = new Map();
  const at = (e) => { const r = box.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const hit = (x, y) => { let best = null, bd = (R + 9) ** 2; for (const d of discs) { if (d.held) continue; const k = (d.x - x) ** 2 + (d.y - y) ** 2; if (k < bd) { bd = k; best = d; } } return best; };
  box.addEventListener('pointerdown', (e) => {
    e.preventDefault(); try { box.setPointerCapture(e.pointerId); } catch { /* fine */ } const [x, y] = at(e), d = hit(x, y);
    if (!fingers.size && !edgeNow) hold();
    const ci = d ? -1 : cornerHit(x, y, T.W, TH(), desk), ei = ci >= 0 ? ci : d || y > TH() ? -1 : x < E ? 0 : x > T.W - E ? 1 : y < E ? 2 : y > TH() - E ? 3 : -1;
    if (ei >= 0 && ![...fingers.values()].some((k) => k.d)) { edgeNow = { i: ei, id: e.pointerId, x, y, moved: false }; buzz(5); return; }
    if (!d) { const o = [...fingers.values()].find((k) => k.d && !k.pin && Math.hypot(k.x - x, k.y - y) < 190); if (o) { o.pin = { id: e.pointerId, d0: Math.max(26, Math.hypot(o.x - x, o.y - y)), z0: o.d.z, x, y }; o.d.pinch = true; clearTimeout(o.timer); o.moved = true; buzz(8); return; } }
    if (d) { handled = true; d.own = true; }
    const f = { d, x, y, x0: x, y0: y, t0: performance.now(), path: [[performance.now(), x, y]], moved: false };
    fingers.set(e.pointerId, f);
    if (d) { d.held = 1; d.vx = d.vy = 0; d.ml.clear(); d.ml.start(x, y); d.seen = performance.now(); f.ox = d.x - x; f.oy = d.y - y; f.timer = setTimeout(() => { if (f.moved) return; f.long = true; const p = `band.${d.st.id}.solo`; P.set(p, !P.get(p)); buzz(25); }, 450); buzz(5); }
  });
  box.addEventListener('pointermove', (e) => {
    const [x, y] = at(e);
    if (edgeNow?.id === e.pointerId) { const along = edgeNow.i < 2 ? y - edgeNow.y : x - edgeNow.x; if (!edgeNow.moved && Math.abs(along) > 7) edgeNow.moved = true; if (edgeNow.moved) { const n = edgeFx(edgeNow.i), v = clamp(alongEdge(edgeNow.i, x, y, T.W, TH(), desk), 0, 1), w = Math.round(v * 50) / 50; if (w !== P.get(`edge.k.${n}`)) P.set(`edge.k.${n}`, w); } return; }
    const pf = [...fingers.values()].find((k) => k.pin?.id === e.pointerId || (k.pin && fingers.get(e.pointerId) === k));
    if (pf) { if (pf.pin.id === e.pointerId) { pf.pin.x = x; pf.pin.y = y; } else { pf.x = x; pf.y = y; } const d = pf.d, z = clamp(pf.pin.z0 * (Math.max(20, Math.hypot(pf.x - pf.pin.x, pf.y - pf.pin.y)) / pf.pin.d0), 0.42, 1.34); d.z = z; d.seen = performance.now(); const gn = gainOf(z), gp = `band.${d.st.id}.gain`; if (Math.abs((P.get(gp) ?? 0.85) - gn) > 0.012) P.set(gp, gn); return; }
    const f = fingers.get(e.pointerId); if (!f) return;
    if (!f.moved && Math.hypot(x - f.x0, y - f.y0) > 8) { f.moved = true; clearTimeout(f.timer); }
    const bare = [...fingers.values()].filter((k) => !k.d);
    if (!f.d && bare.length === 2) {
      const o = bare.find((k) => k !== f), cx = (f.x + o.x) / 2, cy = (f.y + o.y) / 2, d0 = Math.max(30, Math.hypot(f.x - o.x, f.y - o.y)), d1 = Math.max(30, Math.hypot(x - o.x, y - o.y)), a0 = Math.atan2(f.y - o.y, f.x - o.x), a1 = Math.atan2(y - o.y, x - o.x), k = d1 / d0, c = Math.cos(a1 - a0) * k, s = Math.sin(a1 - a0) * k;
      for (const d of discs) { if (d.held || d.pool >= 0) continue; const dx = d.x - cx, dy = d.y - cy; d.x = clamp(cx + dx * c - dy * s, R, T.W - R); d.y = clamp(cy + dx * s + dy * c, R, TH() - R); d.dirty = true; }
      stir = performance.now();
    }
    f.x = x; f.y = y; f.path.push([performance.now(), x, y]); if (f.path.length > 8) f.path.shift();
    if (f.d && f.moved) { const q2 = rad(f.d) * 0.7; f.d.x = clamp(x + f.ox, q2, T.W - q2); f.d.y = clamp(y + f.oy, q2, T.H - q2); f.d.dirty = true; f.d.seen = performance.now(); f.d.ml.add(f.d.x, f.d.y); }
  });
  let did = false;
  const up = (e) => {
    if (edgeNow?.id === e.pointerId) { const n = edgeNow; edgeNow = null; done(n.moved); if (!n.moved) choose(n.i); return; }
    const pf = [...fingers.values()].find((k) => k.pin?.id === e.pointerId); if (pf) { pf.pin = null; pf.pinned = true; pf.d.pinch = false; const [x, y] = at(e); void x; void y; pf.ox = pf.d.x - pf.x; pf.oy = pf.d.y - pf.y; return; }
    const f = fingers.get(e.pointerId); if (!f) return; if (f.pin) { f.d.pinch = false; f.pin = null; f.pinned = true; } fingers.delete(e.pointerId); clearTimeout(f.timer); const d = f.d; f.did = f.moved || f.long || f.pinned || (d && performance.now() - f.t0 < 420); did ||= f.did; if (!fingers.size) { done(did); did = false; } if (!d) return;
    d.held = 0; settle = performance.now(); d.seen = performance.now(); if (f.long || f.pinned) { d.ml.clear(); return; }
    if (orbit && f.moved && d.ml.end()) { d.vx = d.vy = 0; buzz(14); toast(`${d.st.name} goes round · touch it to stop`); return; } d.ml.clear();
    if (!f.moved) { if (performance.now() - f.t0 < 420) { const p = `band.${d.st.id}.mute`; P.set(p, !P.get(p)); buzz(8); } return; }
    const n = performance.now(), old = f.path.find((k) => n - k[0] < 90); if (f.pinned) return; if (old && n - old[0] > 8) { const k = 1000 / (n - old[0]); d.vx = clamp((f.x - old[1]) * k, -2200, 2200); d.vy = clamp((f.y - old[2]) * k, -2200, 2200); }
  };
  // a mouse has no second finger: the wheel over a disc makes it louder or softer
  box.addEventListener('wheel', (e) => { const [x, y] = at(e), d = hit(x, y); if (!d) return; e.preventDefault(); if (!d.pinch) { hold(); done(); } d.z = clamp(d.z * (e.deltaY < 0 ? 1.06 : 1 / 1.06), 0.42, 1.34); d.seen = performance.now(); d.pinch = true; clearTimeout(d.wt); d.wt = setTimeout(() => { d.pinch = false; }, 600); const gp = `band.${d.st.id}.gain`, gn = gainOf(d.z); if (Math.abs((P.get(gp) ?? 0.85) - gn) > 0.005) P.set(gp, gn); }, { passive: false });
  box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up); box.addEventListener('contextmenu', (e) => e.preventDefault());

  // ---- choosing what an edge does
  function choose(i) {
    const cur = edgeFx(i), sheet = h('div', { class: 'edgepick' }), close = () => { sheet.remove(); };
    sheet.append(h('div', { class: 'edgepick-in' }, h('p', {}, `The ${['left', 'right', 'top', 'bottom'][i]} edge`), h('div', { class: 'edgegrid' }, ...Object.entries(FX).map(([n, [nm]]) => h('button', { type: 'button', class: n === cur ? 'on' : '', onclick: () => { hold(); done(n !== cur); const o = [0, 1, 2, 3].find((k) => k !== i && edgeFx(k) === n); if (o !== undefined) P.set(`edge.${o}`, cur, { by: 'ui' }); P.set(`edge.${i}`, n, { by: 'ui' }); for (const d of discs) commit(d, 0); buzz(12); close(); } }, signSvg(n), nm)))));
    // the table underneath must not take these touches, and the touch that opened the sheet must not close it again
    let began = false; for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) sheet.addEventListener(t, (e) => { if (t === 'pointerdown') began = true; e.stopPropagation(); });
    sheet.addEventListener('click', (e) => { if (!began) { e.stopPropagation(); e.preventDefault(); return; } if (e.target === sheet) close(); }, true); box.append(sheet);
  }

  // ---- physics
  let last = 0, sound = 0, settle = 0;
  function step(now) {
    const dt = Math.min(0.033, (now - last) / 1000 || 0.016); last = now; if (!T.W) return;
    const th = TH(), pw = T.W / POOLS.length, push = [...fingers.values()].filter((f) => !f.d && f.moved), busyT = roll || push.length || now - stir < 400;
    let any = busyT || now - settle < 700;
    if (push.length) handled = true;
    // only what your hand moved may take on something new: a disc that is merely nudged stays in its place's meaning
    const keep = busyT ? [] : discs.filter((d) => !d.own && !d.held && !d.line && !d.ml.pts).map((d) => [d, d.pool, near(d).every((v) => !v)]);
    for (const d of discs) {
      if (d.held) { any = true; continue; }
      const lp = d.ml.now(); if (lp) { any = true; d.x = lp[0]; d.y = lp[1]; d.vx = d.vy = 0; d.dirty = true; continue; }
      const R0 = R; void R0;
      if (roll) { d.vx += grav[0] * 1500 * dt; d.vy += grav[1] * 1500 * dt; }
      else if (d.y > th + 2) { const i = clamp(Math.floor(d.x / pw), 0, POOLS.length - 1), others = discs.filter((o) => o !== d && o.y > th + 2 && Math.floor(o.x / pw) === i).length; if (!others) { d.vx += ((i + 0.5) * pw - d.x) * 9 * dt; d.vy += (th + PH * 0.46 - d.y) * 9 * dt; } }
      for (const f of push) { const dx = d.x - f.x, dy = d.y - f.y, l = Math.hypot(dx, dy) || 1, o = rad(d) + 24 - l; if (o > 0) { d.x += (dx / l) * o; d.y += (dy / l) * o; d.vx += (dx / l) * o * 14; d.vy += (dy / l) * o * 14; d.dirty = true; } }
      const k = Math.exp(-dt * (roll ? 1.1 : 3.4)); d.vx *= k; d.vy *= k;
      if (Math.abs(d.vx) + Math.abs(d.vy) < 4 && !roll) { d.vx = d.vy = 0; if (now - settle > 700 && !d.line) d.own = false; continue; }
      any = true; d.dirty = true; d.x += d.vx * dt; d.y += d.vy * dt;
      const wall = (v) => { if (Math.abs(v) > 260 && now - sound > 60) { sound = now; buzz(Math.min(14, Math.abs(v) / 90)); } return -v * 0.55; };
      const r = rad(d) * 0.75; if (d.x < r) { d.x = r; d.vx = wall(d.vx); } else if (d.x > T.W - r) { d.x = T.W - r; d.vx = wall(d.vx); }
      if (d.y < r) { d.y = r; d.vy = wall(d.vy); } else if (d.y > T.H - r) { d.y = T.H - r; d.vy = wall(d.vy); }
    }
    if (any) for (let i = 0; i < discs.length; i++) for (let j = i + 1; j < discs.length; j++) {
      const a = discs[i], b = discs[j], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy, min = rad(a) + rad(b); if (l2 >= min * min || a.ml.pts || b.ml.pts || a.held || b.held || a.line || b.line) continue;   // a disc in the hand passes over the others
      const l = Math.sqrt(l2) || 0.01, nx = dx / l, ny = dy / l, o = (min - l) / 2;
      if (!a.held) { a.x -= nx * o; a.y -= ny * o; a.dirty = true; } if (!b.held) { b.x += nx * o; b.y += ny * o; b.dirty = true; }
      const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny; if (rv < 0) { const im = -rv * 0.75; if (!a.held) { a.vx -= im * nx; a.vy -= im * ny; } if (!b.held) { b.vx += im * nx; b.vy += im * ny; } }
    }
    for (const [d, pool, mid] of keep) {
      const r = rad(d), x0 = d.x, y0 = d.y, ix = T.W * 0.2, iy = th * 0.2;
      if (pool >= 0) { d.x = clamp(d.x, pool * pw + 2, (pool + 1) * pw - 2); d.y = Math.max(d.y, th + 6); } else if (mid) { d.x = clamp(d.x, ix, T.W - ix); d.y = clamp(d.y, iy, th - iy); } else d.y = Math.min(d.y, th - r * 0.3);
      if (d.x !== x0) d.vx = 0; if (d.y !== y0) d.vy = 0;
    }
    for (const d of discs) { const r = rad(d) * 0.7; d.x = clamp(d.x, r, T.W - r); d.y = clamp(d.y, r, T.H - r); if (!d.held || d.dirty) setPool(d, poolOf(d)); }
    if (now - tiltAt > 70) { tiltAt = now; for (const d of discs) if (d.dirty) { const still = !d.held && Math.abs(d.vx) + Math.abs(d.vy) < 4; const run = d.ml.pts; commit(d, still && !run ? 0 : 0.03); if (still && !run) d.dirty = false; } }
  }

  // ---- buttons: roll, line up
  const rollB = h('button', { type: 'button', class: 'chip roll', title: 'Tilt the phone and everything rolls' }, 'Roll');
  rollB.onclick = async () => { if (!Motion.got) { await askSensors(); Motion.set(true); await new Promise((r) => setTimeout(r, 350)); } if (!Motion.got) { toast('Rolling needs the phone’s motion sensors'); return; } if (!Motion.on) Motion.set(true); Motion.b0 = null; if (!roll) { hold(); done(); handled = true; } roll = !roll; grav = [0, 0]; rollB.setAttribute('aria-pressed', roll); buzz(12); if (roll) toast('Tilt: they roll · throw one into a pool'); };
  const lineB = h('button', { type: 'button', class: 'chip', title: 'Everyone back to the middle: the song as it is', onclick: () => { hold(); done(); roll = false; rollB.setAttribute('aria-pressed', false); home(); for (const d of discs) { d.ml.clear(); d.z = 1; P.set(`band.${d.st.id}.gain`, 0.85); setPool(d, -1, true); d.to = null; d.own = true; d.line = performance.now(); d.vx = d.vy = 0; } for (const st of song.stems) { P.set(`band.${st.id}.mute`, false); P.set(`band.${st.id}.solo`, false); } buzz(15); } }, 'Line up');
  const orbitB = h('button', { type: 'button', class: 'chip', 'aria-pressed': 'false', title: 'A disc you let go of keeps making the movement you made with it', onclick: () => { orbit = !orbit; orbitB.setAttribute('aria-pressed', orbit); buzz(10); if (orbit) toast('Move a disc and let go: it keeps going'); } }, 'Orbit');
  let sheet = null; const guestB = h('button', { type: 'button', class: 'chip', 'aria-pressed': 'false', title: 'Ask someone from another song to play along, in this song’s tempo and key', onclick: () => { buzz(6); if (sheet) { sheet.remove(); sheet = null; guestB.setAttribute('aria-pressed', 'false'); return; } hold(); done(); sheet = guestSheet(S, { say: toast, onClose: () => { sheet = null; guestB.setAttribute('aria-pressed', 'false'); } }); box.append(sheet); guestB.setAttribute('aria-pressed', 'true'); } }, 'Guests');
  const undoB = h('button', { type: 'button', class: 'chip', title: 'Undo (⌘Z)', onclick: () => q.undo() }, 'Undo'); { const s = () => { undoB.disabled = !q.undos.length; }; q.addEventListener('change', s); s(); }
  if (desk) room.append(h('div', { class: 'bar2 stems-bar' }, h('span', { class: 'cap' }, 'Drag a stem to an edge or into a pool · wheel: level · click: off and on · hold: alone · click a corner: change that edge’s effect'), h('span', { class: 'sp' }), undoB, guestB, orbitB, lineB), map, box);
  else {
    // two ways into the same stems: the table, and the Atlas (every bar of them on one map)
    const tools = h('div', { class: 'row tools2' }, guestB, orbitB, rollB, lineB), at = h('div', { class: 'atlasroom', hidden: true }), one = h('button', { type: 'button', class: 'two', onclick: () => S.showAtlas(false) }, 'Stems'), two = h('button', { type: 'button', class: 'two', onclick: () => S.showAtlas(true) }, 'Atlas');
    S.showAtlas = (on) => { S.atlasOn = on; for (const x of [tools, map, box]) x.hidden = on; at.hidden = !on; one.setAttribute('aria-pressed', !on); two.setAttribute('aria-pressed', on); if (on) S.openAtlasIn?.(at); else S.atlasEl?.leave(); }; S.showAtlas(false);
    room.append(h('div', { class: 'head row twos' }, one, two, h('span', { class: 'sp' }), tools), map, box, at);
  }

  // ---- drawing
  let voiceHad = false;
  function draw() {
    const now = performance.now(), hasVoice = song.stems.some((x) => x.voice && x.cells.some(Boolean)); if (hasVoice !== voiceHad && T.W) { voiceHad = hasVoice; populate(); }
    for (const d of discs) if (d.line) { const k = Math.min(1, (now - d.line) / 450); const [tx, ty] = d.to || [d.hx, d.hy]; d.x += (tx - d.x) * (0.1 + k * 0.5); d.y += (ty - d.y) * (0.1 + k * 0.5); d.vx = d.vy = 0; d.dirty = true; if (k === 1) { d.x = tx; d.y = ty; d.line = 0; d.to = null; } }
    if (seenR && R !== seenR) { seenR = R; home(); if (!handled) for (const d of discs) if (d.pool < 0 && !d.ml.pts) { d.x = d.hx; d.y = d.hy; } untangle(); }
    step(now); if (!T.W) return; seeWho(now); paintTable({ g, W: T.W, th: TH(), T, PH, E, discs, near, edgeFx, P, FX, POOLS, edgeNow, fingers, rad, R, fit, desk, now, S, clamp, gainOf }); drawMap();
  }
  function seeWho(now) { if (now - quietAt <= 200) return; quietAt = now; const B = S.player.playing ? S.player.barNow() : S.player.pausedBar; for (const d of discs) { const w = S.player.resolve(S.session.state.tracks[d.st.id], B), c = w && d.st.cells[w.cell]; d.quiet = !c || c.rms < -45; } }
  function drawMap() {
    const mg = m.g; if (!m.W) return; const n = Math.max(1, q.arr.bars), bw = m.W / n, top = 13, hh = m.H - top - 2; mg.clearRect(0, 0, m.W, m.H);
    for (let b = 0; b < n; b++) { mg.fillStyle = '#f7f5ee30'; const y = hh * Math.min(1, busy(b) / 14); mg.fillRect(b * bw, top + hh - y, Math.max(1, bw - 0.6), y); }
    mg.font = '9px "DIN Alternate", Barlow, "Arial Narrow", sans-serif'; mg.textBaseline = 'top'; for (const c of q.arr.clips) if (c.lane === 'band') { mg.fillStyle = '#ffffff30'; mg.fillRect(c.start * bw, 0, 1, m.H); if (c.name && c.len * bw > 14) { mg.fillStyle = '#c9c6bd'; mg.fillText(c.name, c.start * bw + 3, 1); } }
    if (q.arr.cycle) { mg.fillStyle = '#e8a83824'; mg.fillRect(q.arr.cycle[0] * bw, 0, (q.arr.cycle[1] - q.arr.cycle[0]) * bw, m.H); }
    mg.fillStyle = q.rec ? '#d94e28' : '#e8a838'; mg.fillRect((q.tl(q.nowBeat()) / bpb()) * bw - 1, 0, 2, m.H);
  }
  S.rooms.stems = {
    tilt: (x, y) => { grav = [x, -y]; },
    shake: () => { hold(); done(); handled = true; for (const d of discs) { if (d.held) continue; d.own = true; const a = Math.random() * 7, v = 500 + Math.random() * 900; d.vx += Math.cos(a) * v; d.vy += Math.sin(a) * v * 0.7; } toast('Shaken'); },
    draw, show: () => { if (T.W && !discs.length) populate(); }, bg: () => { if (discs.some((d) => d.ml.pts)) step(performance.now()); }, hide: () => { if (roll) { roll = false; rollB.setAttribute('aria-pressed', false); } },
  };
  S.table = { near, edgeFx, choose, get discs() { return discs; }, TH, get T() { return T; }, get R() { return R; } };
}
