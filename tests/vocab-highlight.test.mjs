import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatVocabExample, findVocabRanges } from '../src/js/vocab-highlight.js';

const marked = (sentence, word) =>
  findVocabRanges(sentence, word).map(([s, e]) => sentence.slice(s, e));

test('tô từ đơn và dạng chia', () => {
  assert.deepEqual(marked('We visit our relatives at Tet.', 'relatives'), ['relatives']);
  assert.deepEqual(marked('My laptop crashed again.', 'crash'), ['crashed']);
  assert.deepEqual(marked('I overslept this morning.', 'oversleep'), ['overslept']);
  assert.deepEqual(marked('She has three children.', 'child'), ['children']);
  assert.deepEqual(marked('One clear trend is mobile payments.', 'trends'), ['trend']);
});

test('tô cụm động từ, kể cả khi bị tách hoặc có từ giữ chỗ', () => {
  assert.deepEqual(marked('She fell out with her best friend.', 'fall out with'), ['fell out with']);
  assert.deepEqual(marked('Put your warm socks on.', 'put on'), ['Put', 'on']);
  assert.deepEqual(marked('I asked my brother to pick me up.', 'ask somebody to do something'), ['asked', 'to']);
  assert.deepEqual(marked('She looks after her little brother.', 'look after someone'), ['looks after']);
  assert.deepEqual(marked('She works from Monday to Friday.', 'from ... to'), ['from', 'to']);
  assert.deepEqual(marked('The story is set in the 1960s.', 'be set in'), ['set in']);
});

test('tô hậu tố, viết tắt và từ trong ngoặc', () => {
  assert.deepEqual(marked('Pollution is a big problem.', '-tion'), ['Pollution']);
  assert.deepEqual(marked('Bring layers, e.g. a fleece.', 'e.g.'), ['e.g.']);
  assert.deepEqual(marked('She built her own PC.', 'personal computer (PC)'), ['PC']);
});

test('không tô nhầm từ nằm bên trong từ khác', () => {
  assert.deepEqual(marked('Demand for childcare has grown.', 'care'), []);
});

test('HTML được escape và dấu ** trong dữ liệu được ưu tiên', () => {
  assert.equal(
    formatVocabExample('Tom & Jerry <3 cheese.', 'cheese'),
    'Tom &amp; Jerry &lt;3 <mark class="grammar-focus">cheese</mark>.'
  );
  assert.equal(
    formatVocabExample('I like **this** one.', 'one'),
    'I like <mark class="grammar-focus">this</mark> one.'
  );
});
