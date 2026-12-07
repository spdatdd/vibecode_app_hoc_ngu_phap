import { state, getBook, getUnit, unitKey } from '../state.js';
import { escapeHtml, formatInlineCode, formatExampleHighlight, stripHighlightMarkers } from '../utils.js';
import { renderExampleVisual, hasExampleVisual } from '../visuals.js?v=16';

export function renderLesson() {
  const book = getBook();
  const u = getUnit(book.id, state.activeUnitNum);
  if (!u) return '';
  const p = state.progress.units[unitKey(book.id, u.unit_number)] || {};
  const hasQuiz = Array.isArray(u.bai_tap) && u.bai_tap.length > 0;
  const idx = book.units.findIndex(x => x.unit_number === u.unit_number);
  const prevU = idx > 0 ? book.units[idx - 1] : null;
  const nextU = idx < book.units.length - 1 ? book.units[idx + 1] : null;

  return `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:16px;">
      <button class="btn" onclick="openBook('${book.id}')">← Quay lại danh sách</button>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button class="btn ${p.learned ? 'btn-success' : ''}" onclick="toggleLearned('${book.id}', ${u.unit_number})">
          ${p.learned ? '✓ Đã học xong' : '☐ Đánh dấu đã học'}
        </button>
        ${hasQuiz ? `<button class="btn btn-primary" onclick="openQuiz('${book.id}', ${u.unit_number})">✏️ Làm bài tập (${u.bai_tap.length} câu)</button>` : ''}
      </div>
    </div>

    <div class="card glass">
      <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin-bottom:6px;">
        <span class="unit-num">${escapeHtml(book.name)} • Unit ${u.unit_number}</span>
        <span class="unit-topic">${escapeHtml(u.nhom_chu_diem || '')}</span>
      </div>
      <h1 style="margin:6px 0 0; font-size:clamp(1.25rem, 3vw, 1.65rem); letter-spacing:-0.02em;">${escapeHtml(u.title)}</h1>
      ${u.ly_thuyet && u.ly_thuyet.tom_tat ? `<p style="margin:12px 0 0; color:var(--text);">${formatInlineCode(u.ly_thuyet.tom_tat)}</p>` : ''}
    </div>

    ${u.ly_thuyet && u.ly_thuyet.cac_y_chinh && u.ly_thuyet.cac_y_chinh.length ? `
      <div class="card glass">
        <div class="section-title">📖 Kiến thức chi tiết</div>
        ${u.ly_thuyet.cac_y_chinh.map((pt, i) => `
          <div class="theory-point">
            <div class="theory-point-title">${i + 1}. ${formatInlineCode(pt.noi_dung || '')}</div>
            ${pt.cong_thuc ? `<div class="formula-box">${formatInlineCode(pt.cong_thuc)}</div>` : ''}
            ${Array.isArray(pt.vi_du) && pt.vi_du.length ? (hasExampleVisual(book.id, u) ? `
              <div class="example-gallery">
                ${pt.vi_du.map(v => `
                  <div class="example-card">
                    ${renderExampleVisual(book.id, u, v)}
                    <div class="example-card-body">
                      <div class="example-en">${formatExampleHighlight(v.en, pt, u.title)}</div>
                      <div class="example-vi">${escapeHtml(v.vi)}</div>
                      <div style="margin-top:8px;">
                        <button class="btn btn-sm" onclick="speakText('${escapeHtml(stripHighlightMarkers(v.en)).replace(/'/g, "\\'")}')">🔊 Nghe</button>
                      </div>
                    </div>
                  </div>
                `).join('')}
              </div>
            ` : pt.vi_du.map(v => `
              <div class="example-row">
                <div>
                  <div class="example-en">${formatExampleHighlight(v.en, pt, u.title)}</div>
                  <div class="example-vi">${escapeHtml(v.vi)}</div>
                </div>
                <button class="btn btn-sm" onclick="speakText('${escapeHtml(stripHighlightMarkers(v.en)).replace(/'/g, "\\'")}')">🔊 Nghe</button>
              </div>
            `).join('')) : ''}
          </div>
        `).join('')}
      </div>
    ` : ''}

    ${u.ly_thuyet && u.ly_thuyet.cong_thuc && u.ly_thuyet.cong_thuc.length ? `
      <div class="card glass">
        <div class="section-title">📐 Công thức trọng tâm</div>
        ${u.ly_thuyet.cong_thuc.map(f => `<div class="formula-box">${formatInlineCode(f)}</div>`).join('')}
      </div>
    ` : ''}

    ${u.cac_diem_ngu_phap_chinh && u.cac_diem_ngu_phap_chinh.length ? `
      <div class="card glass">
        <div class="section-title">📌 Các điểm ngữ pháp chính</div>
        <ul class="list-clean">
          ${u.cac_diem_ngu_phap_chinh.map(pt => `<li>${formatInlineCode(pt)}</li>`).join('')}
        </ul>
      </div>
    ` : ''}

    ${u.ly_thuyet && u.ly_thuyet.luu_y && u.ly_thuyet.luu_y.length ? `
      <div class="card glass">
        <div class="section-title">⚠️ Lưu ý quan trọng</div>
        <ul class="list-clean">
          ${u.ly_thuyet.luu_y.map(n => `<li>${formatInlineCode(n)}</li>`).join('')}
        </ul>
      </div>
    ` : ''}

    ${u.ly_thuyet && u.ly_thuyet.mau_cau && u.ly_thuyet.mau_cau.length ? `
      <div class="card glass">
        <div class="section-title">💬 Mẫu câu ví dụ</div>
        ${u.ly_thuyet.mau_cau.map(m => `
          <div class="example-row">
            <div>
              <div class="example-en">${formatExampleHighlight(m.en, null, u.title)}</div>
              <div class="example-vi">${escapeHtml(m.vi)}</div>
            </div>
            <button class="btn btn-sm" onclick="speakText('${escapeHtml(stripHighlightMarkers(m.en)).replace(/'/g, "\\'")}')">🔊 Nghe</button>
          </div>
        `).join('')}
      </div>
    ` : ''}

    ${!hasQuiz ? `
      <div class="card glass" style="text-align:center; color:var(--text-muted);">
        Unit này chỉ có phần lý thuyết.
      </div>
    ` : ''}

    <div style="display:flex; justify-content:space-between; gap:10px; margin-top:20px;">
      ${prevU ? `<button class="btn" onclick="openLesson('${book.id}', ${prevU.unit_number})">← Unit ${prevU.unit_number}</button>` : '<div></div>'}
      ${nextU ? `<button class="btn" onclick="openLesson('${book.id}', ${nextU.unit_number})">Unit ${nextU.unit_number} →</button>` : '<div></div>'}
    </div>
  `;
}
