import { normalizeProgress, emptyProgress, emptyVocabProgress } from './progress.js';

export const STORAGE_KEY = 'english_grammar_studio_v1';
export const THEME_KEY = 'english_grammar_theme_v1';
export const HOME_MODE_KEY = 'english_learning_home_mode_v1';
export const SETTINGS_KEY = 'english_grammar_settings_v1';
export const VOCAB_LEGACY_KEY = 'vocab_studio_offline_v1';
export const VOCAB_MIGRATED_KEY = 'english_grammar_vocab_migrated_v1';
export const UNITS_BATCH_SIZE = 18;

export let DB = { books: [] };
export let VOCAB_UNITS = [];
export let EXAMPLE_IMAGES = {};
export let VOCAB_IMAGES = {};
export let VOCAB_SVG = {};
export let VOCAB_ICONS = {};

export function setDB(data) {
  DB = data || { books: [] };
}

export function setVocabUnits(arr) {
  VOCAB_UNITS = Array.isArray(arr) ? arr : [];
}

export function setVocabImages(map) {
  VOCAB_IMAGES = map || {};
}

export function setVocabSvg(map) {
  VOCAB_SVG = map || {};
}

export function setVocabIcons(map) {
  VOCAB_ICONS = map || {};
}

export function setExampleImages(map) {
  EXAMPLE_IMAGES = map || {};
}

export function loadProgress() {
  let base = emptyProgress();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) base = normalizeProgress(JSON.parse(raw));
  } catch (e) {}

  // Migrate tiến độ của vocab-app.html cũ — CHỈ MỘT LẦN, để "Đặt lại dữ liệu"
  // không bị dữ liệu cũ nhập lại ở lần mở app sau.
  try {
    if (!localStorage.getItem(VOCAB_MIGRATED_KEY)) {
      const hasVocab = Object.keys(base.vocab?.words || {}).length > 0 || (base.vocab?.history || []).length > 0;
      const vRaw = localStorage.getItem(VOCAB_LEGACY_KEY);
      if (!hasVocab && vRaw) {
        const vp = JSON.parse(vRaw);
        base = normalizeProgress({
          ...base,
          vocab: {
            words: vp.words || {},
            unitsDone: vp.unitsDone || {},
            history: Array.isArray(vp.history) ? vp.history.slice(0, 40) : [],
            streak: vp.streak || { count: 0, lastDate: '' }
          }
        });
        localStorage.setItem(STORAGE_KEY, JSON.stringify(base));
      }
      localStorage.setItem(VOCAB_MIGRATED_KEY, '1');
    }
  } catch (e) {}

  if (!base.vocab) base.vocab = emptyVocabProgress();
  return base;
}

export function loadTheme() {
  try {
    const t = localStorage.getItem(THEME_KEY);
    if (t === 'dark' || t === 'light') return t;
  } catch (e) {}
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        speechRate: Number(parsed.speechRate) || 0.95,
        speechVoice: typeof parsed.speechVoice === 'string' ? parsed.speechVoice : '',
        reminderEnabled: Boolean(parsed.reminderEnabled),
        reminderStart: typeof parsed.reminderStart === 'string' && /^\d{2}:\d{2}$/.test(parsed.reminderStart) ? parsed.reminderStart : '08:00',
        reminderEnd: typeof parsed.reminderEnd === 'string' && /^\d{2}:\d{2}$/.test(parsed.reminderEnd) ? parsed.reminderEnd : '21:00',
        reminderIntervalMins: Number(parsed.reminderIntervalMins) || 60
      };
    }
  } catch (e) {}
  return {
    speechRate: 0.95,
    speechVoice: '',
    reminderEnabled: false,
    reminderStart: '08:00',
    reminderEnd: '21:00',
    reminderIntervalMins: 60
  };
}

export function loadHomeMode() {
  try {
    // Link cũ của trang từ vựng riêng: index.html#vocab
    if (typeof location !== 'undefined' && /^#vocab/i.test(location.hash)) return 'vocab';
    return localStorage.getItem(HOME_MODE_KEY) === 'vocab' ? 'vocab' : 'grammar';
  } catch (e) {
    return 'grammar';
  }
}

export const state = {
  view: 'home', // 'home' | 'book' | 'lesson' | 'quiz' | 'submenu' | 'review' | 'progress' | 'settings' | 'vocab-unit' | 'vocab-flashcard' | 'vocab-srs' | 'vocab-quiz'
  homeMode: loadHomeMode(), // 'grammar' | 'vocab'
  bookId: 'g1',
  search: '',
  topicFilter: 'all',
  statusFilter: 'all',
  unitLimit: UNITS_BATCH_SIZE,
  activeUnitNum: null,
  quizAnswers: {},
  quizSubmitted: false,
  reviewAnswers: {},
  reviewChecked: {},
  vocabLoaded: false,
  vocabLoading: false,
  vocabBookFilter: 'all',
  vocabTopicFilter: 'all',
  vocabSearch: '',
  vocabLimit: 24,
  vocabActiveUnitIdx: 0,
  vocabExpandedWordIdx: null,
  fcIndex: 0,
  fcFlipped: false,
  fcReverse: false,
  fcQueue: [],
  vQuizQuestions: [],
  vQuizAnswers: {},
  vQuizSubmitted: false,
  progress: loadProgress(),
  theme: loadTheme(),
  settings: loadSettings()
};

export function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings));
  } catch (e) {}
}

export function unitKey(bookId, unitNum) {
  return `${bookId}:${unitNum}`;
}

export function wrongKey(bookId, unitNum, exId) {
  return `${bookId}:${unitNum}:${exId}`;
}

export function getBook(bookId = state.bookId) {
  return DB.books.find(b => b.id === bookId) || DB.books[0];
}

export function getUnit(bookId, unitNum) {
  const book = getBook(bookId);
  if (!book) return null;
  return book.units.find(u => u.unit_number === Number(unitNum));
}
