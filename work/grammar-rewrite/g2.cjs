// Supervising ChatGPT on Grammar 2.
//   node g2.cjs list                    -> units still to do
//   node g2.cjs payload <u> [u...]      -> compact one-line text to type into ChatGPT
//   node g2.cjs save <file>             -> file = ChatGPT reply {"5":[...],"6":[...]}; stores g2/r_<u>.json,
//                                          runs the checker and logs failing questions to g2/fix_later.json
//   node g2.cjs merge <file...>          -> reply with fixed questions only; replaces them by id and rechecks
//   node g2.cjs build                   -> write g2/out_XX.json (+ batch copies) for `apply`
const fs = require('fs'), path = require('path'), cp = require('child_process');
const BOOK = process.env.BOOK || 'grammar_2', TAG = 'g' + BOOK.slice(-1);
const D = __dirname, OUT = path.join(D, TAG), TMP = path.join(D, 'g2tmp'), FIX = path.join(OUT, 'fix_later.json');
const TOOL = path.join(D, '../../scripts/grammar-rewrite-tool.mjs');
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(TMP, { recursive: true });
const units = [];
for (const f of fs.readdirSync(D).filter(f => /^batch_\d+\.json$/.test(f)).sort())
  for (const u of JSON.parse(fs.readFileSync(path.join(D, f)))) if (u.book === BOOK) units.push({ ...u, batch: f });
const unit = n => units.find(u => u.unit_number === +n) || (() => { throw new Error('no unit ' + n); })();
const [cmd, ...args] = process.argv.slice(2);

function saveUnit(n, items) {
  const u = unit(n);
  items = items.map(({ bad, ...it }) => it);
  fs.writeFileSync(path.join(OUT, `r_${n}.json`), JSON.stringify(items, null, 1));
  fs.writeFileSync(path.join(TMP, 'batch_99.json'), JSON.stringify([u]));
  fs.writeFileSync(path.join(TMP, 'out_99.json'), JSON.stringify([{ book: u.book, unit_number: u.unit_number, items }]));
  let out; try { out = cp.execFileSync('node', [TOOL, 'check', path.join(TMP, 'out_99.json')]).toString(); } catch (e) { out = e.stdout.toString(); }
  const probs = [];
  for (const line of out.split('\n')) { const m = line.match(/^grammar_\d u(\d+) q(\d+): (.*)$/); if (m) probs.push({ id: +m[2], problem: m[3].trim() }); }
  const m = out.match(/missing \d+: (.*)/); if (m) for (const k of m[1].split(', ')) if (/#\d+$/.test(k)) probs.push({ id: +k.split('#')[2], problem: 'missing' });
  for (const it of items) {   // extra supervision checks the validator does not cover
    if (it.type === 'find_error') {
      const [w, r] = String(it.answer).replace(/^[A-D]\.\s*/, '').split('->').map(s => s && s.trim());
      if (w && r && w === r) probs.push({ id: it.id, problem: 'find_error has no error (X -> X)' });
      if ((it.options || []).some(o => /^[A-D]\.\s*[.,!?]?$/.test(o))) probs.push({ id: it.id, problem: 'empty option' });
    }
  }
  const fix = fs.existsSync(FIX) ? JSON.parse(fs.readFileSync(FIX)) : [];
  const keep = fix.filter(f => f.unit !== +n);
  for (const p of probs) keep.push({ book: BOOK, unit: +n, ...p });
  fs.writeFileSync(FIX, JSON.stringify(keep, null, 1));
  console.log(`u${n}: ${items.length} saved, ${probs.length} to fix later` + (probs.length ? ' -> ' + probs.map(p => p.id + ' ' + p.problem).join('; ') : ''));
}

if (cmd === 'list') {
  const todo = units.filter(u => !fs.existsSync(path.join(OUT, `r_${u.unit_number}.json`)));
  const fix = fs.existsSync(FIX) ? JSON.parse(fs.readFileSync(FIX)).length : 0;
  console.log(`${units.length - todo.length}/${units.length} units done, ${fix} to fix later; next: ${todo.slice(0, 12).map(u => u.unit_number + '(' + u.items.length + ')').join(' ')}`);
} else if (cmd === 'payload') {
  console.log(args.map(n => 'Unit ' + n + ': ' + JSON.stringify(unit(n).items.map(({ id, type, question, options, answer, out_of_scope }) =>
    ({ id, type, question, ...(options ? { options } : {}), answer, bad: out_of_scope })))).join(' '));
} else if (cmd === 'save') {
  const txt = fs.readFileSync(args[0], 'utf8');
  const obj = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1));
  for (const [n, items] of Object.entries(obj)) saveUnit(n, items);
} else if (cmd === 'merge') {   // reply with only the fixed questions: replace them by id
  for (const f of args) {
    const txt = fs.readFileSync(f, 'utf8');
    const obj = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1));
    for (const [n, items] of Object.entries(obj)) {
      const cur = JSON.parse(fs.readFileSync(path.join(OUT, `r_${n}.json`)));
      for (const it of items) { const i = cur.findIndex(x => x.id === it.id); if (i >= 0) { const { problem, ...clean } = it; cur[i] = clean; } }
      saveUnit(n, cur);
    }
  }
} else if (cmd === 'build') {
  const byBatch = {};
  for (const u of units) {
    const r = path.join(OUT, `r_${u.unit_number}.json`);
    if (fs.existsSync(r)) (byBatch[u.batch] ||= []).push({ book: u.book, unit_number: u.unit_number, items: JSON.parse(fs.readFileSync(r)) });
  }
  for (const [f, data] of Object.entries(byBatch)) {
    fs.copyFileSync(path.join(D, f), path.join(OUT, f));
    fs.writeFileSync(path.join(OUT, f.replace('batch_', 'out_')), JSON.stringify(data, null, 1));
  }
  console.log('built', Object.keys(byBatch).join(' '));
} else console.log('usage: list | payload <u...> | save <file> | build');
