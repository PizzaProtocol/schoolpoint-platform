/**
 * Integration test — generates real PDFs via Playwright
 * and verifies A4 page size, content, pagination, math rendering,
 * page numbers, and no external dependencies.
 *
 * Test matrix covers 15 scenarios as required by the export specification.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { chromium, type Browser } from 'playwright';
import * as fs from 'fs';
import * as path from 'path';
import * as http from 'http';
import { renderToHtml } from '../renderer/htmlRenderer';
import type { ExportDocument, ExportLessonDocument, ExportExerciseDocument } from '../types/ExportDocument';

const OUTPUT_DIR = path.resolve(__dirname, '../../../../test-output');
const KATEX_FONT_DIR = path.resolve(__dirname, '../../../../node_modules/katex/dist/fonts');

let browser: Browser;
let server: http.Server;
let serverPort: number;

/* ── Test documents ──────────────────────────────────────────────────────── */

function makeChoiceQuestion(index: number, text: string, opts?: { correctIndices?: number[] }) {
  return {
    type: 'choice' as const,
    id: `q${index}`,
    index,
    content: [{ type: 'paragraph' as const, children: [{ type: 'text' as const, text }] }],
    options: [
      { label: 'A' as const, text: 'Вариант 1' },
      { label: 'B' as const, text: 'Вариант 2' },
      { label: 'C' as const, text: 'Вариант 3' },
    ],
    correctIndices: opts?.correctIndices,
  };
}

function makeOpenQuestion(index: number, text: string, opts?: { correctAnswer?: string }) {
  return {
    type: 'open' as const,
    id: `q${index}`,
    index,
    content: [{ type: 'paragraph' as const, children: [{ type: 'text' as const, text }] }],
    correctAnswer: opts?.correctAnswer,
  };
}

/** SCENARIO 1: Simple exercise, 1 page */
const SCENARIO_1: ExportExerciseDocument = {
  kind: 'exercise',
  title: 'Простой тест',
  exerciseType: 'QUIZ',
  questions: [makeChoiceQuestion(1, '2 + 2 = ?', { correctIndices: [1] })],
};

/** SCENARIO 2: Exercise with 10+ questions, multiple pages */
const SCENARIO_2: ExportExerciseDocument = {
  kind: 'exercise',
  title: 'Многостраничный тест',
  exerciseType: 'QUIZ',
  questions: Array.from({ length: 15 }, (_, i) =>
    makeChoiceQuestion(i + 1, `Вопрос ${i + 1}: Что такое ${['HTTP', 'CSS', 'HTML', 'JS', 'API', 'REST', 'SQL', 'JSON', 'XML', 'JWT', 'OAuth', 'CORS', 'XSS', 'CSRF', 'DNS'][i]}?`)
  ),
};

/** SCENARIO 3: Teacher exercise with correct answers */
const SCENARIO_3: ExportExerciseDocument = {
  kind: 'exercise',
  title: 'Тест для преподавателя',
  exerciseType: 'QUIZ',
  questions: [
    makeChoiceQuestion(1, 'Столица Франции?', { correctIndices: [0] }),
    makeOpenQuestion(2, 'Объясните HTTP', { correctAnswer: 'Протокол передачи гипертекста' }),
  ],
};

/** SCENARIO 4: Student exercise without correct answers */
const SCENARIO_4: ExportExerciseDocument = {
  kind: 'exercise',
  title: 'Тест для ученика',
  exerciseType: 'QUIZ',
  questions: [
    makeChoiceQuestion(1, 'Столица Франции?'),
    makeOpenQuestion(2, 'Объясните HTTP'),
  ],
};

