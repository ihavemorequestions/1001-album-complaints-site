import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA = path.join(ROOT, 'data');
export const EPISODES = path.join(DATA, 'episodes.json');
export const COVERS = path.join(DATA, 'covers');
export const TRANSCRIPTS = path.join(DATA, 'transcripts');

export const readJson = (file, fallback) =>
  fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback;
export const writeJson = (file, value) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 1) + '\n');
};

export const slugify = (s) =>
  s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/['’.]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');

// "The Story Behind: Calexico - Feast of Wire, Ep. 291" -> artist, album
export function parseTitle(raw, number) {
  const title = raw
    .replace(/^the story behind:?\s*/i, '')
    .replace(/[\s,–—-]*\(?\bep(?:isode)?\.?\s*#?\d+\)?\s*$/i, '')
    .trim();
  const m = number ? title.match(/^(.+?)\s+[-–—]\s+(.+)$/) : null;
  return m ? { title, artist: m[1].trim(), album: m[2].trim() } : { title };
}

export function seconds(duration) {
  return String(duration || 0).split(':').reduce((t, n) => t * 60 + Number(n), 0) || 0;
}

// Finds the file for an episode: by page address (calexico-feast-of-wire.srt), by
// number (291.srt), or with the number in the name, as Spotify saves it (..._Ep._291_-_en-us.srt).
const listings = new Map();
function fileFor(ep, dir, exts) {
  if (!listings.has(dir)) listings.set(dir, fs.existsSync(dir) ? fs.readdirSync(dir).sort() : []);
  const files = listings.get(dir).filter((f) => exts.includes(path.extname(f).slice(1).toLowerCase()));
  const stem = (f) => f.slice(0, -path.extname(f).length);
  const hit = files.find((f) => stem(f) === ep.slug)
    || (ep.number && (files.find((f) => stem(f) === String(ep.number))
      || files.find((f) => Number(stem(f).match(/(?:^|[^a-z0-9])ep[._ ]*(\d+)(?!\d)/i)?.[1]) === ep.number)));
  return hit ? path.join(dir, hit) : null;
}
export const transcriptFile = (ep) => fileFor(ep, TRANSCRIPTS, ['srt', 'vtt']) || fileFor(ep, TRANSCRIPTS, ['json']);
export const writeUpFile = (ep) => fileFor(ep, path.join(ROOT, 'content'), ['md']);
