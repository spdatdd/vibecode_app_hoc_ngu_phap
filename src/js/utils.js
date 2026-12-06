import { state } from './state.js';
import { speakNativeOrWeb } from './native.js?v=3';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function formatInlineCode(str) {
  return escapeHtml(str).replace(/`([^`]+)`/g, '<span class="code-chip">$1</span>');
}

export function stripHighlightMarkers(str) {
  return String(str ?? '').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*\*/g, '');
}

const PLACEHOLDER_TOKENS = new Set([
  's', 'v', 'o', 'n', 'adj', 'adv', 'prep', 'np', 'vp', 'noun', 'verb', 'clause',
  'ving', 'v-ing', 'ved', 'v-ed', 'v0', 'v1', 'v2', 'v3', 'v-inf', 'inf', 'wh',
  'someone', 'something', 'sb', 'sth', 'do', 'does', 'did', 'not', 'be', 'to'
]);

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractAutoPatterns(theoryPoint, fallbackTitle) {
  const rawChunks = [];
  if (theoryPoint && theoryPoint.noi_dung) {
    const matches = String(theoryPoint.noi_dung).match(/`([^`]+)`/g) || [];
    matches.forEach(m => rawChunks.push(m.slice(1, -1)));
  }
  if (theoryPoint && theoryPoint.cong_thuc) {
    rawChunks.push(String(theoryPoint.cong_thuc));
  }
  if (fallbackTitle) {
    rawChunks.push(String(fallbackTitle));
  }

  const phrases = new Set();
  const specialRegexes = [];
  const joinedContext = rawChunks.join(' ').toLowerCase();

  if (/\b(few|little)\b/.test(joinedContext)) {
    specialRegexes.push("(?:a\\s+)?(?:few|little)\\s+[a-z']+");
  }
  if (/\bto\s+be\b/.test(joinedContext)) {
    ['am', 'is', 'are', 'was', 'were', "'m", "'s", "'re", "isn't", "aren't", "wasn't", "weren't"].forEach(w => phrases.add(w));
  }
  if (/\btoo\b.*\bto\b/.test(joinedContext)) {
    specialRegexes.push("too\\s+[a-z']+\\s+to\\s+[a-z']+");
  }

  for (const chunk of rawChunks) {
    const parts = chunk.split(/[|+/,()\[\]=]+/);
    for (let part of parts) {
      part = part.trim().replace(/\.\.\./g, ' ').replace(/\s+/g, ' ');
      if (!part || /[\u00C0-\u1EF9]/.test(part)) continue; // skip Vietnamese text
      if (/^[A-Z0-9\s-]+$/.test(part) && part.length <= 4) continue; // skip uppercase placeholders like S, V, O

      const words = part.split(' ').filter(w => w && !PLACEHOLDER_TOKENS.has(w.toLowerCase()));
      const cleaned = words.join(' ').trim();
      if (!cleaned) continue;

      // Allow contractions like 'm, 's, 're or words >= 2 chars
      if (cleaned.startsWith("'") || cleaned.length >= 2) {
        if (cleaned.length <= 32) phrases.add(cleaned.toLowerCase());
      }
      for (const w of words) {
        if ((w.startsWith("'") || w.length >= 2) && !PLACEHOLDER_TOKENS.has(w.toLowerCase())) {
          phrases.add(w.toLowerCase());
        }
      }
    }
  }

  const sortedPhrases = [...phrases]
    .sort((a, b) => b.length - a.length)
    .slice(0, 16)
    .map(p => (p.startsWith("'") ? escapeRegex(p) + '\\b' : '\\b' + escapeRegex(p) + '\\b'));

  const allPatterns = [...specialRegexes, ...sortedPhrases];
  if (!allPatterns.length) return null;
  return new RegExp(`(${allPatterns.join('|')})`, 'gi');
}

export function formatExampleHighlight(str, theoryPoint = null, fallbackTitle = '') {
  const raw = String(str ?? '');
  if (/\*\*[^*]+\*\*/.test(raw)) {
    return escapeHtml(raw).replace(/\*\*([^*]+)\*\*/g, '<mark class="grammar-focus">$1</mark>');
  }

  const regex = extractAutoPatterns(theoryPoint, fallbackTitle);
  const escaped = escapeHtml(raw);
  if (!regex) return escaped;

  // Avoid matching inside HTML entities (&amp;, &lt;, etc.)
  return escaped.replace(/(&[a-z#0-9]+;)|([^&]+)/gi, (full, entity, textPart) => {
    if (entity) return entity;
    return textPart.replace(regex, '<mark class="grammar-focus">$1</mark>');
  });
}

export function speakText(text) {
  const clean = stripHighlightMarkers(text);
  const rate = state.settings.speechRate || 0.95;
  const voice = state.settings.speechVoice || '';
  speakNativeOrWeb(clean, rate, voice);
}

export function normalizeText(s) {
  return String(s || '')
    .trim()
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, ' ');
}

export function checkExercise(ex, userVal) {
  if (ex.type === 'multiple_choice') {
    return userVal === ex.answer;
  }
  if (ex.type === 'find_error') {
    if (!userVal) return false;
    const selectedLetter = String(userVal).split('.')[0].trim();
    const ansPrefix = String(ex.answer).split('.')[0].trim();
    const validLetters = ansPrefix.split('/').map(x => x.trim());
    return validLetters.includes(selectedLetter);
  }
  if (ex.type === 'fill_in_blank') {
    const expectedRaw = String(ex.answer);
    const blanksCount = Math.max(1, String(ex.question || '').split(/_{3,}/).length - 1);
    if (blanksCount > 1 && (expectedRaw.includes('...') || expectedRaw.includes('/'))) {
      const sep = expectedRaw.includes('...') ? '...' : '/';
      const parts = expectedRaw.split(sep).map(p => normalizeText(p));
      const userParts = Array.isArray(userVal)
        ? userVal.map(p => normalizeText(p))
        : String(userVal || '').split(sep).map(p => normalizeText(p));
      if (userParts.length !== parts.length) return false;
      return parts.every((exp, idx) => exp === userParts[idx]);
    }
    const u = normalizeText(Array.isArray(userVal) ? userVal[0] : userVal);
    if (!u) return false;
    const alts = expectedRaw.split('/').map(a => normalizeText(a));
    return alts.includes(u);
  }
  return false;
}
