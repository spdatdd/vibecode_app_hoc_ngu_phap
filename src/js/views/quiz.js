import { state, getBook, getUnit, unitKey, wrongKey } from '../state.js';
import { escapeHtml, formatInlineCode, checkExercise } from '../utils.js';

export function renderQuestionInput(ex, ansVal, disabled, onChangeName, key) {
  if (ex.type === 'multiple_choice' || ex.type === 'find_error') {
    return `
      <div class="options-list">
        ${(ex.options || []).map(opt => {
          let cls = 'option-btn';
          if (disabled) {
            const isSelected = ansVal === opt;
            const optLetter = opt.split('.')[0].trim();
            const ansPrefix = String(ex.answer).split('.')[0].trim();
            const validLetters = ansPrefix.split('/').map(x => x.trim());
            const isRightOpt = ex.type === 'multiple_choice'
              ? opt === ex.answer
              : validLetters.includes(optLetter);
            if (isRightOpt) cls += ' is-correct';
            else if (isSelected && !isRightOpt) cls += ' is-wrong';
          } else if (ansVal === opt) {
            cls += ' selected';
          }
          return `
            <button type="button" class="${cls}" ${disabled ? 'disabled' : ''}
              onclick="${onChangeName}Option('${escapeHtml(key)}', '${escapeHtml(opt).replace(/'/g, "\\'")}', this)">
              ${escapeHtml(opt)}
            </button>
          `;
        }).join('')}
      </div>
    `;
  }

  if (ex.type === 'fill_in_blank') {
    const parts = ex.question.split(/_{3,}/);
    const blanksCount = Math.max(1, parts.length - 1);
    const vals = Array.isArray(ansVal) ? ansVal : (blanksCount === 1 ? [ansVal || ''] : Array(blanksCount).fill(''));
    const isOk = disabled ? checkExercise(ex, ansVal) : null;
    const inputCls = 'blank-input' + (disabled ? (isOk ? ' is-correct' : ' is-wrong') : '');

    if (parts.length > 1) {
      let html = '<div class="q-text" style="line-height:2.1;">';
      parts.forEach((p, idx) => {
        html += escapeHtml(p);
        if (idx < parts.length - 1) {
          html += `<input type="text" class="${inputCls}" ${disabled ? 'disabled' : ''}
            placeholder="điền..." value="${escapeHtml(vals[idx] || '')}"
            oninput="${onChangeName}Blank('${escapeHtml(key)}', ${idx}, this.value, ${blanksCount})" />`;
        }
      });
      html += '</div>';
      return html;
    }
    return `
      <input type="text" class="${inputCls}" ${disabled ? 'disabled' : ''}
        placeholder="Nhập đáp án..." value="${escapeHtml(vals[0] || '')}"
        oninput="${onChangeName}Blank('${escapeHtml(key)}', 0, this.value, 1)" />
    `;
  }
  return '';
}

export function updateQuizProgressBar() {
  const u = getUnit(state.bookId, state.activeUnitNum);
  if (!u || !u.bai_tap) return;
  const answered = u.bai_tap.filter(ex => {
    const v = state.quizAnswers[ex.id];
    if (Array.isArray(v)) return v.some(x => String(x || '').trim() !== '');
    return String(v || '').trim() !== '';
  }).length;
  const bar = document.getElementById('quizProgressFill');
  const txt = document.getElementById('quizAnsweredText');
  if (bar) bar.style.width = `${Math.round((answered / u.bai_tap.length) * 100)}%`;
  if (txt) txt.textContent = `${answered}/${u.bai_tap.length} câu đã trả lời`;
}

export function setQuizOption(key, val, btnEl, onFallbackRender) {
  state.quizAnswers[key] = val;
  if (btnEl && btnEl.parentElement) {
    const siblings = btnEl.parentElement.querySelectorAll('.option-btn');
    for (let i = 0; i < siblings.length; i++) siblings[i].classList.remove('selected');
    btnEl.classList.add('selected');
    updateQuizProgressBar();
    return;
  }
  if (onFallbackRender) onFallbackRender();
}

export function setQuizBlank(key, idx, val, total) {
  const arr = Array.isArray(state.quizAnswers[key]) ? [...state.quizAnswers[key]] : Array(total).fill('');
  arr[idx] = val;
  state.quizAnswers[key] = total === 1 ? arr[0] : arr;
  updateQuizProgressBar();
}

