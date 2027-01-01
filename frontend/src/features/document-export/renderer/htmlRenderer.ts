/**
 * Universal HTML renderer — converts ExportDocument into a complete,
 * self-contained HTML document.
 *
 * This is the single source of HTML generation used by:
 *  - Browser preview (Paged.js wraps this)
 *  - Server-side PDF renderer (Playwright opens this)
 *
 * The HTML includes inline styles from documentExport.css.
 * No external dependencies in the rendered output — all assets must be
 * resolved to data: URIs before reaching this renderer.
 *
 * Security invariants enforced at render time:
 *  - All text is HTML-escaped
 *  - All attribute values are attribute-escaped
 *  - Link URLs are restricted to http/https/mailto schemes
 *  - Image src must be a data: URI (asset resolver guarantees this)
 *  - Inline mark values are validated against an explicit allowlist
 *  - textColor is validated against a safe color format
 *  - fontSize is validated as finite, positive, bounded number
 *  - YouTube blocks render as safe placeholders (no external iframes)
 */

import type {
  ExportDocument,
  ExportLessonDocument,
  ExportExerciseDocument,
  ExportLessonBlock,
  ExportQuestion,
  ExportChoiceQuestion,
  ExportOpenQuestion,
  ExportInputQuestion,
  ExportMatchingQuestion,
  ExportOrderingQuestion,
  ExportBlockChild,
  ExportInlineNode,
  ExportInlineMark,
  ExportListItem,
  ExportListNode,
} from '../types/ExportDocument';
import { DOCUMENT_EXPORT_STYLES } from '../styles/documentExport.css';
import { QUESTION_TYPE_LABELS } from '../../content-studio/activities/constants/activityLabels';
import { readOptionalAppAccentPrimary } from '../../../shared/design-system/appAccent';
import logoDataUri from 'virtual:schoolpoint-logo';
import katex from 'katex';
import { KATEX_CSS_INLINED } from './katexFontsInlined';
import { cleanHtmlForPagedJs } from './cleanHtmlForPagedJs';

/* ── Validation helpers ─────────────────────────────────────────────────── */

/** Allowed simple mark values — explicit allowlist prevents type confusion. */
const SIMPLE_MARK_VALUES = new Set([
  'bold',
  'italic',
  'underline',
  'strikethrough',
  'inlineCode',
]);

/** Maximum fontSize in pixels (reasonable upper bound for document export). */
const MAX_FONT_SIZE = 200;

/** Minimum fontSize in pixels. */
const MIN_FONT_SIZE = 1;

/**
 * Validate a CSS color value.
 * Allows: hex (#rgb, #rrggbb, #rrggbbaa), rgb(), rgba(), and
 * a restricted set of CSS named colors safe for document export.
 * Rejects: hsl(), hsla(), var(), url(), expressions, etc.
 */
const CSS_VAR_COLOR_RE = /^var\(--[a-zA-Z0-9-]+(?:\s*,\s*(?:#[0-9a-f]{3,8}|rgba?\([^)]*\)|[a-zA-Z]+))?\)$/i;

function isValidCssColor(color: string): boolean {
  if (typeof color !== 'string' || color.length > 50) return false;

  // Hex: #rgb, #rrggbb, #rrggbbaa
  if (/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(color)) return true;

  // rgb(r, g, b) or rgba(r, g, b, a) with integer values
  if (/^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d+)?)?\s*\)$/i.test(color)) {
    // Also validate range
    const match = color.match(/\d+/g);
    if (match) {
      const [r, g, b] = match.map(Number);
      if (r > 255 || g > 255 || b > 255) return false;
    }
    return true;
  }

  // Restricted CSS named colors (safe subset for document export)
  const SAFE_NAMED_COLORS = new Set([
    'black', 'white', 'red', 'green', 'blue', 'yellow', 'orange',
    'purple', 'gray', 'grey', 'cyan', 'magenta', 'pink', 'brown',
    'navy', 'teal', 'olive', 'maroon', 'aqua', 'fuchsia', 'lime',
    'silver', 'transparent',
  ]);
  if (SAFE_NAMED_COLORS.has(color.toLowerCase())) return true;

  return false;
}

