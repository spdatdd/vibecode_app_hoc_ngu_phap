import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeProgressData, normalizeProgress, removeWrongEntry, addWrongEntry, emptyProgress } from '../src/js/progress.js';

const NOW = 1_800_000_000_000;
const w = (key, addedAt) => ({ bookId: key.split(':')[0], unitNumber: 1, exId: Number(key.split(':')[2]), addedAt });

test('xóa câu sai ở local không bị cloud khôi phục', () => {
  const remote = { units: {}, wrong: { 'g1:1:3': w('g1:1:3', NOW - 1000) }, history: [] };
  const local = normalizeProgress(remote);
  removeWrongEntry(local, 'g1:1:3', NOW);
  const merged = mergeProgressData(local, remote, NOW);
  assert.equal(merged.wrong['g1:1:3'], undefined);
  assert.equal(merged.deletedWrong['g1:1:3'], NOW);
});

test('làm sai lại sau khi xóa thì câu sai xuất hiện lại', () => {
  const local = emptyProgress();
  local.deletedWrong['g1:1:3'] = NOW - 5000;
  addWrongEntry(local, 'g1:1:3', w('g1:1:3', NOW));
  const remote = { units: {}, wrong: {}, deletedWrong: { 'g1:1:3': NOW - 5000 }, history: [] };
  const merged = mergeProgressData(local, remote, NOW);
  assert.ok(merged.wrong['g1:1:3']);
  assert.equal(merged.deletedWrong['g1:1:3'], undefined);
});

test('bỏ đánh dấu đã học: bản mới hơn thắng, giữ điểm cao nhất', () => {
  const remote = { units: { 'g1:1': { learned: true, bestScore: 90, updatedAt: NOW - 100 } }, wrong: {}, history: [] };
  const local = { units: { 'g1:1': { learned: false, bestScore: 70, updatedAt: NOW } }, wrong: {}, history: [] };
  const m = mergeProgressData(local, remote, NOW);
  assert.equal(m.units['g1:1'].learned, false);
  assert.equal(m.units['g1:1'].bestScore, 90);
});

test('đặt lại dữ liệu xóa mọi thứ cũ hơn mốc reset ở cả cloud', () => {
  const remote = {
    units: { 'g1:1': { learned: true, updatedAt: NOW - 10 } },
    wrong: { 'g1:1:3': w('g1:1:3', NOW - 10) },
    history: [{ bookId: 'g1', unitNumber: 1, score: 50, at: NOW - 10 }]
  };
  const m = mergeProgressData(emptyProgress(NOW), remote, NOW);
  assert.deepEqual(m.units, {});
  assert.deepEqual(m.wrong, {});
  assert.deepEqual(m.history, []);
  assert.equal(m.resetAt, NOW);
});

test('lịch sử: không gộp nhầm các lần làm cùng unit cùng điểm, sắp xếp mới nhất trước', () => {
  const h = at => ({ bookId: 'g1', unitNumber: 1, score: 80, at });
  const m = mergeProgressData(
    { units: {}, wrong: {}, history: [h(NOW - 1), h(NOW - 3)] },
    { units: {}, wrong: {}, history: [h(NOW - 2), h(NOW - 1)] },
    NOW
  );
  assert.deepEqual(m.history.map(x => x.at), [NOW - 1, NOW - 2, NOW - 3]);
});

test('mục câu sai cũ (có cả exercise) được thu gọn', () => {
  const p = normalizeProgress({ wrong: { 'g2:5:7': { key: 'g2:5:7', bookId: 'g2', unitNumber: 5, exercise: { id: 7, question: 'x'.repeat(500) }, lastUserAnswer: 'a', addedAt: 1 } } });
  assert.deepEqual(p.wrong['g2:5:7'], { key: 'g2:5:7', bookId: 'g2', unitNumber: 5, exId: 7, lastUserAnswer: 'a', addedAt: 1 });
});
