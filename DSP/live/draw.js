// Plays the plugin's drawing list onto canvases, and hands it the mouse.
export function stage (M, box) {
  const peers = new Map(), glyphs = new Map(), images = new Map(), buf = new DataView (new ArrayBuffer (4));
  const css = ["default", "none", "default", "wait", "text", "crosshair", "copy", "pointer", "grab", "ew-resize", "ns-resize", "move", "n-resize", "s-resize", "w-resize", "e-resize", "nw-resize", "ne-resize", "sw-resize", "se-resize"];
  let k = 1, dpr = 1, top = 1;
  const colour = (n, a = 1) => `rgba(${(n >>> 16) & 255},${(n >>> 8) & 255},${n & 255},${(n >>> 24) / 255 * a})`;

  const W = {
    open (id, temp) {
      const c = document.createElement ("canvas"); c.style.cssText = `position:absolute;display:none;outline:none;touch-action:none;-webkit-tap-highlight-color:transparent;z-index:${++top}`;
      c.tabIndex = -1; box.append (c); peers.set (id, { c, g: c.getContext ("2d", { alpha: !!temp }), id }); hands (c, id);
    },
    close (id) { peers.get (id)?.c.remove(); peers.delete (id); },
    bounds (id, x, y, w, h, scale) {
      const p = peers.get (id); if (!p) return; k = scale;
      const W = Math.round (w * k), H = Math.round (h * k);
      if (p.c.width !== W || p.c.height !== H) {      // keep the old picture until the new one is drawn
        const old = p.c.width && p.c.height ? p.c : null; let copy = null;
        if (old) { copy = document.createElement ("canvas"); copy.width = old.width; copy.height = old.height; copy.getContext ("2d").drawImage (old, 0, 0); }
        p.c.width = W; p.c.height = H; if (copy) p.g.drawImage (copy, 0, 0);
      }
      p.c.style.left = x * k / dpr + "px"; p.c.style.top = y * k / dpr + "px"; p.c.style.width = W / dpr + "px"; p.c.style.height = H / dpr + "px";
      if (id === 1) W_size (w * k / dpr, h * k / dpr);
    },
    show (id, on) { const p = peers.get (id); if (p) p.c.style.display = on ? "block" : "none"; },
    front (id) { const p = peers.get (id); if (p) p.c.style.zIndex = ++top; },
    cursor (id, t) { const p = peers.get (id); if (p) p.c.style.cursor = css[t] || "default"; },
    typing (on) { W.writing = !!on; },      // a text field of the plugin is open: the letters are its own
    image (id, w, h, ptr, stride, fmt) {
      const c = document.createElement ("canvas"); c.width = w; c.height = h; const g = c.getContext ("2d"), d = g.createImageData (w, h), o = d.data, s = M.HEAPU8;
      for (let y = 0, q = 0; y < h; ++y) for (let x = 0, i = ptr + y * stride; x < w; ++x, q += 4) {
        if (fmt === 1) { o[q] = s[i + 2]; o[q + 1] = s[i + 1]; o[q + 2] = s[i]; o[q + 3] = 255; i += 3; }
        else if (fmt === 2) { const a = s[i + 3], m = a ? 255 / a : 0; o[q] = s[i + 2] * m; o[q + 1] = s[i + 1] * m; o[q + 2] = s[i] * m; o[q + 3] = a; i += 4; }
        else { o[q + 3] = s[i]; i += 1; }
      }
      g.putImageData (d, 0, 0); images.set (id, c);
    },
    dropImage (id) { images.delete (id); },
    pick (types) {
      const f = document.createElement ("input"); f.type = "file"; const t = types.split (/[;,]/).map (s => s.trim().replace ("*", "")).filter (s => /^\.\w+$/.test (s)); if (t.length) f.accept = t.join (",");
      f.onchange = async () => { const p = f.files[0] ? await keep (f.files[0]) : ""; M.ccall ("web_picked", null, ["string"], [p]); };
      f.oncancel = () => M.ccall ("web_picked", null, ["string"], [""]); f.click();
    },
    play (id, at, n) {
      const p = peers.get (id); if (!p) return;
      const F = M.HEAPF32, I = M.HEAP32, base = p.g, end = at + n, layers = []; let g = base, i = at, T = [1, 0, 0, 1, 0, 0];
      const Ts = [];
      const path = (q) => {
        const len = F[i++], e = i + len; q.beginPath && q.beginPath();
        while (i < e) switch (F[i++]) {
          case 0: q.moveTo (F[i], F[i + 1]); i += 2; break;
          case 1: q.lineTo (F[i], F[i + 1]); i += 2; break;
          case 2: q.quadraticCurveTo (F[i], F[i + 1], F[i + 2], F[i + 3]); i += 4; break;
          case 3: q.bezierCurveTo (F[i], F[i + 1], F[i + 2], F[i + 3], F[i + 4], F[i + 5]); i += 6; break;
          case 4: q.closePath(); break;
        }
      };
      const setT = () => g.setTransform (T[0], T[1], T[2], T[3], T[4], T[5]);
      base.save();
      while (i < end) switch (F[i++]) {
        case 0: g.save(); Ts.push (T); break;
        case 1: g.restore(); T = Ts.pop(); break;
        case 2: T = [F[i], F[i + 1], F[i + 2], F[i + 3], F[i + 4], F[i + 5]]; i += 6; setT(); break;
        case 3: { const c = F[i++]; g.setTransform (1, 0, 0, 1, 0, 0); g.beginPath(); for (let j = 0; j < c; ++j, i += 4) g.rect (F[i], F[i + 1], F[i + 2], F[i + 3]); g.clip(); setT(); break; }
        case 4: { const r = F[i++]; path (g); g.clip (r ? "evenodd" : "nonzero"); break; }
        case 5: g.setTransform (1, 0, 0, 1, 0, 0); g.beginPath(); g.rect (-10, -10, 20000, 20000); g.rect (F[i], F[i + 1], F[i + 2], F[i + 3]); i += 4; g.clip ("evenodd"); setT(); break;
        case 6: g.fillStyle = g.strokeStyle = colour (I[i++]); break;
        case 7: {
          const rad = F[i++], x = F[i++], y = F[i++], X = F[i++], Y = F[i++], a = F[i++], c = F[i++];
          const s = rad ? g.createRadialGradient (x, y, 0, x, y, Math.max (0.01, Math.hypot (X - x, Y - y))) : g.createLinearGradient (x, y, X, Y);
          for (let j = 0; j < c; ++j) { const o = F[i++]; s.addColorStop (Math.min (1, Math.max (0, o)), colour (I[i++], a)); }
          g.fillStyle = g.strokeStyle = s; break; }
        case 8: { const im = images.get (F[i++]); const m = new DOMMatrix ([F[i], F[i + 1], F[i + 2], F[i + 3], F[i + 4], F[i + 5]]); i += 7; if (im) { const q = g.createPattern (im, "repeat"); q.setTransform (m); g.fillStyle = q; } break; }
        case 9: g.fillRect (F[i], F[i + 1], F[i + 2], F[i + 3]); i += 4; break;
        case 10: { const r = F[i++]; path (g); g.fill (r ? "evenodd" : "nonzero"); break; }
        case 11: { const q = glyphs.get (I[i++]); g.setTransform (F[i], F[i + 1], F[i + 2], F[i + 3], F[i + 4], F[i + 5]); i += 6; if (q) g.fill (q); setT(); break; }
        case 12: { const key = I[i++]; i++; const q = new Path2D(); path (q); glyphs.set (key, q); break; }
        case 13: { const im = images.get (F[i++]); g.save(); g.transform (F[i], F[i + 1], F[i + 2], F[i + 3], F[i + 4], F[i + 5]); i += 6; g.globalAlpha *= F[i++]; g.imageSmoothingEnabled = !!F[i++]; if (im) g.drawImage (im, 0, 0); g.restore(); break; }
        case 14: { const c = document.createElement ("canvas"); c.width = p.c.width; c.height = p.c.height; layers.push ([g, F[i++], c]); g = c.getContext ("2d"); setT(); break; }
        case 15: { const [b, a, c] = layers.pop(); g = b; g.save(); g.setTransform (1, 0, 0, 1, 0, 0); g.globalAlpha = a; g.drawImage (c, 0, 0); g.restore(); break; }
        case 16: g.clearRect (F[i], F[i + 1], F[i + 2], F[i + 3]); i += 4; break;
        case 17: { g.lineWidth = F[i++]; g.lineJoin = ["miter", "round", "bevel"][F[i++]]; g.lineCap = ["butt", "square", "round"][F[i++]]; i++; path (g); g.stroke(); break; }
        default: console.error ("drawing list went wrong", F[i - 1]); i = end;
      }
      base.restore();
    }
  };
  let W_size = () => {};
  const keep = async f => { const d = "/drop"; try { M.FS.mkdir (d); } catch {} const p = d + "/" + f.name.replace (/[\/\\]/g, "_"); M.FS.writeFile (p, new Uint8Array (await f.arrayBuffer())); return p; };

  // ---- hands: a finger is a mouse, so everything behaves the same everywhere
  function hands (c, id) {
    const at = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * dpr / k * (c.width / dpr / r.width), (e.clientY - r.top) * dpr / k * (c.height / dpr / r.height)]; };
    const mods = e => (e.shiftKey ? 1 : 0) | (e.ctrlKey ? 2 : 0) | (e.altKey ? 4 : 0) | (e.metaKey ? 2 : 0);
    const send = (e, down) => { const [x, y] = at (e); M._web_mouse (id, x, y, down, mods (e), e.pressure || 0); };
    let held = 0, finger = null, press = 0, engaged = false, wait = 0, begin = null;
    c.addEventListener ("pointerdown", e => {
      if (finger !== null) return; finger = e.pointerId; engaged = true; try { c.setPointerCapture (e.pointerId); } catch {}
      e.preventDefault(); c.focus ({ preventScroll: true }); begin = () => { begin = null; clearTimeout (wait); send (e, 0); held = e.button === 2 || e.ctrlKey ? 2 : 1; send (e, held); };
      if (e.pointerType === "mouse") begin(); else wait = setTimeout (() => begin?.(), 90);      // a finger: some things act at the first touch, and it may be the first of two that zoom
      if (e.pointerType !== "mouse") { const x = e.clientX, y = e.clientY, ev = e; press = setTimeout (() => { if (held === 1 && !moved) { send (ev, 0); held = 2; send (ev, 2); } }, 650); moved = false; start = [x, y]; }
    });
    let moved = false, start = [0, 0];
    c.addEventListener ("pointermove", e => { if (finger !== null && e.pointerId !== finger) return; if (Math.hypot (e.clientX - start[0], e.clientY - start[1]) > 6) moved = true; if (begin) { if (!moved) return; begin(); } for (const q of held && e.getCoalescedEvents ? [e.getCoalescedEvents().at (-1) || e] : [e]) send (q, held); });
    // a second finger came down: the first one was not meant for a knob
    peers.get (id).letGo = () => { if (finger === null) return; finger = null; clearTimeout (press); clearTimeout (wait); if (begin) { begin = null; return; } if (held) M._web_mouse (id, -50, -50, held, 0, 0); held = 0; M._web_mouse (id, -50, -50, 0, 0, 0); };
    const up = e => { if (e.pointerId !== finger) return; begin?.(); finger = null; clearTimeout (press); held = 0; send (e, 0); if (e.pointerType !== "mouse") M._web_mouse (id, -50, -50, 0, 0, 0); };
    c.addEventListener ("pointerup", up); c.addEventListener ("pointercancel", up);
    c.addEventListener ("pointerleave", e => { if (held || e.pointerType !== "mouse") return; engaged = false; M._web_mouse (id, -50, -50, 0, 0, 0); });
    c.addEventListener ("contextmenu", e => e.preventDefault());
    // the page scrolls past until the plugin has been touched
    c.addEventListener ("wheel", e => { if (!engaged) return; const [x, y] = at (e), u = e.deltaMode ? 0.12 : 1 / 256; e.preventDefault(); M._web_wheel (id, x, y, -e.deltaX * u, -e.deltaY * u, e.deltaMode ? 0 : 1, mods (e)); }, { passive: false });
    c.addEventListener ("keydown", e => {
      e.stopPropagation();      // the page has keys of its own
      const map = { Enter: 13, Escape: 27, Backspace: 8, Tab: 9, ArrowLeft: 65537, ArrowRight: 65538, ArrowUp: 65539, ArrowDown: 65540, PageUp: 65541, PageDown: 65542, End: 65543, Home: 65544, Insert: 65545, Delete: 65546 };
      const code = map[e.key] || (e.key.length === 1 ? e.key.toUpperCase().charCodeAt (0) : 0); if (!code) return;
      if (M._web_key (code, e.key.length === 1 ? e.key.charCodeAt (0) : 0, mods (e))) e.preventDefault();
    });
    let last = "";
    c.addEventListener ("dragover", e => { e.preventDefault(); const [x, y] = at (e); M.ccall ("web_drop", "number", ["number", "number", "number", "string", "number"], [id, x, y, last || "/drop/file.wav", 0]); });
    c.addEventListener ("dragleave", () => M.ccall ("web_drop", "number", ["number", "number", "number", "string", "number"], [id, 0, 0, "/drop/file.wav", 2]));
    c.addEventListener ("drop", async e => { e.preventDefault(); const [x, y] = at (e), f = e.dataTransfer.files[0]; if (f) { const p = await keep (f); M.ccall ("web_drop", "number", ["number", "number", "number", "string", "number"], [id, x, y, p, 1]); } });
  }
  W.fit = (logicalW, logicalH, cssW, ratio) => { dpr = ratio; M._web_screen (logicalW, logicalH, cssW * dpr / logicalW); };
  W.letGo = () => peers.forEach (p => p.letGo?.());
  W.onSize = f => { W_size = f; };
  return W;
}
