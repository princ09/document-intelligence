// Document intelligence: page-aware chunking, BM25 retrieval, regex field extraction and
// extractive Q&A with page citations. No external service; PDF text comes from pdf.js in the browser.
const STOP = new Set('a an the and or to of in on for with is are was were be been it its this that at as by from have has had do does did not no can could would will shall should if then than so such into about over after before between under each any all both'.split(' '));
const stem = w => /^[0-9.,'-]+$/.test(w) || w.length <= 3 ? w : w.replace(/(ing|ed|es|s)$/, '') || w; // numbers keep separators; words are lightly stemmed
export const tokenize = s => (String(s).toLowerCase().match(/[a-z0-9]+(?:[',.-][a-z0-9]+)*/g) || []).map(stem).filter(w => !STOP.has(w) && w.length > 1);
export const sentences = text => {
  const prot = String(text).replace(/(\d)\.(\d)/g, '$1\u00b7$2').replace(/\b(Rs|Mr|Mrs|Ms|Dr|No|vs|etc|approx)\./gi, '$1\u00b7'); // decimals and abbreviations are not sentence ends
  return prot.split(/(?<=[.!?;])\s+|\n+/).map(s => s.replace(/\u00b7/g, '.').trim()).filter(s => s.length > 2);
};

// Pack sentences into overlapping chunks, never crossing maxChars, tracking source pages.
// boundary = character offset where the text moves from pageStart to pageEnd (for citations).
export function chunkPages(pages, { maxChars = 900, overlap = 1 } = {}) {
  const chunks = []; let cur = null;
  const flush = () => { if (cur && cur.text.trim()) chunks.push({ id: chunks.length, pageStart: cur.pageStart, pageEnd: cur.pageEnd, boundary: cur.boundary, text: cur.text.trim() }); cur = null; };
  const fresh = tail => {
    const c = { pageStart: tail.length ? tail[0].page : 0, pageEnd: tail.length ? tail[tail.length - 1].page : 0, text: tail.map(t => t.s).join(' '), _tail: [...tail], boundary: null };
    for (let i = 0, off = 0; i + 1 < c._tail.length; i++) { if (c._tail[i + 1].page !== c._tail[i].page && c.boundary === null) c.boundary = off + c._tail[i].s.length; off += c._tail[i].s.length + 1; }
    return c;
  };
  for (const p of pages) {
    for (const s of sentences(p.text)) {
      if (!cur) cur = fresh([]);
      if (!cur.text) { cur.pageStart = cur.pageEnd = p.page; }
      if (cur.text && cur.text.length + s.length + 1 > maxChars) { let tail = overlap > 0 ? cur._tail.slice(-overlap) : []; flush(); if (tail.length && tail.map(t => t.s).join(' ').length + s.length + 1 > maxChars) tail = tail.slice(1); cur = fresh(tail); if (!cur.text) { cur.pageStart = cur.pageEnd = p.page; } }
      if (cur.text && cur.pageEnd !== p.page && cur.boundary === null) cur.boundary = cur.text.length;
      cur.text += (cur.text ? ' ' : '') + s;
      cur._tail.push({ s, page: p.page });
      cur.pageEnd = p.page;
    }
  }
  flush();
  return chunks;
}

export class BM25 {
  constructor(chunks, { k1 = 1.5, b = 0.75 } = {}) {
    this.chunks = chunks; this.k1 = k1; this.b = b;
    this.tfs = chunks.map(c => { const m = new Map(); for (const t of tokenize(c.text)) m.set(t, (m.get(t) || 0) + 1); return m; });
    this.dl = this.tfs.map(m => [...m.values()].reduce((a, x) => a + x, 0));
    this.avgdl = this.dl.reduce((a, x) => a + x, 0) / (this.dl.length || 1) || 1;
    this.df = new Map();
    for (const m of this.tfs) for (const t of m.keys()) this.df.set(t, (this.df.get(t) || 0) + 1);
  }
  idf(t) { const n = this.chunks.length, df = this.df.get(t) || 0; return Math.log(1 + (n - df + 0.5) / (df + 0.5)); }
  rank(query, k = 5) {
    const q = [...new Set(tokenize(query))];
    return this.chunks.map((c, i) => {
      let s = 0; for (const t of q) { const f = this.tfs[i].get(t) || 0; if (!f) continue; s += this.idf(t) * f * (this.k1 + 1) / (f + this.k1 * (1 - this.b + this.b * this.dl[i] / this.avgdl)); }
      return { chunk: c, score: +s.toFixed(3) };
    }).filter(r => r.score > 0).sort((a, b) => b.score - a.score).slice(0, k);
  }
}

// Regex field extraction for invoice-style documents. Each hit records the page it was found on.
const FIELD_PATTERNS = [
  ['invoice number', /\binvoice\s*(?:no\.?|number|#)?\s*[:#]?\s*([A-Z][A-Z0-9-]{3,})/i],
  ['invoice date', /\binvoice\s*date[:\s]+(\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}|[A-Z][a-z]+\s+\d{1,2},?\s+\d{4})/i],
  ['due date', /\bdue\s*date[:\s]+(\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}|[A-Z][a-z]+\s+\d{1,2},?\s+\d{4})/i],
  ['total', /\btotal\s*(?:amount\s*)?(?:due|payable)?\s*[:\s]\s*(?:Rs\.?|INR|\$|€|£)?\s*([\d,]+(?:\.\d{1,2})?)/i],
  ['subtotal', /\bsubtotal\s*[:\s]\s*(?:Rs\.?|INR|\$|€|£)?\s*([\d,]+(?:\.\d{1,2})?)/i],
  ['tax id', /\b(\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9])\b/],
  ['email', /([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/i],
  ['phone', /\b(\+?\d[\d\s-]{8,14}\d)\b/],
];
export function extractFields(pages) {
  const out = [];
  for (const [name, re] of FIELD_PATTERNS) {
    for (const p of pages) { const m = p.text.match(re); if (m) { out.push({ name, value: m[1].trim(), page: p.page }); break; } }
  }
  return out;
}

// Extractive Q&A: BM25 to find the best chunks, then sentence scoring inside them.
// Every claim in the answer comes back with its page and the exact source sentence.
export function answer(question, bm25, { maxSentences = 2 } = {}) {
  const q = new Set(tokenize(question));
  if (!q.size) return { answer: null, citations: [] };
  const asksQuantity = /^how (long|much|many|old|often)\b/i.test(question.trim());
  const top = bm25.rank(question, 4);
  if (!top.length) return { answer: null, citations: [] };
  const scored = [];
  for (const { chunk, score } of top) {
    for (const s of sentences(chunk.text)) {
      const toks = new Set(tokenize(s));
      const hit = [...q].filter(t => toks.has(t)).length;
      let w = hit / q.size + hit / Math.max(toks.size, 1) + score * 0.05;
      if (asksQuantity && /(\d[\d,]*(?:\.\d+)?\s*(?:%|days?|weeks?|months?|years?|hours?|rs\.?|inr|usd|\$|€|£)|(?:rs\.?|inr|\$|€|£)\s*[\d,]+)/i.test(s)) w += 0.35; // "how long/much/many" wants the sentence with the figure and its unit
      if (hit) scored.push({ s, page: s2p(chunk, s), chunk, w, hit });
    }
  }
  if (!scored.length) return { answer: null, citations: [] };
  scored.sort((a, b) => b.w - a.w);
  const seen = new Set(); const picked = [];
  for (const c of scored) { const key = c.s.slice(0, 60); if (seen.has(key)) continue; seen.add(key); picked.push(c); if (picked.length >= maxSentences) break; }
  const best = picked[0];
  const found = [...q].filter(t => bm25.df.get(t) > 0); // query words that exist anywhere in the document
  const coverage = found.length ? [...q].filter(t => found.includes(t) && tokenize(best.s).includes(t)).length / found.length : 0;
  if (!found.length || (coverage < 0.4 && best.hit < 2)) return { answer: null, citations: [{ page: best.page, snippet: best.s, score: +best.w.toFixed(2), weak: true }] };
  return {
    answer: picked.map(c => c.s).join(' '),
    citations: picked.map(c => ({ page: c.page, snippet: c.s, score: +c.w.toFixed(2) })),
  };
}
function s2p(chunk, s) { if (chunk.pageStart === chunk.pageEnd || chunk.boundary === null) return chunk.pageStart; const i = chunk.text.indexOf(s); return i >= 0 && i >= chunk.boundary ? chunk.pageEnd : chunk.pageStart; }
