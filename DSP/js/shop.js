// The shop on these pages: cart, country and VAT, the payment step and the order. The same system as the Onto Audio store.
// Nothing can be charged yet. Where the payment window will open there is a button for beta testers, and after it the order holds the
// downloads. Everything marked TESTER goes when the real payment comes in.
window.makeShop = ({ app, esc, plugins, paint }) => {
  // What a buyer pays and how much of it is VAT. Prices are whole euro cents and include VAT where VAT applies.
  // These are standard rates checked on 26 December 2026. In the live store the payment provider does the final
  // calculation, so this file only has to show the buyer the right figures before payment.
  const VAT = {
    AT: 20, BE: 21, BG: 20, HR: 25, CY: 19, CZ: 21, DK: 25, EE: 24, FI: 25.5, FR: 20, DE: 19, GR: 24, HU: 27, IE: 23,
    IT: 22, LV: 21, LT: 21, LU: 17, MT: 18, NL: 21, PL: 23, PT: 23, RO: 21, SK: 23, SI: 22, ES: 21, SE: 25,
    GB: 20, NO: 25, CH: 8.1, IS: 24,
  };
  const OUTSIDE = ["GB", "NO", "CH", "IS"];
  const inEU = c => c in VAT && !OUTSIDE.includes(c);
  const COUNTRIES = ("AD AE AG AL AM AR AT AU AZ BA BB BD BE BG BH BM BN BO BR BS BW BZ CA CH CL CM CO CR CV CY CZ DE DK DO DZ EC EE EG ES FI FJ FO FR GB GE GH GI GL GR GT HK HN HR HU ID IE IL IN IS IT JM JO JP KE KH KR KW KZ LA LB LI LK LT LU LV MA MC MD ME MG MK MN MO MT MU MV MX MY MZ NA NG NL NO NP NZ OM PA PE PG PH PK PL PR PT PY QA RO RS RW SA SE SG SI SK SM SN SV TH TN TR TT TW TZ UA UG US UY UZ VN XK ZA ZM").split(" ");

  // The shape of each EU VAT number. Whether it is a real, active one is checked by the payment provider.
  const SHAPE = {
    AT: /^U\d{8}$/, BE: /^[01]\d{9}$/, BG: /^\d{9,10}$/, CY: /^\d{8}[A-Z]$/, CZ: /^\d{8,10}$/, DE: /^\d{9}$/, DK: /^\d{8}$/, EE: /^\d{9}$/,
    GR: /^\d{9}$/, ES: /^[A-Z0-9]\d{7}[A-Z0-9]$/, FI: /^\d{8}$/, FR: /^[A-Z0-9]{2}\d{9}$/, HR: /^\d{11}$/, HU: /^\d{8}$/, IE: /^(\d{7}[A-Z]{1,2}|\d[A-Z+*]\d{5}[A-Z])$/,
    IT: /^\d{11}$/, LT: /^(\d{9}|\d{12})$/, LU: /^\d{8}$/, LV: /^\d{11}$/, MT: /^\d{8}$/, NL: /^\d{9}B\d{2}$/, PL: /^\d{10}$/, PT: /^\d{9}$/,
    RO: /^\d{2,10}$/, SE: /^\d{12}$/, SI: /^\d{8}$/, SK: /^\d{10}$/,
  };
  const vatPrefix = c => (c === "GR" ? "EL" : c);
  function cleanVatId(country, raw) {
    const s = (raw || "").toUpperCase().replace(/[\s.\-]/g, ""), p = vatPrefix(country);
    return s.startsWith(p) ? s.slice(p.length) : s;
  }
  const vatIdFits = (country, raw) => !!SHAPE[country] && SHAPE[country].test(cleanVatId(country, raw));

  /** gross: the listed price in cents. Returns { total, net, tax, rate, kind } */
  function quote(gross, country, vatId = "") {
    const rate = VAT[country];
    if (rate === undefined) return { total: gross, net: gross, tax: 0, rate: 0, kind: "elsewhere" };
    const net = Math.round(gross / (1 + rate / 100));
    if (inEU(country) && vatIdFits(country, vatId)) return { total: net, net, tax: 0, rate: 0, kind: "reverse" };
    return { total: gross, net, tax: gross - net, rate, kind: "included" };
  }

  const ZONES = { Vienna: "AT", Brussels: "BE", Sofia: "BG", Zagreb: "HR", Nicosia: "CY", Prague: "CZ", Copenhagen: "DK", Tallinn: "EE", Helsinki: "FI", Paris: "FR", Berlin: "DE", Busingen: "DE", Athens: "GR", Budapest: "HU", Dublin: "IE", Rome: "IT", Riga: "LV", Vilnius: "LT", Luxembourg: "LU", Malta: "MT", Amsterdam: "NL", Warsaw: "PL", Lisbon: "PT", Bucharest: "RO", Bratislava: "SK", Ljubljana: "SI", Madrid: "ES", Stockholm: "SE", London: "GB", Oslo: "NO", Zurich: "CH", Reykjavik: "IS" };
  /** A first guess from the computer's own clock and language. Nothing is looked up online. */
  function guessCountry(zone, langs) {
    const city = (zone || "").split("/").pop(); if (ZONES[city]) return ZONES[city];
    for (const l of langs || []) { const r = (l.split("-")[1] || "").toUpperCase(); if (COUNTRIES.includes(r)) return r; }
    return /^America\//.test(zone || "") ? "US" : "DE";
  }

  // ---- what is remembered, in this browser only
  const mem = {}, KEY = 'dsp.shop.';
  const read = (k, d) => { try { const v = localStorage.getItem(KEY + k); return v === null ? (k in mem ? mem[k] : d) : JSON.parse(v); } catch (e) { return k in mem ? mem[k] : d; } };
  const write = (k, v) => { mem[k] = v; try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) {} };
  const zipOf = p => ((p.links || []).find(l => /\.zip(\?|$)/.test(l.url)) || {}).url || '';
  const forSale = p => !!(p && !p.hidden && +p.price > 0 && zipOf(p)), byId = id => plugins().find(p => p.id === id), cents = p => Math.round(+p.price * 100);
  const cart = { get: () => { const l = read('cart', []); return Array.isArray(l) ? l.filter(id => forSale(byId(id))) : []; }, set(l) { write('cart', [...new Set(l)]); count(); }, add(id) { this.set([...this.get(), id]); }, drop(id) { this.set(this.get().filter(x => x !== id)); } };
  const orders = () => { const l = read('orders', []); return Array.isArray(l) ? l : []; };
  const country = () => { const c = read('country', ''); return COUNTRIES.includes(c) ? c : guessCountry(Intl.DateTimeFormat().resolvedOptions().timeZone, navigator.languages); };
  let region = c => c; try { const d = new Intl.DisplayNames(['en'], { type: 'region' }); region = c => d.of(c); } catch (e) {}
  const euro = c => '€' + (c % 100 ? (c / 100).toFixed(2) : c / 100), euro2 = c => '€' + (c / 100).toFixed(2), percent = r => r + ' %';
  const $ = id => document.getElementById(id);
  const vatNote = c => c in VAT ? percent(VAT[c]) + ' VAT included' : 'Local tax, if any, is shown before you pay';
  const picker = id => `<select id="${id}" aria-label="Country">${[...COUNTRIES].sort((a, b) => region(a).localeCompare(region(b))).map(c => `<option value="${c}"${c === country() ? ' selected' : ''}>${esc(region(c))}</option>`).join('')}</select>`;
  function count() { const n = cart.get().length, a = $('cartLink'); if (!a) return; a.hidden = !n; a.textContent = 'Cart ' + n; a.setAttribute('aria-label', `Cart, ${n} ${n === 1 ? 'plugin' : 'plugins'}`); }
  addEventListener('storage', () => { count(); if (/^#\/cart/.test(location.hash) && $('cartBody')) drawCart(); }); addEventListener('pageshow', count);

  const TESTER = '<span class="stamp">Beta testers only</span>';
  // the terminal line and the four steps by hand
  const line = t => `<div class="line"><code>${esc(t)}</code><button type="button" data-copy="${esc(t)}">Copy</button></div>`;
  const slugOf = p => (zipOf(p).match(/([^/]+)-macOS-VST3\.zip/) || [])[1] || '';
  function copies(root) {
    root.querySelectorAll('[data-copy]').forEach(b => b.onclick = async () => {
      try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = 'Copied'; }
      catch (e) { const r = document.createRange(); r.selectNodeContents(b.previousElementSibling); const g = getSelection(); g.removeAllRanges(); g.addRange(r); b.textContent = 'Press ⌘C'; }
      setTimeout(() => { b.textContent = 'Copy'; }, 2000);
    });
  }

  // ---------------- on a plugin's page ----------------
  function panel(p) {
    const rest = (p.links || []).filter(l => l.url !== zipOf(p)), others = rest.length ? `<div class="links">${rest.map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}</a>`).join('')}</div>` : '';
    if (!forSale(p)) return others ? `<section class="panel"><h2>Links</h2>${others}</section>` : '';
    return `<section class="panel buy" id="buy"><h2>Buy ${esc(p.name)}</h2>
        <div class="ways"><div>
          <p class="price"><b>${euro(cents(p))}</b><span id="vatNote">${vatNote(country())}</span></p>
          <div class="acts"><button class="get" id="buyNow">Buy</button><button class="quiet" id="addCart"></button></div>
          <label class="from">Price for ${picker('buyFrom')}</label>
        </div>
        <div><dl class="specs"><div><dt>Yours to keep</dt><dd>You pay once. There is no subscription.</dd></div><div><dt>Computer</dt><dd>Mac with Apple silicon or Intel, macOS 11 or later</dd></div><div><dt>Format</dt><dd>VST3</dd></div></dl>${others}</div></div>
        <div class="tester">${TESTER}<p><b>The shop is not open yet, and nothing can be charged.</b> Beta testers press Buy like everyone else. Where the payment comes there is a test button, and the plugin is free. That button will not be in the finished product.</p></div>
      </section>`;
  }
  function mountPanel(p) {
    const buy = $('buyNow'); if (!buy) return; const add = $('addCart');
    const say = () => { const on = cart.get().includes(p.id); add.textContent = on ? 'In your cart' : 'Add to cart'; add.disabled = on; }; say();
    buy.onclick = () => { cart.add(p.id); location.hash = '#/cart'; };
    add.onclick = () => { cart.add(p.id); say(); };
    $('buyFrom').onchange = e => { write('country', e.target.value); $('vatNote').textContent = vatNote(country()); };
  }

  // ---------------- the cart ----------------
  const sumRows = (q, gross) => {
    const row = (a, b, c = '') => `<div class="${c}"><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`;
    return (q.kind === 'included' ? row('Price without VAT', euro2(q.net)) + row(`VAT, ${region(country())}, ${percent(q.rate)}`, euro2(q.tax)) : q.kind === 'reverse' ? row('Price with VAT', euro2(gross)) + row('VAT removed (reverse charge)', '−' + euro2(gross - q.net)) : '') + row('Total', euro2(q.total), 'total');
  };
  const vatId = () => read('biz', false) ? read('vatid', '') : '', gross = ids => ids.reduce((s, id) => s + cents(byId(id)), 0);
  const item = (p, more) => `<li>${p.poster ? `<img src="${esc(p.poster)}" alt="" width="672" height="848">` : '<i></i>'}<div><a href="#/${esc(p.id)}">${esc(p.name)}</a><p>${esc(p.tagline)}</p></div>${more}</li>`;
  function showCart() {
    document.title = 'Cart'; paint('');
    app.innerHTML = '<div class="shop" id="cartBody"></div>'; drawCart(); scrollTo(0, 0);
  }
  function drawCart() {
    const ids = cart.get(), body = $('cartBody'), c = country(), biz = read('biz', false), last = orders()[0];
    const old = last ? `<p class="fine"><a href="#/order/${esc(last.no)}">Your last order</a></p>` : '';
    if (!ids.length) { body.innerHTML = `<section class="panel"><h1>Your cart is empty</h1><p><a class="get slim" href="#/">See the plugins</a></p>${old}</section>`; return; }
    body.innerHTML = `<section class="panel"><h1 id="cartHead" tabindex="-1">Cart</h1><ul class="lines">${ids.map(id => { const p = byId(id); return item(p, `<span class="cost">${euro(cents(p))}</span><button class="quiet small" data-drop="${esc(id)}" aria-label="Remove ${esc(p.name)}">Remove</button>`); }).join('')}</ul><p class="fine"><a href="#/">Look at more plugins</a></p>${old}</section>
      <section class="panel"><h2>Your order</h2>
        <label class="field">Country${picker('country')}</label>
        ${inEU(c) ? `<label class="tick"><input type="checkbox" id="biz"${biz ? ' checked' : ''}> I am buying for a company with a VAT number</label>
        <div id="bizMore"${biz ? '' : ' hidden'}><label class="field">Company name<input id="company" autocomplete="organization" value="${esc(read('company', ''))}"></label><label class="field">VAT number<input id="vatid" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="${vatPrefix(c)}…" aria-describedby="vatSay" value="${esc(read('vatid', ''))}"></label><p class="fine" id="vatSay"></p></div>` : ''}
        <dl class="sums" id="sums" aria-live="polite"></dl><p class="fine" id="where"></p>
        <button class="get" id="toPay">Continue to payment</button></section>`;
    const sums = () => {
      const g = gross(ids), q = quote(g, c, inEU(c) ? vatId() : ''), typed = read('vatid', '').trim(), ok = vatIdFits(c, typed); $('sums').innerHTML = sumRows(q, g);
      $('where').textContent = q.kind === 'elsewhere' ? 'The price has no VAT in it. If a local sales tax applies where you live, it is shown before you pay.' : q.kind === 'reverse' ? 'Your company accounts for the VAT itself. The invoice says so.' : 'The price you see is the price you pay. The VAT is already in it.';
      if ($('vatSay')) $('vatSay').textContent = !typed ? `Starts with ${vatPrefix(c)}. With a valid number you pay the price without VAT.` : ok ? 'The format is right. The number itself is checked when you pay.' : `This does not look like a VAT number from ${region(c)}. VAT stays included.`;
    }; sums();
    body.querySelectorAll('[data-drop]').forEach(b => b.onclick = () => { cart.drop(b.dataset.drop); drawCart(); const h = $('cartHead'); if (h) h.focus({ preventScroll: true }); });
    $('country').onchange = e => { write('country', e.target.value); drawCart(); $('country').focus({ preventScroll: true }); };
    if ($('biz')) { $('biz').onchange = e => { write('biz', e.target.checked); $('bizMore').hidden = !e.target.checked; sums(); }; $('company').oninput = e => write('company', e.target.value); $('vatid').oninput = e => { write('vatid', e.target.value); sums(); }; }
    $('toPay').onclick = () => payment(ids);
  }

  // ---------------- the payment step (TESTER: until a payment window opens here) ----------------
  function payment(ids) {
    const g = gross(ids), c = country(), q = quote(g, c, inEU(c) ? vatId() : ''), d = document.createElement('dialog'); d.className = 'pay'; d.setAttribute('aria-labelledby', 'payHead');
    d.innerHTML = `<h2 id="payHead">Payment comes here</h2><p>In the finished shop the payment window opens at this point and takes cards, PayPal, Apple Pay and Google Pay. It is not connected yet, so nothing is charged and no card is asked for.</p><dl class="sums">${sumRows(q, g)}</dl>
      <div class="tester">${TESTER}<p>This button skips the payment and gives you the ${ids.length > 1 ? 'plugins' : 'plugin'} for free. It will not be in the finished product.</p><button class="get" id="payTest">TEST: get ${ids.length > 1 ? 'them' : 'it'} without paying</button></div><button class="quiet" id="payBack">Back to the cart</button>`;
    document.body.append(d); d.addEventListener('close', () => d.remove()); const away = () => d.close(); addEventListener('hashchange', away, { once: true });
    d.querySelector('#payBack').onclick = () => d.close();
    d.querySelector('#payTest').onclick = () => {
      const no = 'TEST-' + [...crypto.getRandomValues(new Uint8Array(6))].map(x => '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'[x & 31]).join('');
      write('orders', [{ no, at: Date.now(), items: ids.map(id => ({ id, name: byId(id).name, price: cents(byId(id)) })), country: c, vat: q.kind === 'reverse' ? vatPrefix(c) + cleanVatId(c, vatId()) : '', company: q.kind === 'reverse' ? read('company', '').trim() : '' }, ...orders()].slice(0, 50)); cart.set([]); location.hash = '#/order/' + no;
    };
    d.showModal();
  }

  // ---------------- the order: downloads, and what a tester does with them ----------------
  function showOrder(no) {
    paint(''); scrollTo(0, 0); const o = orders().find(x => x.no === no); document.title = 'Your order';
    if (!o) { app.innerHTML = '<div class="shop"><section class="panel"><h1>No order here</h1><p>An order is kept in the browser it was made in.</p><p><a class="get slim" href="#/">See the plugins</a></p></section></div>'; return; }
    const got = o.items.map(i => ({ ...i, p: byId(i.id) })), have = got.filter(i => i.p && zipOf(i.p)), slugs = have.map(i => slugOf(i.p)).filter(Boolean), many = have.length > 1, g = o.items.reduce((s, i) => s + i.price, 0), q = quote(g, o.country, o.vat ? o.vat.slice(2) : '');
    const row = (a, b, c = '') => `<div class="${c}"><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`, bundle = i => (i.p.vst3 || slugOf(i.p)).replace(/ /g, '\\ ');
    app.innerHTML = `<div class="shop one"><section class="panel"><h1>Thank you. ${o.items.length > 1 ? 'They are' : 'It is'} yours.</h1><p class="lead">This was a beta test order, and nothing was charged.</p>
        <ul class="lines">${have.map(i => item(i.p, `<a class="get slim" href="${esc(zipOf(i.p))}" aria-label="Download ${esc(i.name)} for macOS"><span>Download</span><small>ZIP · macOS</small></a>`)).join('')}</ul></section>
      <section class="panel install" id="install"><h2>What to do with the ${many ? 'files' : 'file'}</h2>
        <div class="tester">${TESTER}<p><b>These steps are only for beta testers.</b> The test versions are not registered with Apple yet, so macOS has to be told to let them in. The finished product will not need this.</p></div>
        <div class="ways"><div><h3>By hand</h3><ol class="steps">
          <li>Double-click ${many ? 'each ZIP' : 'the ZIP'} to open it.</li>
          <li>In Finder choose <b>Go › Go to Folder…</b>, paste this and press Return.${line('~/Library/Audio/Plug-Ins/VST3')}Drag the ${many ? 'plugins' : 'plugin'} into that folder.</li>
          <li>Open your music program. macOS will say it cannot check the plugin, because it is not registered with Apple. Choose <b>Done</b>, not Move to Bin.</li>
          <li>Open <b>System Settings › Privacy &amp; Security</b>, scroll down and press <b>Open Anyway</b> beside the plugin’s name.</li>
          <li>Restart your music program, or have it look for new plugins.</li></ol>
          <details><summary>If no such button appears</summary><p class="fine">Paste this into Terminal instead of steps 3 and 4:</p>${have.map(i => line('xattr -dr com.apple.quarantine ~/Library/Audio/Plug-Ins/VST3/' + bundle(i) + '.vst3')).join('')}</details></div>
        ${slugs.length ? `<div><h3>Or the quick way</h3><ol class="steps"><li>Open <b>Terminal</b>: press ⌘ and the space bar, type “Terminal”, press Return.</li><li>Copy this line, paste it there and press Return. It downloads ${many ? 'them' : 'it'} for you.${line('curl -fsSL https://gunnartynes.com/DSP/install.sh | sh -s -- ' + slugs.join(' '))}</li><li>When it says “Done”, restart your music program. ${many ? 'They are' : esc(have[0].name) + ' is'} among the VST3 plugins.</li></ol></div>` : ''}</div></section>
      <section class="panel"><h2>Receipt</h2><dl class="sums">${row('Order', o.no)}${row('Date', new Date(o.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }))}${row('Country', region(o.country))}${o.company ? row('Company', o.company) : ''}${o.vat ? row('VAT number', o.vat) : ''}${o.items.map(i => row(i.name, euro2(i.price))).join('')}${q.kind === 'included' ? row('Price without VAT', euro2(q.net)) + row('VAT ' + percent(q.rate), euro2(q.tax)) : q.kind === 'reverse' ? row('VAT removed (reverse charge)', '−' + euro2(g - q.net)) : ''}${row('Total', euro2(q.total), 'total')}${row('Charged', '€0.00, this is a test')}</dl><p class="fine">This browser remembers the order. <a href="#/">Back to the plugins</a></p></section></div>`;
    copies(app);
  }
  count();
  return { forSale, panel, mountPanel, showCart, showOrder, price: p => forSale(p) ? euro(cents(p)) : '' };
};
