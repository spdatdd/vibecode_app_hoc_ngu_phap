#!/usr/bin/env node
// Offline vocabulary → emoji mapper. No LLM, no API key, 0 tokens.
//
//   1. Exact match of the word (or its singular form) against emoji names and
//      keywords from the Unicode CLDR data shipped in scripts/data/emojibase-en.json.
//   2. For everything else, a small local sentence-embedding model
//      (all-MiniLM-L6-v2, ~23 MB, downloaded once and cached) picks the emoji
//      whose name/keywords are closest in meaning.
//   3. Hand-picked entries in scripts/data/vocab-images-manual.json always win.
//
// Output:
//   src/data/vocab-images.json        { word: "main [sub]" } used by the app
//   work/vocab-images-review.json     scores + candidates for the review page
//                                     (npm run review:vocab)
//
// Usage:
//   npm run images:vocab                    build everything
//   npm run images:vocab -- --eval          only compare auto picks with the manual map
//   npm run images:vocab -- --min=0.55      confidence needed to keep an embedding pick

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { MANUAL_PATH, REVIEW_PATH, OUTPUT_PATH, readManual, mergeImages, writeImages } from './vocab-images-merge.mjs';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const P = (p) => resolve(ROOT, p);
const args = process.argv.slice(2);
const EVAL = args.includes('--eval');
const MODEL = (args.find((a) => a.startsWith('--model=')) || '').slice(8) || 'Xenova/all-MiniLM-L6-v2';
const MIN = Number((args.find((a) => a.startsWith('--min=')) || '').slice(6)) || 0.55;

const readJson = async (p) => JSON.parse(await readFile(P(p), 'utf8'));

