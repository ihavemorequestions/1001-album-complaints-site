// Sends audio to AssemblyAI and saves transcripts in data/transcripts/.
//   recent episodes: automatic.   back catalog: BACKFILL=10 does the newest 10 missing.
import path from 'node:path';
import config from '../config.mjs';
import { EPISODES, TRANSCRIPTS, readJson, writeJson, transcriptFile } from './lib.mjs';

const API = process.env.ASSEMBLYAI_BASE || 'https://api.assemblyai.com';
const key = process.env.ASSEMBLYAI_API_KEY;
if (!key) {
  console.log('No ASSEMBLYAI_API_KEY secret yet, so transcripts are skipped.');
  process.exit(0);
}
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
const pollSeconds = Number(process.env.POLL_SECONDS || 15);
const deadline = Date.now() + 4.5 * 3600e3;

async function api(route, options = {}, retry = true) {
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetch(API + route, { ...options, headers: { authorization: key, 'content-type': 'application/json', ...options.headers } });
    } catch (e) {
      if (!retry || attempt >= 4) throw e;
      await wait(5 * (attempt + 1));
      continue;
    }
    if (res.ok) return res.json();
    const body = await res.text();
    // 429 = "slow down": nothing was started, so it is always safe to retry.
    if ((res.status !== 429 && !(retry && res.status >= 500)) || attempt >= 4)
      throw new Error(`AssemblyAI answered ${res.status}: ${body.slice(0, 200)}`);
    await wait(10 * (attempt + 1));
  }
}

// Not retried after a dropped connection, because that could be charged twice.
const submit = (audio_url) => api('/v2/transcript', {
  method: 'POST',
  body: JSON.stringify({ audio_url, speech_models: [config.transcripts.model], language_code: 'en' }),
}, false);

async function uploadCopy(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Audio download answered ${res.status}`);
  const up = await api('/v2/upload', {
    method: 'POST', body: Buffer.from(await res.arrayBuffer()), headers: { 'content-type': 'application/octet-stream' },
  });
  return up.upload_url;
}

const pendingFile = path.join(TRANSCRIPTS, '_pending.json');
const pending = readJson(pendingFile, {}); // jobs already paid for, if a run was cut off
const savePending = () => writeJson(pendingFile, pending);

const missing = readJson(EPISODES, { episodes: [] }).episodes
  .filter((e) => e.type !== 'trailer' && !transcriptFile(e));
const cutoff = Date.now() - config.transcripts.recentDays * 86400e3;
const isAuto = (e) => pending[e.guid] || Date.parse(e.date) > cutoff;
const backfill = Math.max(0, Math.floor(Number(process.env.BACKFILL) || 0));
const queue = [...missing.filter(isAuto), ...missing.filter((e) => !isAuto(e)).slice(0, backfill)];
console.log(`${queue.length} to transcribe; ${missing.length - queue.length} others still without one`);

let done = 0, failed = 0;
async function finish(id) {
  for (;;) {
    const t = await api(`/v2/transcript/${id}`);
    if (t.status === 'completed' || t.status === 'error') return t;
    if (Date.now() > deadline) return null;
    await wait(pollSeconds);
  }
}
async function transcribe(ep) {
  if (!pending[ep.guid]) { pending[ep.guid] = (await submit(ep.audio)).id; savePending(); }
  let t = await finish(pending[ep.guid]);
  if (t?.status === 'error') {
    console.log(`Retrying ${ep.slug} with an uploaded copy (${t.error})`);
    delete pending[ep.guid]; savePending();
    const url = await uploadCopy(ep.audio);
    pending[ep.guid] = (await submit(url)).id; savePending();
    t = await finish(pending[ep.guid]);
  }
  if (!t) return console.log(`${ep.slug} is still processing; the next run will collect it`);
  if (t.status === 'error') { delete pending[ep.guid]; savePending(); throw new Error(t.error); }
  if (!t.text) throw new Error('the transcript came back empty');
  writeJson(path.join(TRANSCRIPTS, `${ep.slug}.json`), { text: t.text });
  delete pending[ep.guid]; savePending();
  done++;
  console.log(`Done: ${ep.slug}`);
}
async function worker() {
  for (let ep; Date.now() < deadline && (ep = queue.shift()); )
    try { await transcribe(ep); } catch (e) { failed++; console.error(`Failed: ${ep.slug}: ${e.message}`); }
}
await Promise.all(Array.from({ length: 5 }, worker));
console.log(`${done} transcribed, ${failed} failed`);
if (failed) process.exitCode = 1;
