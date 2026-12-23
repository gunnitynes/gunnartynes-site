// The Broadcast Lab: the look of the plugins, for the playground. 1950s test equipment printed flat: putty faceplates, olive
// bezels, Bakelite dials, book spines that slide open, and pictures cut from paper. Seven colours and no others; no
// gradients, no glow, no gloss.
import { h } from '../lib/util.js';
export const C = { olive: '#4a4e48', putty: '#ece9e1', ink: '#1c1c1b', red: '#d94e28', amber: '#e8a838', blue: '#2b5b84', cream: '#f7f5ee', nickel: '#c9c6bd', glass: '#12130f' };
export const SANS = 'Futura, Jost, "Century Gothic", sans-serif', FIG = '"DIN Alternate", Barlow, "Arial Narrow", sans-serif';
/** What is printed on a colour. */
export const inkOn = (c) => (c === C.amber || c === C.nickel || c === C.cream || c === C.putty ? C.ink : C.cream);
/** A colour as it has to be on the dark glass. */
export const onDark = (c) => (c === C.ink ? C.cream : c === C.olive ? C.nickel : c);

// ---- every family of instruments has its own paper
const FAM = { rhythm: C.red, bass: C.blue, keys: C.amber, guitar: C.olive, synth: C.ink, strings: C.nickel, voice: C.red, other: C.nickel };
export const paperOf = (group) => FAM[group] || C.nickel;
export function paint(song) { for (const s of song.stems) if (!s.voice) s.color = paperOf(s.group); return song; }

