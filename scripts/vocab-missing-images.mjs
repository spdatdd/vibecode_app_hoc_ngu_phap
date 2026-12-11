#!/usr/bin/env node
// Kiểm tra & xuất danh sách từ vựng CHƯA có ảnh minh họa.
//
// Ảnh minh họa của app gồm 4 nguồn (xem src/js/views/vocab.js):
//   1. emoji hệ điều hành  → src/data/vocab-images.json
//   2. bộ icon miễn phí    → src/data/vocab-icons.json (+ src/assets/vocab-icons/)
//   3. icon SVG ChatGPT    → src/data/vocab-svg.json
//   4. cảnh SVG tự vẽ      → visuals.js renderWordScene (mood/* hoặc prop)
//
// Từ thuộc nguồn 1–3 coi như ĐÃ có ảnh. Số còn lại được phân loại:
//   "mood:<tên>" nếu nghĩa gợi cảm xúc (wordMood), "svg-prop" nếu có cảnh,
//   "none" nếu không có gì → đây chính là các từ CÒN THIẾU ảnh minh họa.
//
// Output:
//   work/vocab-missing-images.json   danh sách đầy đủ (kèm trường "current")
//   work/vocab-missing-images.csv    bản CSV dùng cho prompt ChatGPT
//
// Usage:
//   node scripts/vocab-missing-images.mjs          ghi lại 2 file + in thống kê
//   node scripts/vocab-missing-images.mjs --dry    chỉ in thống kê, không ghi
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = (p) => path.join(ROOT, p);
const readJson = (f, fallback) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : fallback);
const key = (w) => String(w || '').toLowerCase().trim();

const FILES = {
  db: P('src/data/vocab-db.json'),
  emoji: P('src/data/vocab-images.json'),
  icons: P('src/data/vocab-icons.json'),
  svg: P('src/data/vocab-svg.json'),
  outJson: P('work/vocab-missing-images.json'),
  outCsv: P('work/vocab-missing-images.csv')
};

// visuals.js đọc các biến browser toàn cục lúc import → tạo shim tối thiểu.
async function loadVisuals() {
  globalThis.window ??= globalThis;
  globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
  return import(pathToFileURL(P('src/js/visuals.js')).href);
}

function collect(token) {
  const db = readJson(FILES.db, []);
  const emoji = new Set(Object.keys(readJson(FILES.emoji, {})).map(key));
  const icons = new Set(Object.keys(readJson(FILES.icons, {})).map(key));
  const svg = new Set(Object.keys(readJson(FILES.svg, {})).map(key));
  const { wordMood, renderWordScene } = token;

  const seen = new Set();
  const rows = [];
  const stats = { emoji: 0, icon: 0, svg: 0, mood: 0, prop: 0, none: 0 };
  let id = 0;
  for (const u of db) for (const w of u.tu_vung || []) {
    const k = key(w.word);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    let current;
    if (emoji.has(k)) { stats.emoji++; continue; }
    if (icons.has(k)) { stats.icon++; continue; }
    if (svg.has(k)) { stats.svg++; continue; }
    const mood = wordMood(w);
    if (mood) { current = `mood:${mood}`; stats.mood++; }
    else if (renderWordScene(w, { thumb: true })) { current = 'svg-prop'; stats.prop++; }
    else { current = 'none'; stats.none++; }
    rows.push({
      id: ++id,
      book: u.book || '',
      unit: u.unit_number,
      unit_title: u.title || '',
      word: w.word,
      type: w.loai_tu || '',
      meaning: String(w.nghia_tieng_viet || '').replace(/\s+/g, ' '),
      example: String((w.vi_du || [])[0]?.en || '').replace(/\*\*/g, '').replace(/\s+/g, ' '),
      current
    });
  }
  return { rows, stats, total: seen.size };
}

const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
function toCsv(rows) {
  const head = 'id,book,unit,unit_title,word,type,meaning,example,current';
  return [head, ...rows.map((r) => [r.id, r.book, r.unit, r.unit_title, r.word, r.type, r.meaning, r.example, r.current].map(csvCell).join(','))].join('\r\n') + '\r\n';
}

function summarise(stats) {
  return Object.entries(stats).map(([k, v]) => `${k}=${v}`).join('  ');
}

const token = await loadVisuals();
const { rows, stats, total } = collect(token);

console.log(`Tổng số từ (không tính trùng): ${total}`);
console.log(`Đã có ảnh  : emoji=${stats.emoji}  icon=${stats.icon}  svg=${stats.svg}`);
console.log(`Cảnh tự vẽ : mood=${stats.mood}  prop=${stats.prop}`);
console.log(`THIẾU ẢNH  : none=${stats.none}`);

// Đối chiếu với snapshot cũ (nếu có) để biết tiến độ.
const prev = readJson(FILES.outJson, null);
if (Array.isArray(prev)) {
  const prevNone = new Set(prev.filter((r) => r.current === 'none').map((r) => key(r.word)));
  const nowNone = new Set(rows.filter((r) => r.current === 'none').map((r) => key(r.word)));
  const filled = [...prevNone].filter((w) => !nowNone.has(w));
  const stillNone = [...prevNone].filter((w) => nowNone.has(w));
  console.log(`\nSo với work/vocab-missing-images.json trước đó: none ${prevNone.size} → ${nowNone.size}` +
    ` (đã bổ sung ảnh: ${filled.length}, còn thiếu: ${stillNone.length}).`);
}

if (process.argv.includes('--dry')) {
  console.log('\n[dry] Không ghi file.');
} else {
  fs.mkdirSync(path.dirname(FILES.outJson), { recursive: true });
  fs.writeFileSync(FILES.outJson, JSON.stringify(rows, null, 1));
  fs.writeFileSync(FILES.outCsv, toCsv(rows));
  console.log(`\nĐã ghi ${path.relative(ROOT, FILES.outJson)} (${rows.length} dòng) và ${path.relative(ROOT, FILES.outCsv)}.`);
  console.log(`Danh sách CẦN tạo ảnh (current = none): ${stats.none} từ.`);
}
