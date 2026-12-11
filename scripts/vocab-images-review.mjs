#!/usr/bin/env node
// Local review page for vocabulary images.  npm run review:vocab  →  http://localhost:8772
// Every decision is written to scripts/data/vocab-images-manual.json and
// src/data/vocab-images.json is rebuilt at once (no re-embedding needed).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MANUAL_PATH, REVIEW_PATH, OUTPUT_PATH, readManual, writeManual, mergeImages, writeImages } from './vocab-images-merge.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const P = (p) => resolve(ROOT, p);
const PORT = Number(process.env.PORT) || 8772;

let review;
try {
  review = JSON.parse(await readFile(P(REVIEW_PATH), 'utf8'));
} catch {
  console.error(`Missing ${REVIEW_PATH}. Run "npm run images:vocab" first.`);
  process.exit(1);
}
let manual = await readManual(P(MANUAL_PATH));
const auto = Object.fromEntries(Object.entries(review.rows).filter(([, r]) => r.auto).map(([w, r]) => [w, r.auto]));
const known = new Set(review.words);

let queue = Promise.resolve();
const save = () => (queue = queue.then(async () => {
  await writeManual(P(MANUAL_PATH), manual);
  await writeImages(P(OUTPUT_PATH), mergeImages(review.words, manual, auto));
}));

const send = (res, code, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
};

createServer(async (req, res) => {
  try {
    if (req.method === 'GET' && (req.url === '/' || req.url === '/index.html')) {
      return send(res, 200, await readFile(P('scripts/vocab-images-review.html'), 'utf8'), 'text/html; charset=utf-8');
    }
    if (req.method === 'GET' && req.url === '/api/data') return send(res, 200, { ...review, manual });
    if (req.method === 'POST' && req.url === '/api/set') {
      let raw = '';
      for await (const chunk of req) { raw += chunk; if (raw.length > 10000) throw new Error('too large'); }
      const { word, value } = JSON.parse(raw);
      if (!known.has(word)) return send(res, 400, { error: 'unknown word' });
      // Drop any differently-cased duplicate key first.
      for (const k of Object.keys(manual)) if (k.toLowerCase() === word.toLowerCase()) delete manual[k];
      if (value === null) {
        // back to the automatic pick
      } else if (typeof value === 'string' && value.length <= 64 && !/[<>"&]/.test(value)) {
        manual[word] = value.trim().replace(/\s+/g, ' ');
      } else return send(res, 400, { error: 'bad value' });
      await save();
      return send(res, 200, { ok: true, manual: manual[word] ?? null });
    }
    send(res, 404, { error: 'not found' });
  } catch (e) {
    send(res, 500, { error: String(e.message || e) });
  }
}).listen(PORT, '127.0.0.1', () => {
  console.log(`Vocabulary image review → http://localhost:${PORT}`);
  console.log(`Saves to ${MANUAL_PATH} and rebuilds ${OUTPUT_PATH}. Ctrl+C to stop.`);
});
