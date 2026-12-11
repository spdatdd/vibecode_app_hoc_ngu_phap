import { VOCAB_UNITS, VOCAB_IMAGES, VOCAB_SVG, VOCAB_ICONS, state } from '../state.js';
import { escapeHtml } from '../utils.js';
import { formatVocabExample } from '../vocab-highlight.js';
import { renderWordScene } from '../visuals.js';

// Ảnh minh họa từ vựng (0 byte tải về, 0 token khi chạy):
//  1. emoji của hệ điều hành từ vocab-images.json: { "word": "chính phụ1 phụ2" } — glyph đầu to, các glyph sau nhỏ;
//  2. hình từ bộ icon miễn phí Mulberry / Fluent Emoji (vocab-icons.json → src/assets/vocab-icons/, scripts/vocab-icons.mjs);
//  3. icon SVG do ChatGPT viết code (vocab-svg.json, đã lọc an toàn bởi scripts/vocab-svg.mjs);
//  4. còn lại → cảnh SVG vẽ bằng engine của phần grammar (visuals.js) từ câu ví dụ + nghĩa của từ.
export function renderWordVisual(w, size = '') {
  const word = typeof w === 'string' ? w : w?.word;
  const raw = VOCAB_IMAGES[word] ?? VOCAB_IMAGES[String(word || '').toLowerCase()];
  if (!raw) {
    const file = VOCAB_ICONS[String(word || '').toLowerCase().trim()];
    if (file && /^[\w.-]+\.svg$/.test(file)) {
      return `<div class="word-visual is-icon ${size}" aria-hidden="true"><img src="./src/assets/vocab-icons/${file}" alt="" loading="lazy" decoding="async"></div>`;
    }
    const icon = VOCAB_SVG[String(word || '').toLowerCase().trim()];
    if (icon) return `<div class="word-visual is-icon ${size}" aria-hidden="true"><svg viewBox="0 0 100 100">${icon}</svg></div>`;
    if (!w || typeof w === 'string') return '';
    const scene = renderWordScene(w, { thumb: size !== 'is-large' });
    return scene ? `<div class="word-visual is-scene ${size}" aria-hidden="true">${scene}</div>` : '';
  }
  const [main, ...rest] = String(raw).trim().split(/\s+/);
  return `<div class="word-visual ${size}" aria-hidden="true"><span class="wv-main">${escapeHtml(main)}</span>${
    rest.length ? `<span class="wv-sub">${rest.map(escapeHtml).join('')}</span>` : ''
  }</div>`;
}

export function vocabUnitId(u, idx) {
  return `${u.book || 'Custom'}:${u.unit_number}:${idx}`;
}

