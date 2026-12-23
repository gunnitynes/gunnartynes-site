// The drawn parts of the look: hairlines and scales, hollow stems that fill with their level, dials with a pointer, and a
// sign for every effect. Ink on a dark ground, with one amber for whatever is at work.
// every effect has a sign of its own, drawn in a 24 x 24 square
import { C, SANS, FIG, inkOn } from './lab.js';
export const SIGN = {
  echo: 'M4 4v16M10 7v10M15.5 9.5v5M20 11v2', space: 'M3.5 3.5h17v17h-17zM9 9h6v6H9zM3.5 3.5 9 9M20.5 3.5 15 9M3.5 20.5 9 15M20.5 20.5 15 15',
  dark: 'M3 7h8c5 0 5 11 10 11', thin: 'M21 7h-8C8 7 8 18 3 18', heat: 'M2.5 12h2L8 5h3.5l1 14H16l3.5-7h2', crush: 'M3 19v-5h4.5V9.500H12V5h4.500v7.500H21V19',
  ring: 'M3 12c4-8.500 14-8.500 18 0-4 8.500-14 8.500-18 0zM3 12h18', wobble: 'M2 12c1.700-9 5-9 6.700 0s5 9 6.700 0 5-9 6.700 0', pulse: 'M2 17h4V7h5v10h5V7h5v10h1',
  fly: 'M4 16c3-10 13-10 16 0M4 16l-1.500-5M4 16l4.500-2.500M20 16l1.500-5M20 16l-4.500-2.500', far: 'M3 20 10 4M21 20 14 4M5 15.500h14M7 11h10M8.700 7h6.600', fade: 'M3 6l18 6-18 6z',
};
const paths = {};
export function sign(g, n, x, y, s, col, lw = 1.5) { const p = (paths[n] ??= new Path2D(SIGN[n])); g.save(); g.translate(x - s / 2, y - s / 2); g.scale(s / 24, s / 24); g.strokeStyle = col; g.lineWidth = lw * 24 / s; g.lineJoin = g.lineCap = 'round'; g.stroke(p); g.restore(); }
export function signSvg(n) { const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', SIGN[n]); s.setAttribute('class', 'sign'); s.append(p); return s; }

export const CORNER = (desk) => (desk ? 46 : 38);
/** Each edge begins in a corner: top at the upper left, right at the upper right, bottom at the lower right, left at the lower left. */
export const cornerAt = (i, W, th, s) => [[0, th - s], [W - s, 0], [0, 0], [W - s, th - s]][i];
export function cornerHit(x, y, W, th, desk) { if (y > th) return -1; const s = CORNER(desk); return [0, 1, 2, 3].find((i) => { const [a, b] = cornerAt(i, W, th, s); return x >= a && x <= a + s && y >= b && y <= b + s; }) ?? -1; }
const M = (desk) => (desk ? 84 : 70);   // where a handle may go: clear of the corners
export const along = (i, x, y, W, th, desk) => { const m = M(desk); return i < 2 ? 1 - (y - m) / (th - 2 * m) : (x - m) / (W - 2 * m); };

// The table is a picture cut from paper: a cream board with a coloured border on every side, each border made of strips that
// fill in as somebody walks into them; the stems are paper discs with a sunburst behind them that follows their level.
const SIDE = [C.ink, C.amber, C.blue, C.red], POOLC = [C.blue, C.red, C.amber, C.olive, C.ink];
const sun = (g, x, y, r0, r1, col, turn) => { const n = 18; g.fillStyle = col; g.beginPath(); for (let k = 0; k < n; k++) { const a = turn + (k / n) * 6.2832, q = r1 * (k % 2 ? 0.93 : 1); g.moveTo(x + Math.cos(a - 0.12) * r0, y + Math.sin(a - 0.12) * r0); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); g.lineTo(x + Math.cos(a + 0.12) * r0, y + Math.sin(a + 0.12) * r0); } g.fill(); };
export function paintTable(o) {
  const { g, W, th, T, PH, E, discs, near, edgeFx, P, FX, POOLS, edgeNow, fingers, rad, R, fit, desk, now, S, clamp, gainOf } = o, s = CORNER(desk), m = M(desk), pw = W / POOLS.length;
  g.fillStyle = C.cream; g.fillRect(0, 0, W, T.H); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 1;
  const ix = W * 0.2, iy = th * 0.2, most = [0, 0, 0, 0]; for (const d of discs) near(d).forEach((v, i) => { most[i] = Math.max(most[i], v); });
  // ---- the borders: strips of paper, thinner towards the middle; they close up from the outside in
  for (let i = 0; i < 4; i++) {
    const side = i < 2, dep = side ? ix : iy, a = edgeNow?.i === i ? 1 : most[i], N = 6, at = (k) => (k <= 0 ? 0 : E + (dep - E) * (k / N) ** 1.25); g.fillStyle = SIDE[i];
    for (let k = 0; k < N; k++) {
      const d0 = at(k), full = at(k + 1), gap = full - d0, on = clamp(a * N - k + 0.35, 0, 1), d1 = k === 0 ? E : d0 + gap * Math.max(0.52 - k * 0.075, on), q = side ? th / W : W / th; if (k === 0 && E > full) continue;
      g.beginPath(); for (const [d, l] of [[d0, 0], [d0, 1], [d1, 1], [d1, 0]]) { const u = l ? (side ? th : W) - d * q : d * q, v = i === 0 || i === 2 ? d : (side ? W : th) - d; side ? g.lineTo(v, u) : g.lineTo(u, v); } g.closePath(); g.fill();
    }
  }
  // ---- pools: five tiles
  g.fillStyle = C.ink; g.fillRect(0, th, W, PH);
  POOLS.forEach(([nm], i) => {
    const inside = discs.filter((d) => d.pool === i), x = i * pw + (i ? 2 : 0), w = pw - (i ? 2 : 0), y = th + 4, hh = PH - 4, sp = clamp(Math.max(0, ...inside.map((d) => 1 - (now - (d.splash || -1e6)) / 700)), 0, 1), cx = x + w / 2, cy = y + hh * 0.42, on = inside.length > 0, col = POOLC[i], fg = inkOn(col), t = on ? now / 1000 : 0.4;
    g.save(); g.beginPath(); g.rect(x, y, w, hh); g.clip(); g.fillStyle = i === 4 ? C.nickel : col; g.fillRect(x, y, w, hh); const f2 = i === 4 ? C.ink : fg; g.fillStyle = g.strokeStyle = f2; g.globalAlpha = on ? 1 : 0.62;
    if (i === 0) for (let k = 3; k >= 0; k--) { g.fillStyle = k % 2 ? f2 : col; g.beginPath(); g.arc(cx, cy, 6 + k * 7.5, 0, 7); g.fill(); }
    else if (i === 1) { g.lineWidth = 5; for (let k = 0; k < 3; k++) { const r = 7 + k * 9; g.beginPath(); g.arc(cx, cy, r, -t * 1.5 + k, -t * 1.5 + k + 4.4); g.stroke(); } }
    else if (i === 2) for (let k = 0; k < 3; k++) { g.beginPath(); const y0 = cy - 20 + k * 16, f = (u) => Math.sin(u * 0.055 + t) * 5; for (let u = 0; u <= w + 6; u += 6) g.lineTo(x + u, y0 + f(u)); for (let u = w + 6; u >= 0; u -= 6) g.lineTo(x + u, y0 + 7 + f(u)); g.fill(); }
    else if (i === 3) { const q = Math.min(13, w / 7); for (let k = 0; k < 3; k++) for (let u = 0; u < 5; u++) if ((u + k + (on ? Math.floor(t * 8) : 0)) % 2) g.fillRect(cx + (u - 2.5) * q, cy - 20 + k * 14, q * 0.86, 11); }
    else { g.lineWidth = 4; g.beginPath(); for (let k = 0; k <= 40; k++) { const a = k * 0.32 + t * 0.6; g.lineTo(cx + Math.cos(a) * (6 + k * 0.62), cy + Math.sin(a * 1.35) * (5 + k * 0.42)); } g.stroke(); }
    g.globalAlpha = 1; if (sp > 0) { g.strokeStyle = f2; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, (1 - sp) * w * 0.6, 0, 7); g.stroke(); }
    g.font = `700 ${desk ? 11.5 : 10}px ${SANS}`; const tw = g.measureText(nm.toUpperCase()).width + 12; g.fillStyle = on ? C.cream : C.ink; g.fillRect(cx - tw / 2, y + hh - 22, tw, 16); g.fillStyle = on ? C.ink : C.cream; g.fillText(nm.toUpperCase(), cx, y + hh - 13.5); g.restore();
  });
  g.lineWidth = 1;
  // ---- the edges: a sign in the corner (what it does, touch to change it), and a handle along it (its character)
  for (let i = 0; i < 4; i++) {
    const n = edgeFx(i), [nm] = FX[n], side = i < 2, act = edgeNow?.i === i, k = P.get(`edge.k.${n}`), lit = act || most[i] > 0.02, off = E / 2, hx = i === 0 ? off : i === 1 ? W - off : m + k * (W - 2 * m), hy = i === 2 ? off : i === 3 ? th - off : m + (1 - k) * (th - 2 * m), col = SIDE[i], fg = inkOn(col);
    g.fillStyle = fg; for (let j = 0; j <= 20; j++) { const u = j / 20, l = j % 5 ? 4 : 9; if (side) g.fillRect(hx - l / 2, m + u * (th - 2 * m) - 0.75, l, 1.5); else g.fillRect(m + u * (W - 2 * m) - 0.75, hy - l / 2, 1.5, l); }
    // the handle carries the name
    g.save(); g.translate(hx, hy); if (side) g.rotate(i ? Math.PI / 2 : -Math.PI / 2); g.font = `700 ${desk ? 11.5 : 10}px ${SANS}`; const tw = g.measureText(nm.toUpperCase()).width + 18, hh = E - 5;
    g.fillStyle = lit ? C.ink : C.cream; if (lit && col === C.ink) g.fillStyle = C.red; const hb = g.fillStyle; g.fillRect(-tw / 2, -hh / 2, tw, hh); g.fillStyle = hb === C.cream ? C.ink : C.cream; g.fillText(nm.toUpperCase(), 0, 0.5); g.restore();
    // the corner
    const [x, y] = cornerAt(i, W, th, s), cx = x + s / 2, cy = y + s / 2, right = i === 1 || i === 3, low = i === 0 || i === 3;
    g.fillStyle = C.cream; g.fillRect(right ? x - 3 : x, low ? y - 3 : y, s + 3, s + 3); g.fillStyle = col; g.fillRect(x, y, s, s); sign(g, n, cx - (right ? -2 : 2), cy - (low ? -2 : 2), s * 0.56, fg, 2.4);
    g.fillStyle = C.cream; const tx = right ? x : x + s, ty = low ? y : y + s, u = 11, ax = right ? 1 : -1, ay = low ? 1 : -1; g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx + ax * u, ty); g.lineTo(tx, ty + ay * u); g.fill();   // a turned corner: there is more behind it
    if (act && edgeNow.moved) { const t = `${nm} ${FX[n][2]} ${FX[n][3](k)}`; g.font = `700 13px ${FIG}`; const w = g.measureText(t).width + 20, px = clamp(hx, w / 2 + 34, W - w / 2 - 34), py = clamp(hy + (i === 2 ? 34 : i === 3 ? -34 : -52), 44, th - 44); g.fillStyle = C.ink; g.fillRect(px - w / 2, py - 13, w, 26); g.fillStyle = C.amber; g.fillText(t, px, py + 0.5); }
  }
  // ---- the stems
  const solo = discs.some((d) => P.get(`band.${d.st.id}.solo`));
  for (const d of [...discs].sort((a, b) => a.held - b.held)) {
    const ch = S.engine.channels.get(d.st.id); d.lv = ch ? Math.min(1, ch.readLevel() * 3.4) : 0; d.sun = Math.max(d.lv, (d.sun || 0) * 0.9);
    const off = P.get(`band.${d.st.id}.mute`) || (solo && !P.get(`band.${d.st.id}.solo`)), so = P.get(`band.${d.st.id}.solo`), col = d.st.color || C.nickel, r = rad(d), wait = !off && d.quiet && d.lv < 0.02, x = d.x, y = d.y, bare = off || wait; d.nb = near(d);
    if (d.ml.pts) { g.strokeStyle = C.ink; g.lineWidth = 1.5; g.setLineDash([3, 5]); g.beginPath(); d.ml.pts.forEach(([, a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.closePath(); g.stroke(); g.setLineDash([]); }
    const fs = clamp(9.4 * d.z * Math.max(1, R / 25), 7.5, desk ? 14.5 : 11.5);
    if (!bare && d.sun > 0.03) sun(g, x, y, r - 1, r + 2 + d.sun * r * 0.5, col === C.ink ? C.olive : C.ink, (x + y) * 0.01);
    g.fillStyle = bare ? C.cream : col; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    if (bare) { g.strokeStyle = off ? C.nickel : '#8b8d85'; g.lineWidth = 1.5; if (off) g.setLineDash([3, 4]); g.beginPath(); g.arc(x, y, r - 1, 0, 7); g.stroke(); g.setLineDash([]); } else { g.strokeStyle = C.cream; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r + 0.5, 0, 7); g.stroke(); }
    if (so || d.held) { g.strokeStyle = C.ink; g.lineWidth = 3; g.beginPath(); g.arc(x, y, r + 2, 0, 7); g.stroke(); }
    if (d.st.from) { g.strokeStyle = bare ? '#8b8d85' : C.ink; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r - 4, 0, 7); g.stroke(); }   // a guest: a second ring
    g.lineWidth = 1; g.fillStyle = bare ? '#6a6c64' : inkOn(col); g.globalAlpha = off ? 0.55 : 1; d.name.forEach((w, i) => g.fillText(fit(w, fs, r * (d.st.from ? 1.5 : 1.72)), x, y + 0.5 + (i - (d.name.length - 1) / 2) * fs * 1.12)); g.globalAlpha = 1;
    // what it is taking on: a bar on the side it takes it from
    d.nb.forEach((v, i) => { if (v < 0.02) return; g.fillStyle = C.ink; const len = r * 1.7 * v, o2 = r + 4; if (i < 2) g.fillRect(x + (i ? o2 : -o2 - 5), y - len / 2, 5, len); else g.fillRect(x - len / 2, y + (i === 3 ? o2 : -o2 - 5), len, 5); });
  }
  for (const f of fingers.values()) if (!f.d && f.moved) { g.strokeStyle = C.ink; g.lineWidth = 2; g.beginPath(); g.arc(f.x, f.y, 24, 0, 7); g.stroke(); g.lineWidth = 1; }
  const hot = discs.filter((d) => (d.held || now - (d.seen || -1e6) < 900) && !d.ml.pts).sort((a, b) => b.held - a.held || (b.seen || 0) - (a.seen || 0))[0];
  if (hot) { const bits = hot.pool >= 0 ? [POOLS[hot.pool][0]] : near(hot).map((v, i) => [v, FX[edgeFx(i)][0]]).filter(([v]) => v > 0.02).map(([v, n]) => `${n} ${Math.round(v * 100)}`), lev = Math.round((gainOf(hot.z) / 0.85) * 100), t = `${hot.st.name}  ·  ${hot.pinch ? `level ${lev}` : bits.length ? bits.join('  +  ') : 'as it is'}`; g.font = `700 14px ${FIG}`; const w = g.measureText(t).width + 26; g.fillStyle = C.ink; g.fillRect(W / 2 - w / 2, 38, w, 28); g.fillStyle = C.amber; g.fillText(t, W / 2, 52.5); }
}

