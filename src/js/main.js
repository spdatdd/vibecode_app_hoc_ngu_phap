import {
  STORAGE_KEY,
  THEME_KEY,
  HOME_MODE_KEY,
  VOCAB_UNITS,
  state,
  setDB,
  setVocabUnits,
  setExampleImages,
  setVocabImages,
  setVocabSvg,
  setVocabIcons,
  saveSettings,
  getBook,
  unitKey
} from './state.js';
import { speakText } from './utils.js';
import {
  initNativeBridge,
  requestPushPermission,
  applyStudyReminderSchedule,
  exitNativeApp
} from './native.js';
import {
  UNITS_BATCH_SIZE,
  renderHome,
  renderBookUnits,
  renderUnitGridOnly,
  appendMoreUnits,
  setupUnitInfiniteScroll,
  disconnectUnitInfiniteScroll
} from './views/home.js';
import { renderLesson } from './views/lesson.js';
import {
  renderQuiz,
  setQuizOption as quizSetOption,
  setQuizBlank,
  submitQuiz as quizSubmit
} from './views/quiz.js';
import { renderSubmenu, renderReview, renderProgressView } from './views/submenu.js';
import { renderSettings } from './views/settings.js';
import {
  renderVocabSectionsOnly,
  renderVocabUnit,
  renderVocabFlashcardOrSrs,
  renderVocabQuiz,
  getDueVocabWords,
  rateVocabWordSRS,
  recordVocabStreak,
  buildVocabQuiz,
  vocabUnitId,
  vocabWordKey
} from './views/vocab.js';
import {
  cloudState,
  initCloudSync,
  signInWithGoogle,
  signOutGoogle,
  syncProgressNow,
  scheduleCloudSync
} from './cloud.js';
import { emptyProgress, removeWrongEntry } from './progress.js';

function updateWrongBadge() {
  const count = Object.keys(state.progress.wrong).length;
  const el = document.getElementById('navWrongCount');
  if (el) {
    el.textContent = count;
    el.classList.toggle('zero', count === 0);
  }
  const tabEl = document.getElementById('tabWrongCount');
  if (tabEl) {
    tabEl.textContent = count;
    tabEl.classList.toggle('zero', count === 0);
  }
}

function saveProgress() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.progress));
  updateWrongBadge();
  scheduleCloudSync();
}

function updateCloudTopbar() {
  const btn = document.getElementById('navBtnAccount');
  if (!btn) return;
  if (cloudState.user) {
    const label = (cloudState.user.displayName || cloudState.user.email || 'Google').split(' ')[0];
    const dot = cloudState.syncStatus === 'syncing'
      ? '⏳'
      : cloudState.syncStatus === 'error'
        ? '⚠️'
        : '☁️';
    btn.textContent = `${dot} ${label}`;
    btn.title = `Đã đăng nhập: ${cloudState.user.email || cloudState.user.displayName}`;
  } else {
    btn.textContent = '👤 Đăng nhập';
    btn.title = 'Đăng nhập Google để lưu tiến độ học tập';
  }
}

async function signInGoogle() {
  await signInWithGoogle();
  updateCloudTopbar();
  render();
}

async function signOutGoogleAccount() {
  await signOutGoogle();
  updateCloudTopbar();
  render();
}

async function syncCloudNow() {
  await syncProgressNow({ mergeRemote: true });
  updateCloudTopbar();
  render();
}

function applyTheme(theme) {
  state.theme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  const btn = document.getElementById('themeToggleBtn');
  if (btn) btn.textContent = theme === 'dark' ? '☀️' : '🌙';
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch (e) {}
}

function toggleTheme() {
  applyTheme(state.theme === 'dark' ? 'light' : 'dark');
}

function updateActiveNav() {
  const isHome = state.view === 'home' || state.view === 'book' || state.view === 'lesson' || state.view === 'quiz' ||
    state.view === 'vocab-unit' || state.view === 'vocab-flashcard' || state.view === 'vocab-quiz';
  const isSubmenu = state.view === 'submenu' || state.view === 'review' || state.view === 'progress' || state.view === 'vocab-srs';
  const isSettings = state.view === 'settings';

  const navHome = document.getElementById('navBtnHome');
  const navSubmenu = document.getElementById('navBtnSubmenu');
  const navSettings = document.getElementById('navBtnSettings');
  if (navHome) navHome.classList.toggle('btn-active-pill', isHome);
  if (navSubmenu) navSubmenu.classList.toggle('btn-active-pill', isSubmenu);
  if (navSettings) navSettings.classList.toggle('btn-active-pill', isSettings);

  const tabHome = document.getElementById('tabHome');
  const tabSubmenu = document.getElementById('tabSubmenu');
  const tabSettings = document.getElementById('tabSettings');
  if (tabHome) tabHome.classList.toggle('active', isHome);
  if (tabSubmenu) tabSubmenu.classList.toggle('active', isSubmenu);
  if (tabSettings) tabSettings.classList.toggle('active', isSettings);
}