// ---- a picture for every song
const poly = (g, c, ...p) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
const dot = (g, c, x, y, r) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 44; i++) { const t = (i / 44) * 6.2832, q = r * (1 + 0.012 * Math.sin(i * 2.7) + 0.009 * Math.cos(i * 5.1)); g.lineTo(x + Math.cos(t) * q, y + Math.sin(t) * q); } g.closePath(); g.fill(); };   // cut with scissors
/** A dancer: head, body, limbs. m: 1 or -1, the way they lean. */
export function dancer(g, c, x, y, s, m, skirt) {
  g.save(); g.translate(x, y); g.scale(s * m, s); g.fillStyle = c; g.strokeStyle = c; g.lineCap = 'butt'; g.lineJoin = 'miter';
  dot(g, c, 6, -92, 9.5); poly(g, c, 0, -84, 9, -83, 16, -76, 11, -44, -8, -46, -7, -76);
  if (skirt) poly(g, c, -9, -50, 12, -48, 30, -14, 6, -20, -32, -8); else poly(g, c, -9, -50, 12, -48, 14, -30, -10, -30);
  poly(g, c, -8, -34, 3, -32, -8, 0, -28, 2, -28, -3, -17, -5); poly(g, c, 3, -34, 13, -34, 27, -14, 20, 4, 32, 4, 32, 0, 28, -1, 36, -15);
  poly(g, c, 12, -78, 17, -72, 40, -88, 56, -84, 57, -89, 40, -95); poly(g, c, -7, -76, -5, -66, -26, -58, -34, -74, -39, -72, -29, -50, -4, -58); g.restore();
}
const SCENES = [
  // someone dances with the one who is not there
  (g, w, H) => {
    g.fillStyle = C.amber; g.fillRect(0, 0, w, H); const s = Math.min(w / 190, H / 190), cx = w / 2, fl = H * 0.8;
    dot(g, C.cream, cx + 10 * s, fl - 72 * s, 74 * s); poly(g, C.ink, 0, fl + 2, w, fl - 4 * s, w, H, 0, H);
    for (let i = 0; i * 17 * s < w + 20; i++) { poly(g, C.cream, i * 17 * s + 2, fl + 12 * s, i * 17 * s + 15 * s, fl + 11 * s, i * 17 * s + 14 * s, H, i * 17 * s + 1, H); if (i % 7 !== 2 && i % 7 !== 6) poly(g, C.ink, i * 17 * s + 11 * s, fl + 8 * s, i * 17 * s + 21 * s, fl + 8 * s, i * 17 * s + 20 * s, fl + (H - fl) * 0.62, i * 17 * s + 12 * s, fl + (H - fl) * 0.62); }
    dancer(g, C.red, cx - 34 * s, fl, s * 1.12, 1, true); dancer(g, C.amber, cx + 56 * s, fl, s * 1.16, -1, false);
  },
  // a mild heart over a flat sea
  (g, w, H) => {
    g.fillStyle = C.blue; g.fillRect(0, 0, w, H); const s = Math.min(w, H) / 200, cx = w / 2, cy = H * 0.44;
    dot(g, C.cream, cx, cy, 82 * s); g.fillStyle = C.red; g.beginPath(); g.moveTo(cx, cy + 62 * s); g.lineTo(cx - 58 * s, cy + 2 * s); g.bezierCurveTo(cx - 82 * s, cy - 32 * s, cx - 38 * s, cy - 70 * s, cx - 2 * s, cy - 28 * s); g.bezierCurveTo(cx + 34 * s, cy - 74 * s, cx + 84 * s, cy - 32 * s, cx + 57 * s, cy + 4 * s); g.closePath(); g.fill();
    dot(g, C.amber, cx + 24 * s, cy - 18 * s, 15 * s); poly(g, C.cream, cx - 46 * s, cy + 6 * s, cx - 20 * s, cy + 1 * s, cx - 10 * s, cy - 18 * s, cx + 3 * s, cy + 24 * s, cx + 14 * s, cy + 3 * s, cx + 46 * s, cy + 1 * s, cx + 46 * s, cy + 7 * s, cx + 18 * s, cy + 9 * s, cx + 2 * s, cy + 40 * s, cx - 11 * s, cy - 1 * s, cx - 17 * s, cy + 8 * s, cx - 46 * s, cy + 12 * s);
    for (let k = 0; k < 3; k++) { const y = H * (0.8 + k * 0.075), c = [C.ink, C.olive, C.ink][k]; g.fillStyle = c; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= w + 18 * s; x += 18 * s) g.lineTo(x, y + ((x / (18 * s) + k) % 2 ? 5 : -4) * s); g.lineTo(w + 18 * s, H); g.closePath(); g.fill(); }
  },
  // a house of tape and light, for a song that has no picture yet
  (g, w, H) => {
    g.fillStyle = C.red; g.fillRect(0, 0, w, H); const s = Math.min(w, H) / 200, cx = w / 2, cy = H * 0.46;
    for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832; poly(g, i % 2 ? C.amber : C.cream, cx, cy, cx + Math.cos(a) * 110 * s, cy + Math.sin(a) * 110 * s, cx + Math.cos(a + 0.26) * 104 * s, cy + Math.sin(a + 0.26) * 104 * s); }
    dot(g, C.ink, cx, cy, 62 * s); dot(g, C.blue, cx, cy, 34 * s); dot(g, C.cream, cx, cy, 8 * s); poly(g, C.ink, 0, H * 0.84, w, H * 0.8, w, H, 0, H);
  },
];
const sceneOf = (title) => (/dance/i.test(title) ? 0 : /heart/i.test(title) ? 1 : 2);
/** A canvas with the song's picture, w x hh. */
export function poster(title, w, hh) {
  const d = Math.min(2, devicePixelRatio || 1), cv = h('canvas', { class: 'poster', width: Math.round(w * d), height: Math.round(hh * d), role: 'img', 'aria-label': `The picture for ${title}` }), g = cv.getContext('2d'); g.scale(d, d); SCENES[sceneOf(title)](g, w, hh); return cv;
}
/** The page before the song is in: its poster, its name, and a lamp for everything that has arrived. */
export function gatePoster(title) { const p = document.querySelector('#gate .gate-pic'); if (!p) return; const r = p.getBoundingClientRect(); p.replaceChildren(poster(title, Math.max(200, r.width), Math.max(160, r.height))); }

