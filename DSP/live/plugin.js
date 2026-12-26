// play (box, folder, options): puts a working plugin into the element `box`.
import { stage } from "./draw.js?v=786128c8";
import { line, lineName, LOADER } from "./phone.js?v=786128c8";
const unzip = async r => new Uint8Array (await new Response (r.body.pipeThrough (new DecompressionStream ("gzip"))).arrayBuffer());
export async function play (box, file, { v = "", link = "", phone = "", phones = () => {}, fill = false, preset = "", sized = () => {} } = {}) {
  const [made, wasmBinary] = await Promise.all ([import (file + ".js" + v), fetch (file + ".wasm.gz" + v).then (r => r.ok ? unzip (r) : fetch (file + ".wasm").then (async q => { if (!q.ok) throw new Error (q.status); return new Uint8Array (await q.arrayBuffer()); }))]);
  const M = await made.default ({ wasmBinary, printErr: () => {} }), S = M.web = stage (M, box);
  let dead = false, seen = true, wide = 3000, high = 2000, least = 0, zoom = 1;
  const fit = () => {
    const w = box.clientWidth, h = box.clientHeight; let dpr = Math.min (2.5, Math.max (1, window.devicePixelRatio || 1)); if (!w) return;
    if (zoom > 1) dpr = Math.max (dpr, Math.min (dpr * zoom, 3200 / w));      // enlarged with two fingers: drawn finer, but never more than a phone can hold
    let L = wide; if (fill && least) L = Math.round (Math.max (least, Math.min (wide, w * high / h)));      // over a whole screen: as large as its height allows
    M._web_room (L, high); S.fit (L, high, w, dpr);
  };
  S.onSize ((w, h) => sized (w, h)); fit(); const address = id => M.ccall ("web_link", null, ["string"], [id ? LOADER + "#peer=" + id : link]); address (phone && lineName (phone));
  if (!M._web_start()) throw new Error ("no window");
  const names = M.ccall ("web_programs", "string", [], []).split ("\n").map (s => s.trim().toLowerCase()).slice (0, -1);
  const load = name => { const i = names.indexOf ((name || "").trim().toLowerCase()); if (i >= 0) M._web_program (i); return i; };
  const found = load (preset);
  least = M._web_width(); if (!fill) M._web_fill?.();      // on a page: sections open until the width is full, and it stays that wide
  wide = M._web_wide(); high = M._web_height(); fit();
  const ro = new ResizeObserver (fit); ro.observe (box);
  const io = new IntersectionObserver (e => { seen = e.at (-1).isIntersecting; }); io.observe (box);
  let was = true;
  // its code was clicked: from now on phones can find it. With a phone connected it goes on working when the page is scrolled away or behind another one.
  let wire = null; const talk = () => { if (!phone) return; if (!wire && M._web_remote?.() === 2) wire = line (M, phone, { renamed: address, changed: phones }); wire?.tick (performance.now()); };
  const behind = setInterval (() => { if (dead || !document.hidden || !wire?.phones()) return; try { M._web_play (1); was = true; M._web_frame(); talk(); } catch (e) { console.error (e); } }, 50);
  const frame = () => {
    if (dead) return; const on = (seen || !!wire?.phones()) && !document.hidden; if (on !== was) M._web_play ((was = on) ? 1 : 0);
    if (on) try { M._web_frame(); talk(); } catch (e) { dead = true; console.error (e); box.dispatchEvent (new CustomEvent ("stopped")); return; }
    requestAnimationFrame (frame);
  };
  M._web_frame(); requestAnimationFrame (frame);
  const values = () => { const p = M._web_values() >> 2; return M.HEAPF32.slice (p, p + M._web_count()); };
  return { values, restore (v) { values().forEach ((x, i) => { if (Math.abs (x - v[i]) > 1e-7) M._web_set (i, v[i]); }); }, sharp (z) { if (z !== zoom) { zoom = z; fit(); } }, M, S, load, found, names, least, wide, high, remote: () => phone && M._web_remote ? M._web_remote() : 0, code () { M._web_remote_open?.(); }, phones: () => wire?.phones() || 0, stop () { dead = true; clearInterval (behind); wire?.stop(); ro.disconnect(); io.disconnect(); box.replaceChildren(); } };
}
