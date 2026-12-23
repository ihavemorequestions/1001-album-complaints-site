// Turns data/ into the finished website in dist/.
import fs from 'node:fs';
import path from 'node:path';
import config from '../config.mjs';
import { ROOT, EPISODES, COVERS, readJson, transcriptFile, writeUpFile } from './lib.mjs';
import { skipNamed, skipRepeated } from './skip.mjs';

const { show, episodes } = readJson(EPISODES, { show: {}, episodes: [] });
if (!episodes.length) throw new Error('No episodes yet. Run "npm run sync" first.');
const DIST = path.join(ROOT, 'dist');
const BASE = (process.env.BASE_PATH || '').replace(/\/$/, '');
const u = (p) => BASE + p;
const abs = (p) => config.siteUrl + p;
const VERSION = Date.now().toString(36);

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const plain = (html) => html.replace(/<[^>]*>/g, '')
  .replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e) => e[0] === '#'
    ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e.toLowerCase()] ?? m)
  .replace(/\s+/g, ' ').trim();
const clip = (s, n) => (s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…');
const longDate = (d) => new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
const mins = (s) => (s >= 3600 ? `${Math.floor(s / 3600)} hr ${Math.floor((s % 3600) / 60)} min` : `${Math.max(1, Math.round(s / 60))} min`);
const clock = (s) => [Math.floor(s / 3600), Math.floor((s % 3600) / 60), Math.floor(s % 60)]
  .slice(s >= 3600 ? 0 : 1).map((n, i) => (i ? String(n).padStart(2, '0') : n)).join(':');
const iso = (s) => `PT${Math.floor(s / 3600)}H${Math.floor((s % 3600) / 60)}M${s % 60}S`;

/* ---------- show notes ---------- */
const KEEP = /^(a|em|strong|i|b|br|ul|ol|li)$/i;
function clean(html) {
  return html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/<(\/?)([a-z][a-z0-9]*)\b([^>]*)>/gi, (_, close, tag, attrs) => {
      if (!KEEP.test(tag)) return ' ';
      if (tag.toLowerCase() !== 'a' || close) return `<${close}${tag.toLowerCase()}>`;
      const href = attrs.match(/href="((?:https?:|mailto:)[^"]*)"/i)?.[1];
      return href ? `<a href="${href.replace(/</g, '&lt;')}">` : '<a>';
    }).replace(/&nbsp;|\u00a0/g, ' ').replace(/(<a [^>]*>)\s+/g, ' $1').replace(/\s+/g, ' ').trim();
}
const hrefOf = (html) => html.match(/<a href="([^"]*)"/)?.[1];
const bareLink = (html) => hrefOf(html) && /^(https?:\/\/)?\S+$/.test(plain(html)) && (html.match(/<a /g) || []).length === 1;

