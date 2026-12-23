// Leaves promos out of the transcripts shown on the site. The saved transcripts
// in data/transcripts/ are never changed, so all of this can be undone.

const sentences = (text) => text.match(/.+?[.!?]+["”’)]*(?=\s|$)|.+$/g) || [];
const wordsOf = (s) => s.toLowerCase().replace(/['’]/g, '').match(/[a-z0-9]+/g) || [];
const tidy = (s) => s.replace(/\s+/g, ' ').trim();

// 1. Promos named in config.mjs: skip from the first phrase through the last.
export function skipNamed(text, rules, warn = () => {}) {
  for (const { from, to, longest = 2500 } of rules) {
    for (let guard = 0; guard < 20; guard++) {
      const start = text.search(from);
      if (start < 0) break;
      const end = text.slice(start, start + longest).match(to);
      if (!end) { warn(text.slice(start, start + 60)); break; } // no ending found: leave it all in
      text = tidy(text.slice(0, start) + ' ' + text.slice(start + end.index + end[0].length));
    }
  }
  return text;
}

// 2. Long passages repeated nearly word for word in several episodes.
export function skipRepeated(texts, { episodes, shortest, keepOpening, keepEnding }) {
  const RUN = 10, SIZE = 2 ** 25;
  const seenIn = new Uint8Array(SIZE), last = new Int16Array(SIZE).fill(-1);
  const docs = texts.map((t) => {
    const parts = sentences(t), words = [], startOf = [];
    for (const p of parts) { startOf.push(words.length); words.push(...wordsOf(p)); }
    startOf.push(words.length);
    const runs = new Int32Array(Math.max(0, words.length - RUN + 1));
    for (let i = 0; i < runs.length; i++) {
      let h = 2166136261;
      for (let k = 0; k < RUN; k++) {
        for (let c = 0; c < words[i + k].length; c++) h = Math.imul(h ^ words[i + k].charCodeAt(c), 16777619);
        h = Math.imul(h ^ 32, 16777619);
      }
      runs[i] = (h ^ (h >>> 15)) & (SIZE - 1);
    }
    return { parts, words, startOf, runs };
  });
  // The opening and ending of each episode are neither compared nor changed.
  const range = (d) => [keepOpening, d.words.length - keepEnding];
  docs.forEach((d, n) => {
    const [lo, hi] = range(d);
    for (let i = lo; i + RUN <= hi; i++) {
      const h = d.runs[i];
      if (last[h] !== n) { last[h] = n; if (seenIn[h] < 255) seenIn[h]++; }
    }
  });
  const found = new Map();
  const out = docs.map((d, n) => {
    const [lo, hi] = range(d);
    const spans = [];
    for (let i = lo; i + RUN <= hi; i++) {
      if (seenIn[d.runs[i]] < episodes) continue;
      const s = spans.at(-1);
      if (s && i <= s[1] + 15) s[1] = Math.max(s[1], i + RUN); // bridge a few misheard words
      else spans.push([i, i + RUN]);
    }
    const drop = new Set();
    for (const [a, b] of spans) {
      if (b - a < shortest) continue;
      const hit = [];
      d.parts.forEach((_, k) => {
        const x = d.startOf[k], y = d.startOf[k + 1];
        // Whole sentences only, and only those mostly inside the repeated passage.
        if (x >= lo && y <= hi && y > x && Math.min(y, b) - Math.max(x, a) > (y - x) / 2) hit.push(k);
      });
      if (!hit.length) continue;
      hit.forEach((k) => drop.add(k));
      const label = d.words.slice(a, a + 5).join(' ');
      const f = found.get(label) || { sample: tidy(hit.map((k) => d.parts[k]).join(' ')).slice(0, 110), count: 0 };
      f.count++; found.set(label, f);
    }
    return drop.size ? tidy(d.parts.filter((_, k) => !drop.has(k)).join(' ')) : texts[n];
  });
  return { texts: out, found: [...found.values()] };
}
