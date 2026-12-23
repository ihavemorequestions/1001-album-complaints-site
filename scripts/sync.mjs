// Reads the podcast feed and updates data/episodes.json and data/covers/.
import fs from 'node:fs';
import path from 'node:path';
import { XMLParser } from 'fast-xml-parser';
import sharp from 'sharp';
import config from '../config.mjs';
import { EPISODES, COVERS, readJson, writeJson, slugify, parseTitle, seconds } from './lib.mjs';

const store = readJson(EPISODES, { show: {}, episodes: [] });

async function loadFeed() {
  if (process.env.FEED_FILE) return fs.readFileSync(process.env.FEED_FILE, 'utf8');
  const res = await fetch(config.feedUrl, { headers: { 'user-agent': '1001AlbumComplaints-site' } });
  if (!res.ok) throw new Error(`Feed answered ${res.status}`);
  return res.text();
}

const xml = await loadFeed();
const parser = new XMLParser({
  ignoreAttributes: false, attributeNamePrefix: '@', parseTagValue: false,
  isArray: (name) => name === 'item',
  // Show notes hold thousands of &amp; and similar, over the parser's default cap.
  processEntities: { enabled: true, maxTotalExpansions: 1e7, maxExpandedLength: 1e9, maxEntityCount: 1e4 },
});
const channel = parser.parse(xml)?.rss?.channel;
const items = channel?.item ?? [];
if (!items.length) throw new Error('The feed had no episodes in it, so nothing was changed.');

const text = (v) => String((v && typeof v === 'object' ? v['#text'] : v) ?? '').trim();
store.show = { ...store.show, description: text(channel.description), image: channel['itunes:image']?.['@href'] };

const byGuid = new Map(store.episodes.map((e) => [e.guid, e]));
const slugs = new Set(store.episodes.map((e) => e.slug));
let added = 0;

// Oldest first, so an older episode keeps the clean address if two clash.
for (const item of [...items].reverse()) {
  const guid = text(item.guid);
  const audio = item.enclosure?.['@url'];
  if (!guid || !audio) continue;
  const number = Number(text(item['itunes:episode'])) || null;
  const rawTitle = text(item.title);
  const parsed = parseTitle(rawTitle, number);
  let ep = byGuid.get(guid);
  if (!ep) {
    const base = slugify(parsed.artist ? `${parsed.artist} ${parsed.album}` : parsed.title) || 'episode';
    let slug = base;
    for (let i = 2; slugs.has(slug); i++) slug = number && i === 2 ? `${base}-ep-${number}` : `${base}-${i}`;
    slugs.add(slug);
    ep = { guid, slug }; // the slug never changes again, so Google's links keep working
    byGuid.set(guid, ep);
    added++;
  }
  Object.assign(ep, {
    title: parsed.title,
    artist: parsed.artist,
    album: parsed.album,
    number,
    type: text(item['itunes:episodeType']) || 'full',
    date: new Date(text(item.pubDate)).toISOString(),
    seconds: seconds(text(item['itunes:duration'])),
    audio: audio.replace(/\?rss_browser=[^&]*$/, ''),
    image: item['itunes:image']?.['@href'] || store.show.image,
    html: text(item['content:encoded']) || text(item.description),
  });
}
store.episodes = [...byGuid.values()].sort((a, b) => b.date.localeCompare(a.date));

// Shrink covers so pages load fast.
fs.mkdirSync(COVERS, { recursive: true });
const jobs = [{ key: 'show', rec: store.show }, ...store.episodes.map((e) => ({ key: e.slug, rec: e }))]
  .filter(({ key, rec }) => rec.image && (rec.coverFrom !== rec.image || !fs.existsSync(path.join(COVERS, `${key}.jpg`))));
let failed = 0;
async function worker() {
  for (let job; (job = jobs.shift()); ) {
    try {
      const res = await fetch(job.rec.image, { signal: AbortSignal.timeout(60000) });
      if (!res.ok) throw new Error(res.status);
      const buf = Buffer.from(await res.arrayBuffer());
      await sharp(buf).resize(800, 800, { fit: 'cover' }).jpeg({ quality: 76, mozjpeg: true }).toFile(path.join(COVERS, `${job.key}.jpg`));
      await sharp(buf).resize(360, 360, { fit: 'cover' }).webp({ quality: 72 }).toFile(path.join(COVERS, `${job.key}.webp`));
      job.rec.coverFrom = job.rec.image;
    } catch (e) {
      failed++;
      console.warn(`Cover skipped for ${job.key}: ${e.message}`);
    }
  }
}
if (!process.env.SKIP_COVERS) await Promise.all(Array.from({ length: 6 }, worker));

writeJson(EPISODES, store);
console.log(`${store.episodes.length} episodes (${added} new), ${failed} covers skipped`);
