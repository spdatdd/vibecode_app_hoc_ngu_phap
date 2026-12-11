// Tooling for rewriting grammar exercises so they only use vocabulary-section words.
//
//   node scripts/grammar-rewrite-tool.mjs extract <dir> <batches>
//       Write out-of-scope questions to <dir>/batch_XX.json (grouped by unit).
//   node scripts/grammar-rewrite-tool.mjs check <file>
//       Validate a rewritten batch file (format + vocabulary scope). Exit 1 on errors.
//   node scripts/grammar-rewrite-tool.mjs apply <dir>
//       Merge every <dir>/out_XX.json into src/data/grammar_*_content.json (valid items only).
//   node scripts/grammar-rewrite-tool.mjs sync-db
//       Copy the first 10 exercises of each unit from the content files into grammar-db.json.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { outOfScope } from './grammar-vocab-scope.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'src', 'data');
const BOOKS = ['grammar_1', 'grammar_2', 'grammar_3'];
const DB_IDS = { g1: 'grammar_1', g2: 'grammar_2', g3: 'grammar_3' };

const readJson = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const contentPath = b => path.join(DATA, `${b}_content.json`);
// content files use CRLF line endings (working tree, core.autocrlf) and end with a newline
const writeContent = (b, data) => fs.writeFileSync(contentPath(b), JSON.stringify(data, null, 2).replace(/\n/g, '\r\n') + '\r\n', 'utf8');

function unitFocus(u) {
  const lt = u.ly_thuyet || {};
  const pts = (lt.cac_y_chinh || []).map(p => [p.noi_dung, p.cong_thuc].filter(Boolean).join(' => ')).filter(Boolean);
  return [lt.tom_tat, ...pts.slice(0, 5)].filter(Boolean).join(' | ').slice(0, 900);
}

// ---------- validation ----------
const BLANK = /_{3,}/g;
export function validate(item, book) {
  const errs = [];
  const { type, question, options, answer, explanation } = item;
  if (!['fill_in_blank', 'multiple_choice', 'find_error'].includes(type)) errs.push(`bad type ${type}`);
  if (!question || typeof question !== 'string') errs.push('missing question');
  if (!answer || typeof answer !== 'string') errs.push('missing answer');
  if (!explanation || typeof explanation !== 'string' || !/[^\x00-\x7F]/.test(explanation)) errs.push('explanation must be Vietnamese');
  if (type === 'fill_in_blank') {
    const blanks = (String(question).match(BLANK) || []).length;
    if (!blanks) errs.push('fill_in_blank needs ___');
    if (blanks > 1) {
      const sep = answer.includes('...') ? '...' : '/';
      if (answer.split(sep).length !== blanks) errs.push(`answer must have ${blanks} parts separated by "/"`);
    }
    if (options) errs.push('fill_in_blank must not have options');
  }
  if (type === 'multiple_choice') {
    if (!Array.isArray(options) || options.length !== 4) errs.push('need 4 options');
    else {
      options.forEach((o, i) => { if (!String(o).startsWith(`${'ABCD'[i]}. `)) errs.push(`option ${i} must start with "${'ABCD'[i]}. "`); });
      if (!options.includes(answer)) errs.push('answer must equal one option exactly');
      if (new Set(options.map(o => String(o).slice(3).trim().toLowerCase())).size !== 4) errs.push('duplicate options');
    }
  }
  if (type === 'find_error') {
    const marks = String(question).match(/\(([A-D])\)/g) || [];
    if (marks.join('') !== '(A)(B)(C)(D)') errs.push('question must contain (A) (B) (C) (D) once each, in order');
    if (!Array.isArray(options) || options.length !== 4) errs.push('need 4 options');
    else {
      const plain = String(question).replace(/\s*\([A-D]\)\s*/g, ' ').replace(/\s+/g, ' ');
      options.forEach((o, i) => {
        if (!String(o).startsWith(`${'ABCD'[i]}. `)) errs.push(`option ${i} must start with "${'ABCD'[i]}. "`);
        const txt = String(o).slice(3).trim();
        if (!plain.includes(txt)) errs.push(`option ${'ABCD'[i]} "${txt}" must be words taken from the sentence`);
      });
    }
    if (!/^[A-D](\/[A-D])*\.\s.+->.+/.test(String(answer))) errs.push('answer must look like "B. wrong -> right"');
  }
  const bad = outOfScope(item, book);
  if (bad.length) errs.push(`out-of-scope words: ${bad.join(', ')}`);
  return errs;
}

