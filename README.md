# Document intelligence

Upload a PDF (or use the built-in sample) and get structured fields, page-aware chunks and extractive question answering with citations. Runs entirely in the browser: PDF text extraction uses pdf.js from a CDN, everything else is plain JavaScript. Nothing is uploaded to a server.

- **Live demo:** https://princ09.github.io/document-intelligence/

## How it works
- **Ingest:** pdf.js reads the PDF page by page, so every chunk remembers which page it came from.
- **Chunking:** sentences are packed into overlapping chunks (~900 characters) that record their page range and the exact offset of a page break, so citations point at the right page even when a chunk straddles two pages. Abbreviations and decimal numbers are protected so they do not split sentences.
- **Field extraction:** invoice-style fields (invoice number, dates, total, tax id, email, phone) come from patterns, each reported with the page it was found on.
- **Q&A:** BM25 ranks chunks for the question, then sentences inside the best chunks are scored by query-term overlap. "How long / how much" questions prefer the sentence carrying a number with a unit. The answer is the top sentences verbatim, each with its page and source sentence quoted. If the question's words are not in the document, it says so instead of guessing.

## Run
    npm test
Open `docs/index.html` through any static server (it uses ES modules). Loading a PDF needs internet once, for the pdf.js CDN; the sample document works fully offline.

## Honest limits
- Retrieval is keyword-based (BM25), not semantic: it cannot tell that "send back" means "return", and it will miss answers phrased with different words. A real system would add embeddings.
- Q&A is extractive: it quotes sentences, it does not synthesize. Answers to questions spanning several sentences can read choppy.
- Field patterns target invoice-like English documents; other layouts and languages need new patterns.
- Scanned PDFs without a text layer come out empty; there is no OCR.
