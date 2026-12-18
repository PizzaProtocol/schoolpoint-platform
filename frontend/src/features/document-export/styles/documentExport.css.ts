/**
 * documentExport.css — Single source of truth for document export styling.
 *
 * Used by both browser preview (Paged.js) and Playwright PDF renderer.
 * This file is imported as a CSS module and also injected as raw CSS
 * into the exported HTML via the renderer.
 */

/* ── Exported as raw string for HTML injection ──────────────────────────── */

export const DOCUMENT_EXPORT_STYLES = `
/* ═══════════════════════════════════════════════════════════════════════════
   SchoolPoint Document Export — Canonical Styles
   ═══════════════════════════════════════════════════════════════════════════ */

@page {
  size: A4;
  margin: 15mm 18mm 25mm 18mm;
  @bottom-center {
    content: counter(page) " / " counter(pages);
    font-family: 'Segoe UI', 'Roboto', 'Helvetica Neue', Arial, sans-serif;
    font-size: 10px;
    color: #999;
  }
}

* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  margin: 0;
  padding: 0;
  font-family: 'Segoe UI', 'Roboto', 'Helvetica Neue', Arial, sans-serif;
  font-size: 14px;
  line-height: 1.6;
  color: #1a1a1a;
  background: #fff;
}

.export-root {
  width: 100%;
}

p {
  orphans: 3;
  widows: 3;
}

/* ── Document structure ─────────────────────────────────────────────────── */

.document-title {
  font-size: 22px;
  font-weight: 700;
  margin: 0 0 8px 0;
  color: #111;
}

.document-description {
  font-size: 14px;
  color: #555;
  margin: 0 0 16px 0;
  font-style: italic;
}

.document-content {
  margin-top: 16px;
}

/* ── Headings ───────────────────────────────────────────────────────────── */

h1 { font-size: 22px; font-weight: 700; margin: 20px 0 8px 0; color: #111; }
h2 { font-size: 18px; font-weight: 600; margin: 18px 0 6px 0; color: #222; }
h3 { font-size: 16px; font-weight: 600; margin: 16px 0 5px 0; color: #333; }
h4 { font-size: 15px; font-weight: 600; margin: 14px 0 4px 0; color: #333; }
h5 { font-size: 14px; font-weight: 600; margin: 12px 0 4px 0; color: #444; }
h6 { font-size: 13px; font-weight: 600; margin: 10px 0 3px 0; color: #444; }

/* ── Block types ────────────────────────────────────────────────────────── */

.block-text {
  margin: 8px 0;
}

.block-text p {
  margin: 0 0 6px 0;
}

blockquote {
  margin: 12px 0;
  padding: 12px 16px;
  border-left: 4px solid #e0e0e0;
  background: #f9f9f9;
  border-radius: 0 6px 6px 0;
  color: #333;
}

blockquote p {
  margin: 0;
}

hr {
  border: none;
  height: 1px;
  width: 100%;
  margin: 24px 0;
  padding: 0;
  color: rgba(0, 0, 0, 0.18);
  background: linear-gradient(90deg, transparent 0%, currentColor 15%, currentColor 85%, transparent 100%);
  opacity: 1;
}

code {
  font-family: 'SF Mono', 'Fira Code', 'Consolas', monospace;
  font-size: 13px;
  background: #f0f0f0;
  padding: 1px 5px;
  border-radius: 3px;
  white-space: pre-wrap;
  word-break: break-word;
}

/* ── Callout ────────────────────────────────────────────────────────────── */

.callout {
  display: flex;
  gap: 12px;
  padding: 14px 16px;
  border-radius: 8px;
  border: 1px solid #e0e0e0;
  background: #f9fafb;
  margin: 12px 0;
  break-inside: avoid;
  page-break-inside: avoid;
  print-color-adjust: exact;
  -webkit-print-color-adjust: exact;
}

.callout-header {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
}

.callout-icon {
  width: 22px;
  height: 22px;
}

.callout-label {
  font-weight: 600;
  font-size: 13px;
}

.callout-body {
  flex: 1;
  min-width: 0;
}

.callout-body p {
  margin: 0 0 6px 0;
}

/* ── Math ───────────────────────────────────────────────────────────────── */

.math-block {
  text-align: center;
  padding: 12px 0;
  overflow-x: auto;
  break-inside: avoid;
  page-break-inside: avoid;
}

.math-inline {
  display: inline;
  padding: 0 2px;
}

/* ── YouTube placeholder ────────────────────────────────────────────────── */

.youtube-placeholder {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  border: 1px solid #e0e0e0;
  border-radius: 8px;
  background: #f9fafb;
  margin: 12px 0;
  break-inside: avoid;
  page-break-inside: avoid;
}

.youtube-icon {
  font-size: 24px;
  flex-shrink: 0;
}

.youtube-label {
  font-size: 13px;
  color: #555;
}

.youtube-label a {
  color: #1976d2;
  text-decoration: none;
}

.youtube-label a:hover {
  text-decoration: underline;
}

/* ── Images ─────────────────────────────────────────────────────────────── */

.image-block {
  margin: 12px 0;
  text-align: center;
  break-inside: avoid;
  page-break-inside: avoid;
}

.image-block img {
  max-width: 100%;
  height: auto;
  border-radius: 6px;
}

.image-block figcaption {
  font-size: 12px;
  color: #666;
  margin-top: 6px;
  text-align: center;
}

/* ── File ───────────────────────────────────────────────────────────────── */

.file-block {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  border: 1px solid #e0e0e0;
  border-radius: 6px;
  background: #fafafa;
  margin: 8px 0;
}

/* ── Exercise questions ─────────────────────────────────────────────────── */

.questions-list {
  margin-top: 16px;
}

.question {
  margin: 16px 0;
  padding: 12px 0;
  border-bottom: 1px solid #eee;
  break-inside: avoid;
  page-break-inside: avoid;
}

.question:last-child {
  border-bottom: none;
}

.question-header {
  margin-bottom: 6px;
}

.question-number {
  font-weight: 700;
  font-size: 14px;
}

.question-body {
  margin: 6px 0 10px 0;
}

.question-body p {
  margin: 0 0 4px 0;
}

/* ── Choice options ─────────────────────────────────────────────────────── */

.choice-options {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.choice-option {
  padding: 8px 12px;
  border: 1px solid #e0e0e0;
  border-radius: 6px;
  font-size: 13px;
  line-height: 1.4;
}

.choice-option.correct {
  background: #e8f5e9;
  border-color: #a5d6a7;
  print-color-adjust: exact;
  -webkit-print-color-adjust: exact;
}

.option-label {
  font-weight: 600;
  margin-right: 6px;
  color: #333;
}

/* ── Open answer ────────────────────────────────────────────────────────── */

.answer-field {
  margin-top: 8px;
  padding: 8px 12px;
  border: 1px dashed #ccc;
  border-radius: 6px;
  color: #999;
  font-size: 13px;
}

.correct-answer {
  margin-top: 8px;
  padding: 8px 12px;
  background: #e8f5e9;
  border: 1px solid #a5d6a7;
  border-radius: 6px;
  font-size: 13px;
  color: #2e7d32;
  print-color-adjust: exact;
  -webkit-print-color-adjust: exact;
}

/* ── Inline answer blanks (FILL_GAPS) ─────────────────────────────────────── */

.answer-blank {
  display: inline-block;
  min-width: 80px;
  border-bottom: 1.5px solid #555;
  text-align: center;
  padding: 0 4px;
  color: #999;
  font-style: italic;
}

.answer-blank.filled {
  border-bottom-color: #2e7d32;
  color: #2e7d32;
  font-style: normal;
  font-weight: 600;
}

/* ── Фирменная идентификация документа ───────────────────────────────────── */

.document-brand {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 14px;
}

.document-brand-logo {
  width: 36px;
  height: 36px;
  object-fit: contain;
  flex-shrink: 0;
}

.document-brand-name {
  font-weight: 700;
  font-size: 15px;
  letter-spacing: -0.01em;
  color: #333;
}

/* ── QUESTION_REFERENCE — задание, встроенное в урок ─────────────────────── */

/*
 * Задание печатается как обычный блок учебного листа — без карточки,
 * рамки и скруглений (тот же приём, что у вопросов упражнения: .question).
 * Между соседними заданиями остаётся вертикальный отступ, а снизу —
 * тонкий разделитель, как у вопросов упражнения.
 */
.question-reference-block {
  margin: 16px 0;
  padding: 12px 0;
  border-bottom: 1px solid #eee;
  break-inside: avoid;
  page-break-inside: avoid;
}

.question-reference-block:last-child {
  border-bottom: none;
}

.question-reference-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 6px;
}

.question-reference-title {
  font-weight: 600;
}

.question-reference-points {
  color: #666;
  font-size: 0.9em;
  white-space: nowrap;
}

.question-reference-instruction {
  margin: 0 0 4px;
  color: #444;
}

/*
 * Линия для письменного ответа (задание «Соберите предложение»).
 * Печатная линия, а не поле ввода: ответ ученик пишет от руки.
 */
.question-reference-answer-line {
  margin-top: 24px;
  margin-bottom: 12px;
  height: 0;
  border-bottom: 1.5px solid #222;
}

/* ── Input fields ───────────────────────────────────────────────────────── */

.input-fields {
  margin-top: 8px;
}

.input-field {
  padding: 6px 0;
  font-size: 13px;
}

.field-label {
  font-weight: 600;
  margin-right: 6px;
}

/* ── Matching ───────────────────────────────────────────────────────────── */

.matching-pairs {
  margin-top: 8px;
}

.matching-pair {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 0;
  font-size: 13px;
}

.matching-pair .left {
  font-weight: 500;
}

.matching-pair .right {
  font-weight: 500;
}

/* ── Ordering ───────────────────────────────────────────────────────────── */

.ordering-items {
  margin-top: 8px;
}

.ordering-item {
  padding: 6px 12px;
  border: 1px solid #e0e0e0;
  border-radius: 6px;
  margin: 4px 0;
  font-size: 13px;
}

/* ── Utilities ──────────────────────────────────────────────────────────── */

.text-muted {
  color: #999;
  font-style: italic;
}

/* ── Source content reset — prevent desktop app styles from leaking ─────── */
/* These classes live on the original HTML body content. Paged.js clones them
   into .pagedjs_page_content. Any flex, min-height, or alignment from the
   app CSS will cause white space on the first page.
   SCOPED to .pagedjs_pages so the original DOM in body can still be hidden. */

.pagedjs_pages .export-root,
.pagedjs_pages .document,
.pagedjs_pages .exercise-document,
.pagedjs_pages .lesson-document {
  display: block !important;
  width: auto !important;
  height: auto !important;
  min-height: 0 !important;
  max-height: none !important;
  margin: 0 !important;
  padding: 0 !important;
  flex: none !important;
  align-self: auto !important;
  justify-self: auto !important;
  align-content: start !important;
  align-items: stretch !important;
  justify-content: start !important;
  grid-template-rows: none !important;
  grid-template-columns: none !important;
  grid-auto-rows: none !important;
  overflow: visible !important;
  position: static !important;
}

/* ── Paged.js page container overrides ──────────────────────────────────── */
/* Prevent double margins: @page sets margins, .page must not add more. */
/* Force top-aligned block flow to prevent content starting in the middle. */

.page {
  padding: 0;
  width: auto;
  min-height: auto;
  box-sizing: border-box;
}

.pagedjs_page {
  box-sizing: border-box;
}

/* Force block layout on Paged.js area — prevent any flex/grid centering */
.pagedjs_area {
  display: block !important;
  align-content: start !important;
  justify-content: start !important;
}

/* Force block layout on page content — prevent multi-column centering */
.pagedjs_page_content {
  box-sizing: border-box;
  display: block !important;
  column-fill: auto !important;
  align-content: start !important;
}

/* Force block layout on inner content div — prevent height inheritance issues */
.pagedjs_page_content > div {
  display: block !important;
  height: auto !important;
  align-content: start !important;
}

/* Kill margin/padding on first child of each page */
.pagedjs_page_content > div > :first-child {
  margin-top: 0 !important;
  padding-top: 0 !important;
}

/* Safety net: Hide empty paragraphs that survived cleaning */
p:empty,
p:has(> br:only-child),
p:has(> :not(:has(*)):empty) {
  display: none !important;
  height: 0 !important;
  margin: 0 !important;
  padding: 0 !important;
  line-height: 0 !important;
}

/* Hide empty divs without class names */
div:not([class]):empty,
div:not([class]):has(> br:only-child) {
  display: none !important;
  height: 0 !important;
  margin: 0 !important;
  padding: 0 !important;
}

/* Kill top margins on document structure */
.document-title,
.document-description,
.document-content,
.questions-list {
  margin-top: 0 !important;
}

/* ── Print overrides ────────────────────────────────────────────────────── */

@media print {
  .export-root {
    padding: 0;
  }
}
`;
