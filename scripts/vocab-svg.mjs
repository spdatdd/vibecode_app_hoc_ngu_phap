// Vocabulary icons drawn as SVG code by ChatGPT (chat, no API), rendered by the app.
//
//   node scripts/vocab-svg.mjs batches [--all] [--every-type] [--size 40]
//       → work/chatgpt-svg/prompts/batch-0001.txt … (paste each into ChatGPT)
//   node scripts/vocab-svg.mjs import
//       → reads every reply saved in work/chatgpt-svg/responses/*.txt,
//         keeps only safe SVG shapes, writes src/data/vocab-svg.json
//         and work/chatgpt-svg/preview.html (open via the dev server to review).
//
// Default: only words that show no picture today (no emoji, no grammar-engine scene).
// --all: every word without an emoji (the ChatGPT icon then replaces the scene).
// Ids (@@ 123) are stable per word (work/chatgpt-svg/manifest.json), so replies can be
// pasted in any order, several per file. Ids listed in work/chatgpt-svg/reject.txt have their
// current drawing blocked (rejected.json; reject.txt is emptied); a new drawing of the word is accepted. They are
// dropped on import and come back in the next `batches` run.
import fs from 'node:fs';
import path from 'node:path';
import { sanitizeSvg } from './svg-sanitize.mjs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'work', 'chatgpt-svg');
const files = {
  manifest: path.join(dir, 'manifest.json'),
  prompts: path.join(dir, 'prompts'),
  responses: path.join(dir, 'responses'),
  reject: path.join(dir, 'reject.txt'),
  rejectedStore: path.join(dir, 'rejected.json'), // exact drawings rejected so far, per word
  preview: path.join(dir, 'preview.html'),
  out: path.join(root, 'src', 'data', 'vocab-svg.json'),
  db: path.join(root, 'src', 'data', 'vocab-db.json'),
  emoji: path.join(root, 'src', 'data', 'vocab-images.json'),
  icons: path.join(root, 'src', 'data', 'vocab-icons.json') // free icon sets (scripts/vocab-icons.mjs)
};

const readJson = (f, fallback) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : fallback);
const key = (w) => String(w || '').toLowerCase().trim();

// ---------- the prompt ----------
const STYLE = `You are drawing small vocabulary icons for an English-learning app for Vietnamese learners.
Return SVG CODE only (I render it myself). Put your WHOLE answer inside ONE fenced code block (\`\`\`xml ... \`\`\`) so the chat shows it as code. For EACH numbered word below, output exactly (number = the word's number in the list):

@@ <number>
<svg viewBox="0 0 100 100"> ... </svg>

RULES (follow strictly, every icon the same style):
- viewBox 0 0 100 100, subject centred, ~8px margin, white/transparent background (no background rect).
- Allowed elements ONLY: g, path, circle, ellipse, rect, line, polyline, polygon.
  NO text/letters/numbers, NO gradients, NO filters, NO <defs>, NO <style>, NO images, NO url(), NO CSS.
- Flat cartoon style: every shape has stroke="#1f2937" stroke-width="3" stroke-linecap="round" stroke-linejoin="round".
- Fill colours only from: #fca5a5 #fdba74 #fde68a #86efac #93c5fd #c4b5fd #f9a8d4 #e5e7eb #ffffff #94a3b8 #92400e #1f2937
  and skin tones #f1c27d #e0ac69 #c68642 #8d5524.
- Keep it simple: integer coordinates, under 1500 characters per icon.
- Draw the MEANING (Vietnamese gloss given). For abstract words, verbs and phrases draw a clear
  everyday situation from the example (simple people, arrows, hearts, ? ! bubbles drawn as shapes).
- Different words must look different. No explanations, no markdown commentary — just the @@ blocks.
- Keep each icon short (about 10–20 shapes). If you run out of space, stop right after a complete </svg> and write CONTINUE — I will ask for the rest.`;

function promptFor(batchNo, total, rows) {
  const list = rows.map((r) => {
    const ex = r.example ? ` | e.g. ${r.example.slice(0, 110)}` : '';
    return `${r.id}. ${r.word} (${r.type || '?'}) — ${r.meaning.slice(0, 90)}${ex}`;
  }).join('\n');
  return `${STYLE}\n\nBatch ${batchNo}/${total}. Words:\n${list}\n`;
}

