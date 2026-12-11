// Check that grammar exercises only use words from the vocabulary section.
//
// Scope per grammar book (cumulative by level):
//   Grammar 1 -> Vocabulary 1, 2.1, 2.2
//   Grammar 2 -> Vocabulary 1, 2.1, 2.2
//   Grammar 3 -> Vocabulary 1, 2.1, 2.2, 3
// Always allowed: grammar/function words, number words, proper nouns, and the
// inflected forms of every headword (plurals, -ed/-ing, irregular forms...).
//
// Usage:
//   node scripts/grammar-vocab-scope.mjs                 -> summary per book
//   node scripts/grammar-vocab-scope.mjs grammar_1 5     -> list out-of-scope questions of unit 5
//   node scripts/grammar-vocab-scope.mjs --words g1      -> print the allowed word list of a book

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'src', 'data');
const read = f => JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'));

export const BOOK_SCOPE = {
  // Vocabulary 1 alone lacks basic words (buy, know, eat, people...), so Grammar 1 shares Grammar 2's scope.
  grammar_1: ['vocabulary_1', 'vocabulary_2_1', 'vocabulary_2_2'],
  grammar_2: ['vocabulary_1', 'vocabulary_2_1', 'vocabulary_2_2'],
  grammar_3: ['vocabulary_1', 'vocabulary_2_1', 'vocabulary_2_2', 'vocabulary_3']
};

// Grammar/function words, auxiliaries, determiners, pronouns, numbers: always allowed.
export const FUNCTION_WORDS = new Set(`
a an the this that these those i you he she it we they me him her us them my your his its our their
mine yours hers ours theirs myself yourself himself herself itself ourselves yourselves themselves one ones oneself
be am is are was were been being have has had having do does did done doing
will would shall should can could may might must ought need needn dare used
not no yes nor and or but if so because when whenever while whilst than then as of to in on at by for with from
about into onto over under up down out off after before since until till during through across along around
between among against without within beyond toward towards upon via per like unlike near
there here what which who whom whose where why how whatever whoever whichever wherever however whether
all any some each every both either neither none much many more most few fewer less least little lot lots
other another else such own same very too also just only even still yet already ever never always often
sometimes usually rarely seldom hardly scarcely barely almost quite rather really enough
somebody someone something somewhere anybody anyone anything anywhere everybody everyone everything everywhere
nobody nothing nowhere
now then today tonight tomorrow yesterday ago soon later once twice
let lets ok okay oh hello hi please thank thanks sorry mr mrs ms dr
zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen
seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million billion
first second third fourth fifth sixth seventh eighth ninth tenth twelfth twentieth half
o'clock am pm st nd rd th s t ll ve re d m
`.split(/\s+/).filter(Boolean));

// Irregular forms reused from the vocabulary highlighter.
function loadIrregular() {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'js', 'vocab-highlight.js'), 'utf8');
  const body = src.match(/const IRREGULAR = \{([\s\S]*?)\};/)[1];
  // eslint-disable-next-line no-new-func
  return Function(`return ({${body}});`)();
}
const IRREGULAR = loadIrregular();

function inflect(w) {
  const s = new Set([w, `${w}s`, `${w}es`, `${w}ed`, `${w}d`, `${w}ing`, `${w}er`, `${w}est`, `${w}ly`, `${w}'s`]);
  if (w.endsWith('e')) { s.add(`${w.slice(0, -1)}ing`); s.add(`${w}r`); s.add(`${w}st`); }
  if (w.endsWith('ie')) s.add(`${w.slice(0, -2)}ying`);
  if (/[^aeiou]y$/.test(w)) ['ies', 'ied', 'ier', 'iest', 'ily'].forEach(x => s.add(w.slice(0, -1) + x));
  if (/[^aeiou][aeiou][bdgklmnprt]$/.test(w)) ['ed', 'ing', 'er', 'est'].forEach(x => s.add(w + w.slice(-1) + x));
  if (/(?:f|fe)$/.test(w)) s.add(w.replace(/(?:f|fe)$/, 'ves'));
  if (w.endsWith('ly') && w.length > 4) s.add(w.slice(0, -2)); // quickly -> quick
  (IRREGULAR[w] || []).forEach(f => s.add(f));
  for (const [k, list] of Object.entries(IRREGULAR)) {
    if (w.length >= k.length + 2 && w.endsWith(k)) list.forEach(f => s.add(w.slice(0, -k.length) + f));
  }
  return s;
}

