import { DB, state, getBook, getUnit, unitKey } from '../state.js';
import { escapeHtml, formatInlineCode, checkExercise } from '../utils.js';
import { renderQuestionInput } from './quiz.js';

export function renderSubmenu() {
  const wrongCount = Object.keys(state.progress.wrong).length;
  const historyCount = (state.progress.history || []).length;
  const activeBook = getBook();
  const quizCountInBook = activeBook ? activeBook.units.filter(u => Array.isArray(u.bai_tap) && u.bai_tap.length > 0).length : 0;

  return `
    <div class="quiz-header">
      <div>
        <h1 style="margin:0; font-size:clamp(1.25rem, 3vw, 1.55rem);">📚 Menu phụ</h1>
        <div style="color:var(--text-muted); font-size:0.9rem;">Ôn tập & thống kê nhanh.</div>
      </div>
      <button class="btn" onclick="goHome()">← Về Menu chính</button>
    </div>

    <div class="menu-grid">
      <button class="menu-tile" onclick="goReview()">
        <div class="menu-tile-head">
          <div class="menu-tile-icon">🔁</div>
          <span class="pill-count ${wrongCount === 0 ? 'zero' : ''}">${wrongCount}</span>
        </div>
        <div class="menu-tile-title">Ôn câu sai</div>
        <div class="menu-tile-desc">
          ${wrongCount ? `${wrongCount} câu cần luyện lại.` : 'Không có câu sai.'}
        </div>
      </button>

      <button class="menu-tile" onclick="startRandomQuiz()">
        <div class="menu-tile-head">
          <div class="menu-tile-icon">⚡</div>
          <span class="badge badge-indigo">${escapeHtml(activeBook ? activeBook.name : '')}</span>
        </div>
        <div class="menu-tile-title">Luyện nhanh ngẫu nhiên</div>
        <div class="menu-tile-desc">
          Làm ngẫu nhiên 1 trong ${quizCountInBook} Unit.
        </div>
      </button>

      <button class="menu-tile" onclick="openProgressModal()">
        <div class="menu-tile-head">
          <div class="menu-tile-icon">📊</div>
          <span class="badge badge-green">${historyCount} lượt</span>
        </div>
        <div class="menu-tile-title">Tiến độ & Lịch sử</div>
        <div class="menu-tile-desc">
          Xem điểm số và lịch sử làm bài.
        </div>
      </button>
    </div>

    <div class="card glass">
      <div class="section-title">📈 Tiến độ theo từng bộ sách</div>
      ${DB.books.map(b => {
        const total = b.units.length;
        const learned = b.units.filter(u => (state.progress.units[unitKey(b.id, u.unit_number)] || {}).learned).length;
        const pct = total ? Math.round((learned / total) * 100) : 0;
        return `
          <div class="example-row" style="flex-direction:column; align-items:stretch; gap:8px;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
              <div>
                <div class="example-en">${escapeHtml(b.name)} — ${escapeHtml(b.subtitle)}</div>
                <div class="example-vi">${learned} / ${total} Units đã học (${pct}%)</div>
              </div>
              <button class="btn btn-sm" onclick="openBook('${b.id}')">Mở sách →</button>
            </div>
            <div class="progress-bar" style="margin-bottom:0; height:8px;">
              <div class="progress-fill" style="width:${pct}%"></div>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

export function renderReview() {
  const items = Object.values(state.progress.wrong)
    .map(item => {
      const book = DB.books.find(b => b.id === item.bookId);
      if (!book) return null;
      const unit = getUnit(item.bookId, item.unitNumber);
      const ex = (unit?.bai_tap || []).find(e => e.id === item.exId);
      return ex ? { ...item, exercise: ex, bookName: book?.name || item.bookId, unitTitle: unit.title } : null;
    })
    .filter(Boolean)
    .sort((a, b) => b.addedAt - a.addedAt);
  return `
    <div class="quiz-header">
      <div>
        <h1 style="margin:0; font-size:clamp(1.25rem, 3vw, 1.55rem);">🔁 Ôn câu sai</h1>
        <div style="color:var(--text-muted); font-size:0.9rem;">Trả lời đúng để gỡ khỏi danh sách.</div>
      </div>
      <button class="btn" onclick="goSubmenu()">← Về Menu phụ</button>
    </div>

    ${!items.length ? `
      <div class="empty-state glass">
        <div style="font-size:2.2rem; margin-bottom:8px;">🎉</div>
        <div style="font-weight:700; font-size:1.1rem; color:var(--text);">Bạn không còn câu sai nào!</div>
        <p>Hãy tiếp tục làm thêm bài tập ở các Unit khác nhé.</p>
        <button class="btn btn-primary" onclick="goHome()">Khám phá các Unit</button>
      </div>
    ` : items.map((item, idx) => {
      const ex = item.exercise;
      const k = item.key;
      const checked = !!state.reviewChecked[k];
      const isOk = checked ? checkExercise(ex, state.reviewAnswers[k]) : false;
      const cardCls = 'question-card glass-card' + (checked ? (isOk ? ' correct' : ' wrong') : '');
      const showQuestionTop = !(ex.type === 'fill_in_blank' && ex.question.includes('___'));

      return `
        <div class="${cardCls}">
          <div class="q-meta">
            <span>#${idx + 1} • ${escapeHtml(item.bookName)} — Unit ${item.unitNumber}: ${escapeHtml(item.unitTitle)}</span>
            <button class="btn btn-sm" onclick="openLesson('${item.bookId}', ${item.unitNumber})">📖 Xem lý thuyết</button>
          </div>
          ${showQuestionTop ? `<div class="q-text">${escapeHtml(ex.question)}</div>` : ''}
          ${renderQuestionInput(ex, state.reviewAnswers[k], checked, 'setReview', k)}
          <div style="display:flex; gap:8px; margin-top:12px; flex-wrap:wrap;">
            ${!checked ? `
              <button class="btn btn-primary btn-sm" onclick="checkReviewItem('${escapeHtml(k)}')">Kiểm tra đáp án</button>
            ` : `
              ${isOk ? `<button class="btn btn-success btn-sm" onclick="removeWrongItem('${escapeHtml(k)}')">✓ Đã thuộc — Xóa khỏi danh sách</button>` : `<button class="btn btn-sm" onclick="state.reviewChecked['${escapeHtml(k)}']=false; render()">🔄 Thử lại</button>`}
            `}
          </div>
          ${checked ? `
            <div class="feedback-box">
              <div style="font-weight:800; color:${isOk ? 'var(--success)' : 'var(--danger)'}; margin-bottom:4px;">
                ${isOk ? '✓ Chính xác!' : '✗ Vẫn chưa đúng — Đáp án đúng: ' + escapeHtml(ex.answer)}
              </div>
              <div style="color:var(--text-muted);">${formatInlineCode(ex.explanation || '')}</div>
            </div>
          ` : ''}
        </div>
      `;
    }).join('')}
  `;
}

export function renderProgressView() {
  const history = state.progress.history || [];
  return `
    <div class="quiz-header">
      <h1 style="margin:0; font-size:clamp(1.25rem, 3vw, 1.55rem);">📊 Tiến độ & Lịch sử làm bài</h1>
      <button class="btn" onclick="goSubmenu()">← Về Menu phụ</button>
    </div>
    <div class="card glass">
      <div class="section-title">Quản lý dữ liệu tiến độ (localStorage)</div>
      <div style="display:flex; gap:10px; flex-wrap:wrap;">
        <button class="btn btn-danger-soft" onclick="resetProgress()">🗑️ Đặt lại toàn bộ tiến độ</button>
      </div>
    </div>
    <div class="card glass">
      <div class="section-title">Lịch sử làm bài gần đây</div>
      ${!history.length ? '<div style="color:var(--text-muted)">Chưa có lịch sử làm bài nào.</div>' : history.map(h => `
        <div class="example-row">
          <div>
            <div class="example-en">Unit ${h.unitNumber}: ${escapeHtml(h.title)}</div>
            <div class="example-vi">${new Date(h.at).toLocaleString('vi-VN')}</div>
          </div>
          <span class="badge ${h.score >= 80 ? 'badge-green' : 'badge-amber'}">${h.correct}/${h.total} (${h.score}%)</span>
        </div>
      `).join('')}
    </div>
  `;
}
