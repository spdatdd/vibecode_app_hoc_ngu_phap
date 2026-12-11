// Writes prompts/prompt_NN.txt (4 units each) for every Grammar 2 unit not done yet.
const fs = require('fs'), path = require('path'), cp = require('child_process');
const BOOK = process.env.BOOK || 'grammar_2', TAG = 'g' + BOOK.slice(-1);
const D = __dirname, P = path.join(D, TAG === 'g2' ? 'prompts' : 'prompts-' + TAG); fs.mkdirSync(P, { recursive: true }); fs.mkdirSync(path.join(D, TAG === 'g2' ? 'replies' : 'replies-' + TAG), { recursive: true });
const RULES = fs.readFileSync(path.join(D, TAG === 'g2' ? 'prompt-rules.txt' : 'prompt-rules-' + TAG + '.txt'), 'utf8').trim();
const todo = [];
for (const f of fs.readdirSync(D).filter(f => /^batch_\d+\.json$/.test(f)).sort())
  for (const u of JSON.parse(fs.readFileSync(path.join(D, f)))) if (u.book === BOOK && !fs.existsSync(path.join(D, TAG, `r_${u.unit_number}.json`))) todo.push(u.unit_number);
let k = 0;
for (let i = 0; i < todo.length; i += +(process.env.PER || 4)) {
  const us = todo.slice(i, i + +(process.env.PER || 4));
  const data = cp.execFileSync('node', [path.join(D, 'g2.cjs'), 'payload', ...us.map(String)]).toString().trim();
  const fmt = '{' + us.map(u => `"${u}":[...]`).join(',') + '}';
  fs.writeFileSync(path.join(P, `prompt_${String(++k).padStart(2, '0')}.txt`), `${RULES}\n\nTrả về MỘT khối code json dạng ${fmt}.\n\n${data}\n`);
}
console.log(`${k} prompt files for ${todo.length} units: ${todo[0]}..${todo.at(-1)}`);
