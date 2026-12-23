// The Atlas: every bar of every stem as one dot on a map of how it sounds — darker to brighter across, still to
// busy upwards, in its musician's colour, as big as it is loud. Touch a dot and you hear that bar (in time with
// the band, looping while you hold; a mouse only has to rest on it); sweep across the map and you play a path through the song's sounds. With
// "Draw onto the tape" on, the path is written on the musicians' lanes in the Arrangement, a bar at a time.
// The bars the band is playing right now glow where they sit on the map. How a dot sounds is yours to shape: an
// envelope, how much of the bar, how many dots at once, pitch, tone, sends (atlas-voice.js makes the sound).
import { onDark } from './lab.js';
import { h } from '../lib/util.js';
import { knob, choice, toggle } from './ui.js';
import { AtlasVoices, envTimes, ms } from './atlas-voice.js';

export function openAtlas(S, { say = () => {}, room = null } = {}) {
  if (!S.feat) { say('The Atlas needs this song measured first'); return; }
  if (S.atlasEl) { S.atlasEl.hidden = false; S.atlasEl.open(); return; }
  const f = S.feat, song = S.song, cb = song.barsPerCell, p = S.player, q = S.seq;
  // the dots: placed by rank, so they spread over the whole map instead of crowding in one corner
  const pts = [];
  for (const st of song.stems) { if (st.voice) continue; const rows = f.stems[st.id] || []; rows.forEach((x, b) => { if (x && x.d > -48 && st.cells[Math.floor(b / cb)]) pts.push({ st, b, x, bright: x.b + x.n * 0.15, busy: x.o.reduce((a, v) => a + v, 0) }); }); }
  const rank = (k) => { const s = [...pts].sort((a, b) => a[k] - b[k]); s.forEach((pt, i) => { pt[k + 'R'] = i / Math.max(1, s.length - 1); }); };
  rank('bright'); rank('busy');
  for (const pt of pts) { pt.u = 0.04 + 0.92 * pt.brightR + (Math.random() - 0.5) * 0.01; pt.v = 0.06 + 0.88 * pt.busyR + (Math.random() - 0.5) * 0.01; pt.r = 2 + Math.max(0, Math.min(1, (pt.x.d + 48) / 36)) * 5; }
  const byKey = new Map(pts.map((pt) => [pt.st.id + ':' + pt.b, pt]));

  const cv = h('canvas'), g = cv.getContext('2d'), stat = h('canvas'), sg = stat.getContext('2d');
  const now = h('span', { class: 'atlas-now' }, S.phone ? 'Touch a dot to hear it · pinch to zoom' : 'Move over the dots to play them · scroll to zoom');
  const drawB = h('button', { type: 'button', class: 'atlas-draw', title: 'Write the path you play onto the musicians’ lanes in the Arrangement, a bar at a time' }, h('i'), S.phone ? 'Draw onto the tape' : 'Draw onto the arrangement');
  const bar = h('i'), pct = h('span'), load = h('span', { class: 'atlas-load', role: 'status', hidden: true }, pct, h('b', {}, bar));
  const zb = (l, t, f) => h('button', { type: 'button', title: t, 'aria-label': t, onclick: f }, l), zOut = zb('−', 'Zoom out', () => zoomBy(1 / 1.8)), zIn = zb('+', 'Zoom in (or scroll, or pinch, on the map)', () => zoomBy(1.8)), zAll = zb('All', 'Show the whole map', () => glide(1, 0, 0));
  const mini = h('canvas', { class: 'atlas-mini', hidden: true, title: 'Where you are on the map: drag to move' }), mg = mini.getContext('2d');
  const close = h('button', { type: 'button', class: 'atlas-x', 'aria-label': 'Close the Atlas' }, '×');
  const out = new Set();   // families taken off the map
  const V = (S.atlasV ??= new AtlasVoices(S)), P = S.params;
  const fams = [...new Map(song.stems.filter((s) => !s.voice).map((s) => [s.group, s.color])).entries()];
  const el = h('div', { id: 'atlas', class: room ? 'in-room' : '' },
    h('div', { class: 'atlas-top' }, room ? '' : h('b', { class: 'atlas-t' }, 'Atlas'), h('span', { class: 'atlas-leg' }, ...fams.map(([gname, col]) => h('button', { type: 'button', 'aria-pressed': 'true', title: `${gname}: on the map or not`, onclick: (e) => { out.has(gname) ? out.delete(gname) : out.add(gname); e.currentTarget.setAttribute('aria-pressed', !out.has(gname)); paintStatic(); paintMini(); } }, h('i', { style: { background: col } }), gname))), h('span', { class: 'sp' }), drawB, room ? '' : close),
    h('div', { class: 'atlas-map' }, cv, mini, h('span', { class: 'ax ax-x' }, 'darker  ←  →  brighter'), h('span', { class: 'ax ax-y' }, 'still  ↓  ↑  busy')),
    h('div', { class: 'atlas-row' }, now, load, h('div', { class: 'atlas-zoom', role: 'group', 'aria-label': 'Zoom' }, zOut, zIn, zAll)), controls());
  (room || document.body).append(el); S.atlasEl = el;
  let W = 0, H = 0, raf = 0;
  const box = el.querySelector('.atlas-map');
  const size = () => { const r = box.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; for (const c of [cv, stat]) { c.width = W * d; c.height = H * d; } cv.style.width = W + 'px'; cv.style.height = H + 'px'; g.setTransform(d, 0, 0, d, 0, 0); sg.setTransform(d, 0, 0, d, 0, 0); setView(view.z, view.x, view.y); };
  new ResizeObserver(size).observe(box);
  // ---- the part of the map in view: z times enlarged, x and y its corner (0..1 of the whole)
  const view = { z: 1, x: 0, y: 0 }, ZMAX = 12; let anim = 0;
  const X = (pt) => (pt.u - view.x) * view.z * W, Y = (pt) => (1 - pt.v - view.y) * view.z * H, big = () => view.z ** 0.4;
  let soon = 0;
  const setView = (z, x, y) => {
    z = Math.max(1, Math.min(ZMAX, z)); const m = 1 - 1 / z; view.z = z; view.x = Math.max(0, Math.min(m, x)); view.y = Math.max(0, Math.min(m, y)); paintStatic(); paintMini();
    zOut.disabled = zAll.disabled = z <= 1.001; zIn.disabled = z >= ZMAX - 0.01; clearTimeout(soon); if (z > 1.2) soon = setTimeout(inView, 250);
  };
  const inView = () => { const urls = [...new Set(pts.filter((pt) => !out.has(pt.st.group) && X(pt) > 0 && X(pt) < W && Y(pt) > 0 && Y(pt) < H).map((pt) => V.url(pt)))]; V.ahead(S.phone ? urls.slice(0, 10) : urls); };   // what you look at is loaded first
  /** f times closer; the point (px, py) of the map stays where it is. */
  const zoomAt = (f, px, py, z0 = view) => { const z = Math.max(1, Math.min(ZMAX, z0.z * f)); return [z, z0.x + px / (W * z0.z) - px / (W * z), z0.y + py / (H * z0.z) - py / (H * z)]; };
  const glide = (z, x, y) => { cancelAnimationFrame(anim); const a = { ...view }, t0 = performance.now(); if (matchMedia('(prefers-reduced-motion:reduce)').matches) { setView(z, x, y); return; } const step = (t) => { const k = Math.min(1, Math.max(0, (t - t0) / 220)), e = 1 - (1 - k) ** 3, zz = a.z * (z / a.z) ** e, q = Math.abs(1 / z - 1 / a.z) < 1e-6 ? e : (1 / zz - 1 / a.z) / (1 / z - 1 / a.z); setView(zz, a.x + (x - a.x) * q, a.y + (y - a.y) * q); if (k < 1) anim = requestAnimationFrame(step); }; anim = requestAnimationFrame(step); };
  const zoomBy = (f) => { const near = V.view().find(([pt]) => X(pt) > 0 && X(pt) < W && Y(pt) > 0 && Y(pt) < H)?.[0]; glide(...zoomAt(f, near ? X(near) : W / 2, near ? Y(near) : H / 2)); };   // towards the dot that sounds, else the middle
  function paintMini() {
    mini.hidden = !!S.phone || view.z <= 1.001; if (mini.hidden) return; const w = 132, hh = Math.round((w * H) / W), d = 2; if (mini.width !== w * d || mini.height !== hh * d) { mini.width = w * d; mini.height = hh * d; mini.style.width = w + 'px'; mini.style.height = hh + 'px'; }
    mg.setTransform(d, 0, 0, d, 0, 0); mg.fillStyle = '#4a4e48'; mg.fillRect(0, 0, w, hh); for (const pt of pts) { if (out.has(pt.st.group)) continue; mg.fillStyle = onDark(pt.st.color || '#f7f5ee'); mg.fillRect(pt.u * w - 0.75, (1 - pt.v) * hh - 0.75, 1.5, 1.5); }
    mg.strokeStyle = '#f7f5ee'; mg.lineWidth = 2; mg.strokeRect(view.x * w + 1, view.y * hh + 1, w / view.z - 2, hh / view.z - 2);
  }
  { let on = false; const go = (e) => { const r = mini.getBoundingClientRect(); cancelAnimationFrame(anim); setView(view.z, (e.clientX - r.left) / r.width - 0.5 / view.z, (e.clientY - r.top) / r.height - 0.5 / view.z); };
    mini.addEventListener('pointerdown', (e) => { e.preventDefault(); on = true; try { mini.setPointerCapture(e.pointerId); } catch { /* fine */ } go(e); }); mini.addEventListener('pointermove', (e) => { if (on) go(e); }); for (const t of ['pointerup', 'pointercancel']) mini.addEventListener(t, () => { on = false; }); }
  box.addEventListener('wheel', (e) => {
    e.preventDefault(); cancelAnimationFrame(anim); const r = cv.getBoundingClientRect(), u = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? H : 1, dx = e.deltaX * u, dy = e.deltaY * u;
    if (!e.ctrlKey && Math.abs(dx) > Math.abs(dy)) { setView(view.z, view.x + dx / (W * view.z), view.y); return; }   // sideways moves along
    setView(...zoomAt(Math.exp(-Math.max(-60, Math.min(60, dy)) * (e.ctrlKey ? 0.012 : 0.0045)), e.clientX - r.left, e.clientY - r.top));
  }, { passive: false });
  if (!S.phone) { let z0 = null; box.addEventListener('gesturestart', (e) => { e.preventDefault(); z0 = { ...view }; }); box.addEventListener('gesturechange', (e) => { e.preventDefault(); if (!z0) return; const r = cv.getBoundingClientRect(); setView(...zoomAt(e.scale, e.clientX - r.left, e.clientY - r.top, z0)); }); box.addEventListener('gestureend', (e) => { e.preventDefault(); z0 = null; }); }   // Safari's trackpad pinch
  function paintStatic() {
    sg.clearRect(0, 0, W, H);
    sg.strokeStyle = '#ffffff0c'; for (let i = 1; i < 4; i++) { const x = (i / 4 - view.x) * view.z * W, y = (i / 4 - view.y) * view.z * H; sg.beginPath(); sg.moveTo(x, 0); sg.lineTo(x, H); sg.moveTo(0, y); sg.lineTo(W, y); sg.stroke(); }
    const k = big();
    for (const pt of pts) { sg.globalAlpha = out.has(pt.st.group) ? 0.1 : S.phone || V.ready(pt) ? 0.95 : 0.4; sg.fillStyle = onDark(pt.st.color || '#f7f5ee'); sg.beginPath(); sg.arc(X(pt), Y(pt), pt.r * k, 0, 7); sg.fill(); }
    sg.globalAlpha = 1;
  }

  // a dot brightens when its sound is here; around the hand they come first
  let later = 0; V.onready = () => { if (!S.phone) later ||= setTimeout(() => { later = 0; if (!el.hidden) paintStatic(); }, 250); };
  // how far the loading is: a small bar beside the line of text, gone when everything is here
  const cells = [...new Map(pts.map((pt) => [V.url(pt), pt])).values()]; let lt = 0, full = 0;
  const showLoad = () => { lt = 0; const on = V.busy.size > 0; if (on) { const n = cells.filter((pt) => V.ready(pt)).length; full = Math.round((100 * n) / cells.length); } pct.textContent = V.warm ? `Loading sounds ${full}%` : 'Loading'; load.classList.toggle('some', !V.warm); bar.style.width = V.warm ? full + '%' : ''; load.hidden = !on; };
  V.onbusy = () => { lt ||= setTimeout(showLoad, load.hidden ? 350 : 200); };
  const near = (mx, my) => { const urls = pts.filter((pt) => !out.has(pt.st.group)).map((pt) => [(X(pt) - mx) ** 2 + (Y(pt) - my) ** 2, pt]).sort((a, b) => a[0] - b[0]).slice(0, S.phone ? 6 : 16).map(([, pt]) => V.url(pt)); V.ahead(urls); };
  const everything = () => { if (S.phone || navigator.connection?.saveData) return; const urls = [...new Set(pts.map((pt) => V.url(pt)))]; for (let i = urls.length - 1; i > 0; i--) { const j = (i * 7919) % (i + 1); [urls[i], urls[j]] = [urls[j], urls[i]]; } V.ahead(urls, true); };   // spread over the whole map
  // ---- fingers: each one holds the dots nearest to it (as many as Dots says); with Hold on they go on after it lifts
  const fingers = new Map(); let kept = [], gesture = [], over = [], quiet = null;   // over: under a mouse that is not pressed
  const nearest = (mx, my, here = false) => { const n = P.get('atlas.voices') || 1, lim = ((here ? 55 : 30) + (n - 1) * 12) ** 2; return pts.filter((pt) => !out.has(pt.st.group) && (!here || V.ready(pt))).map((pt) => [(X(pt) - mx) ** 2 + (Y(pt) - my) ** 2, pt]).filter(([d]) => d < lim).sort((a, b) => a[0] - b[0]).slice(0, n).map(([, pt]) => pt); };
  const held = () => [...new Set([...kept, ...[...fingers.values()].flat()])], want = () => [...new Set([...held(), ...over])];
  const tell = () => { const w = want(); if (w.length) now.textContent = w.length === 1 ? `${w[0].st.name} · bar ${w[0].b + 1}${S.phone ? '' : ' of the song'}` : `${w.length} dots · ${[...new Set(w.map((x) => x.st.name))].join(', ')}`; };
  const same = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
  const at = (e) => { const r = cv.getBoundingClientRect(), n = nearest(e.clientX - r.left, e.clientY - r.top), was = fingers.get(e.pointerId); if (!n.length && was?.length) return; fingers.set(e.pointerId, n); if (was && same(n, was)) return; V.hold(want()); tell(); near(e.clientX - r.left, e.clientY - r.top); };
  // a mouse plays what it moves over, without a click. Between dots the last one goes on; leaving the map lets it go.
  const pass = (e) => {
    if (e.pointerType !== 'mouse' || e.buttons || fingers.size) return; const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top; let n = nearest(mx, my); if (!n.length) return;
    if (n.some((pt) => !V.ready(pt))) { near(mx, my); const h = nearest(mx, my, true); if (h.length) n = h; }   // its sound is still on the way: the nearest one that is here plays
    if (quiet) { if (n[0] === quiet) return; quiet = null; }   // it was just switched off by a click: silent until the mouse moves on
    if (same(n, over)) return; over = n; V.hold(want()); tell(); near(e.clientX - r.left, e.clientY - r.top);
  };
  const away = () => { quiet = null; if (!over.length) return; over = []; V.hold(want()); };
  cv.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !fingers.has(e.pointerId)) away(); });
  // two fingers that lie still play two dots; once they spread or travel together they move the map instead
  const touch = new Map(); let two = null;
  const pair = () => { const [a, b] = [...touch.values()], r = cv.getBoundingClientRect(); return { d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top }; };
  const pinch = (e) => {
    if (e.pointerType === 'mouse' || !touch.has(e.pointerId)) return false; touch.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (!two) return false; if (touch.size < 2) return two.on;
    const q = pair(); if (!two.on) { if (Math.abs(Math.log(q.d / two.d)) < 0.14 && Math.hypot(q.x - two.x, q.y - two.y) < 16) return false; two = { ...q, on: true, v: { ...view } }; cancelAnimationFrame(anim); fingers.clear(); V.hold(want()); finish(); }
    const [z, x, y] = zoomAt(q.d / two.d, two.x, two.y, two.v); setView(z, x - (q.x - two.x) / (W * z), y - (q.y - two.y) / (H * z)); return true;
  };
  const untouch = (e) => { touch.delete(e.pointerId); if (!touch.size) two = null; else if (two?.on && touch.size === 2) two = { ...pair(), on: true, v: { ...view } }; };
  cv.addEventListener('pointerdown', (e) => {
    e.preventDefault(); const was = over; over = [];
    if (e.pointerType !== 'mouse') { touch.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (two?.on) { if (touch.size >= 2) two = { ...pair(), on: true, v: { ...view } }; return; } if (touch.size === 2) two = { ...pair(), on: false }; } try { cv.setPointerCapture(e.pointerId); } catch { /* fine */ } if (!fingers.size) gesture = [];
    if (kept.length && !fingers.size) { const r = cv.getBoundingClientRect(), n = nearest(e.clientX - r.left, e.clientY - r.top), same = !n.length || kept.includes(n[0]); kept = []; if (same) { quiet = n[0] || was[0] || null; V.hold([]); return; } }   // touching what is held, or nothing, lets it go
    at(e);
  });
  cv.addEventListener('pointermove', (e) => { if (pinch(e)) return; if (fingers.has(e.pointerId)) at(e); else pass(e); });
  const lift = (e) => {
    if (e) untouch(e); else { touch.clear(); two = null; }
    if (e && !fingers.has(e.pointerId)) return; const w = held(); if (e) fingers.delete(e.pointerId); else { fingers.clear(); kept = []; over = []; quiet = null; }
    if (e && !fingers.size && P.get('atlas.hold')) kept = w;
    if (e?.type === 'pointerup' && e.pointerType === 'mouse') { const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; if (x >= 0 && y >= 0 && x < r.width && y < r.height) over = nearest(x, y); }   // the button is up, the mouse is still there
    V.hold(want()); if (!fingers.size) finish();
  };
  const finish = () => {
    // drawn bars were written silent while you heard them here; now they sound from the arrangement, backwards or in slices if you played them so
    if (gesture.length) { for (const cl of gesture) { const f = V.clipFx(); if (f) cl.fx = f; else delete cl.fx; } q.changed(); say(`${gesture.length} bar${gesture.length > 1 ? 's' : ''} drawn ${S.phone ? 'onto the tape' : 'onto the arrangement'} · Undo takes ${gesture.length > 1 ? 'them' : 'it'} back`); gesture = []; }
  };
  cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift);
  P.on(({ path, value }) => { if (path === 'atlas.hold' && !value && kept.length) { kept = []; V.hold(want()); } });

  // ---- what a dot does when you hold it
  function controls() {
    const ec = h('canvas'), eg = ec.getContext('2d'), eb = h('div', { class: 'atlas-env', title: 'The envelope: drag the points · double-click resets it', role: 'img', 'aria-label': 'Envelope' }, ec); let ew = 0, eh = 0, grab = -1;
    const G = (k) => P.get('atlas.' + k), pos = () => { const u = (ew - 20) / 4, x0 = 10, a = x0 + 4 + G('a') * (u - 4), d = a + 6 + G('d') * (u - 6), s = d + u * 0.8, top = 10, bot = eh - 8, sy = bot - G('s') * (bot - top); return { x0, top, bot, a: [a, top], d: [d, sy], s: [s, sy], r: [s + 6 + G('r') * (u * 1.2 - 8), bot] }; };
    const paint = () => { if (!ew) return; const o = pos(); eg.fillStyle = '#2b5b84'; eg.fillRect(0, 0, ew, eh); eg.beginPath(); eg.moveTo(o.x0, o.bot); for (const k of ['a', 'd', 's', 'r']) eg.lineTo(...o[k]); eg.strokeStyle = '#e8a838'; eg.lineWidth = 0.01; eg.lineJoin = 'round'; eg.stroke(); eg.lineTo(o.x0, o.bot); eg.fillStyle = '#e8a838'; eg.fill(); eg.lineWidth = 2; ['a', 'd', 'r'].forEach((k, i) => { eg.beginPath(); eg.arc(o[k][0], o[k][1], grab === i ? 6 : 4.5, 0, 7); eg.fillStyle = grab === i ? '#d94e28' : '#f7f5ee'; eg.fill(); eg.strokeStyle = '#1c1c1b'; eg.stroke(); }); };
    new ResizeObserver(() => { const r = eb.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); ew = r.width; eh = r.height; ec.width = ew * d; ec.height = eh * d; ec.style.width = ew + 'px'; ec.style.height = eh + 'px'; eg.setTransform(d, 0, 0, d, 0, 0); paint(); }).observe(eb);
    const xy = (e) => { const r = eb.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, cl = (v) => +Math.max(0, Math.min(1, v)).toFixed(3);
    const drag = (e) => { const [x, y] = xy(e), o = pos(), u = (ew - 20) / 4; if (grab === 0) P.set('atlas.a', cl((x - o.x0 - 4) / (u - 4))); else if (grab === 1) { P.set('atlas.d', cl((x - o.a[0] - 6) / (u - 6))); P.set('atlas.s', cl((o.bot - y) / (o.bot - o.top))); } else P.set('atlas.r', cl((x - o.s[0] - 6) / (u * 1.2 - 8))); };
    eb.addEventListener('pointerdown', (e) => { e.preventDefault(); const [x, y] = xy(e), o = pos(), D = ['a', 'd', 'r'].map((k) => (o[k][0] - x) ** 2 + ((o[k][1] - y) * 0.6) ** 2); grab = D.indexOf(Math.min(...D)); try { eb.setPointerCapture(e.pointerId); } catch { /* fine */ } drag(e); paint(); });
    eb.addEventListener('pointermove', (e) => { if (grab >= 0) drag(e); }); for (const t of ['pointerup', 'pointercancel']) eb.addEventListener(t, () => { grab = -1; paint(); }); eb.addEventListener('dblclick', () => { for (const k of 'adsr') P.reset('atlas.' + k); });
    P.on(({ path }) => /^atlas\.[adsr]$/.test(path) && paint());
    const K = (k, l, o) => knob(P, 'atlas.' + k, l, o), T = (k) => (v) => ms(envTimes[k](v));
    const env = h('section', { class: 'grp atlas-g env' }, h('span', { class: 'gl' }, 'Envelope'), h('div', { class: 'env-in' }, eb, h('div', { class: 'gk' }, K('a', 'Attack', { fmt: T('a') }), K('d', 'Decay', { fmt: T('d') }), K('s', 'Sustain'), K('r', 'Release', { fmt: T('r') }))));
    const bar = h('section', { class: 'grp atlas-g bar' }, h('span', { class: 'gl' }, 'How much of the bar'), choice(P, 'atlas.len', '', [[1, 'All'], [0.5, '1/2'], [0.25, '1/4'], [0.125, '1/8'], [0.0625, '1/16']]), h('div', { class: 'atlas-tg' },
      tip(toggle(P, 'atlas.sync', 'In time'), 'On: it starts on the next sixteenth, at the beat the song is on. Off: at once, from the start of the bar'), tip(toggle(P, 'atlas.retrig', 'Each round'), 'The envelope begins again every time the sound comes round'), tip(toggle(P, 'atlas.reverse', 'Reverse'), 'Backwards'), tip(toggle(P, 'atlas.hold', 'Hold'), 'It goes on after you let go · touch it again to stop')));
    const snd = h('section', { class: 'grp atlas-g snd' }, h('span', { class: 'gl' }, 'Sound'), h('div', { class: 'gk' }, K('voices', 'Dots', { min: 1, max: 6, step: 1, fmt: (v) => v }), K('pitch', 'Pitch', { min: -24, max: 24, step: 1, bipolar: true, fmt: (v) => (v > 0 ? `+${v}` : v) }), K('tone', 'Tone', { min: -1, max: 1, bipolar: true, fmt: (v) => (Math.abs(v) < 0.02 ? '0' : v < 0 ? `dark ${Math.round(-v * 100)}` : `thin ${Math.round(v * 100)}`) }), K('space', 'Space'), K('echo', 'Echo'), K('level', 'Level')));
    const box = h('div', { class: 'atlas-ctl' }, env, bar, snd);
    if (!S.phone) return box;
    const tabs = [['Envelope', env], ['Bar', bar], ['Sound', snd]], bs = tabs.map(([l], i) => h('button', { type: 'button', onclick: () => pick(i) }, l)), pick = (i) => tabs.forEach(([, e], k) => { e.hidden = k !== i; bs[k].setAttribute('aria-pressed', k === i); }); pick(0);
    return h('div', { class: 'atlas-ph' }, h('div', { class: 'seg' }, ...bs), box);
  }
  function tip(b, t) { b.title = t; return b; }

  // ---- drawing onto the tape: each bar you hold a dot through is written on that musician's lane
  let drawing = false;
  drawB.onclick = () => { drawing = !drawing; drawB.classList.toggle('on', drawing); if (drawing) { if (q.mode !== 'song') q.setMode('song'); if (!p.playing) p.play(); } };
  const offBar = p.on('bar', ({ bar }) => {
    const w = held(); if (!drawing || !w.length || q.mode !== 'song') return;
    const bpb = song.beatsPerBar, T = Math.floor(q.tl((bar + 1) * bpb) / bpb);
    if (!gesture.length) q.snapshot();
    for (const pt of w) { if (w.findIndex((x) => x.st === pt.st) !== w.indexOf(pt)) continue; gesture.push(q.place({ lane: 'stem:' + pt.st.id, start: T, len: 1, src: pt.b, fx: { g: 0 }, name: 'atlas' })); }   // (one bar per musician at a time)
    if (T + 1 > q.arr.bars) q.arr.bars = T + 1; q.changed();
  });

  // ---- every frame: what the band plays now glows where it sits
  function frame() {
    if (el.hidden) return; if (!room) raf = requestAnimationFrame(frame); else if (!W) return;
    g.clearRect(0, 0, W, H); g.drawImage(stat, 0, 0, W, H); const k = big();
    if (p.playing) {
      const B = p.barNow();
      for (const st of song.stems) {
        const w = p.resolve(S.session.state.tracks[st.id], B); if (!w) continue;
        const pt = byKey.get(st.id + ':' + (w.cell * cb + w.bar)); if (!pt) continue;
        const ch = S.engine.channels.get(st.id), lv = ch ? Math.min(1, ch.readLevel() * 3) : 0.3;
        g.fillStyle = '#f7f5ee'; g.globalAlpha = 1; g.beginPath(); g.arc(X(pt), Y(pt), pt.r * k + 3 + lv * 10, 0, 7); g.fill();
        g.fillStyle = onDark(pt.st.color || '#f7f5ee'); g.beginPath(); g.arc(X(pt), Y(pt), pt.r * k + 1, 0, 7); g.fill();
      }
    }
    for (const [pt, e] of V.view()) { g.globalAlpha = 0.15 + e * 0.85; g.strokeStyle = '#fff'; g.lineWidth = 1 + e; g.beginPath(); g.arc(X(pt), Y(pt), pt.r * k + 4 + e * 7, 0, 7); g.stroke(); g.globalAlpha = 1; }   // the ring is the envelope
  }
  el.draw = frame;
  el.open = () => { cancelAnimationFrame(raf); requestAnimationFrame(() => { size(); frame(); }); everything(); };
  el.leave = () => { lift(); V.pause(); };
  close.onclick = () => { el.leave(); el.hidden = true; cancelAnimationFrame(raf); };
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !el.hidden && !room) close.onclick(); });
  void offBar;
  el.open();
}
