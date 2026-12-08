// Mô hình dữ liệu tiến độ + logic gộp (merge) local/cloud.
// File này không phụ thuộc DOM để có thể kiểm thử bằng Node.
//
// progress = {
//   units:        { [bookId:unit]: { learned, lastScore, bestScore, attempts, updatedAt } }
//   wrong:        { [bookId:unit:exId]: { key, bookId, unitNumber, exId, lastUserAnswer, addedAt } }
//   deletedWrong: { [bookId:unit:exId]: deletedAt }   // tombstone để việc xóa đồng bộ được
//   history:      [{ bookId, unitNumber, title, score, correct, total, at }]
//   resetAt:      number                              // mốc "Đặt lại dữ liệu"
// }

export const HISTORY_LIMIT = 50;
export const WRONG_LIMIT = 1500;
const TOMBSTONE_TTL_MS = 120 * 24 * 60 * 60 * 1000; // 120 ngày
const TOMBSTONE_LIMIT = 1500;

export function emptyVocabProgress() {
  return { words: {}, unitsDone: {}, history: [], streak: { count: 0, lastDate: '' } };
}

export function emptyProgress(resetAt = 0) {
  return { units: {}, wrong: {}, deletedWrong: {}, history: [], vocab: emptyVocabProgress(), resetAt };
}

function isObj(v) {
  return v && typeof v === 'object' && !Array.isArray(v);
}

function historyTime(item) {
  if (!item) return 0;
  if (Number.isFinite(Number(item.at)) && Number(item.at) > 0) return Number(item.at);
  const d = Date.parse(item.date || '');
  return Number.isFinite(d) ? d : 0;
}

/** Thu gọn mục câu sai: chỉ lưu tham chiếu, nội dung câu hỏi tra lại từ grammar-db.json. */
export function slimWrongEntry(key, entry) {
  if (!isObj(entry)) return null;
  const parts = String(key).split(':');
  const exId = entry.exId ?? entry.exercise?.id ?? Number(parts[2]);
  const ans = entry.lastUserAnswer;
  return {
    key,
    bookId: entry.bookId || parts[0],
    unitNumber: Number(entry.unitNumber ?? parts[1]),
    exId,
    lastUserAnswer: Array.isArray(ans) ? ans.map(x => String(x ?? '')) : String(ans ?? ''),
    addedAt: Number(entry.addedAt) || 0
  };
}

export function normalizeProgress(raw) {
  const p = isObj(raw) ? raw : {};
  const wrong = {};
  for (const [k, w] of Object.entries(isObj(p.wrong) ? p.wrong : {})) {
    const slim = slimWrongEntry(k, w);
    if (slim) wrong[k] = slim;
  }
  const deletedWrong = {};
  for (const [k, ts] of Object.entries(isObj(p.deletedWrong) ? p.deletedWrong : {})) {
    if (Number(ts) > 0) deletedWrong[k] = Number(ts);
  }
  const rawVocab = isObj(p.vocab) ? p.vocab : {};
  const vocabStreak = isObj(rawVocab.streak) ? rawVocab.streak : {};
  const words = {};
  for (const [k, rec] of Object.entries(isObj(rawVocab.words) ? rawVocab.words : {})) {
    if (typeof rec === 'string') {
      const decoded = decodeVocabRecord(rec);
      if (decoded) words[decodeVocabWordKey(k)] = decoded;
    } else if (isObj(rec)) {
      words[k] = rec;
    }
  }
  const vocab = {
    words,
    unitsDone: isObj(rawVocab.unitsDone) ? rawVocab.unitsDone : {},
    history: Array.isArray(rawVocab.history)
      ? rawVocab.history.filter(h => isObj(h) && Number(h.at) > 0).slice(0, 40)
      : [],
    streak: {
      count: Math.max(0, Number(vocabStreak.count) || 0),
      lastDate: typeof vocabStreak.lastDate === 'string' ? vocabStreak.lastDate : ''
    }
  };

  return {
    units: isObj(p.units) ? p.units : {},
    wrong,
    deletedWrong,
    history: Array.isArray(p.history)
      ? p.history.filter(Boolean).map(h => ({ ...h, at: historyTime(h) })).filter(h => h.at > 0)
      : [],
    vocab,
    resetAt: Number(p.resetAt) || 0
  };
}

