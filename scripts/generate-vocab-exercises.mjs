// Generate 30 new vocabulary exercises per unit and store them as `bai_tap`
// in src/data/vocabulary_*_content.json.
//
// Question types (mixed in every unit):
//   chon_nghia        - choose the correct meaning (EN -> VI or VI -> EN)
//   dien_tu           - fill the blank in a sentence
//   ghep_collocation  - complete a collocation with the right word
//   trai_nghia        - find the antonym
//   nghe_chon_tu      - listen to the pronunciation (audio_text via TTS) and pick the word
//
// Output is deterministic (seeded by file + unit), so re-running gives the same result.
// Usage: node scripts/generate-vocab-exercises.mjs && node scripts/sync-vocab-db-exercises.mjs

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'src', 'data');
const FILES = ['vocabulary_1', 'vocabulary_2_1', 'vocabulary_2_2', 'vocabulary_3'];
const TOTAL = 30;
const QUOTA = { chon_nghia: 7, dien_tu: 7, ghep_collocation: 6, trai_nghia: 5, nghe_chon_tu: 5 };
const NONE = new Set(['không có', 'khong co', '', '-', 'none', 'n/a']);
const PLACEHOLDERS = new Set(['someone', 'somebody', 'something', 'sb', 'sth', 'one', "one's", "someone's", "somebody's"]);

// ---------- helpers ----------
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const norm = s => String(s || '').trim().toLowerCase();
const isPhrase = w => /\s/.test(w.trim());
const posBucket = p => norm(p).split(/[\s/(]/)[0] || 'x';
const shortMeaning = m => {
  const s = String(m || '').replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').replace(/\s+([,;.])/g, '$1').trim().replace(/[,;.]$/, '');
  return s || String(m || '').trim();
};
const realList = list => (Array.isArray(list) ? list : []).map(x => String(x).trim()).filter(x => !NONE.has(norm(x)));

function levenshtein(a, b) {
  const m = a.length, n = b.length;
  const dp = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0]; dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[n];
}

// Regex matching a word (and simple inflections for single words).
function wordRegex(word) {
  const w = word.trim();
  if (isPhrase(w) || !/^[a-z-]+$/i.test(w)) return new RegExp(`(?<![A-Za-z])${esc(w)}(?![A-Za-z])`, 'i');
  const lw = w.toLowerCase();
  const forms = new Set([lw, lw + 's', lw + 'es', lw + 'ed', lw + 'd', lw + 'ing', lw + 'er', lw + 'est']);
  if (lw.endsWith('e')) { forms.add(lw.slice(0, -1) + 'ing'); forms.add(lw + 'd'); forms.add(lw + 'r'); forms.add(lw + 'st'); }
  if (/[^aeiou]y$/.test(lw)) { const b = lw.slice(0, -1); forms.add(b + 'ies'); forms.add(b + 'ied'); forms.add(b + 'ier'); forms.add(b + 'iest'); }
  if (/[^aeiou][aeiou][bdgklmnprt]$/.test(lw)) { const d = lw + lw.slice(-1); forms.add(d + 'ed'); forms.add(d + 'ing'); forms.add(d + 'er'); }
  const alt = [...forms].sort((a, b) => b.length - a.length).map(esc).join('|');
  return new RegExp(`(?<![A-Za-z])(${alt})(?![A-Za-z])`, 'i');
}
const countMatches = (text, rx) => (text.match(new RegExp(rx.source, 'gi')) || []).length;

// ---------- question builders ----------
function pickDistractors(target, pools, n, rng, accept) {
  const chosen = [];
  const seen = new Set([norm(target.word)]);
  for (const pool of pools) {
    // Large pools: try random samples first instead of shuffling thousands of words each time.
    if (pool.length > 80) {
      for (let tries = 0; tries < 150 && chosen.length < n; tries++) {
        const c = pool[Math.floor(rng() * pool.length)];
        const k = norm(c.word);
        if (seen.has(k) || !accept(c, chosen)) continue;
        seen.add(k); chosen.push(c);
      }
      if (chosen.length >= n) break;
    }
    for (const c of shuffle(pool, rng)) {
      if (chosen.length >= n) break;
      const k = norm(c.word);
      if (seen.has(k) || !accept(c, chosen)) continue;
      seen.add(k); chosen.push(c);
    }
    if (chosen.length >= n) break;
  }
  return chosen.length >= n ? chosen : null;
}