// ---------- commands ----------
function extract(dir, nBatches) {
  fs.mkdirSync(dir, { recursive: true });
  const units = [];
  for (const book of BOOKS) {
    for (const u of readJson(contentPath(book))) {
      const items = (u.bai_tap || []).filter(q => outOfScope(q, book).length).map(q => ({
        id: q.id, type: q.type, question: q.question, ...(q.options ? { options: q.options } : {}),
        answer: q.answer, explanation: q.explanation, out_of_scope: outOfScope(q, book)
      }));
      if (!items.length) continue;
      const keep = (u.bai_tap || []).filter(q => !outOfScope(q, book).length).map(q => q.question);
      units.push({ book, unit_number: u.unit_number, title: u.title, focus: unitFocus(u), other_questions_in_unit: keep, items });
    }
  }
  const total = units.reduce((s, u) => s + u.items.length, 0);
  const target = Math.ceil(total / nBatches);
  let batch = [], count = 0, idx = 1;
  const flush = () => {
    if (!batch.length) return;
    const f = path.join(dir, `batch_${String(idx).padStart(2, '0')}.json`);
    fs.writeFileSync(f, JSON.stringify(batch, null, 2));
    console.log(`${path.basename(f)}: ${batch.length} units, ${count} questions (${batch[0].book} u${batch[0].unit_number} .. ${batch.at(-1).book} u${batch.at(-1).unit_number})`);
    batch = []; count = 0; idx++;
  };
  for (const u of units) {
    batch.push(u); count += u.items.length;
    if (count >= target) flush();
  }
  flush();
  console.log(`total ${total} questions in ${idx - 1} batches`);
}

// Output file format: [{ book, unit_number, items: [{ id, type, question, options?, answer, explanation }] }]
function check(file, { quiet = false } = {}) {
  const data = readJson(file);
  const batchFile = file.replace(/out_(\d+)\.json$/, 'batch_$1.json');
  const expected = fs.existsSync(batchFile) ? readJson(batchFile) : null;
  let ok = 0, bad = 0;
  const problems = [];
  const seen = new Set();
  for (const u of data) {
    for (const it of u.items || []) {
      const key = `${u.book}#${u.unit_number}#${it.id}`;
      seen.add(key);
      const errs = validate(it, u.book);
      if (expected) {
        const src = expected.find(x => x.book === u.book && x.unit_number === u.unit_number)?.items.find(x => x.id === it.id);
        if (!src) errs.push('id not in batch');
        else if (src.type !== it.type) errs.push(`type must stay ${src.type}`);
      }
      if (errs.length) { bad++; problems.push(`${u.book} u${u.unit_number} q${it.id}: ${errs.join('; ')}`); } else ok++;
    }
  }
  let missing = [];
  if (expected) {
    missing = expected.flatMap(u => u.items.map(it => `${u.book}#${u.unit_number}#${it.id}`)).filter(k => !seen.has(k));
  }
  if (!quiet) {
    problems.forEach(p => console.log(p));
    if (missing.length) console.log(`missing ${missing.length}: ${missing.slice(0, 30).join(', ')}${missing.length > 30 ? ' ...' : ''}`);
    console.log(`${path.basename(file)}: ${ok} valid, ${bad} invalid, ${missing.length} missing`);
  }
  return { ok, bad, missing: missing.length };
}

function apply(dir, { allowScope = false } = {}) {  // allowScope: apply reviewed items whose only issue is out-of-scope words
  const books = Object.fromEntries(BOOKS.map(b => [b, readJson(contentPath(b))]));
  let applied = 0, skipped = 0;
  for (const f of fs.readdirSync(dir).filter(f => /^out_\d+\.json$/.test(f)).sort()) {
    for (const u of readJson(path.join(dir, f))) {
      const unit = books[u.book]?.find(x => x.unit_number === u.unit_number);
      if (!unit) { skipped += (u.items || []).length; continue; }
      for (const it of u.items || []) {
        const q = unit.bai_tap.find(x => x.id === it.id);
        const errs = validate(it, u.book).filter(e => !(allowScope && e.startsWith('out-of-scope words')));
        if (!q || q.type !== it.type || errs.length) { skipped++; console.log(`skip ${u.book} u${u.unit_number} q${it.id}: ${errs.join('; ') || 'no match'}`); continue; }
        const next = { id: q.id, type: q.type, question: it.question };
        if (it.options) next.options = it.options;
        next.answer = it.answer;
        next.explanation = it.explanation;
        Object.keys(q).forEach(k => delete q[k]);
        Object.assign(q, next);
        applied++;
      }
    }
  }
  BOOKS.forEach(b => writeContent(b, books[b]));
  console.log(`applied ${applied}, skipped ${skipped}`);
}

function syncDb() {
  const dbPath = path.join(DATA, 'grammar-db.json');
  const raw = fs.readFileSync(dbPath, 'utf8');
  const db = JSON.parse(raw);
  let n = 0;
  for (const b of db.books) {
    const content = readJson(contentPath(DB_IDS[b.id]));
    for (const u of b.units) {
      const cu = content.find(x => x.unit_number === u.unit_number && x.title === u.title);
      if (!cu) continue;
      const count = (u.bai_tap || []).length;
      u.bai_tap = cu.bai_tap.slice(0, count);
      n++;
    }
  }
  const pretty = raw.includes('\n');
  fs.writeFileSync(dbPath, pretty ? JSON.stringify(db, null, 2) : JSON.stringify(db), 'utf8');
  console.log(`grammar-db.json: synced ${n} units`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, a, b] = process.argv.slice(2);
  if (cmd === 'extract') extract(a, Number(b) || 16);
  else if (cmd === 'check') { const r = check(a); process.exitCode = r.bad || r.missing ? 1 : 0; }
  else if (cmd === 'apply') apply(a, { allowScope: process.argv.includes('--allow-scope') });
  else if (cmd === 'sync-db') syncDb();
  else console.log('usage: extract <dir> <n> | check <file> | apply <dir> | sync-db');
}