// ---------- which words ----------
async function wordsWithoutPicture(all) {
  const db = readJson(files.db, []);
  const emoji = readJson(files.emoji, {});
  const hasEmoji = new Set([...Object.keys(emoji), ...Object.keys(readJson(files.icons, {}))].map(key)); // emoji or Mulberry/Fluent icon
  let renderWordScene = null;
  if (!all) {
    globalThis.window ??= globalThis; // visuals.js → state.js read browser globals at import time
    globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
    ({ renderWordScene } = await import(pathToFileURL(path.join(root, 'src/js/visuals.js')).href));
  }
  const seen = new Set();
  const out = [];
  for (const u of db) for (const w of u.tu_vung || []) {
    const k = key(w.word);
    if (!k || seen.has(k) || hasEmoji.has(k)) continue;
    seen.add(k);
    if (renderWordScene && renderWordScene(w, { thumb: true })) continue;
    out.push({
      word: w.word, type: w.loai_tu || '',
      meaning: String(w.nghia_tieng_viet || '').replace(/\s+/g, ' '),
      example: String((w.vi_du || [])[0]?.en || '').replace(/\*\*/g, '').replace(/\s+/g, ' ')
    });
  }
  return out;
}

function loadManifest() {
  const m = readJson(files.manifest, { next: 1, ids: {} });
  return { m, save: () => fs.writeFileSync(files.manifest, JSON.stringify(m, null, 1)) };
}

// Words worth drawing: nouns, verbs, adjectives of 1–2 words. Phrases, idioms, phrasal verbs,
// adverbs and function words (prep, conj, det…) rarely give a clear picture, so they are skipped
// unless --every-type is passed.
const KIND_ORDER = { noun: 0, verb: 1, adj: 2 };
function drawableKind(r) {
  const t = String(r.type || '').toLowerCase();
  if (String(r.word).trim().split(/\s+/).length > 2) return null;
  if (/idiom|proverb|phrasal|discourse|suffix|abbr|modal|conj|prep|det|pron/.test(t) || /^(phrase|adv)/.test(t)) return null;
  if (/^n|noun/.test(t)) return 'noun';
  if (/^v/.test(t)) return 'verb';
  if (/^adj/.test(t)) return 'adj';
  return null;
}

async function cmdBatches(args) {
  const all = args.includes('--all');
  const size = Math.max(5, Number(args[args.indexOf('--size') + 1]) || 40);
  fs.mkdirSync(files.prompts, { recursive: true });
  fs.mkdirSync(files.responses, { recursive: true });
  const done = readJson(files.out, {});
  const { m, save } = loadManifest();
  const everyType = args.includes('--every-type');
  const rows = (await wordsWithoutPicture(all))
    .filter((r) => !done[key(r.word)])
    .filter((r) => everyType || drawableKind(r) !== null)
    .sort((a, b) => (KIND_ORDER[drawableKind(a)] ?? 9) - (KIND_ORDER[drawableKind(b)] ?? 9)); // nouns first
  for (const r of rows) {
    const k = key(r.word);
    if (!m.ids[k]) m.ids[k] = m.next++;
    r.id = m.ids[k];
  }
  save();
  for (const f of fs.readdirSync(files.prompts)) if (/^batch-\d+\.txt$/.test(f)) fs.unlinkSync(path.join(files.prompts, f));
  const total = Math.ceil(rows.length / size);
  for (let b = 0; b < total; b++) {
    const name = `batch-${String(b + 1).padStart(4, '0')}.txt`;
    fs.writeFileSync(path.join(files.prompts, name), promptFor(b + 1, total, rows.slice(b * size, (b + 1) * size)));
  }
  console.log(`${rows.length} words still need an icon → ${total} prompts in ${path.relative(root, files.prompts)}`);
  console.log(`Paste each into ChatGPT, save the replies (any number per file) in ${path.relative(root, files.responses)}, then run: npm run svg:vocab import`);
}

