export const STORAGE_KEY = 'english_grammar_studio_v1';
export const THEME_KEY = 'english_grammar_theme_v1';
export const SETTINGS_KEY = 'english_grammar_settings_v1';
export const UNITS_BATCH_SIZE = 18;

export let DB = { books: [] };
export let EXAMPLE_IMAGES = {};

export function setDB(data) {
  DB = data || { books: [] };
}

export function setExampleImages(map) {
  EXAMPLE_IMAGES = map || {};
}

export function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        units: parsed.units || {},
        wrong: parsed.wrong || {},
        history: parsed.history || []
      };
    }
  } catch (e) {}
  return { units: {}, wrong: {}, history: [] };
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

export const state = {
  view: 'home', // 'home' | 'lesson' | 'quiz' | 'submenu' | 'review' | 'progress' | 'settings'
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
