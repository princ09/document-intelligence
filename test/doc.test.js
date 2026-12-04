import test from 'node:test'; import assert from 'node:assert/strict';
import { tokenize, sentences, chunkPages, BM25, extractFields, answer } from '../docs/engine.js';
import { SAMPLE } from '../docs/sample.js';

test('tokenize drops stop words and punctuation', () => { assert.deepEqual(tokenize('The Total is Rs. 5,546.00!'), ['total', 'rs', '5,546.00']); assert.deepEqual(tokenize('the and or'), []); });
test('chunking respects size, overlap and page attribution', () => {
  const pages = [{ page: 1, text: 'Alpha beta gamma. Delta epsilon zeta.' }, { page: 2, text: 'Eta theta iota. Kappa lambda mu.' }];
  const c = chunkPages(pages, { maxChars: 40, overlap: 1 });
  assert.ok(c.every(x => x.text.length <= 41));
  assert.equal(c[1].pageStart, 1); assert.equal(c[1].pageEnd, 2); // straddling chunk
  assert.equal(c[1].text.includes('Delta epsilon zeta.'), true); // overlap carries the last sentence
  assert.equal(chunkPages(pages, { maxChars: 40, overlap: 0 })[1].text.startsWith('Eta theta iota.'), true);
  const one = chunkPages([{ page: 7, text: 'Only page here.' }]); assert.deepEqual([one[0].pageStart, one[0].pageEnd], [7, 7]);
});
test('BM25 ranks the relevant chunk first and ignores noise', () => {
  const chunks = chunkPages(SAMPLE); const b = new BM25(chunks);
  const r = b.rank('when is the refund window for unused goods');
  assert.ok(r[0].chunk.text.includes('30 days'));
  assert.ok(r[0].chunk.pageStart >= 3 - 1); // found on the refund page (or straddling it)
  assert.equal(b.rank('zqx vwj kkd').length, 0);
});
test('field extraction finds invoice fields with the right pages', () => {
  const f = Object.fromEntries(extractFields(SAMPLE).map(x => [x.name, x]));
  assert.equal(f['invoice number'].value, 'INV-2026-0417'); assert.equal(f['invoice number'].page, 1);
  assert.equal(f['due date'].value, 'April 2, 2026');
  assert.equal(f['total'].value, '5,546.00');
  assert.equal(f['tax id'].value, '27AABCA1234F1Z5');
  assert.equal(f['email'].value, 'billing@acme-components.example');
});
test('Q&A answers extractively with page citations', () => {
  const b = new BM25(chunkPages(SAMPLE));
  const a = answer('How long do I have to ask for a refund?', b);
  assert.match(a.answer, /30 days/); assert.equal(a.citations[0].page, 3);
  const d = answer('What is the delivery fee for small orders?', b);
  assert.match(d.answer, /250/); assert.equal(d.citations[0].page, 2);
});
test('off-topic questions get no answer, not a guess', () => {
  const b = new BM25(chunkPages(SAMPLE));
  assert.equal(answer('What is the capital of France?', b).answer, null);
  assert.equal(answer('', b).answer, null);
});
test('citations keep the true page even when a chunk straddles a page break', () => {
  const pages = [{ page: 1, text: 'The setup fee is one hundred rupees. '.repeat(8) }, { page: 2, text: 'Refunds take seven working days. ' + 'More filler text here. '.repeat(6) }];
  const b = new BM25(chunkPages(pages, { maxChars: 200, overlap: 1 }));
  const a = answer('how long do refunds take', b);
  assert.match(a.answer, /seven working days/); assert.equal(a.citations[0].page, 2);
});
