#!/usr/bin/env node
// Free icon sets → vocabulary pictures, offline, 0 tokens.
//
// Sources (downloaded into work/icon-sources/, not committed):
//   Mulberry Symbols  CC BY-SA 4.0  © Steve Lee   github.com/mulberrysymbols/mulberry-symbols
//   Fluent Emoji Flat MIT           © Microsoft   github.com/microsoft/fluentui-emoji
//   OpenMoji          CC BY-SA 4.0  © HfG Schwäbisch Gmünd  github.com/hfg-gmuend/openmoji
//   Tabler Icons      MIT           © Paweł Kuna  github.com/tabler/tabler-icons
//
// Only words that have no emoji (vocab-images.json) and no ChatGPT icon
// (vocab-svg.json) are matched:
//   1. exact name match (word or its singular / "to"-less form)  → accepted
//   2. local MiniLM embedding similarity over name + category + tags
//      → accepted when the score is high, otherwise kept as review candidates
//   3. scripts/data/vocab-icons-manual.json always wins ({ word: iconId | "" }).
//
// Output:
//   src/assets/vocab-icons/*.svg    sanitised, rounded copies of the chosen icons
//   src/data/vocab-icons.json       { word: "file.svg" }
//   work/vocab-icons-review.json    candidates for the review page
//
// Usage:
//   npm run icons:vocab                 match + apply
//   npm run icons:vocab -- --min=0.75   confidence needed to accept an embedding pick
//   npm run icons:vocab -- apply        re-apply manual choices only (no embedding)
//   npm run review:icons                review page → http://localhost:8773

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { sanitizeSvg } from './svg-sanitize.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = (p) => path.resolve(ROOT, p);
export const PATHS = {
  sources: P('work/icon-sources'),
  manual: P('scripts/data/vocab-icons-manual.json'),
  review: P('work/vocab-icons-review.json'),
  out: P('src/data/vocab-icons.json'),
  dir: P('src/assets/vocab-icons')
};
const readJson = (f, fallback) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : fallback);
const key = (w) => String(w || '').toLowerCase().trim();