function isRelated(a, b) {
  const aw = norm(a.word), bw = norm(b.word);
  if (aw === bw) return true;
  const syn = x => realList(x.tu_dong_nghia).map(norm);
  return syn(a).includes(bw) || syn(b).includes(aw);
}

// Meaning option must differ from the answer and from meanings already chosen.
function distinctMeaning(answerMeaning, c, chosen) {
  const m = norm(shortMeaning(c.nghia_tieng_viet));
  return m !== norm(answerMeaning) && !chosen.some(x => norm(shortMeaning(x.nghia_tieng_viet)) === m);
}

function buildChonNghia(t, ctx, rng) {
  const out = [];
  const same = ctx.unitWords.filter(w => posBucket(w.loai_tu) === posBucket(t.loai_tu));
  const tm = shortMeaning(t.nghia_tieng_viet);
  const ok = (c, chosen) => !isRelated(t, c) && distinctMeaning(tm, c, chosen);

  const d1 = pickDistractors(t, [same, ctx.unitWords, ctx.bookWords], 3, rng, ok);
  if (d1) {
    out.push({
      type: 'chon_nghia',
      word: t.word,
      question: `Từ "${t.word}" (${t.loai_tu}) có nghĩa là gì?`,
      options: shuffle([tm, ...d1.map(d => shortMeaning(d.nghia_tieng_viet))], rng),
      answer: tm,
      explanation: `"${t.word}" ${t.ipa || ''} nghĩa là "${tm}".${t.collocations?.[0] ? ` Ví dụ cụm từ: "${t.collocations[0]}".` : ''}`.replace(/\s+/g, ' ')
    });
  }
  const d2 = pickDistractors(t, [same, ctx.unitWords, ctx.bookWords], 3, rng, ok);
  if (d2) {
    out.push({
      type: 'chon_nghia',
      word: t.word,
      question: `Từ nào có nghĩa là "${tm}"?`,
      options: shuffle([t.word, ...d2.map(d => d.word)], rng),
      answer: t.word,
      explanation: `"${tm}" là nghĩa của "${t.word}" (${t.loai_tu}). ${d2.map(d => `"${d.word}" = ${shortMeaning(d.nghia_tieng_viet)}`).slice(0, 2).join('; ')}.`
    });
  }
  return out;
}

function buildDienTu(t, ctx, rng) {
  const out = [];
  const rx = wordRegex(t.word);
  const same = ctx.unitWords.filter(w => posBucket(w.loai_tu) === posBucket(t.loai_tu));
  for (const ex of t.vi_du || []) {
    if (!ex?.en || countMatches(ex.en, rx) !== 1) continue;
    const m = ex.en.match(rx);
    const form = m[0];
    const sentence = ex.en.replace(rx, '_____');
    const d = pickDistractors(t, [same, ctx.unitWords, ctx.bookWords], 3, rng, c => !isRelated(t, c));
    if (!d) continue;
    const inflected = norm(form) !== norm(t.word);
    out.push({
      type: 'dien_tu',
      word: t.word,
      question: `Chọn từ thích hợp điền vào chỗ trống${inflected ? ' (chia đúng dạng)' : ''}: "${sentence}"`,
      hint: ex.vi || '',
      options: shuffle([t.word, ...d.map(x => x.word)], rng),
      answer: t.word,
      answer_in_sentence: form,
      explanation: `Câu có nghĩa "${ex.vi}", cần "${t.word}" (${shortMeaning(t.nghia_tieng_viet)})${inflected ? `, chia thành "${form}" trong câu` : ''}.`
    });
  }
  return out;
}

