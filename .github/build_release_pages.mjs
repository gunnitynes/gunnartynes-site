// Writes one plain page per release at r/<id>/index.html, so every release has its own address that can be shared
// (with its cover in the preview) and found by search engines; also writes sitemap.xml.
// Only releases on the main timeline get a page; a hidden or deleted release loses its page on the next run.
// Run after any catalogue change (it also restores a missing page): node .github/build_release_pages.mjs  (the GitHub workflow does this on every push)
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://gunnartynes.com';
const read = (f, k) => { const t = readFileSync(join(ROOT, f), 'utf8'); return JSON.parse(t.slice(t.indexOf(k), t.lastIndexOf(k === '[' ? ']' : '}') + 1)); };
const ALL = read('catalogue.js', '[');
const EXTRA = existsSync(join(ROOT, 'extra.js')) ? read('extra.js', '{') : {};
const ARCH = existsSync(join(ROOT, 'archive.js')) ? (read('archive.js', '{').items || []) : [];
const list = ALL.filter(e => e.tier === 'core' && !e.hide);   // already in timeline order
const H = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const ROLE = { P: 'Produced', R: 'Recorded', M: 'Mixed', B: 'Band, performed, wrote', F: 'Film & screen' };
const LINKS = { discogs: 'Discogs', bandcamp: 'Bandcamp', apple: 'Apple Music', spotify: 'Spotify', imdb: 'IMDb', musicbrainz: 'MusicBrainz' };
const abs = p => p && !/^https?:/.test(p) ? `${SITE}/${p.replace(/^\/+/, '')}` : p;
const fmtMs = ms => ms ? `${Math.floor(ms / 60000)}:${String(Math.round(ms / 1000) % 60).padStart(2, '0')}` : '';