function render() {
  disconnectUnitInfiniteScroll();
  updateWrongBadge();
  updateActiveNav();
  const app = document.getElementById('app');
  if (!app) return;

  if (state.view === 'home') app.innerHTML = renderHome();
  else if (state.view === 'book') app.innerHTML = renderBookUnits();
  else if (state.view === 'lesson') app.innerHTML = renderLesson() || renderBookUnits();
  else if (state.view === 'quiz') app.innerHTML = renderQuiz() || renderLesson() || renderHome();
  else if (state.view === 'submenu') app.innerHTML = renderSubmenu();
  else if (state.view === 'review') app.innerHTML = renderReview();
  else if (state.view === 'progress') app.innerHTML = renderProgressView();
  else if (state.view === 'settings') app.innerHTML = renderSettings();
  else if (state.view === 'vocab-unit') app.innerHTML = renderVocabUnit();
  else if (state.view === 'vocab-flashcard' || state.view === 'vocab-srs') app.innerHTML = renderVocabFlashcardOrSrs();
  else if (state.view === 'vocab-quiz') app.innerHTML = renderVocabQuiz();

  if (state.view === 'book') {
    setupUnitInfiniteScroll();
  }
}

const MAIN_VIEWS = new Set(['home', 'book', 'lesson', 'quiz', 'vocab-unit', 'vocab-flashcard', 'vocab-quiz']);
let savedMainTab = { view: 'home', scrollY: 0 };

function saveMainTabPosition() {
  if (MAIN_VIEWS.has(state.view)) {
    savedMainTab = {
      view: state.view,
      scrollY: window.scrollY || window.pageYOffset || 0
    };
  }
}

function returnToMainTab() {
  if (!MAIN_VIEWS.has(state.view)) {
    state.view = savedMainTab.view || 'home';
    render();
    const targetY = savedMainTab.scrollY || 0;
    requestAnimationFrame(() => {
      window.scrollTo({ top: targetY, behavior: 'auto' });
    });
    return;
  }
  goHome();
}