function cmdImport() {
  fs.mkdirSync(files.responses, { recursive: true });
  const { m } = loadManifest();
  const byId = Object.fromEntries(Object.entries(m.ids).map(([w, id]) => [id, w]));
  const rejected = new Set((fs.existsSync(files.reject) ? fs.readFileSync(files.reject, 'utf8') : '')
    .split(/[^\d]+/).filter(Boolean).map(Number));
  const out = readJson(files.out, {});
  const badDrawings = readJson(files.rejectedStore, {});
  const responseFiles = fs.readdirSync(files.responses).filter((f) => /\.(txt|md|svg)$/i.test(f))
    .map((f) => path.join(files.responses, f))
    .sort((a, b) => fs.statSync(a).mtimeMs - fs.statSync(b).mtimeMs); // newer replies win
  const errors = [];
  let added = 0;
  for (const f of responseFiles) {
    const text = fs.readFileSync(f, 'utf8');
    const parts = text.split(/^[ \t>*`#]*@@\s*(\d+)\b.*$/m);
    for (let i = 1; i < parts.length; i += 2) {
      const id = Number(parts[i]);
      const word = byId[id];
      if (!word) { errors.push(`${path.basename(f)} @@${id}: unknown id`); continue; }
      const res = sanitizeSvg(parts[i + 1]);
      if (res.error) { errors.push(`${path.basename(f)} @@${id} ${word}: ${res.error}`); continue; }
      if (badDrawings[word]?.includes(res.inner)) continue; // this exact drawing was rejected before
      if (out[word] !== res.inner) added++;
      out[word] = res.inner;
    }
  }
  // A rejection blocks only the drawing that was rejected: a later redraw of the word is accepted.
  for (const id of rejected) {
    const word = byId[id];
    if (!word || !out[word]) continue;
    (badDrawings[word] ||= []).push(out[word]);
    delete out[word];
  }
  fs.writeFileSync(files.rejectedStore, JSON.stringify(badDrawings));
  if (rejected.size) fs.writeFileSync(files.reject, '');
  const sorted = Object.fromEntries(Object.entries(out).sort(([a], [b]) => (m.ids[a] || 0) - (m.ids[b] || 0)));
  fs.writeFileSync(files.out, JSON.stringify(sorted));
  writePreview(sorted, m.ids, rejected);
  const kb = Math.round(fs.statSync(files.out).size / 1024);
  console.log(`${Object.keys(sorted).length} icons in src/data/vocab-svg.json (${kb} KB), ${added} new/changed, ${rejected.size} rejected ids.`);
  if (errors.length) console.log(`Skipped ${errors.length}:\n  ` + errors.slice(0, 40).join('\n  '));
  console.log('Review: http://localhost:8771/work/chatgpt-svg/preview.html');
}

function writePreview(icons, ids, rejected) {
  const db = readJson(files.db, []);
  const meaning = {};
  for (const u of db) for (const w of u.tu_vung || []) meaning[key(w.word)] ??= w.nghia_tieng_viet || '';
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const cards = Object.entries(icons).map(([w, inner]) => `<label class="c"><input type="checkbox" value="${ids[w]}">
<svg viewBox="0 0 100 100">${inner}</svg><b>${ids[w]}. ${esc(w)}</b><small>${esc(String(meaning[w]).slice(0, 60))}</small></label>`).join('\n');
  fs.writeFileSync(files.preview, `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ChatGPT SVG icons</title>
<style>body{font:14px system-ui;margin:16px}#g{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.c{border:1px solid #ddd;border-radius:12px;padding:8px;display:flex;flex-direction:column;gap:2px;cursor:pointer}
.c:has(input:checked){outline:3px solid #ef4444;background:#fef2f2}.c svg{width:100%;aspect-ratio:1}.c input{align-self:flex-end}
small{color:#64748b}#bar{position:sticky;top:0;background:#fff;padding:8px 0;z-index:1}textarea{width:100%;height:40px}</style>
<div id="bar"><b>${Object.keys(icons).length} icons</b> — tick the bad ones, copy the ids into work/chatgpt-svg/reject.txt, run import again.
<textarea id="t" readonly placeholder="ids to reject"></textarea></div><div id="g">${cards}</div>
<script>document.addEventListener('change',()=>{t.value=[...document.querySelectorAll('input:checked')].map(i=>i.value).join(' ')})</script>`);
}

const [cmd, ...args] = process.argv.slice(2);
if (cmd === 'batches') await cmdBatches(args);
else if (cmd === 'import') cmdImport();
else console.log('usage: node scripts/vocab-svg.mjs batches [--all] [--size 40] | import');