function parseNotes(ep) {
  const raw = ep.html.split(/<\/p>|<p[^>]*>|(?:<br\s*\/?>\s*){2,}/i).map(clean).filter((b) => plain(b));
  const blocks = [];
  for (let i = 0; i < raw.length; i++) {
    let html = raw[i];
    const next = raw[i + 1];
    if (next && bareLink(next)) {
      const href = hrefOf(next);
      if (/:$/.test(plain(html)) && !hrefOf(html)) {
        // "Listen to it here:" followed by a naked address becomes one tidy link.
        html = `<a href="${href}">${html.replace(/\s*(?:here)?:\s*$/i, '')}</a>`;
        if (/companion playlist/i.test(plain(html))) ep.playlist ??= href;
        else if (/^listen to/i.test(plain(html)) && /spotify\.com\/album/.test(href)) ep.albumLink ??= href;
        i++;
      } else if (html.includes(`href="${href}"`)) i++; // same link again, spelled out
    }
    blocks.push(html);
  }
  return blocks;
}
const firstSentence = (s) => s.match(/^.{20,}?[.!?](?=\s|$)/)?.[0];
// The opening line shared by many episodes stays on the page, but is left out of
// the Google description so each result shows what that episode is about.
// Paragraphs that repeat across the show live in the footer, once, instead of
// opening every page with the same text.
const seen = new Map();
const count = (k) => seen.set(k, (seen.get(k) || 0) + 1);
for (const ep of episodes) {
  ep.blocks = parseNotes(ep);
  const f = firstSentence(plain(ep.blocks[0] || ''));
  if (f) count('first:' + f);
  new Set(ep.blocks.map(blockKey)).forEach(count);
}
function blockKey(b) { return plain(b) + (b.match(/href="[^"?]*/g) || []).join(); }
const playlistRow = (b) => (b.match(/open\.spotify\.com\/playlist/g) || []).length >= 4;
const STANDING = /^(next (week|episode|album)|join (our mailing list|the comment thread)|email us your complaints|and our international playlists|(intro|outro) music|follow us on|follow our spotify|we have 1001 merch|(us )?merch store|see privacy policy|(https?:\/\/)?(www\.)?patreon\.com\/1001albumcomplaints)/i;
const repeats = (b) => STANDING.test(plain(b)) || playlistRow(b) || seen.get(blockKey(b)) >= 5;
const international = episodes.flatMap((e) => e.blocks).find(playlistRow); // newest episode's list
const wrap = (b) => (/^<[uo]l>/.test(b) ? b : `<p>${b}</p>`);
for (const ep of episodes) {
  const [intro = '', ...rest] = ep.blocks;
  const text = plain(intro), f = firstSentence(text);
  const own = rest.filter((b) => !repeats(b) && ![ep.playlist, ep.albumLink].includes(hrefOf(b)));
  ep.notes = [intro, ...own].filter(Boolean).map(wrap).join('\n');
  ep.summary = f && seen.get('first:' + f) >= 5 && text.length > f.length + 20 ? text.slice(f.length).trim() : text;
  ep.heading = ep.album || ep.title;
  ep.label = ep.artist ? `${ep.artist} – ${ep.album}` : ep.title;
  ep.url = `/episodes/${ep.slug}/`;
}

/* ---------- write-ups you add in content/ ---------- */
const inline = (t) => esc(t)
  .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>')
  .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>');
