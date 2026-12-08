import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mergeProgressData, normalizeProgress, toRemoteVocab, emptyProgress,
  encodeVocabRecord, decodeVocabRecord, encodeVocabWordKey, decodeVocabWordKey
} from '../src/js/progress.js';

const NOW = 1_800_000_000_000;
const rec = (level, reps, intervalMins, last) => ({
  level, reps, intervalMins, mastered: level === 'easy' || (level === 'medium' && reps >= 2),
  lastReviewedAt: last, nextReviewAt: last + intervalMins * 60000
});

test('mã hóa / giải mã bản ghi SRS giữ nguyên dữ liệu', () => {
  for (const r of [rec('hard', 0, 10, NOW), rec('medium', 1, 1440, NOW), rec('medium', 2, 4320, NOW), rec('easy', 3, 36000, NOW)]) {
    assert.deepEqual(decodeVocabRecord(encodeVocabRecord(r)), r);
  }
  for (const k of ['Vocabulary 1:3:apple', 'Vocabulary 2.1:45:get up', 'Custom:1:x']) {
    assert.equal(decodeVocabWordKey(encodeVocabWordKey(k)), k);
  }
  assert.equal(encodeVocabWordKey('Vocabulary 2.1:45:get up'), 'v21:45:get up');
});

test('vocab đi qua cloud (nén) rồi gộp lại vẫn đúng', () => {
  const local = emptyProgress();
  local.vocab.words['Vocabulary 2.1:45:routine'] = rec('easy', 1, 5760, NOW);
  local.vocab.streak = { count: 4, lastDate: '2027-01-15' };
  const remote = { units: {}, wrong: {}, history: [], vocab: toRemoteVocab(local.vocab) };
  assert.equal(typeof remote.vocab.words['v21:45:routine'], 'string');
  const merged = mergeProgressData(emptyProgress(), remote, NOW);
  assert.deepEqual(merged.vocab.words['Vocabulary 2.1:45:routine'], local.vocab.words['Vocabulary 2.1:45:routine']);
  assert.deepEqual(merged.vocab.streak, { count: 4, lastDate: '2027-01-15' });
});

test('toàn bộ 11.887 từ sau khi nén vẫn dưới 900 KB', () => {
  const words = {};
  for (let i = 0; i < 11887; i++) words[`Vocabulary 2.1:${i % 120}:someword${i}`] = rec('medium', 3, 8640, NOW);
  const size = Buffer.byteLength(JSON.stringify(toRemoteVocab({ words, unitsDone: {}, history: [], streak: { count: 0, lastDate: '' } })));
  assert.ok(size < 600 * 1024, `size=${size}`);
});

test('đặt lại dữ liệu xóa cả chuỗi ngày học cũ trên cloud', () => {
  const remote = normalizeProgress({ vocab: { words: { 'Vocabulary 1:1:a': rec('easy', 1, 5760, NOW - 1000) }, unitsDone: {}, history: [], streak: { count: 9, lastDate: '2020-01-01' } } });
  const merged = mergeProgressData(emptyProgress(NOW), remote, NOW);
  assert.deepEqual(merged.vocab.words, {});
  assert.deepEqual(merged.vocab.streak, { count: 0, lastDate: '' });
});