/** A Bakelite dial: fluted, matt, a hairline pointer, printed marks around it. */
const FLUTES = (() => { let d = ''; for (let i = 0; i < 96; i++) { const t = (i / 96) * 6.28318, q = 12.6 * (1 - 0.055 * (0.5 + 0.5 * Math.cos(t * 16))); d += `${i ? 'L' : 'M'}${(20 + Math.sin(t) * q).toFixed(2)} ${(20 - Math.cos(t) * q).toFixed(2)}`; } return d + 'z'; })();
export function knobFace(svg) {
  const NS = 'http://www.w3.org/2000/svg', mk = (t, a) => { const e = document.createElementNS(NS, t); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); svg.append(e); return e; }, A0 = Math.PI * 0.75, SP = Math.PI * 1.5, pt = (u, r) => [20 + r * Math.cos(A0 + u * SP), 20 + r * Math.sin(A0 + u * SP)], ticks = [];
  for (let i = 0; i <= 10; i++) { const [a, b] = pt(i / 10, i % 5 ? 17.4 : 19), [c, d] = pt(i / 10, 14.8); ticks.push(`M${a} ${b}L${c} ${d}`); }
  mk('path', { class: 'lk-tick', d: ticks.join('') }); mk('path', { class: 'lk-body', d: FLUTES }); mk('circle', { class: 'lk-cap', cx: 20, cy: 20, r: 9 }); const p = mk('path', { class: 'lk-hand' });
  return (u) => { const [a, b] = pt(u, 2.8), [c, d] = pt(u, 12); p.setAttribute('d', `M${a} ${b}L${c} ${d}`); };
}