// ---------- sources ----------
function parseCsv(text) {
  return text.split(/\r?\n/).filter(Boolean).map((line) => {
    const out = []; let cur = ''; let q = false;
    for (const ch of line) {
      if (ch === '"') q = !q;
      else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch;
    }
    out.push(cur);
    return out;
  });
}
const mulName = (sym) => sym.replace(/_*,_*to(_\d+)?$/i, '').replace(/_+\d+[a-z]?$/i, '').replace(/_+[ab]$/i, '')
  .replace(/_/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();

export function loadIcons() {
  const icons = new Map();
  const mDir = path.join(PATHS.sources, 'mulberry', 'EN');
  const csv = path.join(PATHS.sources, 'mulberry', 'scripts', 'data', 'symbol-info-en.csv');
  if (fs.existsSync(csv)) {
    for (const [, sym, grammar, , category, , tags] of parseCsv(fs.readFileSync(csv, 'utf8')).slice(1)) {
      if (!sym || !fs.existsSync(path.join(mDir, sym + '.svg'))) continue;
      const name = mulName(sym);
      const kind = /^verb/i.test(grammar) ? 'v' : /adj/i.test(grammar) ? 'adj' : 'n';
      icons.set('m:' + sym, { id: 'm:' + sym, src: 'mulberry', file: path.join(mDir, sym + '.svg'), name, kind,
        text: `${name}: ${String(category || '').toLowerCase()}${tags ? ', ' + tags.toLowerCase() : ''}` });
    }
  }
  const fDir = path.join(PATHS.sources, 'fluent', 'assets');
  if (fs.existsSync(fDir)) {
    for (const d of fs.readdirSync(fDir)) {
      const meta = readJson(path.join(fDir, d, 'metadata.json'), null);
      const flat = [path.join(fDir, d, 'Flat'), path.join(fDir, d, 'Default', 'Flat')].find((x) => fs.existsSync(x));
      if (!meta || !flat) continue;
      const svg = fs.readdirSync(flat).find((x) => x.endsWith('.svg'));
      if (!svg) continue;
      const name = String(meta.cldr || d).toLowerCase();
      icons.set('f:' + d, { id: 'f:' + d, src: 'fluent', file: path.join(flat, svg), name, kind: 'n',
        text: `${name}: ${(meta.keywords || []).join(', ').toLowerCase()}` });
    }
  }
  const oDir = path.join(PATHS.sources, 'openmoji');
  const oData = readJson(path.join(oDir, 'data', 'openmoji.json'), []);
  for (const e of oData) {
    if (e.skintone || e.group === 'component') continue; // skin-tone variants duplicate the base emoji
    const file = path.join(oDir, 'color', 'svg', e.hexcode + '.svg');
    if (!fs.existsSync(file)) continue;
    const name = String(e.annotation || '').toLowerCase().replace(/^flag: /, '').trim();
    if (!name) continue;
    const tags = [e.tags, e.openmoji_tags].filter(Boolean).join(', ').toLowerCase();
    icons.set('o:' + e.hexcode, { id: 'o:' + e.hexcode, src: 'openmoji', file, name, kind: 'n',
      text: `${name}: ${String(e.subgroups || '').replace(/-/g, ' ')}${tags ? ', ' + tags : ''}` });
  }
  const tDir = path.join(PATHS.sources, 'tabler', 'icons', 'outline');
  if (fs.existsSync(tDir)) {
    for (const f of fs.readdirSync(tDir)) {
      if (!f.endsWith('.svg')) continue;
      const head = fs.readFileSync(path.join(tDir, f), 'utf8').slice(0, 600);
      const tags = ((head.match(/tags:\s*\[([^\]]*)\]/) || [])[1] || '').replace(/["']/g, '').toLowerCase();
      const category = ((head.match(/category:\s*(.+)/) || [])[1] || '').trim().toLowerCase();
      const name = f.slice(0, -4).replace(/-/g, ' ');
      icons.set('t:' + f.slice(0, -4), { id: 't:' + f.slice(0, -4), src: 'tabler', file: path.join(tDir, f), name, kind: 'n',
        text: `${name}: ${category}${tags ? ', ' + tags : ''}` });
    }
  }
  return icons;
}
// Exact-name ties and embedding scores prefer the colourful sets; Tabler line icons come last.
export const SRC_RANK = { mulberry: 0, openmoji: 1, fluent: 2, tabler: 3 };
const SRC_PENALTY = { mulberry: 0, openmoji: 0, fluent: 0, tabler: 0.03 };

// ---------- svg cleaning ----------
// Mulberry files from Illustrator keep fills in a <style> block: copy them onto the elements.
function inlineClassStyles(src) {
  const rules = {};
  src = src.replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, (_, css) => {
    for (const [, sel, body] of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
      for (const s of sel.split(',')) {
        const cls = s.trim().match(/^\.([\w-]+)$/);
        if (cls) rules[cls[1]] = (rules[cls[1]] || '') + ';' + body;
      }
    }
    return '';
  });
  return src.replace(/\sclass\s*=\s*"([^"]*)"/g, (_, list) => {
    const props = {};
    for (const c of list.split(/\s+/)) for (const decl of (rules[c] || '').split(';')) {
      const [k, v] = decl.split(':').map((x) => x && x.trim());
      if (k && v) props[k] = v;
    }
    return Object.entries(props).map(([k, v]) => ` ${k}="${v}"`).join('');
  });
}
const cleanCache = new Map();
export function cleanIcon(icon) {
  if (cleanCache.has(icon.id)) return cleanCache.get(icon.id);
  const raw = inlineClassStyles(fs.readFileSync(icon.file, 'utf8'));
  const small = icon.src === 'fluent' || icon.src === 'tabler'; // 32 / 24 unit viewBoxes need more decimals
  const r = sanitizeSvg(raw, { maxShapes: 600, maxChars: 40000, decimals: small ? 2 : 1, minShapes: 1 });
  // Tabler sets the stroke on the root <svg>, which the sanitiser drops: put it back on a group.
  const inner = r.error ? '' : icon.src === 'tabler'
    ? `<g fill="none" stroke="#1f2937" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${r.inner}</g>` : r.inner;
  const res = r.error ? null : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r.viewBox}">${inner}</svg>`;
  cleanCache.set(icon.id, res);
  return res;
}
export const fileFor = (id) => id.replace(/^([mfot]):/, '$1-').toLowerCase().replace(/[^a-z0-9-]+/g, '_').replace(/_+$/, '') + '.svg';

