#!/usr/bin/env node
// Review page for icon-set pictures.  npm run review:icons  →  http://localhost:8773
// Every click is saved to scripts/data/vocab-icons-manual.json and the app files
// (src/data/vocab-icons.json + src/assets/vocab-icons/) are rebuilt at once.
import fs from 'node:fs';
import { createServer } from 'node:http';
import { PATHS, loadIcons, cleanIcon, apply } from './vocab-icons.mjs';

const PORT = Number(process.env.PORT) || 8773;
if (!fs.existsSync(PATHS.review)) { console.error('Run "npm run icons:vocab" first.'); process.exit(1); }
const review = JSON.parse(fs.readFileSync(PATHS.review, 'utf8'));
const known = new Set(review.rows.map((r) => r.word));
const icons = loadIcons();
let manual = fs.existsSync(PATHS.manual) ? JSON.parse(fs.readFileSync(PATHS.manual, 'utf8')) : {};

const send = (res, code, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
};

const PAGE = `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Duyệt hình từ vựng (Mulberry / Fluent)</title>
<style>
body{font:14px system-ui,sans-serif;margin:0;background:#f3f4f6;color:#111827}
header{position:sticky;top:0;background:#fff;border-bottom:1px solid #e5e7eb;padding:10px 14px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;z-index:2}
header button,header input{font:inherit;padding:6px 10px;border:1px solid #d1d5db;border-radius:8px;background:#fff}
header button.on{background:#2563eb;color:#fff;border-color:#2563eb}
#grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px;padding:12px}
.card{background:#fff;border-radius:12px;padding:10px;border:2px solid transparent}
.card.manual{border-color:#a7f3d0}
.top{display:flex;gap:10px;align-items:center}
.main{width:84px;height:84px;flex:none;border-radius:10px;background:#f9fafb;display:grid;place-items:center;font-size:12px;color:#9ca3af;text-align:center}
.main img{width:76px;height:76px}
.w{font-weight:700;font-size:15px}.vi{color:#4b5563}.meta{color:#9ca3af;font-size:12px}
.cands{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}
.cands button{width:46px;height:46px;padding:2px;border:2px solid #e5e7eb;border-radius:8px;background:#fff;cursor:pointer}
.cands button.sel{border-color:#2563eb}
.cands img{width:38px;height:38px}
.acts{display:flex;gap:6px;margin-top:8px}
.acts button{font:inherit;font-size:12px;padding:4px 8px;border:1px solid #d1d5db;border-radius:6px;background:#fff;cursor:pointer}
#more{margin:0 12px 30px;padding:10px;width:calc(100% - 24px);font:inherit}
</style>
<header>
 <button data-f="auto" class="on">Đã chọn tự động</button>
 <button data-f="cand">Chưa có hình (có gợi ý)</button>
 <button data-f="manual">Đã sửa tay</button>
 <input id="q" placeholder="Tìm từ…">
 <span id="count"></span>
</header>
<div id="grid"></div><button id="more">Xem thêm</button>
<script>
let D, filter='auto', shown=0;
const img=(id)=>'<img loading="lazy" alt="" src="/icon/'+encodeURIComponent(id)+'">';
const esc=(s)=>String(s).replace(/[&<>"]/g,(c)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const cur=(r)=>r.word in D.manual?D.manual[r.word]:r.auto;
function list(){const q=document.getElementById('q').value.trim().toLowerCase();
 return D.rows.filter((r)=>(!q||r.word.toLowerCase().includes(q)||r.vi.toLowerCase().includes(q))&&(q||(filter==='manual'?r.word in D.manual:filter==='auto'?r.auto&&!(r.word in D.manual):!r.auto&&!(r.word in D.manual))));}
function card(r){const c=cur(r);const name=c?(D.icons[c]||['?'])[0]:'';
 return '<div class="card'+(r.word in D.manual?' manual':'')+'" data-w="'+esc(r.word)+'"><div class="top"><div class="main">'+(c?img(c):'không có hình')+'</div><div><div class="w">'+esc(r.word)+'</div><div class="vi">'+esc(r.vi)+'</div><div class="meta">'+esc(r.pos)+' · '+esc(name)+(r.method?' · '+r.method+' '+r.score:'')+'</div></div></div>'
 +'<div class="cands">'+r.cands.map(([id,s])=>'<button title="'+esc((D.icons[id]||[''])[0])+' '+s+'" data-id="'+esc(id)+'" class="'+(id===c?'sel':'')+'">'+img(id)+'</button>').join('')+'</div>'
 +'<div class="acts"><button data-id="">Không dùng hình</button>'+(r.word in D.manual?'<button data-reset>Về tự động</button>':'')+'</div></div>';}
function render(reset){const L=list();if(reset){shown=0;grid.innerHTML='';}
 grid.insertAdjacentHTML('beforeend',L.slice(shown,shown+60).map(card).join(''));shown=Math.min(shown+60,L.length);
 count.textContent=L.length+' từ';more.style.display=shown<L.length?'':'none';}
grid.addEventListener('click',async(e)=>{const b=e.target.closest('button');if(!b)return;const el=b.closest('.card');const word=el.dataset.w;
 const id=b.hasAttribute('data-reset')?null:b.dataset.id;
 const res=await fetch('/api/set',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({word,id})}).then((r)=>r.json());
 if(res.error)return alert(res.error);D.manual=res.manual;const r=D.rows.find((x)=>x.word===word);el.outerHTML=card(r);});
document.querySelectorAll('header [data-f]').forEach((b)=>b.onclick=()=>{filter=b.dataset.f;document.querySelectorAll('header [data-f]').forEach((x)=>x.classList.toggle('on',x===b));render(true);});
q.oninput=()=>render(true);more.onclick=()=>render(false);
fetch('/api/data').then((r)=>r.json()).then((d)=>{D=d;render(true);});
</script></html>`;

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    if (req.method === 'GET' && url.pathname === '/') return send(res, 200, PAGE, 'text/html; charset=utf-8');
    if (req.method === 'GET' && url.pathname === '/api/data') return send(res, 200, { rows: review.rows, icons: review.icons, manual });
    if (req.method === 'GET' && url.pathname.startsWith('/icon/')) {
      const icon = icons.get(decodeURIComponent(url.pathname.slice(6)));
      const svg = icon && cleanIcon(icon);
      return svg ? send(res, 200, svg, 'image/svg+xml') : send(res, 404, { error: 'no icon' });
    }
    if (req.method === 'POST' && url.pathname === '/api/set') {
      let raw = '';
      for await (const chunk of req) { raw += chunk; if (raw.length > 10000) throw new Error('too large'); }
      const { word, id } = JSON.parse(raw);
      if (!known.has(word)) return send(res, 400, { error: 'unknown word' });
      if (id === null) delete manual[word];
      else if (id === '' || (typeof id === 'string' && icons.has(id))) manual[word] = id;
      else return send(res, 400, { error: 'bad icon id' });
      const sorted = Object.fromEntries(Object.entries(manual).sort(([a], [b]) => a.localeCompare(b)));
      fs.writeFileSync(PATHS.manual, JSON.stringify(sorted, null, 2) + '\n');
      apply(review, manual);
      return send(res, 200, { ok: true, manual });
    }
    send(res, 404, { error: 'not found' });
  } catch (e) {
    send(res, 500, { error: String(e.message || e) });
  }
}).listen(PORT, '127.0.0.1', () => {
  console.log(`Icon review → http://localhost:${PORT}`);
  console.log('Every click saves scripts/data/vocab-icons-manual.json and rebuilds the app files. Ctrl+C to stop.');
});
