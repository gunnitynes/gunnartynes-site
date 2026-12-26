// The line between a plugin on the page and the phones that scanned its code. The phone opens the same page as for the installed
// plugins (gunnitynes.github.io/remote); this end speaks for the plugin: what the phone asks is answered by the plugin's own remote.
const LIB = "https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js", SUM = "sha384-nlUQ8ZqCbvStErob+biJNzSgltf6urV3VGqhfIfzhmg9RXmpeRm76ELw0pYnKlTR";
export const LOADER = "https://gunnitynes.github.io/remote/";
const LETTERS = "abcdefghijkmnpqrstuvwxyz23456789", chance = n => [...crypto.getRandomValues (new Uint8Array (n))].map (x => LETTERS[x & 31]).join ("");
/** the name a phone looks for: one per plugin and tab, so a phone finds the page again after a reload */
export function lineName (name, fresh) {
  const key = "onto-line-" + name; let s = null; try { s = sessionStorage.getItem (key); } catch {}
  if (fresh || !s) { s = (name.toLowerCase().replace (/[^a-z]/g, "") || "plugin") + "-web-" + chance (12); try { sessionStorage.setItem (key, s); } catch {} }
  return s;
}
let lib = null;
const library = () => lib ||= new Promise ((ok, no) => { if (window.Peer) return ok(); const s = document.createElement ("script"); s.src = LIB; s.integrity = SUM; s.crossOrigin = "anonymous"; s.onload = () => ok(); s.onerror = () => { lib = null; s.remove(); no (new Error ("no library")); }; document.head.append (s); });
/** M: the plugin; renamed (name): the name was taken, show another one; changed ({ on, phones, trouble }): for the page */
export function line (M, name, { renamed = () => {}, changed = () => {} } = {}) {
  const conns = new Set(); let peer = null, over = false, up = false, last = "", sent = 0, turn = 0, tries = 0, again = 0, trouble = false, patient = false, stuck = false, id = lineName (name), said = "";
  const str = f => M.ccall (f, "string", [], []), open = () => [...conns].filter (c => c.open);
  const report = () => { const s = { on: up, phones: open().length, trouble, stuck }, k = JSON.stringify (s); if (k !== said) { said = k; changed (s); } };
  const later = () => { clearTimeout (again); if (!over) again = setTimeout (connect, Math.min (15000, 1000 * ++tries)); };
  function hear (c, d) {
    if (over || !d) return;
    if (d.t === "cmd") M.ccall ("web_remote_say", null, ["string"], [String (d.b).slice (0, 20000)]);
    else if (d.t === "req") { const a = M.ccall ("web_remote_ask", "string", ["string"], [JSON.stringify (d)]), n = Math.max (1, Math.ceil (a.length / 6000)); for (let i = 0; i < n; i++) c.send ({ t: "res", id: d.id, i, n, d: a.substr (i * 6000, 6000) }); }
  }
  async function connect() {
    clearTimeout (again); try { await library(); } catch { trouble = true; report(); return later(); } if (over) return;
    if (peer && !peer.destroyed && peer.disconnected && peer.id) { peer.reconnect(); return; }      // the phones that are here stay
    const p = peer = new window.Peer (id, { debug: 0 });
    p.on ("open", () => { up = true; trouble = false; tries = 0; report(); });
    p.on ("connection", c => {
      if (over || conns.size >= 8) return c.close(); conns.add (c); const gone = () => { conns.delete (c); report(); };
      setTimeout (() => { if (!over && !c.open) { stuck = !open().length; try { c.close(); } catch {} gone(); } }, 12000);      // it knocked but the two networks do not let each other in
      c.on ("open", () => { stuck = false; last = ""; report(); }); c.on ("data", d => { try { hear (c, d); } catch (e) { console.warn (e); } }); c.on ("close", gone); c.on ("error", gone);
    });
    p.on ("disconnected", () => { if (over || p !== peer) return; up = false; report(); later(); });
    p.on ("error", e => {
      if (over || p !== peer) return;
      if (e.type === "unavailable-id") { p.destroy(); peer = null; if (!patient) { patient = true; again = setTimeout (connect, 1500); return; }      // a page just loaded again: its old line may need a moment to close
        id = lineName (name, true); renamed (id); return connect(); }      // the same tab copied: this one gets its own
      if (["network", "server-error", "socket-error", "socket-closed", "browser-incompatible", "ssl-unavailable"].includes (e.type)) { trouble = !open().length; up = false; report(); if (p.destroyed) { peer = null; later(); } else if (p.disconnected) later(); }
    });
  }
  const bye = () => { try { peer?.destroy(); } catch {} }, back = e => { if (e.persisted && !over) { peer = null; connect(); } }; window.addEventListener ("pagehide", bye); window.addEventListener ("pageshow", back);      // the phones notice at once
  connect();
  return {
    phones: () => open().length,
    /** after each picture: what changed goes to the phones, and a sign of life every second */
    tick (now) {
      if (!conns.size || ++turn % 2 && !document.hidden) return; const all = open(); if (!all.length) return report();
      const s = str ("web_remote_state"); if (s === last && now - sent < 900) return; last = s; sent = now; const m = { t: "state", s: JSON.parse (s) }; for (const c of all) c.send (m); report();
    },
    stop () { over = true; clearTimeout (again); conns.clear(); bye(); window.removeEventListener ("pagehide", bye); window.removeEventListener ("pageshow", back); },
  };
}