// ---------- emoji palette ----------
// Never shown to learners.
const BLOCK = new Set(['🖕', '🔞', '🍆', '🍑', '💦', '🫦', '🤬']);
const SKIP_LABEL = /^(regional indicator|keycap|family|kiss|couple with heart|flag:|[a-z ]+: (light|medium|dark))/;
function buildPalette(raw) {
  return raw
    .filter((e) => e.emoji && e.group !== 2 && e.group !== 9 && e.group !== undefined)
    .filter((e) => (e.version ?? 0) <= 12.1) // Windows 10 and Android 10+ render these
    .filter((e) => !SKIP_LABEL.test(e.label) && !BLOCK.has(e.emoji))
    .filter((e) => [...e.emoji.replace(/[️‍]/g, '')].length <= 3) // no wide multi-person glyphs
    .map((e) => {
      const label = e.label.toLowerCase().replace(/[’']/g, "'");
      const tags = (e.tags || []).map((t) => t.toLowerCase().replace(/[’']/g, "'"));
      // Gendered duplicates ("man teacher") lose to the neutral form ("teacher").
      const gendered = /^(man|woman|men|women) /.test(label) && !/^(man|woman)$/.test(label);
      return { emoji: e.emoji, label, tags, gendered, text: `${label}: ${tags.join(', ')}` };
    });
}

// ---------- word normalisation ----------
const IRREGULAR = {
  feet: 'foot', teeth: 'tooth', children: 'child', men: 'man', women: 'woman',
  mice: 'mouse', geese: 'goose', people: 'person', knives: 'knife', leaves: 'leaf',
  wives: 'wife', lives: 'life', shelves: 'shelf', potatoes: 'potato', tomatoes: 'tomato'
};
function forms(word) {
  const w = word.toLowerCase().replace(/[’']/g, "'").replace(/[?!.,…]+/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^(a|an|the|to) /, '');
  const out = new Set([w]);
  if (IRREGULAR[w]) out.add(IRREGULAR[w]);
  if (/ies$/.test(w)) out.add(w.slice(0, -3) + 'y');
  if (/(s|x|z|ch|sh)es$/.test(w)) out.add(w.slice(0, -2));
  if (/[^s]s$/.test(w)) out.add(w.slice(0, -1));
  return [...out].filter(Boolean);
}

// ---------- name / keyword bonus ----------
// Added to the embedding similarity, so an emoji named after the word wins,
// but a keyword-only hit ("father" is a keyword of 🎅) does not decide alone.
function nameBonus(word, e) {
  let best = 0;
  for (const f of forms(word)) {
    if (e.label === f) return 0.3;
    if (e.label.split(/[ :,-]+/).includes(f)) best = Math.max(best, 0.12);
    else if (e.tags.includes(f)) best = Math.max(best, 0.06);
  }
  return best;
}

// ---------- step 2: local embeddings ----------
async function embedder() {
  const { pipeline, env } = await import('@huggingface/transformers');
  env.cacheDir = P('node_modules/.cache/transformers');
  const ex = await pipeline('feature-extraction', MODEL, { dtype: 'q8' });
  return async (texts, onProgress) => {
    const out = [];
    for (let i = 0; i < texts.length; i += 64) {
      const t = await ex(texts.slice(i, i + 64), { pooling: 'mean', normalize: true });
      const [n, d] = t.dims;
      for (let j = 0; j < n; j++) out.push(t.data.subarray(j * d, (j + 1) * d));
      onProgress?.(Math.min(i + 64, texts.length), texts.length);
    }
    return out;
  };
}
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

function wordText(w) {
  const syn = (w.tu_dong_nghia || []).slice(0, 2).join(', ');
  return syn ? `${w.word} (${syn})` : w.word;
}

// ---------- main ----------
const [db, rawEmoji, manual] = await Promise.all([
  readJson('src/data/vocab-db.json'),
  readJson('scripts/data/emojibase-en.json'),
  readManual(P(MANUAL_PATH))
]);
const palette = buildPalette(rawEmoji);

// Unique words (first occurrence keeps its gloss/synonyms).
const words = new Map();
for (const u of db) for (const w of u.tu_vung || []) {
  const k = String(w.word || '').trim();
  if (k && !words.has(k.toLowerCase())) words.set(k.toLowerCase(), { ...w, word: k, unit: `${u.book} · Unit ${u.unit_number}: ${u.title}` });
}
const manualLc = new Map(Object.entries(manual).map(([k, v]) => [k.toLowerCase(), v]));
// Manual words are scored too, so the review page can offer candidates for them.
const todo = [...words.values()].filter((w) => !EVAL || manualLc.has(w.word.toLowerCase()));
console.log(`palette ${palette.length} emoji · ${words.size} unique words · ${todo.length} to map`);

const results = new Map();
{
  const t0 = Date.now();
  const embed = await embedder();
  const progress = (i, n) => process.stdout.write(`
  embedding ${i}/${n}   `);
  const eVecs = await embed(palette.map((e) => e.text), progress);
  const lVecs = await embed(palette.map((e) => e.label), progress);
  const wVecs = await embed(todo.map(wordText), progress);
  process.stdout.write(`
  ${MODEL}: embedded in ${((Date.now() - t0) / 1000).toFixed(0)}s            
`);
  todo.forEach((w, i) => {
    const scored = palette.map((e, j) => {
      const bonus = nameBonus(w.word, e);
      const sim = Math.max(dot(wVecs[i], eVecs[j]), dot(wVecs[i], lVecs[j]));
      return { e, bonus, s: sim + bonus - (e.gendered ? 0.02 : 0) };
    }).sort((x, y) => y.s - x.s).slice(0, 10);
    const top = scored[0];
    results.set(w.word, {
      emoji: top.e.emoji,
      score: +top.s.toFixed(3),
      method: top.bonus >= 0.3 ? 'label' : top.bonus ? 'name+embed' : 'embed',
      alts: scored.slice(1).map((x) => x.e.emoji),
      cands: scored.map((x) => x.e.emoji)
    });
  });
}

const isQuestion = (w) => /\?\s*$/.test(w);
const value = (w, r) => isQuestion(w) && r.emoji !== '❓' ? `${r.emoji} ❓` : r.emoji;

if (EVAL) {
  const buckets = {};
  let hit = 0;
  for (const [word, r] of results) {
    const glyphs = manualLc.get(word.toLowerCase()).split(/\s+/);
    const ok = glyphs.includes(r.emoji);
    hit += ok;
    const b = `${r.method} ${r.score >= MIN ? '≥' : '<'} ${MIN}`;
    buckets[b] ??= { n: 0, ok: 0 };
    buckets[b].n++; buckets[b].ok += ok;
    console.log(`${ok ? '✓' : '·'} ${word.padEnd(26)} auto ${r.emoji} ${String(r.score).padEnd(5)} manual ${glyphs.join(' ')}`);
  }
  console.log(`\nsame emoji as manual: ${hit}/${results.size}`);
  for (const [b, v] of Object.entries(buckets)) console.log(`  ${b.padEnd(14)} ${v.ok}/${v.n}`);
  process.exit(0);
}

const auto = {};
const rows = {};
for (const w of words.values()) {
  const r = results.get(w.word);
  const keep = r.score >= MIN;
  if (keep) auto[w.word] = value(w.word, r);
  rows[w.word] = {
    vi: (w.nghia_tieng_viet || '').split(/[(;]/)[0].trim(),
    pos: w.loai_tu || '',
    unit: w.unit,
    score: r.score,
    auto: keep ? value(w.word, r) : '',
    cands: r.cands
  };
}
const out = mergeImages([...words.values()].map((w) => w.word), manual, auto);
await writeImages(P(OUTPUT_PATH), out);
await mkdir(P('work'), { recursive: true });
await writeFile(P(REVIEW_PATH), JSON.stringify({
  generated: new Date().toISOString(),
  min: MIN,
  words: [...words.values()].map((w) => w.word),
  rows,
  palette: palette.map((e) => [e.emoji, e.label, e.tags.join(' ')])
}));
const kept = Object.keys(out).length;
console.log(`wrote ${kept}/${words.size} words (${Math.round((kept / words.size) * 100)}%) → ${OUTPUT_PATH}`);
console.log(`review data → ${REVIEW_PATH}  (open it with: npm run review:vocab)`);