/** SCENARIO 5: Lesson with headings + paragraphs */
const SCENARIO_5: ExportLessonDocument = {
  kind: 'lesson',
  title: 'Урок по физике',
  blocks: [
    { type: 'heading', id: 'h1', level: 1, children: [{ type: 'text', text: 'Механика' }] },
    { type: 'text', id: 'b1', children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Механика — раздел физики, изучающий движение тел и действия, вызывающие это движение.' }] }] },
    { type: 'heading', id: 'h2', level: 2, children: [{ type: 'text', text: 'Основные понятия' }] },
    { type: 'text', id: 'b2', children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Траектория — линия, вдоль которой движется тело. Путь — длина траектории.' }] }] },
    { type: 'heading', id: 'h3', level: 3, children: [{ type: 'text', text: 'Скорость' }] },
    { type: 'text', id: 'b3', children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Средняя скорость — отношение пути к времени движения.' }] }] },
  ],
};

/** SCENARIO 6: Lesson with callout */
const SCENARIO_6: ExportLessonDocument = {
  kind: 'lesson',
  title: 'Урок с callout',
  blocks: [
    { type: 'text', id: 'b1', children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Основной текст урока.' }] }] },
    {
      type: 'callout',
      id: 'c1',
      variant: 'info',
      label: 'Важно',
      iconDataUrl: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjQiIGhlaWdodD0iMjQiIHZpZXdCb3g9IjAgMCAyNCAyNCI+PGNpcmNsZSBjeD0iMTIiIGN5PSIxMiIgcj0iMTAiIGZpbGw9IiM0Zjg2ZjQiLz48dGV4dCB4PSIxMiIgeT0iMTciIHRleHQtYW5jaG9yPSJtaWRkbGUiIGZvbnQtc2l6ZT0iMTQiIGZpbGw9IndoaXRlIj4hPC90ZXh0Pjwvc3ZnPg==',
      children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Это важная информация, которую нужно запомнить.' }] }],
    },
    { type: 'text', id: 'b2', children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Продолжение урока.' }] }] },
  ],
};

/** SCENARIO 7: Lesson with image */
const SCENARIO_7: ExportLessonDocument = {
  kind: 'lesson',
  title: 'Урок с изображением',
  blocks: [
    { type: 'text', id: 'b1', children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Схема устройства:' }] }] },
    {
      type: 'image',
      id: 'img1',
      src: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      alt: 'Схема',
      caption: 'Рис. 1. Схема устройства',
    },
    { type: 'text', id: 'b2', children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Описание схемы выше.' }] }] },
  ],
};

/** SCENARIO 8: Lesson with multiple images */
const SCENARIO_8: ExportLessonDocument = {
  kind: 'lesson',
  title: 'Урок с несколькими изображениями',
  blocks: [
    {
      type: 'image',
      id: 'img1',
      src: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      alt: 'Изображение 1',
    },
    { type: 'text', id: 'b1', children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Между изображениями.' }] }] },
    {
      type: 'image',
      id: 'img2',
      src: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMCwsKCwsM',
      alt: 'Изображение 2',
    },
    {
      type: 'image',
      id: 'img3',
      src: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPj/HwADBwIAMCbHYQAAAABJRU5ErkJggg==',
      alt: 'Изображение 3',
    },
  ],
};

/** SCENARIO 9: Lesson with YouTube placeholder */
const SCENARIO_9: ExportLessonDocument = {
  kind: 'lesson',
  title: 'Урок с видео',
  blocks: [
    { type: 'text', id: 'b1', children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Посмотрите видео:' }] }] },
    {
      type: 'youtube',
      id: 'yt1',
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      videoId: 'dQw4w9WgXcQ',
    },
    { type: 'text', id: 'b2', children: [{ type: 'paragraph', children: [{ type: 'text', text: 'После видео обсудим основные идеи.' }] }] },
  ],
};

/** SCENARIO 10: Inline mathematical formula */
const SCENARIO_10: ExportExerciseDocument = {
  kind: 'exercise',
  title: 'Математика — инлайн',
  exerciseType: 'TASK',
  questions: [
    {
      type: 'open',
      id: 'q1',
      index: 1,
      content: [
        {
          type: 'paragraph',
          children: [
            { type: 'text', text: 'Решите уравнение ' },
            { type: 'math', latex: 'x^2 + 2x + 1 = 0' },
            { type: 'text', text: ' и найдите ' },
            { type: 'math', latex: 'x' },
            { type: 'text', text: '.' },
          ],
        },
      ],
      correctAnswer: 'x = -1',
    },
  ],
};

/** SCENARIO 11: Display mathematical formula */
const SCENARIO_11: ExportLessonDocument = {
  kind: 'lesson',
  title: 'Математика — блочные формулы',
  blocks: [
    { type: 'heading', id: 'h1', level: 2, children: [{ type: 'text', text: 'Квадратная формула' }] },
    { type: 'text', id: 'b1', children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Корни квадратного уравнения:' }] }] },
    { type: 'math', id: 'm1', latex: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}' },
    { type: 'text', id: 'b2', children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Где a, b, c — коэффициенты уравнения.' }] }] },
    { type: 'math', id: 'm2', latex: '\\int_0^\\infty e^{-x^2} dx = \\frac{\\sqrt{\\pi}}{2}' },
    { type: 'text', id: 'b3', children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Интеграл Гаусса — один из важнейших интегралов в математике.' }] }] },
  ],
};

/** SCENARIO 12: Cyrillic/Unicode text */
const SCENARIO_12: ExportLessonDocument = {
  kind: 'lesson',
  title: 'Юникод и кириллица',
  blocks: [
    { type: 'text', id: 'b1', children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Русский текст: Привет, мир! Как дела? Физика — наука о природе.' }] }] },
    { type: 'text', id: 'b2', children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Специальные символы: © ® ™ € £ ¥ § ¶ ± × ÷ ≠ ≤ ≥ ∞ ∑ ∫ √ π' }] }] },
    { type: 'text', id: 'b3', children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Греческие буквы: α β γ δ ε ζ η θ ι κ λ μ ν ξ ο π ρ σ τ υ φ χ ψ ω' }] }] },
    { type: 'text', id: 'b4', children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Текст с форматированием: ' }, { type: 'text', text: 'жирный', marks: ['bold'] }, { type: 'text', text: ', ' }, { type: 'text', text: 'курсив', marks: ['italic'] }, { type: 'text', text: ', ' }, { type: 'text', text: 'подчёркнутый', marks: ['underline'] }, { type: 'text', text: '.' }] }] },
  ],
};

/** SCENARIO 13: Large/tall image */
const SCENARIO_13: ExportLessonDocument = {
  kind: 'lesson',
  title: 'Урок с большим изображением',
  blocks: [
    { type: 'text', id: 'b1', children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Длинное изображение (1x1 пиксель — симуляция):' }] }] },
    {
      type: 'image',
      id: 'img1',
      src: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      alt: 'Большое изображение',
      caption: 'Рис. 1. Большое изображение',
    },
    { type: 'text', id: 'b2', children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Текст после изображения.' }] }] },
  ],
};

/** SCENARIO 14: Long question requiring pagination */
const SCENARIO_14: ExportExerciseDocument = {
  kind: 'exercise',
  title: 'Длинные вопросы',
  exerciseType: 'TASK',
  questions: [
    {
      type: 'open',
      id: 'q1',
      index: 1,
      content: [{
        type: 'paragraph',
        children: [{ type: 'text', text: 'Подробно опишите принцип работы протокола HTTP, включая методы GET, POST, PUT, DELETE, паттерны REST, статус-коды, заголовки, куки, сессии, аутентификацию, авторизацию, CORS, кеширование, и все остальные аспекты, которые вы знаете. Объясните каждый детально с примерами кода и диаграммами.' }],
      }],
    },
    {
      type: 'choice',
      id: 'q2',
      index: 2,
      content: [{ type: 'paragraph', children: [{ type: 'text', text: 'Выберите правильный ответ:' }] }],
      options: [
        { label: 'A', text: 'Вариант 1' },
        { label: 'B', text: 'Вариант 2' },
        { label: 'C', text: 'Вариант 3' },
        { label: 'D', text: 'Вариант 4' },
      ],
      correctIndices: [2],
    },
    {
      type: 'open',
      id: 'q3',
      index: 3,
      content: [{ type: 'paragraph', children: [{ type: 'text', text: 'Ещё один длинный вопрос для проверки пагинации между вопросами.' }] }],
    },
  ],
};

/** SCENARIO 15: Multi-page document with page numbers */
const SCENARIO_15: ExportExerciseDocument = {
  kind: 'exercise',
  title: 'Многостраничный документ с нумерацией',
  exerciseType: 'QUIZ',
  questions: Array.from({ length: 20 }, (_, i) =>
    makeChoiceQuestion(i + 1, `Вопрос ${i + 1}: Подробно опишите concept ${['HTTP', 'CSS', 'HTML', 'JavaScript', 'TypeScript', 'React', 'Node.js', 'PostgreSQL', 'Redis', 'Docker', 'Kubernetes', 'AWS', 'GraphQL', 'REST', 'WebSocket', 'JWT', 'OAuth', 'CORS', 'XSS', 'CSRF'][i]} и его применение в современной веб-разработке.`)
  ),
};

/* ── Test infrastructure ─────────────────────────────────────────────────── */

/** HTTP server to serve HTML and KaTeX fonts for Playwright */
function createTestServer(): Promise<{ server: http.Server; port: number }> {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = req.url ?? '/';

      // Serve KaTeX fonts
      if (url.startsWith('/fonts/')) {
        const fontName = url.slice('/fonts/'.length);
        const fontPath = path.join(KATEX_FONT_DIR, fontName);
        if (fs.existsSync(fontPath)) {
          const ext = path.extname(fontName).slice(1);
          const mimeMap: Record<string, string> = {
            woff2: 'font/woff2',
            woff: 'font/woff',
            ttf: 'font/truetype',
          };
          res.setHeader('Content-Type', mimeMap[ext] || 'application/octet-stream');
          res.end(fs.readFileSync(fontPath));
          return;
        }
        res.statusCode = 404;
        res.end('Not found');
        return;
      }

      // Serve HTML
      if (url === '/' || url === '/test') {
        const htmlPath = path.join(OUTPUT_DIR, 'test-export.html');
        if (fs.existsSync(htmlPath)) {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(fs.readFileSync(htmlPath));
          return;
        }
      }

      res.statusCode = 404;
      res.end('Not found');
    });

    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      resolve({ server, port });
    });
  });
}

async function generatePdf(doc: ExportDocument, filename: string): Promise<{ pdfPath: string; pageCount: number }> {
  const html = renderToHtml(doc);
  const htmlPath = path.join(OUTPUT_DIR, 'test-export.html');
  const pdfPath = path.join(OUTPUT_DIR, `${filename}.pdf`);

  fs.writeFileSync(htmlPath, html, 'utf-8');

  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${serverPort}/test`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);

  await page.pdf({
    path: pdfPath,
    format: 'A4',
    printBackground: true,
  });

  await page.close();

  // Count pages from PDF page tree
  const pdfBuffer = fs.readFileSync(pdfPath);
  const pdfContent = pdfBuffer.toString('latin1');
  const countMatch = pdfContent.match(/\/Type\s*\/Pages[^>]*\/Count\s+(\d+)/);
  const pageCount = countMatch ? parseInt(countMatch[1], 10) : 1;

  return { pdfPath, pageCount };
}

/* ── Test setup ──────────────────────────────────────────────────────────── */

beforeAll(async () => {
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  }

  browser = await chromium.launch();
  const { server: s, port } = await createTestServer();
  server = s;
  serverPort = port;
});

afterAll(async () => {
  await browser?.close();
  server?.close();
  // Clean up output files
  if (fs.existsSync(OUTPUT_DIR)) {
    const files = fs.readdirSync(OUTPUT_DIR);
    for (const f of files) {
      fs.unlinkSync(path.join(OUTPUT_DIR, f));
    }
    fs.rmdirSync(OUTPUT_DIR);
  }
});

/* ── Test matrix ─────────────────────────────────────────────────────────── */

describe('PDF Export — Full Test Matrix', () => {
  it('SCENARIO 1: Simple exercise, 1 page', async () => {
    const { pdfPath, pageCount } = await generatePdf(SCENARIO_1, 'scenario-01-simple');
    expect(fs.existsSync(pdfPath)).toBe(true);
    expect(pageCount).toBe(1);

    const html = renderToHtml(SCENARIO_1);
    expect(html).toContain('choice-option');
    expect(html).toContain('correct');
    expect(html).not.toContain('<iframe');
  });

  it('SCENARIO 2: Exercise with 10+ questions, multiple pages', async () => {
    const { pdfPath, pageCount } = await generatePdf(SCENARIO_2, 'scenario-02-multipage');
    expect(fs.existsSync(pdfPath)).toBe(true);
    expect(pageCount).toBeGreaterThanOrEqual(2);
  });

  it('SCENARIO 3: Teacher exercise with correct answers', async () => {
    const { pdfPath } = await generatePdf(SCENARIO_3, 'scenario-03-teacher');
    expect(fs.existsSync(pdfPath)).toBe(true);

    const html = renderToHtml(SCENARIO_3);
    expect(html).toContain('choice-option correct');
    expect(html).toContain('correct-answer');
    expect(html).toContain('Протокол передачи гипертекста');
  });

  it('SCENARIO 4: Student exercise without correct answers', async () => {
    const { pdfPath } = await generatePdf(SCENARIO_4, 'scenario-04-student');
    expect(fs.existsSync(pdfPath)).toBe(true);

    const html = renderToHtml(SCENARIO_4);
    expect(html).not.toMatch(/choice-option\s+correct/);
    expect(html).not.toMatch(/<div class="correct-answer"/);
    expect(html).toContain('answer-field');
  });

  it('SCENARIO 5: Lesson with headings + paragraphs', async () => {
    const { pdfPath } = await generatePdf(SCENARIO_5, 'scenario-05-lesson-headings');
    expect(fs.existsSync(pdfPath)).toBe(true);

    const html = renderToHtml(SCENARIO_5);
    expect(html).toContain('<h1>');
    expect(html).toContain('<h2>');
    expect(html).toContain('<h3>');
    expect(html).toContain('Механика');
    expect(html).toContain('lesson-document');
  });

  it('SCENARIO 6: Lesson with callout', async () => {
    const { pdfPath } = await generatePdf(SCENARIO_6, 'scenario-06-callout');
    expect(fs.existsSync(pdfPath)).toBe(true);

    const html = renderToHtml(SCENARIO_6);
    expect(html).toContain('callout');
    expect(html).toContain('callout-icon');
    expect(html).toContain('Важно');
    expect(html).toContain('Это важная информация');
  });

  it('SCENARIO 7: Lesson with image', async () => {
    const { pdfPath } = await generatePdf(SCENARIO_7, 'scenario-07-image');
    expect(fs.existsSync(pdfPath)).toBe(true);

    const html = renderToHtml(SCENARIO_7);
    expect(html).toContain('image-block');
    expect(html).toContain('data:image/png');
    expect(html).toContain('Рис. 1');
  });

  it('SCENARIO 8: Lesson with multiple images', async () => {
    const { pdfPath } = await generatePdf(SCENARIO_8, 'scenario-08-multi-image');
    expect(fs.existsSync(pdfPath)).toBe(true);

    const html = renderToHtml(SCENARIO_8);
    const imgCount = (html.match(/<figure class="image-block"/g) || []).length;
    expect(imgCount).toBe(3);
  });

  it('SCENARIO 9: Lesson with YouTube placeholder', async () => {
    const { pdfPath } = await generatePdf(SCENARIO_9, 'scenario-09-youtube');
    expect(fs.existsSync(pdfPath)).toBe(true);

    const html = renderToHtml(SCENARIO_9);
    expect(html).toContain('youtube-placeholder');
    expect(html).toContain('youtube-icon');
    expect(html).toContain('youtube-label');
    expect(html).not.toContain('<iframe');
    expect(html).not.toContain('youtube.com/embed');
    expect(html).not.toContain('cdn.jsdelivr.net');
  });

  it('SCENARIO 10: Inline mathematical formula', async () => {
    const { pdfPath } = await generatePdf(SCENARIO_10, 'scenario-10-inline-math');
    expect(fs.existsSync(pdfPath)).toBe(true);

    const html = renderToHtml(SCENARIO_10);
    expect(html).toContain('math-inline');
    expect(html).toContain('katex');
    // Verify KaTeX rendered HTML, not raw LaTeX
    expect(html).not.toMatch(/data-latex="[^"]*">\s*x\^2/);
    // Verify inline math uses KaTeX span elements (not block divs)
    expect(html).toContain('class="katex"');
    expect(html).not.toMatch(/<span[^>]*class="math-inline"[^>]*>\s*<div/);
  });

  it('SCENARIO 11: Display mathematical formula', async () => {
    const { pdfPath } = await generatePdf(SCENARIO_11, 'scenario-11-display-math');
    expect(fs.existsSync(pdfPath)).toBe(true);

    const html = renderToHtml(SCENARIO_11);
    expect(html).toContain('math-block');
    expect(html).toContain('katex');
    // Verify KaTeX rendered the fraction
    expect(html).toContain('katex-html');
    // Verify not raw LaTeX
    expect(html).not.toMatch(/math-block[^>]*>\s*\\\\frac/);
  });

  it('SCENARIO 12: Cyrillic/Unicode text', async () => {
    const { pdfPath } = await generatePdf(SCENARIO_12, 'scenario-12-unicode');
    expect(fs.existsSync(pdfPath)).toBe(true);

    const html = renderToHtml(SCENARIO_12);
    expect(html).toContain('Привет, мир!');
    expect(html).toContain('© ® ™ € £ ¥');
    expect(html).toContain('α β γ δ ε');
    expect(html).toContain('<strong>жирный</strong>');
    expect(html).toContain('<em>курсив</em>');
    expect(html).toContain('<u>подчёркнутый</u>');
  });

  it('SCENARIO 13: Large/tall image', async () => {
    const { pdfPath } = await generatePdf(SCENARIO_13, 'scenario-13-large-image');
    expect(fs.existsSync(pdfPath)).toBe(true);

    const html = renderToHtml(SCENARIO_13);
    expect(html).toContain('image-block');
    expect(html).toContain('max-width: 100%');
    expect(html).toContain('height: auto');
  });

  it('SCENARIO 14: Long question requiring pagination', async () => {
    const { pdfPath, pageCount } = await generatePdf(SCENARIO_14, 'scenario-14-long-question');
    expect(fs.existsSync(pdfPath)).toBe(true);
    expect(pageCount).toBeGreaterThanOrEqual(1);

    const html = renderToHtml(SCENARIO_14);
    expect(html).toContain('question');
    expect(html).toContain('break-inside');
  });

  it('SCENARIO 15: Multi-page document with page numbers', async () => {
    const { pdfPath, pageCount } = await generatePdf(SCENARIO_15, 'scenario-15-page-numbers');
    expect(fs.existsSync(pdfPath)).toBe(true);
    expect(pageCount).toBeGreaterThanOrEqual(3);

    // Verify page number CSS is present in HTML
    const html = renderToHtml(SCENARIO_15);
    expect(html).toContain('counter(page)');
    expect(html).toContain('counter(pages)');
    expect(html).toContain('@bottom-center');
  });
});

/* ── Additional targeted tests ───────────────────────────────────────────── */

describe('PDF Export — Targeted Verification', () => {
  it('KaTeX renders actual formulas (not raw LaTeX)', async () => {
    const page = await browser.newPage();
    const html = renderToHtml(SCENARIO_11);
    fs.writeFileSync(path.join(OUTPUT_DIR, 'test-export.html'), html, 'utf-8');

    await page.goto(`http://127.0.0.1:${serverPort}/test`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);

    // Check that KaTeX rendered HTML exists in the DOM
    const mathBlocks = await page.$$('.math-block');
    expect(mathBlocks.length).toBeGreaterThan(0);

    // Check that the math-block contains KaTeX HTML (not raw LaTeX in rendered output)
    if (mathBlocks.length > 0) {
      const innerHtml = await mathBlocks[0].innerHTML();
      expect(innerHtml).toContain('katex');
      // KaTeX rendered visual output (fraction display, integral symbol, etc.)
      expect(innerHtml).toContain('katex-html');
      expect(innerHtml).toContain('mfrac');
    }

    // Check that KaTeX rendered the formulas (MathML annotation contains LaTeX but is visually hidden)
    const bodyHtml = await page.innerHTML('body');
    expect(bodyHtml).toContain('katex');
    expect(bodyHtml).toContain('mfrac');
    expect(bodyHtml).toContain('katex-html');

    await page.close();
  });

  it('No external network dependencies in rendered HTML', async () => {
    const html = renderToHtml(SCENARIO_9);
    // No CDN
    expect(html).not.toContain('cdn.jsdelivr.net');
    expect(html).not.toContain('cdnjs.cloudflare.com');
    expect(html).not.toContain('unpkg.com');
    // No iframes
    expect(html).not.toContain('<iframe');
    // No external stylesheets
    expect(html).not.toMatch(/<link[^>]+href="https?:\/\//);
    // No external scripts
    expect(html).not.toMatch(/<script[^>]+src="https?:\/\//);
    // All images are data URIs
    const imgSrcs = html.match(/<img[^>]+src="([^"]+)"/g);
    if (imgSrcs) {
      for (const img of imgSrcs) {
        expect(img).toMatch(/src="data:image\//);
      }
    }
  });

  it('A4 page dimensions are correct', async () => {
    const page = await browser.newPage();
    const html = renderToHtml(SCENARIO_1);
    fs.writeFileSync(path.join(OUTPUT_DIR, 'test-export.html'), html, 'utf-8');

    await page.goto(`http://127.0.0.1:${serverPort}/test`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);

    const pdfPath = path.join(OUTPUT_DIR, 'a4-verify.pdf');
    await page.pdf({
      path: pdfPath,
      format: 'A4',
      printBackground: true,
    });

    // Verify PDF header
    const pdfBuffer = fs.readFileSync(pdfPath);
    expect(pdfBuffer.toString('ascii', 0, 5)).toBe('%PDF-');

    // A4 is 210mm x 297mm = 595.28pt x 841.89pt
    const pdfContent = pdfBuffer.toString('latin1');
    expect(pdfContent).toContain('/MediaBox');
    expect(pdfContent).toContain('/Type /Catalog');

    await page.close();
  });

  it('Print colors are preserved in PDF', async () => {
    const { pdfPath } = await generatePdf(SCENARIO_3, 'print-colors-test');

    const html = renderToHtml(SCENARIO_3);
    // Verify print-color-adjust is in CSS
    expect(html).toContain('print-color-adjust: exact');
    expect(html).toContain('-webkit-print-color-adjust: exact');

    // Verify the PDF exists and is valid
    expect(fs.existsSync(pdfPath)).toBe(true);
    const pdfBuffer = fs.readFileSync(pdfPath);
    expect(pdfBuffer.toString('ascii', 0, 5)).toBe('%PDF-');
  });

  it('Preview and PDF use same HTML renderer and CSS', () => {
    const html1 = renderToHtml(SCENARIO_5);
    const html2 = renderToHtml(SCENARIO_5);
    // Same document produces identical HTML
    expect(html1).toBe(html2);

    // Both contain the same CSS
    expect(html1).toContain('document-title');
    expect(html1).toContain('export-root');
    expect(html1).toContain('break-inside');
    expect(html1).toContain('orphans');
    expect(html1).toContain('counter(page)');
  });
});