export function vocabWordKey(u, word) {
  return `${u.book || 'Custom'}:${u.unit_number}:${String(word || '').toLowerCase().trim()}`;
}

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function yesterdayKey() {
  const d = new Date(Date.now() - 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function recordVocabStreak() {
  if (!state.progress.vocab) {
    state.progress.vocab = { words: {}, unitsDone: {}, history: [], streak: { count: 0, lastDate: '' } };
  }
  const s = state.progress.vocab.streak;
  const today = todayKey();
  if (s.lastDate === today) return false;
  s.count = s.lastDate === yesterdayKey() ? (s.count || 0) + 1 : 1;
  s.lastDate = today;
  return true;
}

export function getDueVocabWords() {
  const now = Date.now();
  const wordsMap = state.progress.vocab?.words || {};
  const list = [];
  VOCAB_UNITS.forEach((u, uIdx) => {
    (u.tu_vung || []).forEach((w, wIdx) => {
      const k = vocabWordKey(u, w.word);
      const rec = wordsMap[k];
      if (rec && rec.nextReviewAt <= now) {
        list.push({ u, uIdx, w, wIdx, k, rec });
      }
    });
  });
  list.sort((a, b) => (a.rec.nextReviewAt || 0) - (b.rec.nextReviewAt || 0));
  return list;
}

export function rateVocabWordSRS(wordKey, level) {
  if (!state.progress.vocab) {
    state.progress.vocab = { words: {}, unitsDone: {}, history: [], streak: { count: 0, lastDate: '' } };
  }
  const now = Date.now();
  const cur = state.progress.vocab.words[wordKey] || { reps: 0, intervalMins: 0 };
  let intervalMins = 10;
  let reps = cur.reps || 0;
  let mastered = false;

  if (level === 'hard') {
    intervalMins = 10;
    reps = 0;
    mastered = false;
  } else if (level === 'medium') {
    reps += 1;
    intervalMins = reps === 1 ? 1440 : reps === 2 ? 4320 : Math.min(30240, (cur.intervalMins || 1440) * 2);
    mastered = reps >= 2;
  } else {
    reps += 1;
    intervalMins = reps === 1 ? 5760 : Math.min(43200, (cur.intervalMins || 5760) * 2.5);
    mastered = true;
  }

  state.progress.vocab.words[wordKey] = {
    level,
    reps,
    intervalMins,
    mastered,
    lastReviewedAt: now,
    nextReviewAt: now + intervalMins * 60 * 1000
  };
  recordVocabStreak();
}

function formatIntervalLabel(mins) {
  if (!mins) return 'Chưa ôn';
  if (mins < 60) return `${mins} phút`;
  if (mins < 1440) return `${Math.round(mins / 60)} giờ`;
  return `${Math.round(mins / 1440)} ngày`;
}

export const VOCAB_EXERCISE_LABELS = {
  chon_nghia: 'Chọn nghĩa đúng',
  dien_tu: 'Điền từ',
  ghep_collocation: 'Ghép collocation',
  trai_nghia: 'Từ trái nghĩa',
  nghe_chon_tu: 'Nghe & chọn'
};

// Prepared exercises stored in the unit (`bai_tap`), shown in a new random order each time.
function buildFromBaiTap(u) {
  const byWord = new Map((u.tu_vung || []).map(w => [String(w.word || '').toLowerCase(), w]));
  const list = u.bai_tap
    .filter(q => q && q.question && q.answer && Array.isArray(q.options) && q.options.length)
    .map(q => ({
      id: `bt_${q.id}`,
      type: q.type,
      prompt: q.question,
      options: q.options,
      answer: q.answer,
      hintVi: q.hint || '',
      audio: q.audio_text || '',
      ipa: q.ipa || '',
      explanation: q.explanation || '',
      item: byWord.get(String(q.word || '').toLowerCase()) || null
    }));
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export function buildVocabQuiz(u) {
  if (Array.isArray(u.bai_tap) && u.bai_tap.length) {
    const prepared = buildFromBaiTap(u);
    if (prepared.length) return prepared;
  }
  const words = (u.tu_vung || []).filter(w => w.word && w.nghia_tieng_viet);
  const pool = words.length >= 4
    ? words
    : VOCAB_UNITS.slice(0, 6).flatMap(x => x.tu_vung || []).filter(w => w.word && w.nghia_tieng_viet);
  const questions = [];

  words.forEach((item, idx) => {
    const distractors = pool
      .filter(x => x.word !== item.word)
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);

    const escaped = item.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp(`\\b${escaped}\\b`, 'i');
    const exWithWord = (item.vi_du || []).find(v => rx.test(v.en));

    if (idx % 3 === 2 && exWithWord) {
      questions.push({
        id: `vq_${idx}`,
        type: 'fill',
        prompt: exWithWord.en.replace(rx, '_____'),
        hintVi: exWithWord.vi,
        answer: item.word,
        item
      });
    } else if (idx % 2 === 0) {
      const opts = [item.nghia_tieng_viet, ...distractors.map(d => d.nghia_tieng_viet)].sort(() => Math.random() - 0.5);
      questions.push({
        id: `vq_${idx}`,
        type: 'mc_en_vi',
        prompt: `Nghĩa của từ "${item.word}" là gì?`,
        options: opts,
        answer: item.nghia_tieng_viet,
        item
      });
    } else {
      const opts = [item.word, ...distractors.map(d => d.word)].sort(() => Math.random() - 0.5);
      questions.push({
        id: `vq_${idx}`,
        type: 'mc_vi_en',
        prompt: `Từ tiếng Anh nào có nghĩa: "${item.nghia_tieng_viet}"?`,
        options: opts,
        answer: item.word,
        item
      });
    }
  });
  return questions.slice(0, 12);
}

export function renderVocabSections() {
  const q = state.vocabSearch.trim().toLowerCase();
  const filtered = [];
  VOCAB_UNITS.forEach((u, idx) => {
    if (state.vocabBookFilter !== 'all' && (u.book || 'Custom') !== state.vocabBookFilter) return;
    const topic = u.nhom_chu_de || 'Chung';
    if (state.vocabTopicFilter !== 'all' && topic !== state.vocabTopicFilter) return;

    let matchedWords = [];
    if (q) {
      const hay = `unit ${u.unit_number} ${u.title} ${topic}`.toLowerCase();
      matchedWords = (u.tu_vung || []).filter(w =>
        (w.word || '').toLowerCase().includes(q) || (w.nghia_tieng_viet || '').toLowerCase().includes(q)
      );
      if (!hay.includes(q) && !matchedWords.length) return;
    }
    filtered.push({ u, idx, topic, matchedWords });
  });

  if (!filtered.length) {
    return '<div class="empty-state glass">Không tìm thấy Unit hoặc từ vựng phù hợp.</div>';
  }

  const limit = state.vocabLimit || 24;
  const visible = filtered.slice(0, limit);
  const groups = new Map();
  for (const item of visible) {
    if (!groups.has(item.topic)) groups.set(item.topic, []);
    groups.get(item.topic).push(item);
  }

  const wordsMap = state.progress.vocab?.words || {};
  const unitsDone = state.progress.vocab?.unitsDone || {};
  let html = '';

  for (const [topic, items] of groups.entries()) {
    html += `
      <section class="topic-section">
        <div class="topic-header">
          <div class="topic-title">📂 ${escapeHtml(topic)} <span class="badge badge-indigo">${items.length} Units</span></div>
        </div>
        <div class="unit-grid">
          ${items.map(({ u, idx, matchedWords }) => {
            const words = u.tu_vung || [];
            const masteredInUnit = words.filter(w => wordsMap[vocabWordKey(u, w.word)]?.mastered).length;
            const bestScore = unitsDone[vocabUnitId(u, idx)]?.bestScore;
            return `
              <div class="unit-card glass-card">
                <div>
                  <div class="unit-head">
                    <span class="unit-num">Unit ${u.unit_number}</span>
                    <span class="unit-topic">${escapeHtml(u.book || 'Custom')}</span>
                  </div>
                  <div class="unit-title">${escapeHtml(u.title)}</div>
                  <div class="unit-badges">
                    <span class="badge badge-indigo">${words.length} từ</span>
                    ${masteredInUnit ? `<span class="badge badge-green">Thuộc ${masteredInUnit}/${words.length}</span>` : ''}
                    ${typeof bestScore === 'number' ? `<span class="badge badge-amber">Điểm: ${bestScore}%</span>` : ''}
                  </div>
                  ${matchedWords.length ? `
                    <div class="detail-chips" style="margin-top:8px;">
                      ${matchedWords.slice(0, 3).map(mw => `<span class="chip">${escapeHtml(mw.word)}</span>`).join('')}
                    </div>
                  ` : ''}
                </div>
                <div class="unit-actions">
                  <button class="btn btn-sm" onclick="openVocabUnit(${idx})">📖 Học từ</button>
                  <button class="btn btn-sm btn-primary" onclick="openVocabFlashcards(${idx})">🗂️ Flashcard</button>
                  <button class="btn btn-sm" onclick="openVocabQuiz(${idx})">✏️ Bài tập</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>
    `;
  }

  if (visible.length < filtered.length) {
    html += `
      <div style="text-align:center; margin-top:14px;">
        <button class="btn" onclick="state.vocabLimit += 24; renderVocabSectionsOnly();">
          Xem thêm (${visible.length}/${filtered.length} Units) ↓
        </button>
      </div>
    `;
  }
  return html;
}

export function renderVocabSectionsOnly() {
  const el = document.getElementById('vocabSectionsContainer');
  if (el) el.innerHTML = renderVocabSections();
}

export function renderVocabHome() {
  if (state.vocabLoading) {
    return '<div class="empty-state glass">Đang tải dữ liệu 362 Unit từ vựng...</div>';
  }
  if (!VOCAB_UNITS.length) {
    return '<div class="empty-state glass">Chưa có dữ liệu từ vựng.</div>';
  }

  const books = ['all', ...new Set(VOCAB_UNITS.map(u => u.book || 'Custom'))];
  const topics = ['all', ...new Set(
    VOCAB_UNITS.filter(u => state.vocabBookFilter === 'all' || (u.book || 'Custom') === state.vocabBookFilter)
      .map(u => u.nhom_chu_de || 'Chung')
  )];

  let totalWords = 0;
  VOCAB_UNITS.forEach(u => totalWords += (u.tu_vung || []).length);
  const vData = state.progress.vocab || { words: {}, unitsDone: {}, history: [], streak: { count: 0 } };
  const masteredCount = Object.values(vData.words || {}).filter(w => w.mastered).length;
  const dueCount = getDueVocabWords().length;
  const streakCount = vData.streak?.count || 0;
  const avgScore = vData.history?.length
    ? Math.round(vData.history.reduce((s, h) => s + h.score, 0) / vData.history.length)
    : 0;

  return `
    <div class="stats-grid" style="grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));">
      <div class="stat-card glass">
        <div class="stat-label">Từ đã thuộc</div>
        <div class="stat-value">${masteredCount} <span style="font-size:0.9rem;color:var(--text-muted)">/ ${totalWords}</span></div>
        <div class="stat-sub">Tổng ${VOCAB_UNITS.length} Units</div>
      </div>
      <div class="stat-card glass">
        <div class="stat-label">Cần ôn (SRS)</div>
        <div class="stat-value" style="color:${dueCount ? 'var(--danger)' : 'var(--success)'}">${dueCount}</div>
        <div class="stat-sub">${dueCount ? `<button class="btn btn-sm" style="margin-top:4px;" onclick="openVocabSrs()">🔁 Ôn ngay</button>` : 'Đã ôn hết hôm nay'}</div>
      </div>
      <div class="stat-card glass">
        <div class="stat-label">Chuỗi ngày học</div>
        <div class="stat-value">🔥 ${streakCount}</div>
        <div class="stat-sub">Ngày liên tiếp</div>
      </div>
      <div class="stat-card glass">
        <div class="stat-label">Điểm TB bài tập</div>
        <div class="stat-value">${avgScore}%</div>
        <div class="stat-sub">${vData.history?.length || 0} lượt làm bài</div>
      </div>
    </div>

    <div class="book-pills">
      ${books.map(b => `
        <button class="btn btn-sm ${state.vocabBookFilter === b ? 'btn-primary' : ''}"
          onclick="state.vocabBookFilter='${escapeHtml(b)}'; state.vocabTopicFilter='all'; state.vocabLimit=24; render()">
          ${b === 'all' ? 'Tất cả bộ sách' : escapeHtml(b)}
        </button>
      `).join('')}
    </div>

    <div class="toolbar glass">
      <input class="input search-input" type="search"
        placeholder="Tìm từ vựng, nghĩa tiếng Việt, hoặc tên Unit (vd: routine, family)..."
        value="${escapeHtml(state.vocabSearch)}"
        oninput="debouncedVocabSearch(this.value)" />
      <select class="select" onchange="state.vocabTopicFilter=this.value; state.vocabLimit=24; render()">
        ${topics.map(t => `<option value="${escapeHtml(t)}" ${state.vocabTopicFilter === t ? 'selected' : ''}>${t === 'all' ? 'Tất cả chủ đề' : escapeHtml(t)}</option>`).join('')}
      </select>
    </div>

    <div id="vocabSectionsContainer">${renderVocabSections()}</div>
  `;
}

export function renderVocabUnit() {
  const idx = state.vocabActiveUnitIdx;
  const u = VOCAB_UNITS[idx];
  if (!u) return '';
  const words = u.tu_vung || [];
  const wordsMap = state.progress.vocab?.words || {};

  return `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
      <button class="btn" onclick="goHome()">← Danh sách từ vựng</button>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button class="btn btn-primary" onclick="openVocabFlashcards(${idx})">🗂️ Học Flashcard</button>
        <button class="btn" onclick="openVocabQuiz(${idx})">✏️ Làm bài tập</button>
      </div>
    </div>

    <div class="card glass">
      <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-bottom:6px;">
        <span class="unit-num">${escapeHtml(u.book || 'Custom')} • Unit ${u.unit_number}</span>
        <span class="unit-topic">${escapeHtml(u.nhom_chu_de || 'Chung')}</span>
      </div>
      <h1 style="margin:6px 0 0; font-size:clamp(1.25rem, 3vw, 1.65rem);">${escapeHtml(u.title)}</h1>
    </div>

    <div class="word-list">
      ${words.map((w, wIdx) => {
        const k = vocabWordKey(u, w.word);
        const rec = wordsMap[k];
        const isOpen = state.vocabExpandedWordIdx === wIdx;
        return `
          <div class="word-card glass-card" onclick="toggleVocabWordDetail(${wIdx})">
            <div class="word-row">
            ${renderWordVisual(w)}
            <div class="word-body">
            <div class="word-top">
              <div class="word-main">
                <span class="word-en">${escapeHtml(w.word)}</span>
                ${w.ipa ? `<span class="word-ipa">${escapeHtml(w.ipa)}</span>` : ''}
                ${w.loai_tu ? `<span class="word-pos">${escapeHtml(w.loai_tu)}</span>` : ''}
                ${rec?.mastered ? '<span class="badge badge-green">✓ Đã thuộc</span>' : rec ? `<span class="badge badge-amber">Ôn lại sau ${formatIntervalLabel(rec.intervalMins)}</span>` : ''}
              </div>
              <button type="button" class="btn btn-sm" onclick="event.stopPropagation(); speakText('${escapeHtml(w.word).replace(/'/g, "\\'")}')">🔊 Nghe</button>
            </div>
            <div class="word-vi-short">${escapeHtml(w.nghia_tieng_viet)}</div>
            </div>
            </div>

            ${isOpen ? `
              <div class="word-details" onclick="event.stopPropagation()">
                ${w.cach_doc_tieng_viet ? `<div><strong>Cách đọc:</strong> ${escapeHtml(w.cach_doc_tieng_viet)} ${w.dem_duoc ? '• ' + escapeHtml(w.dem_duoc) : ''}</div>` : ''}
                ${(w.collocations && w.collocations.length) ? `
                  <div>
                    <strong>Collocations:</strong>
                    <div class="detail-chips" style="margin-top:4px;">
                      ${w.collocations.map(c => `<span class="chip">${escapeHtml(c)}</span>`).join('')}
                    </div>
                  </div>
                ` : ''}
                ${(w.tu_dong_nghia && w.tu_dong_nghia.length && w.tu_dong_nghia[0] !== 'không có') ? `
                  <div><strong>Đồng nghĩa:</strong> ${w.tu_dong_nghia.map(escapeHtml).join(', ')}</div>
                ` : ''}
                ${(w.tu_trai_nghia && w.tu_trai_nghia.length && w.tu_trai_nghia[0] !== 'không có') ? `
                  <div><strong>Trái nghĩa:</strong> ${w.tu_trai_nghia.map(escapeHtml).join(', ')}</div>
                ` : ''}
                ${(w.vi_du && w.vi_du.length) ? w.vi_du.map(v => `
                  <div class="ex-box">
                    <div>
                      <div style="font-weight:700;">${formatVocabExample(v.en, w.word)}</div>
                      <div style="color:var(--text-muted);font-size:0.84rem;">${escapeHtml(v.vi)}</div>
                    </div>
                    <button type="button" class="btn btn-sm" onclick="speakText('${escapeHtml(v.en).replace(/'/g, "\\'")}')">🔊</button>
                  </div>
                `).join('') : ''}
                <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:4px;">
                  <button type="button" class="btn btn-sm btn-danger-soft" onclick="rateVocabWord('${escapeHtml(k)}', 'hard')">Khó (10p)</button>
                  <button type="button" class="btn btn-sm" onclick="rateVocabWord('${escapeHtml(k)}', 'medium')">Vừa (1 ngày)</button>
                  <button type="button" class="btn btn-sm btn-success" onclick="rateVocabWord('${escapeHtml(k)}', 'easy')">Dễ (4 ngày)</button>
                </div>
              </div>
            ` : ''}
          </div>
        `;
      }).join('')}
    </div>

    ${u.tip ? `<div class="card glass" style="margin-top:16px;"><strong>💡 Mẹo ghi nhớ:</strong> ${escapeHtml(u.tip)}</div>` : ''}
    ${(u.common_mistakes && u.common_mistakes.length) ? `
      <div class="card glass">
        <strong>⚠️ Lỗi thường gặp:</strong>
        <ul class="list-clean" style="margin-top:8px;">
          ${u.common_mistakes.map(m => `<li>${escapeHtml(typeof m === 'string' ? m : JSON.stringify(m))}</li>`).join('')}
        </ul>
      </div>
    ` : ''}
  `;
}

export function renderVocabFlashcardOrSrs() {
  const isSrs = state.view === 'vocab-srs';
  const queue = state.fcQueue;

  if (!queue.length) {
    return `
      <div class="empty-state glass">
        <div style="font-size:2.2rem;margin-bottom:8px;">🎉</div>
        <div style="font-weight:800;font-size:1.1rem;color:var(--text);">${isSrs ? 'Không còn từ nào đến hạn ôn tập!' : 'Unit này chưa có từ vựng.'}</div>
        <p>Hãy học thêm Unit mới hoặc quay lại sau nhé.</p>
        <button class="btn btn-primary" onclick="goHome()">Về danh sách</button>
      </div>
    `;
  }

  const cur = queue[state.fcIndex] || queue[0];
  const w = cur.w;
  const pct = Math.round(((state.fcIndex + 1) / queue.length) * 100);

  const frontHtml = !state.fcReverse
    ? `
      <div class="badge badge-indigo">${escapeHtml(w.loai_tu || 'vocab')}</div>
      ${renderWordVisual(w, 'is-large')}
      <div class="flash-word">${escapeHtml(w.word)}</div>
      ${w.ipa ? `<div class="word-ipa" style="font-size:1.05rem;">${escapeHtml(w.ipa)}</div>` : ''}
      <button type="button" class="btn btn-sm" onclick="event.stopPropagation(); speakText('${escapeHtml(w.word).replace(/'/g, "\\'")}')">🔊 Nghe</button>
      <div style="font-size:0.8rem;color:var(--text-muted);margin-top:8px;">Chạm để lật mặt sau</div>
    `
    : `
      <div class="badge badge-indigo">Việt → Anh</div>
      <div style="font-size:1.35rem;font-weight:800;">${escapeHtml(w.nghia_tieng_viet)}</div>
      ${w.loai_tu ? `<div class="word-pos">${escapeHtml(w.loai_tu)}</div>` : ''}
      <div style="font-size:0.8rem;color:var(--text-muted);margin-top:8px;">Chạm để xem từ tiếng Anh</div>
    `;

  const backHtml = !state.fcReverse
    ? `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <strong style="font-size:1.15rem;">${escapeHtml(w.word)}</strong>
        <button type="button" class="btn btn-sm" onclick="event.stopPropagation(); speakText('${escapeHtml(w.word).replace(/'/g, "\\'")}')">🔊</button>
      </div>
      <div style="font-size:1.05rem;font-weight:700;color:var(--primary);">${escapeHtml(w.nghia_tieng_viet)}</div>
      ${(w.collocations && w.collocations.length) ? `<div class="detail-chips">${w.collocations.slice(0, 3).map(c => `<span class="chip">${escapeHtml(c)}</span>`).join('')}</div>` : ''}
      ${(w.vi_du || []).slice(0, 2).map(v => `
        <div class="ex-box" onclick="event.stopPropagation()">
          <div>
            <div style="font-weight:700;font-size:0.88rem;">${formatVocabExample(v.en, w.word)}</div>
            <div style="color:var(--text-muted);font-size:0.82rem;">${escapeHtml(v.vi)}</div>
          </div>
          <button type="button" class="btn btn-sm" onclick="speakText('${escapeHtml(v.en).replace(/'/g, "\\'")}')">🔊</button>
        </div>
      `).join('')}
    `
    : `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <strong style="font-size:1.35rem;color:var(--primary);">${escapeHtml(w.word)}</strong>
        <button type="button" class="btn btn-sm" onclick="event.stopPropagation(); speakText('${escapeHtml(w.word).replace(/'/g, "\\'")}')">🔊</button>
      </div>
      ${w.ipa ? `<div class="word-ipa">${escapeHtml(w.ipa)}</div>` : ''}
      ${(w.vi_du || []).slice(0, 2).map(v => `
        <div class="ex-box" onclick="event.stopPropagation()">
          <div>
            <div style="font-weight:700;font-size:0.88rem;">${formatVocabExample(v.en, w.word)}</div>
            <div style="color:var(--text-muted);font-size:0.82rem;">${escapeHtml(v.vi)}</div>
          </div>
          <button type="button" class="btn btn-sm" onclick="speakText('${escapeHtml(v.en).replace(/'/g, "\\'")}')">🔊</button>
        </div>
      `).join('')}
    `;

  return `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
      <button class="btn" onclick="${isSrs ? 'goSubmenu()' : 'openVocabUnit(' + state.vocabActiveUnitIdx + ')'}">← Quay lại</button>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
        <button class="btn btn-sm ${state.fcReverse ? 'btn-active-pill' : ''}" onclick="state.fcReverse=!state.fcReverse; state.fcFlipped=false; render()">
          🔄 ${state.fcReverse ? 'Việt → Anh' : 'Anh → Việt'}
        </button>
        <span style="font-weight:700;color:var(--text-muted);font-size:0.88rem;">${state.fcIndex + 1} / ${queue.length}</span>
      </div>
    </div>

    <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>

    <div class="flashcard-stage">
      <div class="flashcard ${state.fcFlipped ? 'flipped' : ''}" onclick="state.fcFlipped=!state.fcFlipped; render()">
        <div class="flash-face glass">${frontHtml}</div>
        <div class="flash-face flash-back glass">${backHtml}</div>
      </div>
    </div>

    <div class="srs-bar">
      <button class="btn btn-danger-soft" onclick="rateCurrentFlashcard('hard')"><span>😓 Khó</span><small>10 phút</small></button>
      <button class="btn" onclick="rateCurrentFlashcard('medium')"><span>🙂 Vừa</span><small>1 ngày</small></button>
      <button class="btn btn-success" onclick="rateCurrentFlashcard('easy')"><span>😎 Dễ</span><small>4 ngày</small></button>
    </div>

    <div style="display:flex;justify-content:center;gap:10px;margin-top:12px;">
      <button class="btn btn-sm" ${state.fcIndex === 0 ? 'disabled' : ''} onclick="state.fcIndex--; state.fcFlipped=false; render()">← Thẻ trước</button>
      <button class="btn btn-sm" ${state.fcIndex >= queue.length - 1 ? 'disabled' : ''} onclick="state.fcIndex++; state.fcFlipped=false; render()">Thẻ sau →</button>
    </div>
  `;
}

export function renderVocabQuiz() {
  const idx = state.vocabActiveUnitIdx;
  const u = VOCAB_UNITS[idx];
  if (!u) return '';
  const qs = state.vQuizQuestions;
  let correct = 0;
  if (state.vQuizSubmitted) {
    qs.forEach(q => {
      if (String(state.vQuizAnswers[q.id] || '').trim().toLowerCase() === String(q.answer || '').trim().toLowerCase()) correct++;
    });
  }
  const pct = qs.length ? Math.round((correct / qs.length) * 100) : 0;

  return `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:14px;">
      <button class="btn" onclick="openVocabUnit(${idx})">← Quay lại Unit</button>
      <span style="font-weight:700;color:var(--text-muted);">${qs.length} câu hỏi • ${escapeHtml(u.title)}</span>
    </div>

    ${state.vQuizSubmitted ? `
      <div class="score-banner">
        <div>
          <div style="font-size:0.9rem;opacity:0.9;">Kết quả Từ vựng Unit ${u.unit_number}</div>
          <div class="score-big">${correct}/${qs.length} câu đúng (${pct}%)</div>
        </div>
        <div style="display:flex;gap:8px;">
          <button class="btn" style="background:#fff;color:#0f172a;" onclick="openVocabQuiz(${idx})">🔄 Làm bài mới</button>
          <button class="btn" style="background:rgba(255,255,255,0.2);color:#fff;" onclick="openVocabUnit(${idx})">📖 Ôn lại từ</button>
        </div>
      </div>
    ` : ''}

    ${qs.map((q, i) => {
      const userVal = state.vQuizAnswers[q.id] || '';
      const isOk = state.vQuizSubmitted && userVal.trim().toLowerCase() === String(q.answer).trim().toLowerCase();
      const cls = 'question-card glass-card' + (state.vQuizSubmitted ? (isOk ? ' correct' : ' wrong') : '');
      return `
        <div class="${cls}">
          <div class="q-meta"><span>Câu ${i + 1} / ${qs.length}</span>${VOCAB_EXERCISE_LABELS[q.type] ? `<span>${VOCAB_EXERCISE_LABELS[q.type]}</span>` : ''}</div>
          <div class="q-text">${escapeHtml(q.prompt)}</div>
          ${q.audio ? `
            <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;">
              <button type="button" class="btn btn-sm" onclick="speakText('${escapeHtml(q.audio).replace(/'/g, "\\'")}')">🔊 Nghe phát âm</button>
              ${state.vQuizSubmitted && q.ipa ? `<span style="color:var(--text-muted);">${escapeHtml(q.ipa)}</span>` : ''}
            </div>
          ` : ''}
          ${q.hintVi ? `<div style="font-size:0.85rem;color:var(--text-muted);margin-bottom:8px;">Gợi ý: ${escapeHtml(q.hintVi)}</div>` : ''}
          ${q.type === 'fill' ? `
            <input class="input" style="width:100%;max-width:280px;" type="text"
              placeholder="Nhập từ tiếng Anh..." ${state.vQuizSubmitted ? 'disabled' : ''}
              value="${escapeHtml(userVal)}" oninput="state.vQuizAnswers['${q.id}']=this.value" />
          ` : `
            <div class="options-list">
              ${q.options.map(opt => {
                let oCls = 'option-btn';
                if (state.vQuizSubmitted) {
                  if (opt === q.answer) oCls += ' is-correct';
                  else if (userVal === opt) oCls += ' is-wrong';
                } else if (userVal === opt) {
                  oCls += ' selected';
                }
                return `<button type="button" class="${oCls}" ${state.vQuizSubmitted ? 'disabled' : ''} onclick="setVocabQuizAnswer('${q.id}', '${escapeHtml(opt).replace(/'/g, "\\'")}')">${escapeHtml(opt)}</button>`;
              }).join('')}
            </div>
          `}
          ${state.vQuizSubmitted ? `
            <div class="feedback-box">
              <strong style="color:${isOk ? 'var(--success)' : 'var(--danger)'};">${isOk ? '✓ Chính xác!' : '✗ Đáp án đúng: ' + escapeHtml(q.answer)}</strong>
              ${q.explanation ? `<div style="margin-top:4px;">${escapeHtml(q.explanation)}</div>` : ''}
              ${q.item ? `
                <div style="margin-top:4px;color:var(--text-muted);">
                  <strong>${escapeHtml(q.item.word)}</strong> ${escapeHtml(q.item.ipa || '')} (${escapeHtml(q.item.loai_tu || '')}): ${escapeHtml(q.item.nghia_tieng_viet)}
                </div>
              ` : ''}
            </div>
          ` : ''}
        </div>
      `;
    }).join('')}

    ${!state.vQuizSubmitted ? `
      <div style="display:flex;justify-content:flex-end;margin-top:14px;">
        <button class="btn btn-primary" onclick="submitVocabQuiz()">✅ Nộp bài & Chấm điểm ngay</button>
      </div>
    ` : ''}
  `;
}