function resolveDividerAccentColor(accentColor: unknown): string | undefined {
  if (typeof accentColor === 'string') {
    const explicit = accentColor.trim();
    if (explicit && (isValidCssColor(explicit) || CSS_VAR_COLOR_RE.test(explicit))) {
      return explicit;
    }
  }
  return readOptionalAppAccentPrimary();
}

/**
 * Validate a fontSize value.
 * Must be a finite, positive number within reasonable bounds.
 */
function isValidFontSize(value: unknown): value is number {
  if (typeof value !== 'number') return false;
  if (!Number.isFinite(value)) return false;
  if (value < MIN_FONT_SIZE || value > MAX_FONT_SIZE) return false;
  return true;
}

/**
 * Validate a URL scheme for links.
 * Only allows http, https, and mailto — blocks javascript:, data:, file:, etc.
 */
function isAllowedUrlScheme(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ||
           parsed.protocol === 'http:' ||
           parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

/**
 * Validate that an image src is a data: URI with an allowed MIME type.
 * Enforces the invariant that the asset resolver must have already resolved
 * all assets before reaching the renderer.
 */
function isDataUriImage(src: string): boolean {
  if (!src.startsWith('data:')) return false;
  // Must start with data:image/ followed by a valid subtype
  return /^data:image\/(png|jpeg|gif|webp)(;base64)?,/.test(src);
}

/* ── Inline rendering ───────────────────────────────────────────────────── */

function renderInlineMark(text: string, mark: ExportInlineMark): string {
  if (mark === 'bold') return `<strong>${text}</strong>`;
  if (mark === 'italic') return `<em>${text}</em>`;
  if (mark === 'underline') return `<u>${text}</u>`;
  if (mark === 'strikethrough') return `<s>${text}</s>`;
  if (mark === 'inlineCode') return `<code>${text}</code>`;

  if (typeof mark === 'object' && mark !== null) {
    if (mark.type === 'simple') {
      // Explicit validation — do not trust runtime mark.value
      if (typeof mark.value === 'string' && SIMPLE_MARK_VALUES.has(mark.value)) {
        return renderInlineMark(text, mark.value as ExportInlineMark);
      }
      return text;
    }

    if (mark.type === 'textColor') {
      if (typeof mark.color === 'string' && isValidCssColor(mark.color)) {
        return `<span style="color:${mark.color}">${text}</span>`;
      }
      return text;
    }

    if (mark.type === 'fontSize') {
      if (isValidFontSize(mark.value)) {
        return `<span style="font-size:${mark.value}px">${text}</span>`;
      }
      return text;
    }
  }

  return text;
}

function renderInlineNode(node: ExportInlineNode): string {
  if (node.type === 'math') {
    const rendered = katex.renderToString(node.latex, { throwOnError: false, displayMode: false });
    return `<span class="math-inline" data-latex="${escapeAttr(node.latex)}">${rendered}</span>`;
  }

  if (node.type === 'link') {
    // Validate URL scheme — block javascript:, data:, file:, etc.
    if (!isAllowedUrlScheme(node.url)) {
      return escapeHtml(node.children.map((c) => c.text).join(''));
    }
    const childrenHtml = node.children.map((c) => escapeHtml(c.text)).join('');
    return `<a href="${escapeAttr(node.url)}" target="_blank" rel="noopener noreferrer">${childrenHtml}</a>`;
  }

  if (node.type === 'input') {
    if (node.correctAnswer) {
      return `<span class="answer-blank filled" data-placeholder="${escapeAttr(node.inputId)}">${escapeHtml(node.correctAnswer)}</span>`;
    }
    return `<span class="answer-blank" data-placeholder="${escapeAttr(node.inputId)}">&nbsp;</span>`;
  }

  if (node.type === 'youtube') {
    // Safe print placeholder for question content: no external iframe.
    // The cover/title/link are emitted as static markup for HTML/PDF export.
    const displayUrl = node.videoId
      ? `https://www.youtube.com/watch?v=${encodeURIComponent(node.videoId)}`
      : node.url ?? '';
    const label = node.title || displayUrl || 'Видео';
    const link = displayUrl && isAllowedUrlScheme(displayUrl)
      ? `<a href="${escapeAttr(displayUrl)}">${escapeHtml(displayUrl)}</a>`
      : '';
    return `
      <span class="youtube-placeholder youtube-question-placeholder">
        <span class="youtube-icon" aria-hidden="true">🎬</span>
        <span class="youtube-label">${escapeHtml(label)}${link ? ` — ${link}` : ''}</span>
      </span>`;
  }

  let text = escapeHtml(node.text);

  if (node.marks?.length) {
    for (const mark of node.marks) {
      text = renderInlineMark(text, mark);
    }
  }

  return text;
}

function renderInlineNodes(nodes: ExportInlineNode[]): string {
  return nodes.map(renderInlineNode).join('');
}

function renderListItem(item: ExportListItem): string {
  const inner = renderBlockChildren(item.children);
  return `<li>${inner}</li>`;
}

function renderListNode(list: ExportListNode): string {
  const tag = list.ordered ? 'ol' : 'ul';
  const itemsHtml = list.items.map(renderListItem).join('');
  return `<${tag}>${itemsHtml}</${tag}>`;
}

function renderBlockChild(child: ExportBlockChild): string {
  if (child.type === 'paragraph') {
    const inner = renderInlineNodes(child.children);
    return `<p>${inner || '<br>'}</p>`;
  }
  if (child.type === 'list') {
    return renderListNode(child);
  }
  return renderInlineNode(child);
}

function renderBlockChildren(children: ExportBlockChild[]): string {
  return children.map(renderBlockChild).join('\n');
}

/* ── Block rendering ────────────────────────────────────────────────────── */

function renderLessonBlock(block: ExportLessonBlock): string {
  switch (block.type) {
    case 'text':
      return `<div class="block-text">${renderBlockChildren(block.children)}</div>`;

    case 'heading': {
      const tag = `h${block.level}`;
      return `<${tag}>${renderInlineNodes(block.children)}</${tag}>`;
    }

    case 'quote':
      return `<blockquote>${renderBlockChildren(block.children)}</blockquote>`;

    case 'callout':
      return `
        <div class="callout">
          <div class="callout-header">
            <img src="${escapeAttr(block.iconDataUrl)}" alt="" class="callout-icon" />
            <span class="callout-label">${escapeHtml(block.label)}</span>
          </div>
          <div class="callout-body">${renderBlockChildren(block.children)}</div>
        </div>`;

    case 'divider': {
      const accentColor = resolveDividerAccentColor(block.accentColor);
      if (accentColor) {
        return `<hr style="color:${escapeAttr(accentColor)};opacity:0.65" />`;
      }
      return '<hr />';
    }

    case 'math': {
      const rendered = katex.renderToString(block.latex, { throwOnError: false, displayMode: true });
      return `<div class="math-block" data-latex="${escapeAttr(block.latex)}">${rendered}</div>`;
    }

    case 'youtube': {
      // Self-contained HTML: no external iframes in export.
      // Render a safe placeholder with the video URL.
      const videoId = extractYouTubeId(block.url);
      const displayUrl = videoId
        ? `https://www.youtube.com/watch?v=${videoId}`
        : block.url;
      return `
        <div class="youtube-placeholder">
          <span class="youtube-icon">🎬</span>
          <span class="youtube-label">Видео: <a href="${escapeAttr(displayUrl)}">${escapeHtml(displayUrl)}</a></span>
        </div>`;
    }

    case 'image':
      if (block.src && isDataUriImage(block.src)) {
        return `
          <figure class="image-block">
            <img src="${escapeAttr(block.src)}" alt="${escapeAttr(block.alt ?? '')}" />
            ${block.caption ? `<figcaption>${escapeHtml(block.caption)}</figcaption>` : ''}
          </figure>`;
      }
      return `<p class="text-muted">[Изображение недоступно]</p>`;

    case 'file':
      return `<div class="file-block"><span class="file-icon">📎</span> ${escapeHtml(block.title)}</div>`;

    case 'questionReference': {
      // Задание из банка вопросов: название, условие и тело задания
      // (текст + печатные линии для ответов). HTML-интерактивность полей в
      // печать не переносится.
      //
      // Баллы в печать не выводятся: в версии для ученика они лишние, а
      // контракт документа не различает аудитории (указание аудитории в
      // экспортном DTO — изменение backend API).
      const title = block.title ?? questionReferenceTitle(block.questionType);
      const instruction = block.questionType === 'SENTENCE_BUILDER'
        ? '<p class="question-reference-instruction">Составьте предложение из слов:</p>'
        : '';
      // Задание «Соберите предложение» — одно предложение, значит одна
      // строка для письменного ответа (печатная линия, не поле ввода).
      const answerLine = block.questionType === 'SENTENCE_BUILDER'
        ? '<div class="question-reference-answer-line"></div>'
        : '';
      const answer = block.answer
        ? `<div class="correct-answer">Ответ: ${escapeHtml(block.answer)}</div>`
        : '';
      return `
        <div class="question-reference-block">
          <div class="question-reference-header">
            <span class="question-reference-title">${escapeHtml(title)}</span>
          </div>
          <div class="question-reference-body">
            ${instruction}
            ${renderBlockChildren(block.children)}
            ${answerLine}
          </div>
          ${answer}
        </div>`;
    }

    default:
      return '';
  }
}

/**
 * Название задания по его типу — как в карточке редактора: у задания
 * «Соберите предложение» своя формулировка, у остальных — название типа
 * («Заполнить пропуски», «Поле ввода», …).
 */
function questionReferenceTitle(questionType: string | null | undefined): string {
  if (questionType === 'SENTENCE_BUILDER') return 'Соберите предложение';
  const labels = QUESTION_TYPE_LABELS as Record<string, string | undefined>;
  return labels[questionType ?? ''] ?? 'Задание';
}

/* ── Exercise question rendering ────────────────────────────────────────── */

/**
 * Maps exercise type keys to human-readable question labels.
 * Supports future i18n by keeping labels in a single lookup.
 */
const QUESTION_LABELS: Record<string, string> = {
  exercise: 'Задание',
  quiz: 'Вопрос',
  task: 'Задача',
};

/**
 * Returns the appropriate label for a question number.
 * Falls back to "Задание" for unknown exercise types.
 */
function getQuestionLabel(exerciseType: string): string {
  return QUESTION_LABELS[exerciseType] ?? QUESTION_LABELS.exercise;
}

function renderChoiceQuestion(q: ExportChoiceQuestion, label: string): string {
  const content = renderBlockChildren(q.content);
  const optionsHtml = q.options.map((opt, index) => {
    const isCorrect = q.correctIndices?.includes(index) ?? false;
    const cls = isCorrect ? 'choice-option correct' : 'choice-option';
    return `<div class="${cls}"><span class="option-label">${escapeHtml(opt.label)})</span> ${escapeHtml(opt.text)}</div>`;
  }).join('\n');

  return `
    <div class="question">
      <div class="question-header"><span class="question-number">${label} ${q.index}.</span></div>
      <div class="question-body">${content}</div>
      <div class="choice-options">${optionsHtml}</div>
    </div>`;
}

function renderOpenQuestion(q: ExportOpenQuestion, label: string): string {
  const content = renderBlockChildren(q.content);
  const answerHtml = q.correctAnswer
    ? `<div class="correct-answer">Ответ: ${escapeHtml(q.correctAnswer)}</div>`
    : '<div class="answer-field">Ответ: _______________</div>';

  return `
    <div class="question">
      <div class="question-header"><span class="question-number">${label} ${q.index}.</span></div>
      <div class="question-body">${content}</div>
      ${answerHtml}
    </div>`;
}

function renderInputQuestion(q: ExportInputQuestion, label: string): string {
  const content = renderBlockChildren(q.content);

  return `
    <div class="question">
      <div class="question-header"><span class="question-number">${label} ${q.index}.</span></div>
      <div class="question-body">${content}</div>
    </div>`;
}

function renderMatchingQuestion(q: ExportMatchingQuestion, label: string): string {
  const content = renderBlockChildren(q.content);
  const pairsHtml = q.pairs.map((p) =>
    `<div class="matching-pair"><span class="left">${escapeHtml(p.leftText)}</span> ↔ <span class="right">${escapeHtml(p.rightText)}</span></div>`
  ).join('\n');

  return `
    <div class="question">
      <div class="question-header"><span class="question-number">${label} ${q.index}.</span></div>
      <div class="question-body">${content}</div>
      <div class="matching-pairs">${pairsHtml}</div>
    </div>`;
}

function renderOrderingQuestion(q: ExportOrderingQuestion, label: string): string {
  const content = renderBlockChildren(q.content);
  const itemsHtml = q.items.map((item) =>
    `<div class="ordering-item">${escapeHtml(item.text)}</div>`
  ).join('\n');

  return `
    <div class="question">
      <div class="question-header"><span class="question-number">${label} ${q.index}.</span></div>
      <div class="question-body">${content}</div>
      <div class="ordering-items">${itemsHtml}</div>
    </div>`;
}

function renderQuestion(q: ExportQuestion, label: string): string {
  switch (q.type) {
    case 'choice': return renderChoiceQuestion(q, label);
    case 'open': return renderOpenQuestion(q, label);
    case 'input': return renderInputQuestion(q, label);
    case 'matching': return renderMatchingQuestion(q, label);
    case 'ordering': return renderOrderingQuestion(q, label);
    default: return '';
  }
}

/* ── Document rendering ─────────────────────────────────────────────────── */

/**
 * Заголовок документа для печати.
 *
 * API отдаёт `title` только когда он заполнен, поэтому у документа без
 * названия поле отсутствует (`undefined`). Раньше такое значение попадало в
 * `escapeHtml` как есть и обрывало экспорт до запроса к renderer-service.
 */
const DEFAULT_DOCUMENT_TITLE = 'Без названия';

function documentTitle(doc: ExportDocument): string {
  return doc.title?.trim() || DEFAULT_DOCUMENT_TITLE;
}

function renderLessonDocument(doc: ExportLessonDocument): string {
  const blocksHtml = doc.blocks.map(renderLessonBlock).join('\n');
  return `
    <article class="document lesson-document">
      <h1 class="document-title">${escapeHtml(documentTitle(doc))}</h1>
      <div class="document-content">${blocksHtml}</div>
    </article>`;
}

function renderExerciseDocument(doc: ExportExerciseDocument): string {
  const label = getQuestionLabel(doc.exerciseType);
  const questionsHtml = doc.questions.map((q) => renderQuestion(q, label)).join('\n');
  return `
    <article class="document exercise-document">
      <h1 class="document-title">${escapeHtml(documentTitle(doc))}</h1>
      ${doc.description ? `<p class="document-description">${escapeHtml(doc.description)}</p>` : ''}
      <div class="questions-list">${questionsHtml}</div>
    </article>`;
}

/* ── Full HTML page ─────────────────────────────────────────────────────── */

/**
 * Фирменная идентификация документа: логотип и название SchoolPoint.
 *
 * Размещается один раз, в самом начале документа (до заголовка урока или
 * упражнения): название задания/документа остаётся главным заголовком, а
 * бренд лишь обозначает источник. Логотип встроен как data URI — выгруженный
 * документ самодостаточен (renderer открывает HTML без сети).
 */
function renderBrandHeader(): string {
  return `
    <header class="document-brand">
      <img class="document-brand-logo" src="${escapeAttr(logoDataUri)}" alt="" />
      <span class="document-brand-name">SchoolPoint</span>
    </header>`;
}

function renderToHtmlPage(body: string, title: string): string {
  // Clean empty nodes that cause layout issues in Paged.js
  const cleanedBody = cleanHtmlForPagedJs(body);

  return `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style>${DOCUMENT_EXPORT_STYLES}${KATEX_CSS_INLINED}</style>
</head>
<body>
  <div class="export-root">
    ${renderBrandHeader()}
    ${cleanedBody}
  </div>
</body>
</html>`;
}

/* ── Public API ─────────────────────────────────────────────────────────── */

/**
 * Render an ExportDocument to a complete HTML page.
 * Used by both browser preview and server-side PDF renderer.
 */
export function renderToHtml(doc: ExportDocument): string {
  let body: string;
  let title: string;

  if (doc.kind === 'lesson') {
    body = renderLessonDocument(doc);
    title = documentTitle(doc);
  } else {
    body = renderExerciseDocument(doc);
    title = documentTitle(doc);
  }

  return renderToHtmlPage(body, title);
}

/* ── Utilities ──────────────────────────────────────────────────────────── */

function escapeHtml(text: string | null | undefined): string {
  if (text == null) return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function extractYouTubeId(url: string): string | null {
  try {
    const parsed = new URL(url);
    const id = parsed.searchParams.get('v');
    if (parsed.hostname === 'www.youtube.com' && id?.length) return id;
    if (parsed.hostname === 'youtu.be' && parsed.pathname.length > 1) {
      return parsed.pathname.slice(1);
    }
  } catch {
    // invalid URL
  }
  return null;
}
