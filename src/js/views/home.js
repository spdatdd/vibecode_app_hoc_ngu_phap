import { DB, state, getBook, unitKey } from '../state.js';
import { escapeHtml } from '../utils.js';
import { renderVocabHome } from './vocab.js';

export const UNITS_BATCH_SIZE = 18;
let unitObserver = null;

function buildWrongByUnit(bookId) {
  const wrongByUnit = Object.create(null);
  for (const w of Object.values(state.progress.wrong)) {
    if (w.bookId === bookId) {
      wrongByUnit[w.unitNumber] = (wrongByUnit[w.unitNumber] || 0) + 1;
    }
  }
  return wrongByUnit;
}

function renderUnitCard(book, u, wrongByUnit) {
  const p = state.progress.units[unitKey(book.id, u.unit_number)] || {};
  const hasQuiz = Array.isArray(u.bai_tap) && u.bai_tap.length > 0;
  const wrongInUnit = wrongByUnit[u.unit_number] || 0;
  return `
    <div class="unit-card glass-card">
      <div>
        <div class="unit-head">
          <span class="unit-num">Unit ${u.unit_number}</span>
          <span class="unit-topic" title="${escapeHtml(u.nhom_chu_diem || 'Grammar')}">${escapeHtml(u.nhom_chu_diem || 'Grammar')}</span>
        </div>
        <div class="unit-title">${escapeHtml(u.title)}</div>
        <div class="unit-badges">
          ${p.learned ? '<span class="badge badge-green">✓ Đã học</span>' : ''}
          ${hasQuiz ? `<span class="badge badge-indigo">${u.bai_tap.length} câu bài tập</span>` : ''}
          ${typeof p.bestScore === 'number' ? `<span class="badge badge-amber">Điểm cao nhất: ${p.bestScore}%</span>` : ''}
          ${wrongInUnit ? `<span class="badge badge-red">${wrongInUnit} câu sai</span>` : ''}
        </div>
      </div>
      <div class="unit-actions">
        <button class="btn" onclick="openLesson('${book.id}', ${u.unit_number})">📖 Học</button>
        ${hasQuiz ? `<button class="btn btn-primary" onclick="openQuiz('${book.id}', ${u.unit_number})">✏️ Làm bài</button>` : ''}
      </div>
    </div>
  `;
}

export function renderUnitGrid(book, units) {
  if (!units.length) {
    return '<div class="empty-state glass">Không tìm thấy Unit nào phù hợp bộ lọc hiện tại.</div>';
  }
  const wrongByUnit = buildWrongByUnit(book.id);
  const limit = state.unitLimit || UNITS_BATCH_SIZE;
  state.unitLimit = limit;
  const visibleUnits = units.slice(0, limit);
  const hasMore = visibleUnits.length < units.length;

  return `
    <div class="unit-grid" id="unitGrid">
      ${visibleUnits.map(u => renderUnitCard(book, u, wrongByUnit)).join('')}
    </div>
    ${hasMore ? `<div id="unitLoadSentinel" class="unit-load-sentinel">Đang hiển thị ${visibleUnits.length} / ${units.length} Unit • Cuộn xuống để tải thêm...</div>` : ''}
  `;
}