// Prefix/suffix entries ("-er", "un-"): match the affix with a word formed from it.
function buildAffix(t, ctx, rng) {
  const lt = norm(t.loai_tu);
  const isSuffix = lt.includes('suffix'), isPrefix = lt.includes('prefix');
  const affix = norm(t.word).replace(/-/g, '');
  if ((!isSuffix && !isPrefix) || !affix) return [];
  const has = w => (isSuffix ? norm(w).endsWith(affix) : norm(w).startsWith(affix));
  const pool = [...new Set(ctx.unitWords.flatMap(w => w.collocations || []).filter(x => /^[A-Za-z-]+$/.test(x)))];
  const out = [];
  for (const ans of (t.collocations || []).filter(x => /^[A-Za-z-]+$/.test(x) && has(x)).slice(0, 2)) {
    const others = shuffle(pool.filter(x => !has(x) && norm(x) !== norm(ans)), rng).slice(0, 3);
    if (others.length < 3) continue;
    out.push({
      type: 'ghep_collocation',
      word: t.word,
      question: `Ghép ${isSuffix ? 'hậu tố' : 'tiền tố'} "${t.word}" với từ phù hợp: từ nào được tạo bởi ${isSuffix ? 'hậu tố' : 'tiền tố'} này?`,
      options: shuffle([ans, ...others], rng),
      answer: ans,
      explanation: `"${ans}" được tạo bởi ${isSuffix ? 'hậu tố' : 'tiền tố'} "${t.word}" (${shortMeaning(t.nghia_tieng_viet)}). Các từ còn lại dùng ${isSuffix ? 'hậu tố' : 'tiền tố'} khác.`
    });
  }
  return out;
}