export const tokenize = s => String(s ?? '')
  .replace(/\bcan['’]t\b/gi, 'can not')
  .replace(/\bwon['’]t\b/gi, 'will not')
  .replace(/\bshan['’]t\b/gi, 'shall not')
  .replace(/\b[ap]\.m\./gi, ' ')
  .replace(/n['’]t\b/gi, ' not')
  .replace(/['’](s|re|ve|ll|d|m)\b/gi, ' ')
  .replace(/\(([A-D])\)/g, ' ')
  .match(/[\p{L}][\p{L}'’-]*/gu)?.map(t => t.replace(/['’]+$/, '')) || [];

const cache = {};
export function allowedWords(book) {
  if (cache[book]) return cache[book];
  const set = new Set(FUNCTION_WORDS);
  for (const vf of BOOK_SCOPE[book]) {
    for (const u of read(`${vf}_content.json`)) for (const w of u.tu_vung || []) {
      for (const t of tokenize(String(w.word).replace(/[()]/g, ' '))) {
        for (const part of t.toLowerCase().split('-')) if (part) inflect(part).forEach(f => set.add(f));
        inflect(t.toLowerCase()).forEach(f => set.add(f));
      }
    }
  }
  return (cache[book] = set);
}

// Proper nouns: tokens written with a capital letter in the middle of a sentence somewhere
// in the grammar data (Minh, Hanoi, Monday...), plus any non-ASCII name (Đà Nẵng).
let properCache = null;
export function properNouns() {
  if (properCache) return properCache;
  const set = new Set();
  for (const b of Object.keys(BOOK_SCOPE)) for (const u of read(`${b}_content.json`)) for (const q of u.bai_tap || []) {
    for (const text of [q.question, ...(q.options || [])]) {
      const toks = String(text).replace(/^[^A-Za-z\p{L}]+/u, '').split(/\s+/);
      toks.forEach((t, i) => {
        const prev = toks[i - 1] || '';
        if (i > 0 && !/[.!?:"“]$/.test(prev) && /^[A-Z][a-z]/.test(t)) set.add(t.replace(/[^\p{L}'-].*$/u, '').toLowerCase());
      });
    }
  }
  ['i'].forEach(x => set.delete(x));
  return (properCache = set);
}

export function outOfScope(q, book) {
  const allowed = allowedWords(book);
  const proper = properNouns();
  const bad = new Set();
  const texts = [q.question, ...(q.options || []).map(o => String(o).replace(/^[A-D]\.\s*/, ''))];
  if (q.type !== 'find_error') texts.push(String(q.answer || '').replace(/^[A-D]\.\s*/, ''));
  for (const full of texts) {
    // drop a Vietnamese instruction prefix ("Sắp xếp lại cụm từ trong ngoặc: ...")
    const text = String(full ?? '').replace(/^[^:]*[^\x00-\x7F][^:]*:\s*/, '');
    for (const raw of tokenize(text)) {
      if (!/^[A-Za-z'’-]+$/.test(raw)) continue; // Vietnamese names etc.
      if (/^[A-D]$/.test(raw)) continue;
      const parts = raw.toLowerCase().replace(/’/g, "'").split('-').filter(Boolean);
      for (const t of parts) {
        if (allowed.has(t) || proper.has(t)) continue;
        if (/^[A-Z]/.test(raw) && proper.has(raw.toLowerCase())) continue;
        bad.add(t);
      }
    }
  }
  return [...bad];
}

// ---------- CLI ----------
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [arg1, arg2] = process.argv.slice(2);
  if (arg1 === '--has') {
    // node scripts/grammar-vocab-scope.mjs --has g2 coast beach midnight
    const book = { g1: 'grammar_1', g2: 'grammar_2', g3: 'grammar_3' }[arg2] || arg2;
    const allowed = allowedWords(book);
    for (const w of process.argv.slice(4)) console.log(`${w}: ${allowed.has(w.toLowerCase()) ? 'OK' : 'NOT in scope'}`);
  } else if (arg1 === '--words') {
    const book = { g1: 'grammar_1', g2: 'grammar_2', g3: 'grammar_3' }[arg2] || arg2;
    console.log([...allowedWords(book)].sort().join(' '));
  } else if (arg1) {
    const units = read(`${arg1}_content.json`);
    const list = arg2 ? units.filter(u => String(u.unit_number) === String(arg2)) : units;
    for (const u of list) for (const q of u.bai_tap || []) {
      const bad = outOfScope(q, arg1);
      if (bad.length) console.log(`u${u.unit_number} q${q.id}: [${bad.join(', ')}] ${q.question}`);
    }
  } else {
    let total = 0, badTotal = 0;
    for (const book of Object.keys(BOOK_SCOPE)) {
      const units = read(`${book}_content.json`);
      let qs = 0, bad = 0; const words = {};
      for (const u of units) for (const q of u.bai_tap || []) {
        qs++;
        const b = outOfScope(q, book);
        if (b.length) { bad++; b.forEach(w => (words[w] = (words[w] || 0) + 1)); }
      }
      total += qs; badTotal += bad;
      console.log(`${book}: ${bad}/${qs} questions out of scope, ${Object.keys(words).length} distinct words. Top:`,
        Object.entries(words).sort((a, b) => b[1] - a[1]).slice(0, 25).map(x => x.join(':')).join(' '));
    }
    console.log(`TOTAL: ${badTotal}/${total} out of scope`);
    process.exitCode = badTotal ? 1 : 0;
  }
}