export function getFilteredUnits(book) {
  const q = state.search.trim().toLowerCase();
  return book.units.filter(u => {
    if (state.topicFilter !== 'all' && u.nhom_chu_diem !== state.topicFilter) return false;
    const p = state.progress.units[unitKey(book.id, u.unit_number)] || {};
    if (state.statusFilter === 'has_quiz' && (!u.bai_tap || !u.bai_tap.length)) return false;
    if (state.statusFilter === 'learned' && !p.learned) return false;
    if (state.statusFilter === 'unlearned' && p.learned) return false;
    if (q) {
      const hay = `unit ${u.unit_number} ${u.title} ${u.nhom_chu_diem || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function disconnectUnitInfiniteScroll() {
  if (unitObserver) {
    unitObserver.disconnect();
    unitObserver = null;
  }
}

export function appendMoreUnits() {
  if (state.view !== 'book') return;
  const book = getBook();
  const grid = document.getElementById('unitGrid');
  const sentinel = document.getElementById('unitLoadSentinel');
  if (!book || !grid) return;

  const units = getFilteredUnits(book);
  const prevLimit = state.unitLimit || UNITS_BATCH_SIZE;
  const nextLimit = Math.min(units.length, prevLimit + UNITS_BATCH_SIZE);

  if (nextLimit <= prevLimit) {
    if (sentinel) sentinel.remove();
    disconnectUnitInfiniteScroll();
    return;
  }

  const wrongByUnit = buildWrongByUnit(book.id);
  const nextHtml = units
    .slice(prevLimit, nextLimit)
    .map(u => renderUnitCard(book, u, wrongByUnit))
    .join('');

  grid.insertAdjacentHTML('beforeend', nextHtml);
  state.unitLimit = nextLimit;

  if (nextLimit >= units.length) {
    if (sentinel) sentinel.remove();
    disconnectUnitInfiniteScroll();
  } else if (sentinel) {
    sentinel.textContent = `Đang hiển thị ${nextLimit} / ${units.length} Unit • Cuộn xuống để tải thêm...`;
    const rect = sentinel.getBoundingClientRect();
    if (rect.top <= window.innerHeight + 320) {
      requestAnimationFrame(appendMoreUnits);
    }
  }
}

export function setupUnitInfiniteScroll() {
  disconnectUnitInfiniteScroll();
  const sentinel = document.getElementById('unitLoadSentinel');
  if (!sentinel) return;

  if (!('IntersectionObserver' in window)) {
    sentinel.innerHTML = '<button class="btn" onclick="appendMoreUnits()">Tải thêm Unit</button>';
    return;
  }

  unitObserver = new IntersectionObserver(
    entries => {
      if (entries.some(e => e.isIntersecting)) {
        appendMoreUnits();
      }
    },
    { rootMargin: '320px 0px' }
  );
  unitObserver.observe(sentinel);
}

export function renderUnitGridOnly(resetLimit = false) {
  if (resetLimit) state.unitLimit = UNITS_BATCH_SIZE;
  const book = getBook();
  if (!book) return;
  const el = document.getElementById('unitGridContainer');
  if (el) el.innerHTML = renderUnitGrid(book, getFilteredUnits(book));
  setupUnitInfiniteScroll();
}

export function renderHome() {
  if (!DB.books.length) return '<div class="empty-state glass">Đang tải dữ liệu...</div>';

  const totalUnitsAll = DB.books.reduce((s, b) => s + b.units.length, 0);
  const learnedCount = Object.values(state.progress.units).filter(u => u.learned).length;
  const unlearnedCount = Math.max(0, totalUnitsAll - learnedCount);
  const masteryPct = totalUnitsAll ? Math.round((learnedCount / totalUnitsAll) * 100) : 0;
  const quizzedUnits = Object.values(state.progress.units).filter(u => typeof u.bestScore === 'number');
  const quizzedCount = quizzedUnits.length;
  const avgScore = quizzedCount
    ? Math.round(quizzedUnits.reduce((s, u) => s + u.bestScore, 0) / quizzedCount)
    : 0;
  const wrongCount = Object.keys(state.progress.wrong).length;

  // SVG Donut math (r = 50 -> circumference ~ 314.16)
  const R = 50;
  const C = 2 * Math.PI * R;
  const learnedArc = totalUnitsAll ? (learnedCount / totalUnitsAll) * C : 0;
  const quizzedArc = totalUnitsAll ? (quizzedCount / totalUnitsAll) * C : 0;

  const recentHistory = (state.progress.history || []).slice(0, 8).reverse();

  const modeSwitcher = `
    <div class="mode-switcher-wrap">
      <div class="segmented-pill mode-switcher" role="tablist" aria-label="Chế độ học">
        <button type="button" role="tab" aria-selected="${state.homeMode === 'grammar'}"
          class="${state.homeMode === 'grammar' ? 'active' : ''}" onclick="switchHomeMode('grammar')">📘 Ngữ pháp</button>
        <button type="button" role="tab" aria-selected="${state.homeMode === 'vocab'}"
          class="${state.homeMode === 'vocab' ? 'active' : ''}" onclick="switchHomeMode('vocab')">📗 Từ vựng</button>
      </div>
    </div>
  `;

  if (state.homeMode === 'vocab') {
    return modeSwitcher + renderVocabHome();
  }

  return modeSwitcher + `
    <section class="spatial-hero glass">
      <div>
        <div class="hero-badge">✦ Ngữ pháp Trọng tâm</div>
        <h1 class="hero-title">Không gian học Ngữ pháp Tiếng Anh</h1>
        <p class="hero-desc">Chọn bộ sách bên dưới để bắt đầu học.</p>
      </div>
      <div class="hero-3d-widget">
        <div style="width:88px;height:88px;border-radius:22px;background:var(--primary-soft);display:grid;place-items:center;font-size:2.2rem;">🎓</div>
        <div class="hero-3d-meta">
          <div class="hero-3d-label">Mức độ hoàn thành</div>
          <div class="hero-3d-pct">${masteryPct}%</div>
          <div class="hero-3d-sub">${learnedCount} / ${totalUnitsAll} Units đã học</div>
        </div>
      </div>
    </section>

    <div class="charts-grid">
      <div class="chart-card glass">
        <div class="chart-head">
          <div>
            <div class="chart-title">🎯 Mức độ hoàn thành</div>
            <div class="chart-sub">Tổng ${totalUnitsAll} Units</div>
          </div>
          <span class="badge badge-indigo">${masteryPct}% hoàn thành</span>
        </div>

        <div class="donut-wrap">
          <svg class="donut-svg" viewBox="0 0 124 124" role="img" aria-label="Biểu đồ tròn mức độ hoàn thành ${masteryPct}%">
            <defs>
              <linearGradient id="gradLearned" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="var(--primary)"/>
                <stop offset="100%" stop-color="var(--primary-2)"/>
              </linearGradient>
            </defs>
            <circle cx="62" cy="62" r="${R}" fill="none" stroke="rgba(148,163,184,0.22)" stroke-width="14" />
            <circle cx="62" cy="62" r="${R}" fill="none" stroke="url(#gradLearned)" stroke-width="14"
              stroke-linecap="round"
              stroke-dasharray="${learnedArc.toFixed(2)} ${C.toFixed(2)}"
              transform="rotate(-90 62 62)" />
            <circle cx="62" cy="62" r="35" fill="none" stroke="rgba(34,197,94,0.2)" stroke-width="6" />
            <circle cx="62" cy="62" r="35" fill="none" stroke="var(--success)" stroke-width="6"
              stroke-linecap="round"
              stroke-dasharray="${(quizzedArc * 0.7).toFixed(2)} ${(2 * Math.PI * 35).toFixed(2)}"
              transform="rotate(-90 62 62)" />
            <text x="62" y="59" text-anchor="middle" fill="var(--text)" font-size="20" font-weight="800">${masteryPct}%</text>
            <text x="62" y="75" text-anchor="middle" fill="var(--text-muted)" font-size="10" font-weight="600">${learnedCount}/${totalUnitsAll}</text>
          </svg>

          <div class="donut-legend">
            <div class="legend-row">
              <span class="legend-label"><span class="legend-dot" style="background:var(--primary)"></span>Đã học lý thuyết</span>
              <span class="legend-val">${learnedCount}</span>
            </div>
            <div class="legend-row">
              <span class="legend-label"><span class="legend-dot" style="background:var(--success)"></span>Đã làm bài tập</span>
              <span class="legend-val">${quizzedCount}</span>
            </div>
            <div class="legend-row">
              <span class="legend-label"><span class="legend-dot" style="background:rgba(148,163,184,0.5)"></span>Chưa học</span>
              <span class="legend-val">${unlearnedCount}</span>
            </div>
            <div class="legend-row">
              <span class="legend-label"><span class="legend-dot" style="background:var(--danger)"></span>Câu sai cần ôn</span>
              <span class="legend-val" style="color:${wrongCount ? 'var(--danger)' : 'var(--success)'}">${wrongCount}</span>
            </div>
          </div>
        </div>
      </div>

      <div class="chart-card glass">
        <div class="chart-head">
          <div>
            <div class="chart-title">📊 Tiến độ & Điểm gần đây</div>
            <div class="chart-sub">TB: ${avgScore}% • ${quizzedCount} Unit đã làm</div>
          </div>
        </div>

        <div class="bar-chart-list">
          ${DB.books.map(b => {
            const total = b.units.length;
            const learned = b.units.filter(u => (state.progress.units[unitKey(b.id, u.unit_number)] || {}).learned).length;
            const pct = total ? Math.round((learned / total) * 100) : 0;
            return `
              <div>
                <div class="bar-item-head">
                  <span>${escapeHtml(b.name)}</span>
                  <span style="color:var(--text-muted); font-variant-numeric:tabular-nums;">${learned}/${total} (${pct}%)</span>
                </div>
                <div class="bar-track">
                  <div class="bar-fill-primary" style="width:${pct}%"></div>
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <div>
          <div style="font-size:0.78rem; color:var(--text-muted); font-weight:600; margin-bottom:6px;">
            Điểm số ${recentHistory.length ? recentHistory.length + ' lượt làm bài gần nhất' : 'gần đây (chưa có lượt làm bài)'}
          </div>
          <div class="spark-bars">
            ${recentHistory.length
              ? recentHistory.map(h => `
                  <div class="spark-col" title="Unit ${h.unitNumber}: ${h.score}%">
                    <div class="spark-bar" style="height:${Math.max(8, Math.round(h.score * 0.42))}px; background:${h.score >= 80 ? 'var(--success)' : 'var(--warning)'};"></div>
                    <span class="spark-lbl">${h.score}%</span>
                  </div>
                `).join('')
              : '<div style="width:100%;text-align:center;align-self:center;font-size:0.8rem;color:var(--text-muted);">Chưa có dữ liệu điểm</div>'
            }
          </div>
        </div>
      </div>
    </div>

    <div class="section-title" style="margin:6px 0 12px;">📚 Chọn bộ sách để học</div>
    <div class="menu-grid">
      ${DB.books.map((b, idx) => {
        const total = b.units.length;
        const learned = b.units.filter(u => (state.progress.units[unitKey(b.id, u.unit_number)] || {}).learned).length;
        const pct = total ? Math.round((learned / total) * 100) : 0;
        const quizUnits = b.units.filter(u => u.bai_tap && u.bai_tap.length).length;
        const icons = ['📘', '📗', '📙'];
        return `
          <button class="menu-tile" onclick="openBook('${b.id}')">
            <div class="menu-tile-head">
              <div class="menu-tile-icon">${icons[idx] || '📖'}</div>
              <span class="badge badge-indigo">${total} Units</span>
            </div>
            <div class="menu-tile-title">${escapeHtml(b.name)}</div>
            <div class="menu-tile-desc">
              ${escapeHtml(b.subtitle)}${quizUnits ? ' • ' + quizUnits + ' bài tập' : ''}
            </div>
            <div style="width:100%; margin-top:4px;">
              <div style="display:flex; justify-content:space-between; font-size:0.78rem; color:var(--text-muted); margin-bottom:5px; font-weight:600;">
                <span>Tiến độ: ${learned}/${total}</span>
                <span>${pct}%</span>
              </div>
              <div class="progress-bar" style="margin-bottom:0; height:8px;">
                <div class="progress-fill" style="width:${pct}%"></div>
              </div>
            </div>
          </button>
        `;
      }).join('')}
    </div>
  `;
}

export function renderBookUnits() {
  const book = getBook();
  if (!book) return renderHome();

  const total = book.units.length;
  const learned = book.units.filter(u => (state.progress.units[unitKey(book.id, u.unit_number)] || {}).learned).length;
  const pct = total ? Math.round((learned / total) * 100) : 0;
  const topics = ['all', ...new Set(book.units.map(u => u.nhom_chu_diem).filter(Boolean))];
  const filtered = getFilteredUnits(book);

  return `
    <div class="quiz-header">
      <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
        <button class="btn" onclick="goHome()">← Về tổng quan</button>
        <div>
          <h1 style="margin:0; font-size:clamp(1.2rem, 2.8vw, 1.5rem);">${escapeHtml(book.name)} — ${escapeHtml(book.subtitle)}</h1>
          <div style="font-size:0.84rem; color:var(--text-muted);">${learned}/${total} Units đã học (${pct}%)</div>
        </div>
      </div>
      <div class="segmented-pill">
        ${DB.books.map(b => `
          <button type="button" class="${b.id === book.id ? 'active' : ''}" onclick="openBook('${b.id}')">${escapeHtml(b.name)}</button>
        `).join('')}
      </div>
    </div>

    <div class="toolbar glass">
      <input class="input search-input" type="search" placeholder="Tìm theo số Unit, tiêu đề (vd: present, unit 5)..."
        value="${escapeHtml(state.search)}" oninput="debouncedSearch(this.value)" />
      <select class="select" onchange="state.topicFilter=this.value; renderUnitGridOnly(true)">
        ${topics.map(t => `<option value="${escapeHtml(t)}" ${state.topicFilter===t?'selected':''}>${t==='all'?'Tất cả chủ điểm':escapeHtml(t)}</option>`).join('')}
      </select>
      <select class="select" onchange="state.statusFilter=this.value; renderUnitGridOnly(true)">
        <option value="all" ${state.statusFilter==='all'?'selected':''}>Tất cả trạng thái</option>
        <option value="has_quiz" ${state.statusFilter==='has_quiz'?'selected':''}>Có bài tập chấm điểm</option>
        <option value="learned" ${state.statusFilter==='learned'?'selected':''}>Đã học</option>
        <option value="unlearned" ${state.statusFilter==='unlearned'?'selected':''}>Chưa học</option>
      </select>
    </div>

    <div id="unitGridContainer">
      ${renderUnitGrid(book, filtered)}
    </div>
  `;
}