function part(e) {
  const bits = [];
  if (e.roleText) bits.push(e.roleText.trim().replace(/\.?$/, '.'));
  if (e.film && e.film.role) bits.push(cap(e.film.role.trim()).replace(/\.?$/, '.'));
  return bits.join(' ');
}
function description(e) {
  const roles = (e.roles || []).map(r => ROLE[r]).filter(Boolean).join(', ');
  let d = `${e.title}, ${e.artist}, ${e.year}${e.type ? ` (${e.type.toLowerCase()})` : ''}. Gunnar Tynes${roles ? `: ${roles.toLowerCase()}` : ''}. ${part(e)}`;
  d = d.replace(/\s+/g, ' ').trim();
  return d.length > 158 ? d.slice(0, 155).replace(/\s\S*$/, '') + '…' : d;
}
function page(e, i) {
  const x = EXTRA[e.id] || {}, prev = list[i - 1], next = list[i + 1];
  const url = `${SITE}/r/${e.id}/`, cover = e.cover ? abs(e.cover) : `${SITE}/og/home.jpg`;
  const screen = (e.roles || []).includes('F') && (e.screen || e.film);
  const facts = [e.type, (e.labels || []).join(', '), (x.fmt || e.formats || []).slice(0, 2).join(', '), x.country, (x.cat || [])[0]].filter(Boolean);
  const tracks = (e.tracks || []).length ? e.tracks.map(t => ({ n: t.n, t: t.t, d: fmtMs(t.ms), p: t.p })) : (x.tracks || []).map(t => ({ n: t[0], t: t[1], d: t[2] }));
  const bite = e.bite && e.bite.src ? { t: e.bite.title || 'Listen', p: abs(e.bite.src) } : null;
  const links = Object.keys(LINKS).filter(k => (e.links || {})[k]).map(k => `<a href="${H(e.links[k])}" rel="noopener">${LINKS[k]}</a>`);
  const f = e.film || {};
  const ld = {
    '@context': 'https://schema.org', '@type': screen ? (/series/i.test(f.kind || '') ? 'TVSeries' : 'Movie') : 'MusicAlbum',
    name: e.title, url, image: cover, datePublished: e.date || String(e.year),
    ...(screen ? { director: (f.director || []).map(n => ({ '@type': 'Person', name: n })) } : { byArtist: { '@type': /various/i.test(e.artist) ? 'Person' : 'MusicGroup', name: e.artist } }),
    ...(e.labels && e.labels.length && !screen ? { recordLabel: { '@type': 'Organization', name: e.labels[0] } } : {}),
    contributor: { '@type': 'Person', '@id': `${SITE}/#gunnar`, name: 'Gunnar Tynes', url: `${SITE}/` },
    sameAs: Object.keys(LINKS).map(k => (e.links || {})[k]).filter(Boolean),
  };
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${H(e.title)} · ${H(e.artist)} (${e.year}) · Gunnar Tynes</title>
<meta name="description" content="${H(description(e))}">
<meta property="og:type" content="${screen ? 'video.movie' : 'music.album'}">
<meta property="og:site_name" content="Gunnar Tynes">
<meta property="og:title" content="${H(e.title)} · ${H(e.artist)} (${e.year})">
<meta property="og:description" content="${H(description(e))}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${H(cover)}">
<meta name="twitter:card" content="summary">
<link rel="canonical" href="${url}">
<link rel="icon" href="/favicon.svg?v=3" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png?v=3">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow:wght@600;700&family=Jost:wght@500;700;800&display=swap">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
<link rel="stylesheet" href="/r/release.css">
<link rel="stylesheet" href="/look.css?v=8">
<script src="/look.js?v=11"></script>
</head>
<body>
<header id="bar">
  <h1><a href="/?start" title="Back to the start">gunnar tynes</a></h1>
  <nav aria-label="Pages"><a class="quiet" href="/?view=timeline">Timeline</a><a class="quiet" href="/?view=record">Record</a><a class="quiet" href="/live/">Live</a><a class="quiet" href="/play/">Play</a>${ARCH.length ? '<a class="quiet" href="/archive/">Archive</a>' : ''}<a class="quiet" href="/about/">About</a></nav>
</header>
<main>
  <figure class="cov">${e.cover ? `<img src="${H(abs(e.cover))}" alt="${H(e.title)} cover" width="600" height="600">` : '<div class="none"></div>'}</figure>
  <article>
    <p class="eyebrow">${e.year}${e.type ? ` · ${H(e.type)}` : ''}</p>
    <h2>${H(e.title)}</h2>
    <p class="artist">${H(e.artist)}</p>
    ${(e.roles || []).length || part(e) ? `<section class="part"><h3>Gunnar's part</h3>${(e.roles || []).length ? `<p class="roles">${e.roles.map(r => `<span>${H(ROLE[r])}</span>`).join('')}</p>` : ''}${part(e) ? `<p>${H(part(e))}</p>` : ''}</section>` : ''}
    ${bite || tracks.some(t => t.p) ? `<button id="play" type="button" data-src="${H(bite ? bite.p : ((e.tracks || [])[e.dt] && e.tracks[e.dt].p ? e.tracks[e.dt].p : tracks.find(t => t.p).p))}"><span class="i">▶</span> <span class="l">Listen${bite ? `: ${H(bite.t)}` : ''}</span></button>` : ''}
    ${screen && (f.director || []).length ? `<p class="facts">Directed by ${H(f.director.join(', '))}${f.composer ? ` · Music by ${H(f.composer)}` : ''}</p>` : ''}
    ${facts.length ? `<p class="facts">${facts.map(H).join(' · ')}</p>` : ''}
    ${tracks.length ? `<ol class="tracks">${tracks.map(t => `<li${t.p ? ` data-src="${H(t.p)}"` : ''}><span class="n">${H(t.n)}</span><span class="t">${H(t.t)}</span><span class="d">${H(t.d || '')}</span></li>`).join('')}</ol>` : ''}
    ${links.length ? `<p class="links">${links.join('')}</p>` : ''}
    ${(() => { const a = ARCH.filter(it => it.rel && it.rel.id === e.id); return a.length ? `<section class="arch"><h3>From the archive</h3><div>${a.map(it => `<a href="/archive/#${H(it.id)}"><img src="/${H(it.th || it.img)}" alt="${H(it.t || it.kind)}" loading="lazy"><small>${H(it.kind || '')}</small></a>`).join('')}</div></section>` : ''; })()}
    <p class="open"><a href="/?r=${encodeURIComponent(e.id)}&amp;view=timeline">See it on the timeline →</a></p>
  </article>
</main>
<nav class="step" aria-label="Neighbouring releases">
  ${prev ? `<a href="/r/${prev.id}/" rel="prev"><small>← ${prev.year}</small>${H(prev.title)}</a>` : '<span></span>'}
  ${next ? `<a href="/r/${next.id}/" rel="next"><small>${next.year} →</small>${H(next.title)}</a>` : '<span></span>'}
</nav>
<script src="/r/release.js" defer></script>
<i id="end" hidden></i></body>
</html>
`;
}

const OUT = join(ROOT, 'r');
mkdirSync(OUT, { recursive: true });
const keep = new Set(list.map(e => e.id));
for (const d of readdirSync(OUT, { withFileTypes: true })) if (d.isDirectory() && !keep.has(d.name)) rmSync(join(OUT, d.name), { recursive: true });
list.forEach((e, i) => { mkdirSync(join(OUT, e.id), { recursive: true }); writeFileSync(join(OUT, e.id, 'index.html'), page(e, i)); });

// ---- The whole record and every concert as plain lists (/record/, /shows/) and /llms.txt ----
// Readable without JavaScript, so search engines and assistants see every entry; built from the same data on every run.
const SHOWS = existsSync(join(ROOT, 'live/shows.js')) ? (read('live/shows.js', '{').shows || []) : [];
const visible = ALL.filter(e => !e.hide);
const gigs = SHOWS.filter(s => s.s !== 'doubtful').slice().sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayMon = d => { const [, m, dd] = String(d || '').split('-'); return m ? (dd ? `${+dd} ` : '') + MON[+m - 1] : ''; };
const known = v => v && !/^venue not known$/i.test(v);
const roleWords = e => cap((e.roles || []).map(r => ROLE[r]).filter(Boolean).join(', ').toLowerCase());
const byYear = (arr, y) => arr.reduce((m, x) => ((m[y(x)] = m[y(x)] || []).push(x), m), {});
const uniq = a => [...new Set(a.filter(Boolean))];
const span = a => `${a[0]}–${a[a.length - 1]}`;
const relYears = uniq(visible.map(e => e.year)), gigYears = uniq(gigs.map(s => s.d.slice(0, 4)));
const countries = uniq(gigs.map(s => s.k)), cities = uniq(gigs.map(s => s.c));
const coreN = visible.filter(e => e.tier === 'core').length, appN = visible.length - coreN;
const roleCount = r => visible.filter(e => (e.roles || []).includes(r)).length;

const listHead = (path, title, desc) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${H(title)} · Gunnar Tynes</title>
<meta name="description" content="${H(desc)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Gunnar Tynes">
<meta property="og:title" content="${H(title)} · Gunnar Tynes">
<meta property="og:description" content="${H(desc)}">
<meta property="og:url" content="${SITE}${path}">
<meta property="og:image" content="${SITE}/og/home.jpg">
<link rel="canonical" href="${SITE}${path}">
<link rel="alternate" type="text/plain" href="/llms.txt" title="Plain-text summary">
<link rel="icon" href="/favicon.svg?v=3" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png?v=3">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow:wght@600;700&family=Jost:wght@500;700;800&display=swap">
<link rel="stylesheet" href="/r/release.css">
<style>
.list{width:min(1060px,100%);margin:0 auto;padding:clamp(28px,7vh,80px) 20px 80px;display:block}
.list h2{font-style:normal}
.list .lead{margin:18px 0 0;max-width:44em;color:#d6d2c6;font-size:16px;line-height:1.65}
.list .jump{margin:22px 0 0;display:flex;flex-wrap:wrap;gap:4px 12px;font:12px/1.8 var(--mono)}
.list .jump a{color:var(--faint);text-decoration:none}.list .jump a:hover{color:var(--paper)}
.list section{margin:44px 0 0;scroll-margin-top:64px}
.list h3{margin:0;padding:0 0 10px;font:500 12px/1 var(--mono);letter-spacing:.16em;color:var(--p);border-bottom:1px solid var(--rule);display:flex;justify-content:space-between}
.list h3 small{font-size:11px;letter-spacing:.08em;color:var(--faint)}
.list ol{list-style:none;margin:0;padding:0}
.list li{display:grid;gap:4px 18px;padding:12px 2px;border-bottom:1px solid var(--rule)}
.list time{font:12px/1.9 var(--mono);color:var(--faint);white-space:nowrap}
.rec li{grid-template-columns:5.2em minmax(0,1.1fr) minmax(0,1.3fr) minmax(0,.9fr)}
.rec .t{font:italic 400 19px/1.25 var(--serif);color:#fff}.rec .t a{text-decoration:none;border-bottom:1px solid var(--rule)}.rec .t a:hover{border-color:var(--paper)}
.rec .a{display:block;margin-top:3px;font-size:14px;color:var(--dim)}
.rec .r{font-size:14px;color:#d6d2c6}.rec .r b{display:block;font:500 11px/1.7 var(--mono);color:var(--paper);letter-spacing:.04em}
.rec .f{font:12px/1.65 var(--mono);color:var(--dim)}
.tag{display:inline-block;margin-left:6px;font:500 10px/1 var(--mono);letter-spacing:.1em;text-transform:uppercase;color:var(--faint);border:1px solid var(--rule);border-radius:20px;padding:3px 7px;vertical-align:2px;font-style:normal}
.gig li{grid-template-columns:7.4em minmax(0,.9fr) minmax(0,1fr) minmax(0,1.3fr);padding:9px 2px}
.gig .c{font-size:14.5px}.gig .c small{color:var(--faint);font-size:13px}
.gig .v{font-size:14px;color:#d6d2c6}.gig .n{font-size:13.5px;color:var(--dim)}.gig .n a{color:var(--dim)}
.list .foot{margin:48px 0 0;font-size:13.5px;color:var(--faint)}.list .foot a{color:var(--dim)}
@media (max-width:760px){.list section{scroll-margin-top:110px}.rec li,.gig li{grid-template-columns:5.4em minmax(0,1fr)}.rec .r,.rec .f,.gig .v,.gig .n{grid-column:2}}
</style>
<link rel="stylesheet" href="/look.css?v=8">
<script src="/look.js?v=11"></script>
</head>
<body>
<header id="bar">
  <h1><a href="/?start" title="Back to the start">gunnar tynes</a></h1>
  <nav aria-label="Pages"><a class="quiet" href="/?view=timeline">Timeline</a><a class="quiet" href="/?view=record">Record</a><a class="quiet" href="/live/">Live</a><a class="quiet" href="/play/">Play</a>${ARCH.length ? '<a class="quiet" href="/archive/">Archive</a>' : ''}<a class="quiet" href="/about/">About</a></nav>
</header>
`;

function recordPage() {
  const by = byYear(visible, e => e.year);
  const row = e => {
    const x = EXTRA[e.id] || {};
    const fmt = uniq((x.fmt || e.formats || []).slice(0, 2));
    const facts = [(e.labels || []).join(', '), fmt.join(', '), e.type].filter(Boolean);
    const title = e.tier === 'core' ? `<a href="/r/${e.id}/">${H(e.title)}</a>` : H(e.title);
    const roles = roleWords(e), text = part(e);
    return `<li><time${e.date ? ` datetime="${e.date}"` : ''}>${e.date ? dayMon(e.date) : ''}</time><div><cite class="t">${title}</cite>${e.tier !== 'core' ? '<span class="tag">Appears on</span>' : ''}<span class="a">${H(e.artist)}</span></div><div class="r">${roles ? `<b>${H(roles)}</b>` : ''}${H(text)}</div><div class="f">${facts.map(H).join(' · ')}</div></li>`;
  };
  return listHead('/record/', 'The whole record', `Every release Gunnar Tynes has worked on, ${span(relYears)}, as a plain list: date, title, artist, his part, label, format and type.`) + `<main class="list rec">
  <p class="eyebrow">The whole record</p>
  <h2>Every release, ${span(relYears)}</h2>
  <p class="lead">${visible.length} releases in the catalogue of Gunnar Örn Tynes: ${coreN} on the timeline and ${appN} further appearances on compilations and other records. Each row gives the date, the title and artist, Gunnar's part, and the label, format and type. Titles link to the release's own page. The same releases are drawn on the <a href="/?view=timeline">timeline</a>; the concerts are listed under <a href="/shows/">every concert</a>.</p>
  <nav class="jump" aria-label="Years">${Object.keys(by).map(y => `<a href="#y${y}">${y}</a>`).join('')}</nav>
${Object.keys(by).map(y => `  <section id="y${y}"><h3>${y} <small>${by[y].length} release${by[y].length > 1 ? 's' : ''}</small></h3><ol>${by[y].map(row).join('')}</ol></section>`).join('\n')}
  <p class="foot">Built from the catalogue data on ${new Date().toISOString().slice(0, 10)}. A plain-text summary is at <a href="/llms.txt">/llms.txt</a>.</p>
</main>
<i id="end" hidden></i></body>
</html>
`;
}

function showsPage() {
  const by = byYear(gigs, s => s.d.slice(0, 4));
  const when = s => `${dayMon(s.d)}${s.e && s.e !== s.d ? `–${s.e.slice(0, 7) === s.d.slice(0, 7) ? +s.e.slice(8) : dayMon(s.e)}` : ''}`;
  const row = s => {
    const ev = s.n && s.n !== s.v ? s.n : '';
    const bits = [ev && H(ev), s.w && `With ${H(s.w)}`, ...(s.rec || []).map(r => `<a href="${H(r.u)}" rel="noopener">Recording${r.t ? `: ${H(r.t)}` : ''}</a>`)].filter(Boolean);
    return `<li><time datetime="${s.d}">${when(s)}</time><div class="c">${H(s.c)}<small>, ${H(s.k)}</small>${s.s === 'unconfirmed' ? '<span class="tag" title="' + H(s.why || 'Not yet confirmed') + '">Unconfirmed</span>' : ''}</div><div class="v">${known(s.v) ? H(s.v) : ''}</div><div class="n">${bits.join(' · ')}</div></li>`;
  };
  const unconf = gigs.filter(s => s.s === 'unconfirmed').length;
  return listHead('/shows/', 'Every concert', `Every known concert Gunnar Tynes has played, ${span(gigYears)}: ${gigs.length} shows in ${cities.length} cities and ${countries.length} countries, as a plain list.`) + `<main class="list gig">
  <p class="eyebrow">Live</p>
  <h2>Every concert, ${span(gigYears)}</h2>
  <p class="lead">${gigs.length} concerts in ${cities.length} cities and ${countries.length} countries, mostly with múm; where another band played, the event names it. Each row gives the date, the city, the venue, the event and the other acts on the bill. ${unconf} dates are marked unconfirmed: they come from a single listing or are approximate. The same concerts are drawn on the <a href="/live/">map</a>; the releases are listed under <a href="/record/">the whole record</a>.</p>
  <nav class="jump" aria-label="Years">${Object.keys(by).map(y => `<a href="#y${y}">${y}</a>`).join('')}</nav>
${Object.keys(by).map(y => `  <section id="y${y}"><h3>${y} <small>${by[y].length} concert${by[y].length > 1 ? 's' : ''}</small></h3><ol>${by[y].map(row).join('')}</ol></section>`).join('\n')}
  <p class="foot">Built from the concert data on ${new Date().toISOString().slice(0, 10)}. A plain-text summary is at <a href="/llms.txt">/llms.txt</a>.</p>
</main>
<i id="end" hidden></i></body>
</html>
`;
}

function llms() {
  const screen = visible.filter(e => (e.roles || []).includes('F')).length;
  return `# Gunnar Tynes

> Gunnar Örn Tynes is an Icelandic musician, producer and composer, a founding member of múm. He lives in Berlin. This site, gunnartynes.com, is a chronological catalogue of his recorded work and his concerts.

All facts below are generated from the site's own data on every change, so the counts and lists match the site.

## The record

- ${visible.length} releases from ${span(relYears)}: ${coreN} on the main timeline and ${appN} appearances on compilations and other records.
- Gunnar's part, by release (a release can have several): band member, performer or writer on ${roleCount('B')}; producer on ${roleCount('P')}; recording engineer on ${roleCount('R')}; mixing engineer on ${roleCount('M')}; film, television and stage music on ${screen}.
- ${visible.filter(e => /^múm\b/i.test(e.artist)).length} of the releases are credited to múm, alone or with others.

## Concerts

- ${gigs.length} known concerts from ${span(gigYears)} in ${cities.length} cities and ${countries.length} countries, mostly with múm. ${gigs.filter(s => s.s === 'unconfirmed').length} of these dates are unconfirmed.

## Pages

- [The whole record](${SITE}/record/): every release as a plain list with date, title, artist, Gunnar's part, label, format and type.
- [Every concert](${SITE}/shows/): every concert as a plain list with date, city, venue, event and other acts.
- [About](${SITE}/about/): a short factual biography.
- Release pages: one page per release at ${SITE}/r/<id>/, with cover, Gunnar's part, tracklist and links; all are listed in the [sitemap](${SITE}/sitemap.xml).
- [Timeline](${SITE}/?view=timeline) and [Live map](${SITE}/live/): the same data as interactive views (JavaScript).

## Elsewhere

- [Wikipedia](https://en.wikipedia.org/wiki/Gunnar_%C3%96rn_Tynes)
- [Wikidata](https://www.wikidata.org/wiki/Q18164935)
- [Discogs](https://www.discogs.com/artist/624414)
- [MusicBrainz](https://musicbrainz.org/artist/2fd6fe9e-926f-470e-a05e-dc50a372b876)
- [IMDb](https://www.imdb.com/name/nm2622300/)
`;
}

for (const [dir, html] of [['record', recordPage()], ['shows', showsPage()]]) { mkdirSync(join(ROOT, dir), { recursive: true }); writeFileSync(join(ROOT, dir, 'index.html'), html); }
writeFileSync(join(ROOT, 'llms.txt'), llms());
console.log(`record: ${visible.length} entries, shows: ${gigs.length}`);

const today = new Date().toISOString().slice(0, 10);
const urls = [[`${SITE}/`, '1.0'], [`${SITE}/about/`, '0.9'], [`${SITE}/record/`, '0.9'], [`${SITE}/shows/`, '0.8'], ...(ARCH.length ? [[`${SITE}/archive/`, '0.8']] : []), [`${SITE}/live/`, '0.8'], [`${SITE}/play/`, '0.7'], [`${SITE}/booking/`, '0.6'], ...list.map(e => [`${SITE}/r/${e.id}/`, '0.5'])];
writeFileSync(join(ROOT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, p]) => `  <url><loc>${u}</loc><lastmod>${today}</lastmod><priority>${p}</priority></url>`).join('\n')}\n</urlset>\n`);
console.log(`${list.length} release pages, sitemap with ${urls.length} addresses`);