// ---------- words ----------
const IRREGULAR = { feet: 'foot', teeth: 'tooth', children: 'child', men: 'man', women: 'woman', mice: 'mouse',
  geese: 'goose', people: 'person', knives: 'knife', leaves: 'leaf', wives: 'wife', shelves: 'shelf' };
function forms(word) {
  const w = key(word).replace(/[’']/g, "'").replace(/[?!.,…]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(a|an|the|to) /, '');
  const out = new Set([w]);
  if (IRREGULAR[w]) out.add(IRREGULAR[w]);
  if (/ies$/.test(w)) out.add(w.slice(0, -3) + 'y');
  if (/(s|x|z|ch|sh)es$/.test(w)) out.add(w.slice(0, -2));
  if (/[^s]s$/.test(w) && w.length > 3) out.add(w.slice(0, -1));
  return [...out].filter((x) => x.length > 1);
}
function wordKind(pos) {
  const p = String(pos || '').toLowerCase();
  if (/idiom|phrasal|phrase|adv|prep|conj|pron|det|excl|interj/.test(p)) return 'other';
  if (/^v/.test(p)) return 'v';
  if (/^adj/.test(p)) return 'adj';
  return 'n';
}
export function loadWords() {
  const db = readJson(P('src/data/vocab-db.json'), []);
  const emoji = new Set(Object.keys(readJson(P('src/data/vocab-images.json'), {})).map(key));
  const chat = new Set(Object.keys(readJson(P('src/data/vocab-svg.json'), {})).map(key));
  const words = new Map();
  for (const u of db) for (const w of u.tu_vung || []) {
    const k = key(w.word);
    if (!k || words.has(k) || emoji.has(k) || chat.has(k)) continue;
    words.set(k, { word: String(w.word).trim(), pos: w.loai_tu || '', kind: wordKind(w.loai_tu),
      vi: String(w.nghia_tieng_viet || '').split(/[(;]/)[0].trim(), syn: (w.tu_dong_nghia || []).slice(0, 2),
      unit: `${u.book} · Unit ${u.unit_number}` });
  }
  return words;
}

// ---------- apply ----------
export function apply(review, manual) {
  const icons = loadIcons();
  fs.mkdirSync(PATHS.dir, { recursive: true });
  const map = {};
  for (const r of review.rows) {
    const m = manual[r.word];
    const id = m !== undefined ? m : r.auto;
    if (!id || !icons.has(id)) continue;
    const svg = cleanIcon(icons.get(id));
    if (!svg) continue;
    const file = fileFor(id);
    const dest = path.join(PATHS.dir, file);
    if (!fs.existsSync(dest)) fs.writeFileSync(dest, svg);
    map[key(r.word)] = file;
  }
  const used = new Set(Object.values(map));
  for (const f of fs.readdirSync(PATHS.dir)) if (f.endsWith('.svg') && !used.has(f)) fs.unlinkSync(path.join(PATHS.dir, f));
  fs.writeFileSync(PATHS.out, JSON.stringify(map, null, 0).replace(/","/g, '",\n"') + '\n');
  let bytes = 0;
  for (const f of used) bytes += fs.statSync(path.join(PATHS.dir, f)).size;
  return { words: Object.keys(map).length, files: used.size, mb: (bytes / 1e6).toFixed(1) };
}

// ---------- match ----------
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
async function embedder() {
  const { pipeline, env } = await import('@huggingface/transformers');
  env.cacheDir = P('node_modules/.cache/transformers');
  const ex = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', { dtype: 'q8' });
  return async (texts, label) => {
    const out = [];
    for (let i = 0; i < texts.length; i += 64) {
      const t = await ex(texts.slice(i, i + 64), { pooling: 'mean', normalize: true });
      const [n, d] = t.dims;
      for (let j = 0; j < n; j++) out.push(t.data.slice(j * d, (j + 1) * d));
      process.stdout.write(`\r  embedding ${label} ${Math.min(i + 64, texts.length)}/${texts.length}   `);
    }
    return out;
  };
}

async function match(min) {
  const icons = [...loadIcons().values()].filter((i) => cleanIcon(i));
  if (!icons.length) { console.error('No icons. Download the sets into work/icon-sources first.'); process.exit(1); }
  const words = [...loadWords().values()];
  console.log(`${icons.length} usable icons · ${words.length} words without emoji or ChatGPT icon`);
  const byName = new Map();
  for (const i of icons) for (const n of [i.name, i.name.replace(/^country (the )?/, '')]) {
    if (!byName.has(n) || SRC_RANK[i.src] < SRC_RANK[byName.get(n).src]) byName.set(n, i);
  }

  const embed = await embedder();
  const iText = await embed(icons.map((i) => i.text), 'icons');
  const iName = await embed(icons.map((i) => i.name), 'names');
  const wVec = await embed(words.map((w) => (w.syn.length ? `${w.word} (${w.syn.join(', ')})` : w.word)), 'words');
  process.stdout.write('\n');

  const rows = words.map((w, wi) => {
    const exact = forms(w.word).map((f) => byName.get(f)).find(Boolean);
    const scored = icons.map((ic, j) => {
      let s = Math.max(dot(wVec[wi], iText[j]), dot(wVec[wi], iName[j])) - SRC_PENALTY[ic.src];
      if (w.kind !== 'other' && ic.src === 'mulberry') s += ic.kind === w.kind ? 0.02 : (ic.kind === 'v') !== (w.kind === 'v') ? -0.05 : 0;
      return { id: ic.id, s };
    }).sort((a, b) => b.s - a.s).slice(0, 8);
    if (exact) scored.unshift({ id: exact.id, s: 1 });
    const cands = [...new Map(scored.map((c) => [c.id, c])).values()].slice(0, 8);
    const top = cands[0];
    const auto = exact ? exact.id : w.kind !== 'other' && top.s >= min ? top.id : '';
    return { word: w.word, vi: w.vi, pos: w.pos, unit: w.unit, method: exact ? 'name' : auto ? 'embed' : '',
      score: +top.s.toFixed(3), auto, cands: cands.map((c) => [c.id, +c.s.toFixed(3)]) };
  });
  const iconInfo = Object.fromEntries(icons.map((i) => [i.id, [i.name, i.src]]));
  const review = { generated: new Date().toISOString(), min, rows, icons: iconInfo };
  fs.writeFileSync(PATHS.review, JSON.stringify(review));
  const n = (m) => rows.filter((r) => r.method === m).length;
  console.log(`exact name: ${n('name')} · embedding ≥ ${min}: ${n('embed')} · candidates only: ${rows.length - n('name') - n('embed')}`);
  return review;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const min = Number((args.find((a) => a.startsWith('--min=')) || '').slice(6)) || 0.75;
  const review = args[0] === 'apply' ? readJson(PATHS.review, null) : await match(min);
  if (!review) { console.error('Run "npm run icons:vocab" first.'); process.exit(1); }
  const res = apply(review, readJson(PATHS.manual, {}));
  console.log(`${res.words} words → ${res.files} icon files (${res.mb} MB) in src/assets/vocab-icons, map in src/data/vocab-icons.json`);
  console.log('Review: npm run review:icons  →  http://localhost:8773');
}