// ---- the rooms: upright spines, the open one lets its page out
const MOTIF = {
  song: 'M1 3h9v4H1zM11 3h4v4h-4zM1 9h4v4H1zM6 9h9v4H6z', stems: 'M4.500 1a3.500 3.500 0 1 0 .01 0zM12 4.500a3 3 0 1 0 .01 0zM5.500 9.500a3 3 0 1 0 .01 0z', atlas: 'M3 2a1.500 1.500 0 1 0 .01 0zM8.500 1a1 1 0 1 0 .01 0zM12.500 4a2 2 0 1 0 .01 0zM5.500 7a2.200 2.200 0 1 0 .01 0zM11 10a1.500 1.500 0 1 0 .01 0zM3 12a1 1 0 1 0 .01 0z',
  arrange: 'M1 1h4v4H1zM6 1h4v4H6zM6 6h4v4H6zM11 6h4v4h-4zM1 11h4v4H1zM11 11h4v4h-4z', cloud: 'M4 13a3.200 3.200 0 0 1-.4-6.300A4.200 4.200 0 0 1 11.500 5.500 3.800 3.800 0 0 1 12 13z', forge: 'M8 1a7 7 0 1 0 .01 0zM7.200 2.500h1.600V8H7.200z', textures: 'M0 8 3 2l3 9 3-7 3 9 4-8v3l-4 7-3-8-3 7-3-9-1.500 5z', mix: 'M2 1h2v14H2zM.5 9h5v3h-5zM7 1h2v14H7zM5.500 4h5v3h-5zM12 1h2v14h-2zM10.500 8h5v3h-5z',
};
const SPINE = { song: C.red, stems: C.amber, atlas: C.blue, arrange: C.olive, cloud: C.amber, forge: C.red, textures: C.blue, mix: C.ink };
export function spines() {
  const main = document.querySelector('main'), nav = document.querySelector('#rooms'), list = [...nav.querySelectorAll('button')];
  for (const b of list) {
    const id = b.dataset.room, name = b.textContent, room = document.getElementById(`room-${id}`), c = SPINE[id];
    b.className = 'spine'; b.style.setProperty('--sp', c); b.style.setProperty('--on', inkOn(c)); b.setAttribute('aria-label', name);
    b.innerHTML = `<svg class="sp-a" viewBox="0 0 8 8" aria-hidden="true"><path d="M1 0l6 4-6 4z"/></svg><span>${name}</span><svg class="sp-m" viewBox="0 0 16 16" aria-hidden="true"><path fill-rule="evenodd" d="${MOTIF[id]}"/></svg>`;
    main.append(b, room);
  }
  main.setAttribute('aria-label', 'Rooms'); nav.remove(); return list;
}
/** Opening one: the spines slide to where they now belong, and the page comes out from behind its own. */
export function slide(list, change) {
  const was = list.map((b) => b.getBoundingClientRect().left); change();
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  list.forEach((b, i) => { const d = was[i] - b.getBoundingClientRect().left; if (Math.abs(d) > 2) b.animate([{ transform: `translateX(${d}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' }); });
  const room = document.querySelector('main > .room:not([hidden])'), dir = was[0] === undefined ? 0 : 1; if (room && dir) room.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
}
/** The foot line says what is under the pointer (the same words the title has). */
export function footline(el, quiet) {
  let on = null; const say = (t) => { el.textContent = t || quiet(); };
  addEventListener('pointerover', (e) => { const t = e.target.closest?.('[title]'); if (t === on) return; on = t; say(t?.title); }); say(); return say;
}

// ---- a moving-coil meter
export function needle(cv) {
  const g = cv.getContext('2d'), W = cv.width / 2, H = cv.height / 2; let v = 0; g.scale(2, 2);
  return (lv) => {
    const to = Math.max(0, Math.min(1, lv)); v += (to - v) * (to > v ? 0.28 : 0.07); const cx = W / 2, cy = H + 5, R = H - 5, at = (u, r) => { const t = 0.86 * (2 * u - 1); return [cx + Math.sin(t) * r, cy - Math.cos(t) * r]; };
    g.fillStyle = C.cream; g.fillRect(0, 0, W, H); g.lineWidth = 3; g.strokeStyle = C.red; g.beginPath(); g.arc(cx, cy, R - 2, -Math.PI / 2 + 0.45, -Math.PI / 2 + 0.86); g.stroke();
    g.strokeStyle = C.ink; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, R, -Math.PI / 2 - 0.86, -Math.PI / 2 + 0.86); g.stroke();
    g.beginPath(); for (let i = 0; i <= 10; i++) { const [a, b] = at(i / 10, R), [c, d] = at(i / 10, R + (i % 5 ? 2.5 : 4)); g.moveTo(a, b); g.lineTo(c, d); } g.stroke();
    const [x, y] = at(v, R + 1); g.lineWidth = 1.4; g.beginPath(); g.moveTo(cx, cy); g.lineTo(x, y); g.stroke(); g.fillStyle = C.ink; g.beginPath(); g.arc(cx, cy, 9, 0, 7); g.fill();
  };
}