function goHome() {
  state.view = 'home';
  savedMainTab = { view: 'home', scrollY: 0 };
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function goSubmenu() {
  saveMainTabPosition();
  state.view = 'submenu';
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function goSettings() {
  saveMainTabPosition();
  state.view = 'settings';
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function goReview() {
  saveMainTabPosition();
  state.view = 'review';
  state.reviewAnswers = {};
  state.reviewChecked = {};
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openProgressModal() {
  saveMainTabPosition();
  state.view = 'progress';
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openLesson(bookId, unitNum) {
  state.bookId = bookId;
  state.activeUnitNum = unitNum;
  state.view = 'lesson';
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openQuiz(bookId, unitNum) {
  state.bookId = bookId;
  state.activeUnitNum = unitNum;
  state.view = 'quiz';
  state.quizAnswers = {};
  state.quizSubmitted = false;
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function startRandomQuiz() {
  const book = getBook();
  if (!book) return;
  const quizUnits = book.units.filter(u => Array.isArray(u.bai_tap) && u.bai_tap.length > 0);
  if (!quizUnits.length) {
    alert('Bộ sách hiện tại chưa có bài tập trắc nghiệm.');
    return;
  }
  const picked = quizUnits[Math.floor(Math.random() * quizUnits.length)];
  openQuiz(book.id, picked.unit_number);
}

function openBook(id) {
  state.bookId = id;
  state.topicFilter = 'all';
  state.unitLimit = UNITS_BATCH_SIZE;
  state.view = 'book';
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function switchBook(id) {
  openBook(id);
}

function toggleLearned(bookId, unitNum) {
  const k = unitKey(bookId, unitNum);
  const cur = state.progress.units[k] || {};
  state.progress.units[k] = { ...cur, learned: !cur.learned, updatedAt: Date.now() };
  saveProgress();
  render();
}

let searchTimer = null;
function debouncedSearch(val) {
  state.search = val;
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    renderUnitGridOnly(true);
  }, 110);
}

function setQuizOption(key, val, btnEl) {
  quizSetOption(key, val, btnEl, render);
}

function submitQuiz() {
  quizSubmit(() => {
    saveProgress();
    render();
  });
}

function setReviewOption(key, val, btnEl) {
  state.reviewAnswers[key] = val;
  if (btnEl && btnEl.parentElement) {
    const siblings = btnEl.parentElement.querySelectorAll('.option-btn');
    for (let i = 0; i < siblings.length; i++) siblings[i].classList.remove('selected');
    btnEl.classList.add('selected');
    return;
  }
  render();
}

function setReviewBlank(key, idx, val, total) {
  const arr = Array.isArray(state.reviewAnswers[key]) ? [...state.reviewAnswers[key]] : Array(total).fill('');
  arr[idx] = val;
  state.reviewAnswers[key] = total === 1 ? arr[0] : arr;
}

function checkReviewItem(key) {
  state.reviewChecked[key] = true;
  render();
}

function removeWrongItem(key) {
  removeWrongEntry(state.progress, key);
  delete state.reviewAnswers[key];
  delete state.reviewChecked[key];
  saveProgress();
  render();
}

function resetProgress() {
  if (!confirm('Bạn có chắc muốn xóa toàn bộ tiến độ học tập và danh sách câu sai?')) return;
  state.progress = emptyProgress(Date.now());
  saveProgress();
  render();
}

function setSpeechRate(rate) {
  state.settings.speechRate = Number(rate) || 0.95;
  saveSettings();
  render();
}

function setSpeechVoice(voiceId) {
  state.settings.speechVoice = voiceId || '';
  saveSettings();
  render();
}

async function toggleStudyReminder() {
  state.settings.reminderEnabled = !state.settings.reminderEnabled;
  saveSettings();
  await applyStudyReminderSchedule(state.settings, { sendTest: state.settings.reminderEnabled });
  render();
}

async function setReminderRange(start, end) {
  if (start) state.settings.reminderStart = start;
  if (end) state.settings.reminderEnd = end;
  saveSettings();
  const sub = document.getElementById('reminderStatusSub');
  if (sub && state.settings.reminderEnabled) {
    sub.textContent = `Đang bật: ${state.settings.reminderStart} – ${state.settings.reminderEnd}`;
  }
  if (state.settings.reminderEnabled) {
    await applyStudyReminderSchedule(state.settings);
  }
}

async function setReminderInterval(mins) {
  state.settings.reminderIntervalMins = Number(mins) || 60;
  saveSettings();
  if (state.settings.reminderEnabled) {
    await applyStudyReminderSchedule(state.settings);
  }
  render();
}

async function testStudyReminder() {
  await applyStudyReminderSchedule({ ...state.settings, reminderEnabled: true }, { sendTest: true });
}

function handlePushNavigate(bookId, unitNum, mode) {
  if (mode === 'quiz') openQuiz(bookId, unitNum);
  else openLesson(bookId, unitNum);
}

async function enablePushNotifications() {
  const ok = await requestPushPermission({
    settings: state.settings,
    onNavigate: handlePushNavigate,
    onStatusChange: () => {
      if (state.view === 'settings') render();
    }
  });
  if (ok && !state.settings.reminderEnabled) {
    state.settings.reminderEnabled = true;
    saveSettings();
    if (state.view === 'settings') render();
  }
}

function openExitConfirm() {
  const modal = document.getElementById('exitConfirmModal');
  if (!modal) return;
  modal.classList.add('show');
  modal.setAttribute('aria-hidden', 'false');
}

function closeExitConfirm() {
  const modal = document.getElementById('exitConfirmModal');
  if (!modal) return;
  modal.classList.remove('show');
  modal.setAttribute('aria-hidden', 'true');
}

function confirmExitApp() {
  closeExitConfirm();
  if (!exitNativeApp()) {
    window.close();
  }
}

async function ensureVocabLoaded() {
  if (state.vocabLoaded || state.vocabLoading) return;
  state.vocabLoading = true;
  if (state.view === 'home' && state.homeMode === 'vocab') render();
  try {
    const [res, svgRes, iconRes] = await Promise.all([
      fetch('./src/data/vocab-db.json'),
      fetch('./src/data/vocab-svg.json').catch(() => null), // icons drawn from ChatGPT SVG code (scripts/vocab-svg.mjs)
      fetch('./src/data/vocab-icons.json').catch(() => null) // free icon sets (scripts/vocab-icons.mjs)
    ]);
    if (iconRes && iconRes.ok) setVocabIcons(await iconRes.json().catch(() => ({})));
    if (svgRes && svgRes.ok) setVocabSvg(await svgRes.json().catch(() => ({})));
    if (res.ok) {
      setVocabUnits(await res.json());
      state.vocabLoaded = true;
    }
  } catch (e) {
    console.warn('Could not load vocab-db.json:', e);
  } finally {
    state.vocabLoading = false;
    render();
  }
}

function switchHomeMode(mode) {
  state.homeMode = mode === 'vocab' ? 'vocab' : 'grammar';
  try {
    localStorage.setItem(HOME_MODE_KEY, state.homeMode);
  } catch (e) {}
  state.view = 'home';
  if (state.homeMode === 'vocab' && !state.vocabLoaded) {
    ensureVocabLoaded();
  }
  render();
}

let vocabSearchTimer = null;
function debouncedVocabSearch(val) {
  state.vocabSearch = val;
  state.vocabLimit = 24;
  if (vocabSearchTimer) clearTimeout(vocabSearchTimer);
  vocabSearchTimer = setTimeout(() => {
    renderVocabSectionsOnly();
  }, 110);
}

function openVocabUnit(idx) {
  state.vocabActiveUnitIdx = idx;
  state.vocabExpandedWordIdx = null;
  state.view = 'vocab-unit';
  if (recordVocabStreak()) saveProgress();
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function toggleVocabWordDetail(wIdx) {
  state.vocabExpandedWordIdx = state.vocabExpandedWordIdx === wIdx ? null : wIdx;
  render();
}

function rateVocabWord(wordKey, level) {
  rateVocabWordSRS(wordKey, level);
  saveProgress();
  render();
}

function openVocabFlashcards(idx) {
  state.vocabActiveUnitIdx = idx;
  const u = VOCAB_UNITS[idx];
  if (!u) return;
  state.fcQueue = (u.tu_vung || []).map((w, wIdx) => ({
    u, uIdx: idx, w, wIdx, k: vocabWordKey(u, w.word)
  }));
  state.fcIndex = 0;
  state.fcFlipped = false;
  state.view = 'vocab-flashcard';
  if (recordVocabStreak()) saveProgress();
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function openVocabSrs() {
  saveMainTabPosition();
  if (!state.vocabLoaded) {
    await ensureVocabLoaded();
  }
  state.fcQueue = getDueVocabWords();
  state.fcIndex = 0;
  state.fcFlipped = false;
  state.view = 'vocab-srs';
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function rateCurrentFlashcard(level) {
  const cur = state.fcQueue[state.fcIndex];
  if (!cur) return;
  rateVocabWordSRS(cur.k, level);
  saveProgress();
  if (level === 'hard' && state.fcQueue.length > 1) {
    const insertAt = Math.min(state.fcQueue.length, state.fcIndex + 3);
    state.fcQueue.splice(insertAt, 0, cur);
  }
  if (state.fcIndex < state.fcQueue.length - 1) {
    state.fcIndex++;
    state.fcFlipped = false;
  } else if (state.view === 'vocab-srs') {
    state.fcQueue = getDueVocabWords();
    state.fcIndex = 0;
    state.fcFlipped = false;
  } else {
    state.fcIndex = 0;
    state.fcFlipped = false;
  }
  render();
}

function openVocabQuiz(idx) {
  state.vocabActiveUnitIdx = idx;
  const u = VOCAB_UNITS[idx];
  if (!u) return;
  state.vQuizQuestions = buildVocabQuiz(u);
  state.vQuizAnswers = {};
  state.vQuizSubmitted = false;
  state.view = 'vocab-quiz';
  if (recordVocabStreak()) saveProgress();
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function setVocabQuizAnswer(qId, val) {
  state.vQuizAnswers[qId] = val;
  render();
}

function submitVocabQuiz() {
  const u = VOCAB_UNITS[state.vocabActiveUnitIdx];
  if (!u) return;
  let correct = 0;
  state.vQuizQuestions.forEach(q => {
    const userAns = String(state.vQuizAnswers[q.id] || '').trim().toLowerCase();
    const rightAns = String(q.answer || '').trim().toLowerCase();
    if (userAns === rightAns) correct++;
  });
  const pct = state.vQuizQuestions.length ? Math.round((correct / state.vQuizQuestions.length) * 100) : 0;
  if (!state.progress.vocab) {
    state.progress.vocab = { words: {}, unitsDone: {}, history: [], streak: { count: 0, lastDate: '' } };
  }
  const uid = vocabUnitId(u, state.vocabActiveUnitIdx);
  const prev = state.progress.vocab.unitsDone[uid] || {};
  state.progress.vocab.unitsDone[uid] = { bestScore: Math.max(prev.bestScore || 0, pct), at: Date.now() };
  state.progress.vocab.history.unshift({ unit: u.title, score: pct, at: Date.now() });
  state.progress.vocab.history = state.progress.vocab.history.slice(0, 40);
  state.vQuizSubmitted = true;
  recordVocabStreak();
  saveProgress();
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function handleBackNavigation() {
  const modal = document.getElementById('exitConfirmModal');
  if (modal && modal.classList.contains('show')) {
    closeExitConfirm();
    return;
  }
  if (state.view === 'quiz') return openLesson(state.bookId, state.activeUnitNum);
  if (state.view === 'lesson') return openBook(state.bookId);
  if (state.view === 'vocab-flashcard' || state.view === 'vocab-quiz') return openVocabUnit(state.vocabActiveUnitIdx);
  if (state.view === 'vocab-unit') return goHome();
  if (state.view === 'review' || state.view === 'progress' || state.view === 'vocab-srs') return goSubmenu();
  if (state.view === 'book' || state.view === 'submenu' || state.view === 'settings') return goHome();
  openExitConfirm();
}

// Expose actions for inline event handlers and easy console debugging
Object.assign(window, {
  state,
  render,
  returnToMainTab,
  goHome,
  goSubmenu,
  goSettings,
  goReview,
  openProgressModal,
  openLesson,
  openQuiz,
  openBook,
  startRandomQuiz,
  switchBook,
  toggleLearned,
  toggleTheme,
  debouncedSearch,
  renderUnitGridOnly,
  appendMoreUnits,
  setQuizOption,
  setQuizBlank,
  submitQuiz,
  setReviewOption,
  setReviewBlank,
  checkReviewItem,
  removeWrongItem,
  resetProgress,
  setSpeechRate,
  setSpeechVoice,
  toggleStudyReminder,
  setReminderRange,
  setReminderInterval,
  testStudyReminder,
  enablePushNotifications,
  openExitConfirm,
  closeExitConfirm,
  confirmExitApp,
  handleBackNavigation,
  switchHomeMode,
  debouncedVocabSearch,
  renderVocabSectionsOnly,
  openVocabUnit,
  toggleVocabWordDetail,
  rateVocabWord,
  openVocabFlashcards,
  openVocabSrs,
  rateCurrentFlashcard,
  openVocabQuiz,
  setVocabQuizAnswer,
  submitVocabQuiz,
  speakText,
  signInGoogle,
  signOutGoogleAccount,
  syncCloudNow
});

function hideAppLoader() {
  const loader = document.getElementById('appLoader');
  if (!loader) return;
  loader.classList.add('is-hidden');
  setTimeout(() => loader.remove(), 380);
}

async function bootstrap() {
  applyTheme(state.theme);
  const app = document.getElementById('app');

  try {
    const [res, imgRes, vImgRes] = await Promise.all([
      fetch('./src/data/grammar-db.json'),
      fetch('./src/data/example-images.json').catch(() => null),
      fetch('./src/data/vocab-images.json').catch(() => null)
    ]);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const db = await res.json();
    setDB(db);
    if (imgRes && imgRes.ok) {
      setExampleImages(await imgRes.json());
    }
    if (vImgRes && vImgRes.ok) {
      setVocabImages(await vImgRes.json().catch(() => ({})));
    }
    initNativeBridge({
      settings: state.settings,
      onNavigate: handlePushNavigate,
      onBack: handleBackNavigation,
      onStatusChange: () => {
        if (state.view === 'settings') render();
      }
    });
    initCloudSync({
      getProgress: () => state.progress,
      onProgressMerged: merged => {
        state.progress = merged;
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(state.progress));
        } catch (e) {}
        updateWrongBadge();
        render();
      },
      onStateChange: () => {
        updateCloudTopbar();
        if (state.view === 'settings') render();
      }
    });
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape') handleBackNavigation();
    });
    window.addEventListener('beforeunload', e => {
      if (state.view === 'quiz' && !state.quizSubmitted && Object.keys(state.quizAnswers).length > 0) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
    render();
    if (state.homeMode === 'vocab') ensureVocabLoaded();
    hideAppLoader();
  } catch (err) {
    hideAppLoader();
    if (app) {
      app.innerHTML = `
        <div class="empty-state glass">
          <div style="font-size:2rem;margin-bottom:8px;">⚠️</div>
          <div style="font-weight:700;color:var(--text);">Không thể tải dữ liệu ngữ pháp</div>
          <p>Vui lòng mở ứng dụng thông qua local server (chạy <code>start-server.bat</code> và truy cập <code>http://localhost:8765/</code>).</p>
          <div style="font-size:0.82rem;opacity:0.8;">Chi tiết: ${err.message}</div>
        </div>
      `;
    }
  }
}

bootstrap();
