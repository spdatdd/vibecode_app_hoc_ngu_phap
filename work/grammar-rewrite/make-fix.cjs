// Filters false alarms out of g2/fix_later.json and writes prompts/fix_NN.txt for ChatGPT.
const fs = require('fs'), path = require('path'), D = __dirname;
const fix = JSON.parse(fs.readFileSync(path.join(D, 'g2/fix_later.json')));
const get = (u, id) => JSON.parse(fs.readFileSync(path.join(D, `g2/r_${u}.json`))).find(x => x.id === id);
const real = [], dropped = [];
for (const f of fix) {
  const it = get(f.unit, f.id);
  if (!it) { real.push({ ...f, it: null }); continue; }
  const m = f.problem.match(/^out-of-scope words: (.*)$/);
  if (m) {
    const wrong = it.type === 'find_error' ? String(it.answer).split('->')[0].toLowerCase() : '';
    const left = m[1].split(', ').filter(w =>
      !/^(trong|sau|sang|chia|câu|cho|của|với|và)$/.test(w) &&              // Vietnamese instruction words
      !(wrong && wrong.includes(w)) &&                                       // the deliberate wrong form
      !new RegExp(`(^|[^A-Za-z])${w[0].toUpperCase()}${w.slice(1)}\\b`).test(it.question.replace(/^\W*\w+/, ''))); // proper noun
    if (!left.length) { dropped.push(f); continue; }
    real.push({ ...f, problem: 'bad words: ' + left.join(', '), it });
  } else real.push({ ...f, it });
}
fs.writeFileSync(path.join(D, 'g2/fix_later.json'), JSON.stringify(real.map(({ it, ...f }) => f), null, 1));
const RULES = fs.readFileSync(path.join(D, 'prompt-rules.txt'), 'utf8').trim();
let k = 0;
for (let i = 0; i < real.length; i += 40) {
  const chunk = real.slice(i, i + 40);
  const byUnit = {};
  for (const f of chunk) (byUnit[f.unit] ||= []).push({ ...f.it, problem: f.problem });
  fs.writeFileSync(path.join(D, `prompts/fix_${String(++k).padStart(2, '0')}.txt`),
    `${RULES}\n\nĐây là các câu đã viết lại nhưng còn lỗi (trường "problem"; "bad words" = từ không được dùng, "find_error has no error" = câu tìm lỗi không còn lỗi sai). Sửa từng câu theo quy tắc trên, bỏ trường "problem". Trả về MỘT khối code json dạng {"unit":[câu,...]} giống cấu trúc đầu vào.\n\n${JSON.stringify(byUnit)}\n`);
}
console.log(`real ${real.length}, dropped ${dropped.length} false alarms, ${k} fix prompt files`);