// ---------------------------------------------------------------------------
// Nén tiến độ từ vựng khi lưu lên Firestore (giới hạn 1 MB / document).
// Local vẫn giữ dạng object đầy đủ; chỉ dữ liệu gửi lên cloud được nén:
//   key  "Vocabulary 2.1:45:word" -> "v21:45:word"
//   giá trị {level,reps,intervalMins,mastered,lastReviewedAt,nextReviewAt}
//        -> "m2:4320:<lastReviewedAt giây, base36>"
// ---------------------------------------------------------------------------
const LEVEL_CODES = { hard: 'h', medium: 'm', easy: 'e' };
const CODE_LEVELS = { h: 'hard', m: 'medium', e: 'easy' };

export function encodeVocabWordKey(key) {
  return String(key).replace(/^Vocabulary (\d)(?:\.(\d))?:/, (_, a, b) => `v${a}${b || ''}:`);
}

export function decodeVocabWordKey(key) {
  return String(key).replace(/^v(\d)(\d)?:/, (_, a, b) => `Vocabulary ${a}${b ? '.' + b : ''}:`);
}

export function encodeVocabRecord(rec) {
  const code = LEVEL_CODES[rec?.level] || 'm';
  const reps = Math.max(0, Math.round(Number(rec?.reps) || 0));
  const interval = Math.max(0, Math.round(Number(rec?.intervalMins) || 0));
  const last = Math.max(0, Math.round((Number(rec?.lastReviewedAt) || 0) / 1000));
  return `${code}${reps}:${interval}:${last.toString(36)}`;
}

export function decodeVocabRecord(str) {
  const m = /^([hme])(\d+):(\d+):([0-9a-z]+)$/.exec(String(str));
  if (!m) return null;
  const level = CODE_LEVELS[m[1]];
  const reps = Number(m[2]);
  const intervalMins = Number(m[3]);
  const lastReviewedAt = parseInt(m[4], 36) * 1000;
  return {
    level,
    reps,
    intervalMins,
    mastered: level === 'easy' || (level === 'medium' && reps >= 2),
    lastReviewedAt,
    nextReviewAt: lastReviewedAt + intervalMins * 60 * 1000
  };
}

/** Dạng gửi lên Firestore của phần từ vựng. */
export function toRemoteVocab(vocab) {
  const v = vocab || emptyVocabProgress();
  const words = {};
  for (const [k, rec] of Object.entries(v.words || {})) {
    words[encodeVocabWordKey(k)] = encodeVocabRecord(rec);
  }
  return {
    words,
    unitsDone: v.unitsDone || {},
    history: (v.history || []).slice(0, 40),
    streak: {
      count: Math.max(0, Number(v.streak?.count) || 0),
      lastDate: typeof v.streak?.lastDate === 'string' ? v.streak.lastDate.slice(0, 20) : ''
    }
  };
}