function buildCollocation(t, ctx, rng) {
  const affixQs = buildAffix(t, ctx, rng);
  if (affixQs.length) return affixQs;
  const out = [];
  const rx = wordRegex(t.word);
  for (const col of t.collocations || []) {
    if (!col || countMatches(col, rx) !== 1) continue;
    const form = col.match(rx)[0];
    const blanked = col.replace(rx, '___');
    const rest = blanked.replace('___', ' ').split(/[^A-Za-z']+/).filter(Boolean).map(norm).filter(x => !PLACEHOLDERS.has(x));
    if (!rest.length) continue;
    const [pre, post] = blanked.split('___').map(norm);
    const ok = c => {
      if (isRelated(t, c)) return false;
      const cw = norm(c.word);
      // reject distractors that would also form a real collocation/phrase found in the book
      const probe = `${pre}${cw}${post}`.trim();
      if (probe && ctx.corpus.includes(probe)) return false;
      return !(c.collocations || []).some(cc => {
        const n = norm(cc);
        return (pre.trim() && n.includes(pre.trim() + ' ' + cw)) || (post.trim() && n.includes(cw + ' ' + post.trim()));
      });
    };
    // Distractors of a different part of speech, so only one option fits the phrase
    // (same-POS words like "visit mother" vs "visit grandparents" would both be correct).
    const tb = posBucket(t.loai_tu);
    const diffPos = c => !posBucket(c.loai_tu).startsWith(tb) && !tb.startsWith(posBucket(c.loai_tu)) && !norm(c.loai_tu).includes(tb);
    const unitDiff = ctx.unitWords.filter(diffPos);
    const bookDiff = ctx.bookWords.filter(c => diffPos(c) && isPhrase(c.word) === isPhrase(t.word));
    const d = pickDistractors(t, [unitDiff, bookDiff, ctx.bookWords.filter(diffPos)], 3, rng, ok);
    if (!d) continue;
    const inflected = norm(form) !== norm(t.word);
    out.push({
      type: 'ghep_collocation',
      word: t.word,
      question: `Chọn từ ghép đúng để tạo thành cụm từ (collocation): "${blanked}"`,
      options: shuffle([t.word, ...d.map(x => x.word)], rng),
      answer: t.word,
      answer_in_sentence: form,
      explanation: `"${col}" là collocation quen thuộc của "${t.word}" (${shortMeaning(t.nghia_tieng_viet)})${inflected ? `, ở đây dùng dạng "${form}"` : ''}. Các phương án còn lại không tạo thành cụm có nghĩa ở vị trí này.`
    });
  }
  return out;
}

function buildTraiNghia(t, ctx, rng) {
  const out = [];
  const ants = realList(t.tu_trai_nghia);
  if (!ants.length) return out;
  const antSet = new Set(ants.map(norm));
  const syns = realList(t.tu_dong_nghia).filter(s => !antSet.has(norm(s)));
  const tw = norm(t.word);
  const okWord = c => {
    const cw = norm(c.word);
    if (cw === tw || antSet.has(cw)) return false;
    if (realList(c.tu_trai_nghia).map(norm).includes(tw)) return false; // c is itself an antonym of t
    if (realList(c.tu_dong_nghia).map(norm).some(s => antSet.has(s))) return false;
    return true;
  };
  for (const ant of ants.slice(0, 2)) {
    const opts = [];
    const seen = new Set([norm(ant), tw]);
    let synUsed = null;
    for (const s of shuffle(syns, rng)) { if (!seen.has(norm(s))) { opts.push(s); seen.add(norm(s)); synUsed = s; break; } }
    const need = 3 - opts.length;
    const d = pickDistractors({ word: ant }, [ctx.unitWords, ctx.bookWords], need, rng, c => okWord(c) && !seen.has(norm(c.word)));
    if (!d) continue;
    for (const x of d) { if (opts.length >= 3) break; if (!seen.has(norm(x.word))) { opts.push(x.word); seen.add(norm(x.word)); } }
    if (opts.length < 3) continue;
    const antInfo = ctx.dict.get(norm(ant));
    out.push({
      type: 'trai_nghia',
      word: t.word,
      question: `Từ nào TRÁI NGHĨA với "${t.word}" (${shortMeaning(t.nghia_tieng_viet)})?`,
      options: shuffle([ant, ...opts], rng),
      answer: ant,
      explanation: `"${ant}"${antInfo ? ` (${shortMeaning(antInfo.nghia_tieng_viet)})` : ''} trái nghĩa với "${t.word}" (${shortMeaning(t.nghia_tieng_viet)}).${synUsed ? ` "${synUsed}" là từ đồng nghĩa nên không chọn.` : ''}`
    });
  }
  return out;
}

function buildNghe(t, ctx, rng) {
  const tw = norm(t.word);
  const phrase = isPhrase(t.word);
  const cands = ctx.bookWords
    .filter(c => norm(c.word) !== tw && isPhrase(c.word) === phrase && norm(c.ipa) !== norm(t.ipa))
    .map(c => ({ c, d: levenshtein(norm(c.word), tw) + (norm(c.word)[0] === tw[0] ? 0 : 1.5) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 8)
    .map(x => x.c);
  const d = pickDistractors(t, [cands, ctx.unitWords, ctx.bookWords], 3, rng, c => isPhrase(c.word) === phrase || cands.length < 3);
  if (!d) return [];
  const near = d[0];
  const out = [];
  // Backup variant (used only when a unit runs short): listen, then choose the meaning.
  const tm = shortMeaning(t.nghia_tieng_viet);
  const dm = pickDistractors(t, [ctx.unitWords, ctx.bookWords], 3, rng,
    (c, chosen) => !isRelated(t, c) && distinctMeaning(tm, c, chosen));
  if (dm) {
    out.push({
      type: 'nghe_chon_tu',
      word: t.word,
      backup: true,
      question: 'Nghe phát âm và chọn nghĩa đúng của từ bạn nghe được.',
      audio_text: t.word,
      ipa: t.ipa || '',
      options: shuffle([tm, ...dm.map(x => shortMeaning(x.nghia_tieng_viet))], rng),
      answer: tm,
      explanation: `Từ được đọc là "${t.word}" ${t.ipa || ''}, nghĩa là "${tm}".`.replace(/\s+/g, ' ')
    });
  }
  return [{
    type: 'nghe_chon_tu',
    word: t.word,
    question: 'Nghe phát âm và chọn từ bạn nghe được.',
    audio_text: t.word,
    ipa: t.ipa || '',
    options: shuffle([t.word, ...d.map(x => x.word)], rng),
    answer: t.word,
    explanation: `Âm ${t.ipa || ''}${t.cach_doc_tieng_viet ? ` (đọc gần giống "${t.cach_doc_tieng_viet}")` : ''} là của "${t.word}" – ${shortMeaning(t.nghia_tieng_viet)}. Phân biệt với "${near.word}"${near.ipa ? ` ${near.ipa}` : ''}.`.replace(/\s+/g, ' ')
  }, ...out];
}

const BUILDERS = {
  chon_nghia: buildChonNghia,
  dien_tu: buildDienTu,
  ghep_collocation: buildCollocation,
  trai_nghia: buildTraiNghia,
  nghe_chon_tu: buildNghe
};

// ---------- per unit ----------
function dedupeWords(list) {
  const seen = new Set();
  return (list || []).filter(w => {
    if (!w?.word || !w.nghia_tieng_viet) return false;
    const k = norm(w.word);
    if (seen.has(k)) return false;
    seen.add(k); return true;
  });
}

function buildUnitExercises(unit, file, bookWords, dict, corpus) {
  const rng = makeRng(hashStr(`${file}#${unit.unit_number}#${unit.title}`));
  const unitWords = dedupeWords(unit.tu_vung);
  const ctx = { unitWords, bookWords, dict, corpus };

  const cands = {};
  for (const [type, fn] of Object.entries(BUILDERS)) {
    cands[type] = shuffle(unitWords.flatMap(w => fn(w, ctx, rng)), rng);
  }

  const used = new Map(); // word -> count
  const typeUsed = new Map(); // `${type}|${word}` -> count
  const picked = [];
  const pickedKeys = new Set();
  const takeOne = type => {
    const list = cands[type];
    if (!list.length) return false;
    let best = -1, bestScore = Infinity;
    for (let i = 0; i < list.length; i++) {
      const q = list[i];
      const score = (q.backup ? 10000 : 0) + (typeUsed.get(`${type}|${q.word}`) || 0) * 100 + (used.get(q.word) || 0);
      if (score < bestScore) { bestScore = score; best = i; }
    }
    const [q] = list.splice(best, 1);
    const key = q.type + '|' + q.question + '|' + (q.audio_text || '');
    if (pickedKeys.has(key)) return takeOne(type);
    pickedKeys.add(key);
    used.set(q.word, (used.get(q.word) || 0) + 1);
    typeUsed.set(`${type}|${q.word}`, (typeUsed.get(`${type}|${q.word}`) || 0) + 1);
    picked.push(q);
    return true;
  };

  for (const [type, n] of Object.entries(QUOTA)) for (let i = 0; i < n; i++) if (!takeOne(type)) break;
  // fill any shortfall (e.g. not enough antonyms) from the other types, round-robin
  const order = ['dien_tu', 'chon_nghia', 'ghep_collocation', 'nghe_chon_tu', 'trai_nghia'];
  let guard = 0;
  while (picked.length < TOTAL && guard++ < 1000) {
    let any = false;
    for (const type of order) { if (picked.length >= TOTAL) break; if (takeOne(type)) any = true; }
    if (!any) break;
  }

  return shuffle(picked, rng).map((q, i) => {
    const { word, backup, ...rest } = q;
    return { id: i + 1, type: rest.type, word, ...rest };
  });
}

// ---------- main ----------
const books = FILES.map(f => ({ file: f, path: path.join(DATA_DIR, `${f}_content.json`) }))
  .map(b => ({ ...b, data: JSON.parse(fs.readFileSync(b.path, 'utf8')) }));

const dict = new Map();
for (const b of books) for (const u of b.data) for (const w of u.tu_vung || []) if (w?.word && !dict.has(norm(w.word))) dict.set(norm(w.word), w);

const stats = {};
for (const b of books) {
  const bookWords = dedupeWords(b.data.flatMap(u => u.tu_vung || []));
  const corpus = b.data.flatMap(u => (u.tu_vung || []).flatMap(w => [...(w.collocations || []), ...(w.vi_du || []).map(v => v.en)])).map(norm).join(' | ');
  let short = 0;
  for (const u of b.data) {
    u.bai_tap = buildUnitExercises(u, b.file, bookWords, dict, corpus);
    if (u.bai_tap.length < TOTAL) { short++; console.warn(`  ${b.file} unit ${u.unit_number} "${u.title}": only ${u.bai_tap.length} questions`); }
    for (const q of u.bai_tap) stats[q.type] = (stats[q.type] || 0) + 1;
  }
  fs.writeFileSync(b.path, JSON.stringify(b.data, null, 2).replace(/\n/g, '\r\n'), 'utf8');
  console.log(`${b.file}: ${b.data.length} units, ${b.data.reduce((s, u) => s + u.bai_tap.length, 0)} questions${short ? `, ${short} unit(s) short` : ''}`);
}
console.log('By type:', stats);
