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

export function emptyProgress(resetAt = 0) {
  return { units: {}, wrong: {}, deletedWrong: {}, history: [], resetAt };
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
  return {
    units: isObj(p.units) ? p.units : {},
    wrong,
    deletedWrong,
    history: Array.isArray(p.history)
      ? p.history.filter(Boolean).map(h => ({ ...h, at: historyTime(h) })).filter(h => h.at > 0)
      : [],
    resetAt: Number(p.resetAt) || 0
  };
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

  return { units, wrong, deletedWrong: prunedTombs, history, resetAt };
}