function writeUp(ep) {
  const file = writeUpFile(ep);
  if (!file) return '';
  return fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').replace(/\r/g, '').split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean)
    .map((b) => (/^#+\s/.test(b) ? `<h3>${inline(b.replace(/^#+\s*/, ''))}</h3>` : `<p>${inline(b).replace(/\n/g, ' ')}</p>`)).join('\n');
}

/* ---------- transcripts ---------- */
const captionText = (src) => src.replace(/^\uFEFF/, '').replace(/\r/g, '').split(/\n{2,}/).map((block) => {
  const rows = block.split('\n');
  const at = rows.findIndex((r) => r.includes('-->'));
  return at < 0 ? '' : plain(rows.slice(at + 1).join(' '));
}).filter(Boolean).join(' ');
const withText = episodes.filter(transcriptFile);
const T = config.transcripts;
let texts = withText.map((ep) => {
  const file = transcriptFile(ep), src = fs.readFileSync(file, 'utf8');
  let text = file.endsWith('.json') ? JSON.parse(src).text : captionText(src);
  for (const [wrong, right] of T.corrections) text = text.replace(wrong, right);
  text = text.replace(/\s+/g, ' ').trim();
  const kept = skipNamed(text, T.skip, (start) => console.log(`Episode ${ep.number || ep.slug}: found "${start}..." but not its ending, so it was left in`));
  if (kept !== text) ep.promo = true;
  return kept;
});
console.log(`Named promos left out of ${withText.filter((e) => e.promo).length} transcripts`);
if (T.skipRepeats) {
  const result = skipRepeated(texts, T.skipRepeats);
  texts = result.texts;
  for (const f of result.found) console.log(`Repeated passage left out of ${f.count} transcripts: "${f.sample}..."`);
}
withText.forEach((ep, i) => { ep.transcript = texts[i]; });
function transcriptHtml(ep) {
  if (!ep.transcript) return '';
  const out = [''];
  for (const s of ep.transcript.match(/.+?[.!?]+["”’)]*(?=\s|$)|.+$/g) || []) {
    if (out.at(-1).length > 550) out.push('');
    out[out.length - 1] += s;
  }
  return out.map((p) => p.trim()).filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join('\n');
}

/* ---------- pages ---------- */
const hasCover = (key) => fs.existsSync(path.join(COVERS, `${key}.jpg`));
const cover = (ep) => (hasCover(ep.slug) ? u(`/covers/${ep.slug}.jpg`) : ep.image);
const thumb = (ep) => (hasCover(ep.slug) ? u(`/covers/${ep.slug}.webp`) : ep.image);
const ogImage = (key, remote) => (hasCover(key) ? abs(`/covers/${key}.jpg`) : remote);
const json = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const sameAs = [...Object.values(config.follow), config.links.patreon, config.links.instagram];
const series = { '@type': 'PodcastSeries', '@id': abs('/#podcast'), name: config.name, url: abs('/'), webFeed: config.feedUrl, sameAs };

const L = config.links;
const FOOTER = `<footer class="band"><div class="wrap">
<div class="offer"><div><h2>Get the show early and ad free</h2>
<p>Join our Patreon for early access to the weekly show, 100% ad free, plus 70+ bonus shows like Song Battle and Guilty Pleasures.</p></div>
<a class="button" href="${L.patreon}">Join on Patreon</a></div>
<div class="columns">
${international ? `<div><h3>International playlists</h3><p>${international}</p></div>` : ''}
<div><h3>Our music</h3><p>Intro: When the Walls Fell by <a href="${L.introArtist}">The Beverly Crushers</a><br>Outro: After the Afterlife by <a href="${L.outroArtist}">MEGA</a><br><a href="${L.ourMusic}">Music produced directly by us</a></p></div>
<div><h3>Complain to us</h3><p><a href="mailto:${L.email}">${L.email}</a><br><a href="${L.mailingList}">Join our mailing list</a><br>Instagram: <a href="${L.instagram}">@1001AlbumComplaints</a> and <a href="${L.labelInstagram}">@thechopunlimited</a><br><a href="${L.merch}">US merch store</a></p></div>
</div>
<p class="fine">© ${new Date().getUTCFullYear()} The Chop Unlimited. <a href="https://art19.com/privacy">Privacy policy</a> and <a href="https://art19.com/privacy#do-not-sell-my-info">California privacy notice</a>.</p>
</div></footer>`;
const player = (ep) => `<div class="player"><button type="button" aria-label="Play ${esc(ep.label)}"><svg class="on" width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><path d="M6 3l13 8-13 8z" fill="currentColor"/></svg><svg class="off" width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><path d="M5 3h4v16H5zM13 3h4v16h-4z" fill="currentColor"/></svg></button>
<div class="track"><b>Play this episode</b><div><span class="now">0:00</span><input type="range" min="0" max="${ep.seconds}" value="0" aria-label="Position in the episode"><span class="end">${clock(ep.seconds)}</span></div></div>
<audio controls preload="none" src="${esc(ep.audio)}"></audio></div>`;
const app = ([name, url], big) => `<a${big ? ' class="big"' : ''} href="${esc(url)}">${name}</a>`;
const FOLLOW = `<div class="follow" id="follow"><h2>Follow the show in your podcast app</h2>
<div class="row">${Object.entries(config.follow).slice(0, 2).map((a) => app(a, true)).join('')}</div>
<div class="row">${Object.entries(config.follow).slice(2, 4).map((a) => app(a)).join('')}<button type="button" aria-expanded="false" aria-controls="apps">More apps</button></div>
<p id="apps">${Object.entries(config.follow).slice(4).map((a) => app(a)).join('')}<a href="${config.feedUrl}">RSS feed</a></p></div>`;

function page({ url, title, description, image, type = 'website', data = '', body, index = true }) {
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${index ? `<link rel="canonical" href="${abs(url)}">` : '<meta name="robots" content="noindex">'}
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="${esc(config.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${abs(url)}">
${image ? `<meta property="og:image" content="${esc(image)}">\n<meta name="twitter:card" content="summary_large_image">` : ''}
<link rel="alternate" type="application/rss+xml" title="${esc(config.name)}" href="${config.feedUrl}">
<link rel="icon" href="${u('/favicon.png')}">
<link rel="preload" href="${u('/archivo.woff2')}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${u('/style.css')}?v=${VERSION}">
<script>document.documentElement.className = 'js';</script>
<script src="${u('/site.js')}?v=${VERSION}" defer></script>
${data}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="band"><div class="wrap">
<a class="logo" href="${u('/')}"><img class="sun" src="${u('/logo-mark.png')}" alt="" width="400" height="260"><img class="word" src="${u('/logo-word.png')}" alt="${esc(config.name)}" width="700" height="290"></a>
<nav><a href="${u('/episodes/')}">All albums</a><a href="${body.includes('id="follow"') ? '#follow' : u('/#follow')}">Follow the show</a></nav>
</div></header>
<main id="main">
${body}
</main>
${FOOTER}
</body>
</html>`;
  const out = path.join(DIST, url.endsWith('/') ? url + 'index.html' : url);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
}

const card = (ep, eager) => `<li><a href="${u(ep.url)}"><img src="${esc(thumb(ep))}" alt="${esc(ep.label)} episode cover" width="360" height="360"${eager ? '' : ' loading="lazy"'}><strong>${esc(ep.heading)}</strong>${ep.artist ? `<span>${esc(ep.artist)}</span>` : ''}</a></li>`;

function episodePage(ep, i) {
  const transcript = transcriptHtml(ep);
  const newer = episodes[i - 1], older = episodes[i + 1];
  const same = ep.artist ? episodes.filter((e) => e !== ep && e.artist?.toLowerCase() === ep.artist.toLowerCase()) : [];
  const more = [...new Set([...same, newer, older, episodes[i + 2], episodes[i - 2], episodes[i + 3], episodes[i + 4]])].filter(Boolean).slice(0, 4);
  const title = ep.artist ? `The Story Behind ${ep.album} by ${ep.artist}` : ep.title;
  const description = clip(ep.summary || `${title}, on ${config.name}.`, 158);
  const image = ogImage(ep.slug, ep.image);
  const data = json({
    '@context': 'https://schema.org', '@type': 'PodcastEpisode', name: title, url: abs(ep.url), description: ep.summary,
    datePublished: ep.date, duration: iso(ep.seconds), image, ...(ep.number && { episodeNumber: ep.number }),
    associatedMedia: { '@type': 'AudioObject', contentUrl: ep.audio, encodingFormat: 'audio/mpeg', duration: iso(ep.seconds) },
    ...(ep.artist && { about: { '@type': 'MusicAlbum', name: ep.album, byArtist: { '@type': 'MusicGroup', name: ep.artist } } }),
    partOfSeries: series,
  }) + json({
    '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'All albums', item: abs('/episodes/') },
      { '@type': 'ListItem', position: 2, name: ep.label, item: abs(ep.url) }],
  });
  page({
    url: ep.url, title: `${title} | ${config.name}`, description, image, type: 'article', data,
    body: `<article class="wrap episode">
<div class="top">
<img class="cover" src="${esc(cover(ep))}" alt="${esc(ep.label)} episode cover" width="800" height="800" fetchpriority="high">
<div class="info">
<h1>${ep.artist ? `<small>The story behind</small> ${esc(ep.album)} <span>by ${esc(ep.artist)}</span>` : esc(ep.title)}</h1>
<p class="meta">${ep.number ? `Episode ${ep.number}, ` : ''}<time datetime="${ep.date}">${longDate(ep.date)}</time>, ${mins(ep.seconds)}</p>
${player(ep)}
${FOLLOW}
</div></div>
<section class="about"><div class="prose"><h2>About this episode</h2>
${ep.notes}
${writeUp(ep)}</div>
<div class="along"><h2>Listen along</h2><ul>
${ep.playlist ? `<li><a href="${ep.playlist}"><strong>Episode companion playlist</strong> The songs we referenced on this episode</a></li>` : ''}
${ep.albumLink ? `<li><a href="${ep.albumLink}"><strong>${esc(ep.heading)}</strong> The full album on Spotify</a></li>` : ''}
<li><a href="${L.patreon}"><strong>Join the comment thread</strong> Continue the conversation on our free Patreon</a></li></ul></div></section>
<section><h2>More album stories</h2><ul class="grid">${more.map((e) => card(e)).join('')}</ul></section>
${transcript ? `<details class="transcript"><summary>Read the episode transcript</summary>
<p class="fine">Transcribed by software, so expect a few mistakes.</p>
${transcript}</details>` : ''}
</article>`,
  });
  return Boolean(transcript);
}

/* ---------- write everything ---------- */
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
fs.cpSync(path.join(ROOT, 'static'), DIST, { recursive: true });
if (fs.existsSync(COVERS)) fs.cpSync(COVERS, path.join(DIST, 'covers'), { recursive: true });

const transcribed = episodes.map(episodePage).filter(Boolean).length;
const albums = episodes.filter((e) => e.artist);
const others = episodes.filter((e) => !e.artist);
const latest = albums[0] || episodes[0];

page({
  url: '/', title: `${config.name}: The Stories Behind Classic Albums`, description: clip(config.tagline + ' A weekly podcast from The Chop Unlimited.', 158),
  image: ogImage('show', show.image),
  data: json({ '@context': 'https://schema.org', ...series, description: show.description, image: ogImage('show', show.image) }),
  body: `<div class="wrap">
<section class="top latest">
<a href="${u(latest.url)}"><img class="cover" src="${esc(cover(latest))}" alt="${esc(latest.label)} episode cover" width="800" height="800" fetchpriority="high"></a>
<div class="info">
<h1>Classic albums' full backstories, told by musicians who love to nitpick</h1>
<p>Latest episode: <a href="${u(latest.url)}">${esc(latest.label)}</a></p>
<p>${esc(clip(latest.summary, 260))}</p>
${player(latest)}
${FOLLOW}
</div></section>
<section><h2>Recent episodes</h2><ul class="grid">${episodes.filter((e) => e !== latest).slice(0, 12).map((e) => card(e)).join('')}</ul>
<p class="buttons"><a href="${u('/episodes/')}">See all ${albums.length} albums</a></p></section>
<section class="prose"><h2>About the show</h2>${(show.description || '').split(/\n+/).filter((p) => p.trim()).map((p) => `<p>${esc(p)}</p>`).join('')}</section>
</div>`,
});

const sortKey = (e) => e.artist.replace(/^the\s+/i, '');
const sorted = [...albums].sort((a, b) => sortKey(a).localeCompare(sortKey(b), 'en', { sensitivity: 'base' }) || a.date.localeCompare(b.date));
const row = (e) => `<li><a href="${u(e.url)}"><img src="${esc(thumb(e))}" alt="" width="56" height="56" loading="lazy"><span>${e.artist ? `<strong>${esc(e.artist)}</strong> ${esc(e.album)}` : `<strong>${esc(e.title)}</strong>`}</span></a></li>`;
page({
  url: '/episodes/', title: `Every Album We've Covered, A to Z | ${config.name}`,
  description: `All ${albums.length} albums covered on ${config.name}, listed by artist. Find the full backstory of your favorite record.`,
  image: ogImage('show', show.image),
  body: `<div class="wrap"><h1>Every album we've covered</h1>
<label class="filter">Find an artist or album<input type="search" id="q" autocomplete="off"></label>
<p id="none" hidden>Nothing matches. Email us and complain about it.</p>
<ul class="list">${sorted.map(row).join('\n')}</ul>
${others.length ? `<h2>Bonus episodes</h2><ul class="list">${others.map(row).join('\n')}</ul>` : ''}</div>
<script>
var q = document.getElementById('q'), rows = [].slice.call(document.querySelectorAll('.list li'));
var fold = function (s) { return s.normalize('NFD').replace(/[\\u0300-\\u036f’']/g, '').toLowerCase(); };
rows.forEach(function (r) { r.k = fold(r.textContent); });
q.addEventListener('input', function () {
  var v = fold(q.value.trim()), n = 0;
  rows.forEach(function (r) { r.hidden = r.k.indexOf(v) < 0; if (!r.hidden) n++; });
  document.getElementById('none').hidden = n > 0;
});
</script>`,
});

page({ url: '/404.html', index: false, title: `Page not found | ${config.name}`, description: 'Page not found', body: `<div class="wrap"><h1>That page isn't here</h1><p class="buttons"><a href="${u('/episodes/')}">See every album</a></p></div>` });

const urls = ['/', '/episodes/', ...episodes.map((e) => e.url)];
fs.writeFileSync(path.join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((p) => `<url><loc>${abs(p)}</loc></url>`).join('\n')}\n</urlset>\n`);
fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${abs('/sitemap.xml')}\n`);
console.log(`Built ${episodes.length} episode pages, ${transcribed} with transcripts`);