function dateKey(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Xóa 1 câu sai và ghi tombstone để thiết bị khác / cloud cũng xóa theo. */
export function removeWrongEntry(progress, key, now = Date.now()) {
  delete progress.wrong[key];
  if (!progress.deletedWrong) progress.deletedWrong = {};
  progress.deletedWrong[key] = now;
}

export function addWrongEntry(progress, key, entry) {
  progress.wrong[key] = slimWrongEntry(key, entry);
  if (progress.deletedWrong) delete progress.deletedWrong[key];
}

function mergeUnit(lu, ru) {
  if (!lu) return ru;
  if (!ru) return lu;
  const lUpdated = Number(lu.updatedAt) || 0;
  const rUpdated = Number(ru.updatedAt) || 0;
  const newer = lUpdated >= rUpdated ? lu : ru;
  const older = newer === lu ? ru : lu;
  const merged = { ...older, ...newer, updatedAt: Math.max(lUpdated, rUpdated) };
  const scores = [lu.bestScore, ru.bestScore].filter(s => typeof s === 'number');
  if (scores.length) merged.bestScore = Math.max(...scores);
  const attempts = Math.max(Number(lu.attempts) || 0, Number(ru.attempts) || 0);
  if (attempts) merged.attempts = attempts;
  return merged;
}

/**
 * Gộp tiến độ local và cloud:
 * - "Đặt lại dữ liệu" (resetAt) loại mọi dữ liệu cũ hơn mốc reset.
 * - Unit: bản cập nhật sau thắng (kể cả bỏ đánh dấu "đã học"), điểm cao nhất được giữ.
 * - Câu sai: so addedAt với tombstone deletedWrong, cái nào mới hơn thắng.
 * - Lịch sử: hợp theo (bookId, unit, at), sắp xếp mới nhất trước.
 */
export function mergeProgressData(localRaw = {}, remoteRaw = {}, now = Date.now()) {
  const local = normalizeProgress(localRaw);
  const remote = normalizeProgress(remoteRaw);
  const resetAt = Math.max(local.resetAt, remote.resetAt);

  const units = {};
  for (const key of new Set([...Object.keys(local.units), ...Object.keys(remote.units)])) {
    const merged = mergeUnit(local.units[key], remote.units[key]);
    if (merged && (Number(merged.updatedAt) || 0) >= resetAt) units[key] = merged;
  }

  const deletedWrong = {};
  for (const src of [remote.deletedWrong, local.deletedWrong]) {
    for (const [k, ts] of Object.entries(src)) {
      if (ts >= resetAt && ts > now - TOMBSTONE_TTL_MS) {
        deletedWrong[k] = Math.max(deletedWrong[k] || 0, ts);
      }
    }
  }

  let wrong = {};
  for (const src of [remote.wrong, local.wrong]) {
    for (const [k, w] of Object.entries(src)) {
      if (w.addedAt < resetAt) continue;
      if ((deletedWrong[k] || 0) >= w.addedAt) continue;
      if (!wrong[k] || w.addedAt >= wrong[k].addedAt) wrong[k] = w;
    }
  }
  for (const k of Object.keys(wrong)) delete deletedWrong[k];

  const wrongEntries = Object.entries(wrong);
  if (wrongEntries.length > WRONG_LIMIT) {
    wrong = Object.fromEntries(
      wrongEntries.sort((a, b) => b[1].addedAt - a[1].addedAt).slice(0, WRONG_LIMIT)
    );
  }
  const tombEntries = Object.entries(deletedWrong);
  const prunedTombs = tombEntries.length > TOMBSTONE_LIMIT
    ? Object.fromEntries(tombEntries.sort((a, b) => b[1] - a[1]).slice(0, TOMBSTONE_LIMIT))
    : deletedWrong;

  const seen = new Set();
  const history = [...local.history, ...remote.history]
    .filter(item => {
      if (item.at < resetAt) return false;
      const sig = `${item.bookId || ''}:${item.unitNumber || ''}:${item.at}`;
      if (seen.has(sig)) return false;
      seen.add(sig);
      return true;
    })
    .sort((a, b) => b.at - a.at)
    .slice(0, HISTORY_LIMIT);

  // Merge Vocabulary progress (SRS words, unit scores, quiz history, daily streak)
  const lv = local.vocab || emptyVocabProgress();
  const rv = remote.vocab || emptyVocabProgress();

  const vocabWords = {};
  for (const key of new Set([...Object.keys(lv.words), ...Object.keys(rv.words)])) {
    const lw = lv.words[key];
    const rw = rv.words[key];
    const picked = (!lw || (rw && (Number(rw.lastReviewedAt) || 0) > (Number(lw.lastReviewedAt) || 0))) ? rw : lw;
    if (picked && (Number(picked.lastReviewedAt) || 0) >= resetAt) {
      vocabWords[key] = picked;
    }
  }

  const vocabUnitsDone = {};
  for (const key of new Set([...Object.keys(lv.unitsDone), ...Object.keys(rv.unitsDone)])) {
    const lu = lv.unitsDone[key];
    const ru = rv.unitsDone[key];
    const at = Math.max(Number(lu?.at) || 0, Number(ru?.at) || 0);
    if (at >= resetAt) {
      vocabUnitsDone[key] = {
        bestScore: Math.max(Number(lu?.bestScore) || 0, Number(ru?.bestScore) || 0),
        at
      };
    }
  }

  const seenVh = new Set();
  const vocabHistory = [...lv.history, ...rv.history]
    .filter(h => {
      if ((Number(h.at) || 0) < resetAt) return false;
      const sig = `${h.unit || ''}:${h.at}`;
      if (seenVh.has(sig)) return false;
      seenVh.add(sig);
      return true;
    })
    .sort((a, b) => b.at - a.at)
    .slice(0, 40);

  // Chuỗi ngày học: lấy bản có ngày học gần nhất; bỏ chuỗi có ngày cuối trước ngày reset.
  const resetDay = resetAt > 0 ? dateKey(resetAt) : '';
  const validStreak = s => (s.lastDate && s.lastDate >= resetDay ? s : { count: 0, lastDate: '' });
  const ls = validStreak(lv.streak);
  const rs = validStreak(rv.streak);
  let vocabStreak;
  if (ls.lastDate > rs.lastDate) vocabStreak = { ...ls };
  else if (rs.lastDate > ls.lastDate) vocabStreak = { ...rs };
  else vocabStreak = { count: Math.max(ls.count || 0, rs.count || 0), lastDate: ls.lastDate };

  return {
    units,
    wrong,
    deletedWrong: prunedTombs,
    history,
    vocab: { words: vocabWords, unitsDone: vocabUnitsDone, history: vocabHistory, streak: vocabStreak },
    resetAt
  };
}
