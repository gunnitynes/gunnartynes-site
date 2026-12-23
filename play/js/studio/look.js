// The drawn parts of the look: hairlines and scales, hollow stems that fill with their level, dials with a pointer, and a
// sign for every effect. Ink on a dark ground, with one amber for whatever is at work.
// every effect has a sign of its own, drawn in a 24 x 24 square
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

export function paintTable(o) {
  const { g, W, th, T, PH, E, discs, near, edgeFx, P, FX, POOLS, edgeNow, fingers, rad, R, fit, desk, now, S, clamp, gainOf } = o, s = CORNER(desk), m = M(desk), pw = W / POOLS.length, ink = '#ece8dc', amber = '#e6b450', mono = '"IBM Plex Mono", monospace';
  g.clearRect(0, 0, W, T.H); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 1;
  const ix = W * 0.2, iy = th * 0.2, most = [0, 0, 0, 0]; for (const d of discs) near(d).forEach((v, i) => { most[i] = Math.max(most[i], v); });
  // ---- how far each edge reaches in
  for (let i = 0; i < 4; i++) {
    const side = i < 2, dep = side ? ix : iy, len = side ? th : W, a = edgeNow?.i === i ? 1 : most[i];
    // contour lines, closer together towards the edge, lit by whoever stands among them
    g.strokeStyle = a > 0.02 ? amber : ink; for (let k = 1; k <= 9; k++) { const d = E + (dep - E) * (k / 9) ** 1.7, p = Math.round(i === 0 || i === 2 ? d : (side ? W : th) - d) + 0.5; g.globalAlpha = (a > 0.02 ? 0.16 + a * 0.5 : 0.15) * (1 - k / 10.5); g.beginPath(); if (side) { g.moveTo(p, d * th / W); g.lineTo(p, len - d * th / W); } else { g.moveTo(d * W / th, p); g.lineTo(len - d * W / th, p); } g.stroke(); }
    g.globalAlpha = 1;
  }
  { g.strokeStyle = ink; g.globalAlpha = 0.28; const c = 9; for (const [x, y, a, b] of [[ix, iy, 1, 1], [W - ix, iy, -1, 1], [ix, th - iy, 1, -1], [W - ix, th - iy, -1, -1]]) { g.beginPath(); g.moveTo(x + c * a, y); g.lineTo(x, y); g.lineTo(x, y + c * b); g.stroke(); } g.globalAlpha = 1; }
  // ---- pools
  const rr = (x, y, w, hh, r) => { g.beginPath(); g.roundRect(x, y, w, hh, r); };
  POOLS.forEach(([nm], i) => {
    const inside = discs.filter((d) => d.pool === i), x = i * pw, sp = clamp(Math.max(0, ...inside.map((d) => 1 - (now - (d.splash || -1e6)) / 700)), 0, 1), cx = x + pw / 2, cy = th + PH * 0.46;
    g.fillStyle = inside.length ? '#e6b45026' : '#ffffff08'; rr(x + 3, th + 4, pw - 6, PH - 8, 16); g.fill(); g.strokeStyle = inside.length ? '#e6b450' : '#ffffff22'; g.stroke();
    g.save(); rr(x + 3, th + 4, pw - 6, PH - 8, 16); g.clip(); g.strokeStyle = inside.length ? '#e6b45088' : '#ffffff1c'; const t = now / 1000;
    for (let k = 0; k < 4; k++) { g.beginPath(); if (i === 0) { g.arc(cx, cy, 7 + k * 9, 0, 7); } else if (i === 1) { const r = 6 + k * 9; g.arc(cx, cy, r, -t * 1.5 + k, -t * 1.5 + k + 4.2); } else if (i === 2) { for (let u = 0; u <= pw; u += 4) g.lineTo(x + u, cy - 20 + k * 13 + Math.sin(u * 0.06 + t) * 5); } else if (i === 3) { for (let u = 0; u < 6; u++) { g.moveTo(x + 8 + u * 10, cy - 22 + k * 14); g.lineTo(x + 12 + u * 10, cy - 22 + k * 14); } } else { const a = t * 0.7 + k * 1.7; g.moveTo(cx, cy); g.quadraticCurveTo(cx + Math.cos(a) * 30, cy + Math.sin(a * 1.3) * 24, cx + Math.cos(a * 2) * 32, cy + Math.sin(a) * 28); } g.stroke(); }
    if (sp > 0) { g.globalAlpha = sp; g.strokeStyle = '#fff'; g.beginPath(); g.arc(cx, cy, (1 - sp) * 50, 0, 7); g.stroke(); g.globalAlpha = 1; } g.restore();
    g.fillStyle = inside.length ? '#e6b450' : '#a3a6ad'; g.font = '10px "IBM Plex Mono", monospace'; g.fillText(nm.toUpperCase(), cx, th + PH - 14);
  });
  g.lineWidth = 1;
  // ---- the edges: a sign in the corner (what it does, touch to change it), and a handle along it (its character)
  for (let i = 0; i < 4; i++) {
    const n = edgeFx(i), [nm] = FX[n], side = i < 2, act = edgeNow?.i === i, k = P.get(`edge.k.${n}`), lit = act || most[i] > 0.02, off = 12, hx = i === 0 ? off : i === 1 ? W - off : m + k * (W - 2 * m), hy = i === 2 ? off : i === 3 ? th - off : m + (1 - k) * (th - 2 * m), line = lit ? amber : ink;
    g.strokeStyle = line; g.globalAlpha = lit ? 0.9 : 0.45; g.beginPath(); const z0 = s, z1 = 10;   // the line starts in its corner, and stops before the next one
    if (i === 2) { g.moveTo(z0, hy); g.lineTo(W - s - z1, hy); } else if (i === 1) { g.moveTo(hx, z0); g.lineTo(hx, th - s - z1); } else if (i === 3) { g.moveTo(W - z0, hy); g.lineTo(s + z1, hy); } else { g.moveTo(hx, th - z0); g.lineTo(hx, s + z1); } g.stroke();
    { g.globalAlpha *= 0.8; g.beginPath(); const N = 20; for (let j = 0; j <= N; j++) { const u = j / N, h = j % 5 ? 3 : 7; if (side) { const y = Math.round(m + u * (th - 2 * m)) + 0.5, x = hx + (i ? -h : h); g.moveTo(hx, y); g.lineTo(x, y); } else { const x = Math.round(m + u * (W - 2 * m)) + 0.5; g.moveTo(x, hy); g.lineTo(x, hy + (i === 2 ? h : -h)); } } g.stroke(); }
    g.globalAlpha = 1;
    // the handle carries the name
    g.save(); g.translate(hx, hy); if (side) g.rotate(i ? Math.PI / 2 : -Math.PI / 2); g.font = `600 ${desk ? 10.5 : 10}px ${mono}`; const tw = g.measureText(nm.toUpperCase()).width + 16;
    g.fillStyle = '#0d0f12'; g.fillRect(-tw / 2, -9, tw, 18); g.strokeStyle = lit ? amber : ink; g.strokeRect(-tw / 2 + 0.5, -8.5, tw - 1, 17); g.fillStyle = lit ? amber : ink;
    g.fillText(nm.toUpperCase(), 0, 0.5); g.restore();
    // the corner
    const [x, y] = cornerAt(i, W, th, s), cx = x + s / 2, cy = y + s / 2, right = i === 1 || i === 3, low = i === 0 || i === 3;
    g.fillStyle = '#0d0f12'; g.fillRect(x, y, s, s); g.strokeStyle = lit ? amber : '#ece8dc88'; g.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
    const c = lit ? amber : ink; sign(g, n, cx - (right ? -2 : 2), cy - (low ? -2 : 2), s * 0.5, c, 1.5);
    g.fillStyle = c; const tx = right ? x + 5 : x + s - 5, ty = low ? y + 5 : y + s - 5; g.beginPath(); const u = 6, ax = right ? 1 : -1, ay = low ? 1 : -1; g.moveTo(tx, ty); g.lineTo(tx + ax * u, ty); g.lineTo(tx, ty + ay * u); g.fill();   // a turned corner: there is more behind it
    if (act && edgeNow.moved) { const t = `${nm} ${FX[n][2]} ${FX[n][3](k)}`; g.font = `500 11px ${mono}`; const w = g.measureText(t).width + 18, px = clamp(hx, w / 2 + 30, W - w / 2 - 30), py = clamp(hy + (i === 2 ? 32 : i === 3 ? -32 : -52), 40, th - 40); g.fillStyle = ink; g.fillRect(px - w / 2, py - 12, w, 24); g.fillStyle = '#11141b'; g.fillText(t, px, py); }
  }
  // ---- the stems
  const solo = discs.some((d) => P.get(`band.${d.st.id}.solo`));
  for (const d of [...discs].sort((a, b) => a.held - b.held)) {
    const ch = S.engine.channels.get(d.st.id); d.lv = ch ? Math.min(1, ch.readLevel() * 3.4) : 0;
    const off = P.get(`band.${d.st.id}.mute`) || (solo && !P.get(`band.${d.st.id}.solo`)), so = P.get(`band.${d.st.id}.solo`), col = d.st.color || ink, nb = (d.nb = near(d)), r = rad(d), wait = !off && d.quiet && d.lv < 0.02, x = d.x, y = d.y;
    if (d.ml.pts) { g.globalAlpha = 0.5; g.strokeStyle = col; g.setLineDash([2, 4]); g.beginPath(); d.ml.pts.forEach(([, a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.closePath(); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
    const fs = clamp(8.4 * d.z * Math.max(1, R / 25), 7, desk ? 13.5 : 11);
    g.fillStyle = '#0d0f12'; g.beginPath(); g.arc(x, y, r - 1, 0, 7); g.fill(); if (!off && !wait) { g.save(); g.beginPath(); g.arc(x, y, r - 1, 0, 7); g.clip(); const hh = r * 2 * (0.06 + d.lv * 0.94); g.globalAlpha = 0.34; g.fillStyle = col; g.fillRect(x - r, y + r - hh, r * 2, hh); g.globalAlpha = 0.9; g.fillRect(x - r, y + r - hh, r * 2, 1); g.restore(); }
    g.globalAlpha = off ? 0.22 : wait ? 0.4 : 1; g.strokeStyle = so ? '#fff' : wait || off ? ink : col; g.lineWidth = so || d.held ? 2 : 1; if (off) g.setLineDash([2, 3]); g.beginPath(); g.arc(x, y, r - 1, 0, 7); g.stroke(); g.setLineDash([]); g.lineWidth = 1;
    if (d.st.from) { g.beginPath(); g.arc(x, y, r + 3, 0, 7); g.stroke(); }   // a guest: two rings
    g.fillStyle = off || wait ? '#b9bab8' : '#fff'; g.globalAlpha = off ? 0.4 : wait ? 0.75 : 1; d.name.forEach((w, i) => g.fillText(fit(w, fs, r * 1.74), x, y + (i - (d.name.length - 1) / 2) * fs * 1.15));
    g.globalAlpha = 1;
    // what it is taking on: a short bar on the side it takes it from
    nb.forEach((v, i) => { if (v < 0.02) return; g.fillStyle = amber; const len = r * 1.7 * v, o2 = r + 3; if (i < 2) g.fillRect(x + (i ? o2 : -o2 - 3), y - len / 2, 3, len); else g.fillRect(x - len / 2, y + (i === 3 ? o2 : -o2 - 3), len, 3); });
  }
  for (const f of fingers.values()) if (!f.d && f.moved) { g.strokeStyle = '#ffffff66'; g.beginPath(); g.arc(f.x, f.y, 24, 0, 7); g.stroke(); }
  const hot = discs.filter((d) => (d.held || now - (d.seen || -1e6) < 900) && !d.ml.pts).sort((a, b) => b.held - a.held || (b.seen || 0) - (a.seen || 0))[0];
  if (hot) { const bits = hot.pool >= 0 ? [POOLS[hot.pool][0]] : near(hot).map((v, i) => [v, FX[edgeFx(i)][0]]).filter(([v]) => v > 0.02).map(([v, n]) => `${n} ${Math.round(v * 100)}`), lev = Math.round((gainOf(hot.z) / 0.85) * 100), t = `${hot.st.name}  ·  ${hot.pinch ? `level ${lev}` : bits.length ? bits.join('  +  ') : 'as it is'}`; g.font = `500 12px ${mono}`; const w = g.measureText(t).width + 24; g.fillStyle = ink; g.fillRect(W / 2 - w / 2, 34, w, 26); g.fillStyle = '#11141b'; g.fillText(t, W / 2, 47.5); }
}

/** A knob's face: a dial with a scale around it and a pointer. */
export function knobFace(svg) {
  const NS = 'http://www.w3.org/2000/svg', mk = (t, a) => { const e = document.createElementNS(NS, t); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); svg.append(e); return e; }, A0 = Math.PI * 0.75, SP = Math.PI * 1.5, pt = (u, r) => [20 + r * Math.cos(A0 + u * SP), 20 + r * Math.sin(A0 + u * SP)], ticks = [];
  for (let i = 0; i <= 10; i++) { const [a, b] = pt(i / 10, 18.5), [c, d] = pt(i / 10, i % 5 ? 16.7 : 15.5); ticks.push(`M${a} ${b}L${c} ${d}`); } mk('path', { class: 'lk-tick', d: ticks.join('') }); mk('circle', { class: 'lk-ring', cx: 20, cy: 20, r: 12.5 }); const p = mk('path', { class: 'lk-hand' });
  return (u) => { const [a, b] = pt(u, 3.5), [c, d] = pt(u, 12.5); p.setAttribute('d', `M${a} ${b}L${c} ${d}`); };
}
