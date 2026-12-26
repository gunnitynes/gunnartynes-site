// play (box, folder, options): puts a working plugin into the element `box`.
import { stage } from "./draw.js?v=02f612c5";
const unzip = async r => new Uint8Array (await new Response (r.body.pipeThrough (new DecompressionStream ("gzip"))).arrayBuffer());
export async function play (box, file, { v = "", link = "", fill = false, preset = "", sized = () => {} } = {}) {
  const [made, wasmBinary] = await Promise.all ([import (file + ".js" + v), fetch (file + ".wasm.gz" + v).then (r => r.ok ? unzip (r) : fetch (file + ".wasm").then (async q => { if (!q.ok) throw new Error (q.status); return new Uint8Array (await q.arrayBuffer()); }))]);
  const M = await made.default ({ wasmBinary, printErr: () => {} }), S = M.web = stage (M, box);
  let dead = false, seen = true, wide = 3000, high = 2000, least = 0;
  const fit = () => {
    const w = box.clientWidth, h = box.clientHeight, dpr = Math.min (2.5, Math.max (1, window.devicePixelRatio || 1)); if (!w) return;
    let L = wide; if (fill && least) L = Math.round (Math.max (least, Math.min (wide, w * high / h)));      // over a whole screen: as large as its height allows
    M._web_room (L, high); S.fit (L, high, w, dpr);
  };
  S.onSize ((w, h) => sized (w, h)); fit(); M.ccall ("web_link", null, ["string"], [link]);
  if (!M._web_start()) throw new Error ("no window");
  const names = M.ccall ("web_programs", "string", [], []).split ("\n").map (s => s.trim().toLowerCase()).slice (0, -1);
  const load = name => { const i = names.indexOf ((name || "").trim().toLowerCase()); if (i >= 0) M._web_program (i); return i; };
  const found = load (preset);
  least = M._web_width(); if (!fill) M._web_fill?.();      // on a page: sections open until the width is full, and it stays that wide
  wide = M._web_wide(); high = M._web_height(); fit();
  const ro = new ResizeObserver (fit); ro.observe (box);
  const io = new IntersectionObserver (e => { seen = e.at (-1).isIntersecting; }); io.observe (box);
  let was = true;
  const frame = () => {
    if (dead) return; const on = seen && !document.hidden; if (on !== was) M._web_play ((was = on) ? 1 : 0);
    if (on) try { M._web_frame(); } catch (e) { dead = true; console.error (e); box.dispatchEvent (new CustomEvent ("stopped")); return; }
    requestAnimationFrame (frame);
  };
  M._web_frame(); requestAnimationFrame (frame);
  return { M, S, load, found, names, least, wide, high, stop () { dead = true; ro.disconnect(); io.disconnect(); box.replaceChildren(); } };
}