export function submitQuiz(onSaveAndRender) {
  const book = getBook();
  const u = getUnit(book.id, state.activeUnitNum);
  if (!u || !u.bai_tap) return;

  let correctCount = 0;
  u.bai_tap.forEach(ex => {
    const ok = checkExercise(ex, state.quizAnswers[ex.id]);
    const wk = wrongKey(book.id, u.unit_number, ex.id);
    if (ok) {
      correctCount++;
      if (state.progress.wrong[wk]) delete state.progress.wrong[wk];
    } else {
      state.progress.wrong[wk] = {
        key: wk,
        bookId: book.id,
        bookName: book.name,
        unitNumber: u.unit_number,
        unitTitle: u.title,
        exercise: ex,
        lastUserAnswer: state.quizAnswers[ex.id] || '',
        addedAt: Date.now()
      };
    }
  });

  const pct = Math.round((correctCount / u.bai_tap.length) * 100);
  const uk = unitKey(book.id, u.unit_number);
  const prev = state.progress.units[uk] || {};
  state.progress.units[uk] = {
    ...prev,
    learned: true,
    lastScore: pct,
    bestScore: Math.max(prev.bestScore || 0, pct),
    attempts: (prev.attempts || 0) + 1,
    updatedAt: Date.now()
  };
  state.progress.history.unshift({
    bookId: book.id,
    unitNumber: u.unit_number,
    title: u.title,
    score: pct,
    correct: correctCount,
    total: u.bai_tap.length,
    at: Date.now()
  });
  state.progress.history = state.progress.history.slice(0, 50);

  state.quizSubmitted = true;
  if (onSaveAndRender) onSaveAndRender();
  if (window.ThreeSpatial) window.ThreeSpatial.pulse(pct >= 70);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

export function renderQuiz() {
  const book = getBook();
  const u = getUnit(book.id, state.activeUnitNum);
  if (!u || !u.bai_tap) return '';

  const total = u.bai_tap.length;
  const answered = u.bai_tap.filter(ex => {
    const v = state.quizAnswers[ex.id];
    if (Array.isArray(v)) return v.some(x => String(x || '').trim() !== '');
    return String(v || '').trim() !== '';
  }).length;

  let correctCount = 0;
  if (state.quizSubmitted) {
    u.bai_tap.forEach(ex => { if (checkExercise(ex, state.quizAnswers[ex.id])) correctCount++; });
  }
  const pct = Math.round((correctCount / total) * 100);

  const typeLabel = {
    fill_in_blank: 'Điền vào chỗ trống',
    multiple_choice: 'Trắc nghiệm',
    find_error: 'Tìm lỗi sai'
  };

  return `
    <div class="quiz-header">
      <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
        <button class="btn" onclick="openLesson('${book.id}', ${u.unit_number})">← Xem lại lý thuyết</button>
        <button class="btn" onclick="openBook('${book.id}')">📚 Danh sách</button>
      </div>
      <div id="quizAnsweredText" style="font-weight:700; color:var(--text-muted);">
        ${answered}/${total} câu đã trả lời
      </div>
    </div>

    <div class="progress-bar"><div id="quizProgressFill" class="progress-fill" style="width:${Math.round((answered / total) * 100)}%"></div></div>

    ${state.quizSubmitted ? `
      <div class="score-banner">
        <div>
          <div style="font-size:0.9rem; opacity:0.9;">Kết quả Unit ${u.unit_number}: ${escapeHtml(u.title)}</div>
          <div class="score-big">${correctCount}/${total} câu đúng (${pct}%)</div>
          <div style="font-size:0.9rem; opacity:0.9;">
            ${correctCount < total ? 'Các câu làm sai đã được lưu vào mục "Ôn câu sai".' : 'Xuất sắc! Bạn đã trả lời đúng tất cả các câu.'}
          </div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button class="btn" style="color:#0f172a; background:rgba(255,255,255,0.92);" onclick="openQuiz('${book.id}', ${u.unit_number})">🔄 Làm lại</button>
          ${correctCount < total ? '<button class="btn" style="color:#0f172a; background:rgba(255,255,255,0.92);" onclick="goReview()">🔁 Ôn câu sai ngay</button>' : ''}
        </div>
      </div>
    ` : `
      <div class="card glass" style="padding:16px 20px;">
        <span class="unit-num">Unit ${u.unit_number}</span>
        <strong style="margin-left:8px; font-size:1.08rem;">${escapeHtml(u.title)}</strong>
      </div>
    `}

    ${u.bai_tap.map((ex, i) => {
      const isOk = state.quizSubmitted ? checkExercise(ex, state.quizAnswers[ex.id]) : null;
      const cardCls = 'question-card glass-card' + (state.quizSubmitted ? (isOk ? ' correct' : ' wrong') : '');
      const showQuestionTop = !(ex.type === 'fill_in_blank' && ex.question.includes('___'));
      return `
        <div class="${cardCls}">
          <div class="q-meta">
            <span>Câu ${i + 1} / ${total}</span>
            <span>${typeLabel[ex.type] || ex.type}</span>
          </div>
          ${showQuestionTop ? `<div class="q-text">${escapeHtml(ex.question)}</div>` : ''}
          ${renderQuestionInput(ex, state.quizAnswers[ex.id], state.quizSubmitted, 'setQuiz', ex.id)}
          ${state.quizSubmitted ? `
            <div class="feedback-box">
              <div style="font-weight:800; color:${isOk ? 'var(--success)' : 'var(--danger)'}; margin-bottom:4px;">
                ${isOk ? '✓ Chính xác!' : '✗ Chưa đúng — Đáp án đúng: ' + escapeHtml(ex.answer)}
              </div>
              <div style="color:var(--text-muted);">${formatInlineCode(ex.explanation || '')}</div>
            </div>
          ` : ''}
        </div>
      `;
    }).join('')}

    ${!state.quizSubmitted ? `
      <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:20px;">
        <button class="btn btn-primary" style="padding:12px 24px; font-size:1rem;" onclick="submitQuiz()">
          ✅ Nộp bài & Chấm điểm
        </button>
      </div>
    ` : ''}
  `;
}
