import { describe, it, expect } from 'vitest';
import { renderToHtml } from './htmlRenderer';
import type { ExportExerciseDocument, ExportLessonDocument } from '../types/ExportDocument';

describe('htmlRenderer', () => {
  it('renders a complete HTML page with document title', () => {
    const doc: ExportExerciseDocument = {
      kind: 'exercise',
      title: 'Тест по истории',
      exerciseType: 'QUIZ',
      questions: [],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('<title>Тест по истории</title>');
    expect(html).toContain('Тест по истории');
  });

  it('renders exercise with choice question', () => {
    const doc: ExportExerciseDocument = {
      kind: 'exercise',
      title: 'Тест',
      exerciseType: 'QUIZ',
      questions: [
        {
          type: 'choice',
          id: 'q1',
          index: 1,
          content: [{ type: 'paragraph', children: [{ type: 'text', text: '2 + 2 = ?' }] }],
          options: [
            { label: 'A', text: '3' },
            { label: 'B', text: '4' },
          ],
          correctIndices: [1],
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('2 + 2 = ?');
    expect(html).toContain('choice-option');
    expect(html).toContain('A)');
    expect(html).toContain('B)');
    expect(html).toContain('correct');
  });

  it('renders exercise without correct answers for student', () => {
    const doc: ExportExerciseDocument = {
      kind: 'exercise',
      title: 'Тест',
      exerciseType: 'QUIZ',
      questions: [
        {
          type: 'choice',
          id: 'q1',
          index: 1,
          content: [{ type: 'paragraph', children: [{ type: 'text', text: 'Вопрос' }] }],
          options: [{ label: 'A', text: 'Вариант' }],
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('choice-option');
    // No choice-option element should have the "correct" class
    expect(html).not.toMatch(/choice-option\s+correct/);
  });

  it('renders open question with answer field', () => {
    const doc: ExportExerciseDocument = {
      kind: 'exercise',
      title: 'Тест',
      exerciseType: 'TASK',
      questions: [
        {
          type: 'open',
          id: 'q1',
          index: 1,
          content: [{ type: 'paragraph', children: [{ type: 'text', text: 'Решите задачу' }] }],
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('answer-field');
    expect(html).toContain('_______________');
  });

  it('renders open question with correct answer for teacher', () => {
    const doc: ExportExerciseDocument = {
      kind: 'exercise',
      title: 'Тест',
      exerciseType: 'TASK',
      questions: [
        {
          type: 'open',
          id: 'q1',
          index: 1,
          content: [{ type: 'paragraph', children: [{ type: 'text', text: 'Решите задачу' }] }],
          correctAnswer: '42',
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('correct-answer');
    expect(html).toContain('42');
  });

  it('renders lesson with text blocks', () => {
    const doc: ExportLessonDocument = {
      kind: 'lesson',
      title: 'Урок по физике',
      blocks: [
        {
          type: 'text',
          id: 'b1',
          children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Текст урока' }] }],
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('Урок по физике');
    expect(html).toContain('lesson-document');
    expect(html).toContain('Текст урока');
  });

  it('renders lesson with heading', () => {
    const doc: ExportLessonDocument = {
      kind: 'lesson',
      title: 'Урок',
      blocks: [
        {
          type: 'heading',
          id: 'h1',
          level: 2,
          children: [{ type: 'text', text: 'Раздел 1' }],
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('<h2>');
    expect(html).toContain('Раздел 1');
  });

  it('renders lesson with math block', () => {
    const doc: ExportLessonDocument = {
      kind: 'lesson',
      title: 'Урок',
      blocks: [
        {
          type: 'math',
          id: 'm1',
          latex: 'x^2 + y^2 = z^2',
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('math-block');
    expect(html).toContain('x^2 + y^2 = z^2');
  });

  it('renders lesson with divider', () => {
    const doc: ExportLessonDocument = {
      kind: 'lesson',
      title: 'Урок',
      blocks: [{ type: 'divider', id: 'd1' }],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('<hr');
  });

  it('escapes HTML in text content', () => {
    const doc: ExportExerciseDocument = {
      kind: 'exercise',
      title: 'Test <script>alert("xss")</script>',
      exerciseType: 'QUIZ',
      questions: [],
    };

    const html = renderToHtml(doc);

    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('escapes HTML in question text', () => {
    const doc: ExportExerciseDocument = {
      kind: 'exercise',
      title: 'Тест',
      exerciseType: 'QUIZ',
      questions: [
        {
          type: 'open',
          id: 'q1',
          index: 1,
          content: [{ type: 'paragraph', children: [{ type: 'text', text: 'Решите <b>x</b> = 5' }] }],
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('&lt;b&gt;');
    expect(html).not.toContain('<b>x</b>');
  });

  it('includes export CSS styles', () => {
    const doc: ExportExerciseDocument = {
      kind: 'exercise',
      title: 'Тест',
      exerciseType: 'QUIZ',
      questions: [],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('document-title');
    expect(html).toContain('export-root');
  });

  it('renders input fields with placeholder IDs', () => {
    const doc: ExportExerciseDocument = {
      kind: 'exercise',
      title: 'Тест',
      exerciseType: 'QUIZ',
      questions: [
        {
          type: 'input',
          id: 'q1',
          index: 1,
          content: [{ type: 'paragraph', children: [
            { type: 'text', text: 'Заполните: ' },
            { type: 'input', inputId: 'inp_1', expectedType: 'TEXT' },
          ] }],
          inputFields: [{ placeholderId: 'inp_1', expectedType: 'TEXT' }],
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('inp_1');
    expect(html).toContain('answer-blank');
  });

  /* ── YouTube: safe placeholder (no iframe) ──────────────────────────── */

  it('renders YouTube as safe placeholder without iframe', () => {
    const doc: ExportLessonDocument = {
      kind: 'lesson',
      title: 'Урок',
      blocks: [
        {
          type: 'youtube',
          id: 'yt1',
          url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          videoId: 'dQw4w9WgXcQ',
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).not.toContain('<iframe');
    expect(html).not.toContain('youtube.com/embed');
    expect(html).toContain('youtube-placeholder');
    expect(html).toContain('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  });

  it('renders YouTube with no iframe for youtu.be URLs', () => {
    const doc: ExportLessonDocument = {
      kind: 'lesson',
      title: 'Урок',
      blocks: [
        {
          type: 'youtube',
          id: 'yt2',
          url: 'https://youtu.be/abc123',
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).not.toContain('<iframe');
    expect(html).toContain('youtube-placeholder');
  });

  /* ── Link URL scheme validation ─────────────────────────────────────── */

  it('renders https links normally', () => {
    const doc: ExportLessonDocument = {
      kind: 'lesson',
      title: 'Урок',
      blocks: [
        {
          type: 'text',
          id: 'b1',
          children: [
            {
              type: 'paragraph',
              children: [
                {
                  type: 'link',
                  url: 'https://example.com',
                  children: [{ type: 'text', text: 'Link' }],
                },
              ],
            },
          ],
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('Link');
  });

  it('renders http links normally', () => {
    const doc: ExportLessonDocument = {
      kind: 'lesson',
      title: 'Урок',
      blocks: [
        {
          type: 'text',
          id: 'b1',
          children: [
            {
              type: 'paragraph',
              children: [
                {
                  type: 'link',
                  url: 'http://example.com',
                  children: [{ type: 'text', text: 'Link' }],
                },
              ],
            },
          ],
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('href="http://example.com"');
  });

  it('renders mailto links normally', () => {
    const doc: ExportLessonDocument = {
      kind: 'lesson',
      title: 'Урок',
      blocks: [
        {
          type: 'text',
          id: 'b1',
          children: [
            {
              type: 'paragraph',
              children: [
                {
                  type: 'link',
                  url: 'mailto:user@example.com',
                  children: [{ type: 'text', text: 'Email' }],
                },
              ],
            },
          ],
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('href="mailto:user@example.com"');
  });

  it('blocks javascript: URLs in links', () => {
    const doc: ExportLessonDocument = {
      kind: 'lesson',
      title: 'Урок',
      blocks: [
        {
          type: 'text',
          id: 'b1',
          children: [
            {
              type: 'paragraph',
              children: [
                {
                  type: 'link',
                  url: 'javascript:alert(1)',
                  children: [{ type: 'text', text: 'XSS' }],
                },
              ],
            },
          ],
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('href=');
    expect(html).toContain('XSS');
  });

  it('blocks data: URLs in links', () => {
    const doc: ExportLessonDocument = {
      kind: 'lesson',
      title: 'Урок',
      blocks: [
        {
          type: 'text',
          id: 'b1',
          children: [
            {
              type: 'paragraph',
              children: [
                {
                  type: 'link',
                  url: 'data:text/html,<script>alert(1)</script>',
                  children: [{ type: 'text', text: 'Evil' }],
                },
              ],
            },
          ],
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).not.toContain('data:text/html');
    expect(html).not.toContain('href=');
  });

  it('blocks file: URLs in links', () => {
    const doc: ExportLessonDocument = {
      kind: 'lesson',
      title: 'Урок',
      blocks: [
        {
          type: 'text',
          id: 'b1',
          children: [
            {
              type: 'paragraph',
              children: [
                {
                  type: 'link',
                  url: 'file:///etc/passwd',
                  children: [{ type: 'text', text: 'File' }],
                },
              ],
            },
          ],
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).not.toContain('file:');
    expect(html).not.toContain('href=');
  });

  /* ── Image src validation ───────────────────────────────────────────── */

  it('renders image with valid data: URI', () => {
    const doc: ExportLessonDocument = {
      kind: 'lesson',
      title: 'Урок',
      blocks: [
        {
          type: 'image',
          id: 'img1',
          src: 'data:image/png;base64,abc123',
          alt: 'Test',
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('data:image/png;base64,abc123');
    expect(html).toContain('image-block');
  });

  it('rejects image with https:// src', () => {
    const doc: ExportLessonDocument = {
      kind: 'lesson',
      title: 'Урок',
      blocks: [
        {
          type: 'image',
          id: 'img1',
          src: 'https://evil.com/steal.png',
          alt: 'Evil',
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).not.toContain('https://evil.com');
    expect(html).toContain('Изображение недоступно');
  });

  it('rejects image with javascript: src', () => {
    const doc: ExportLessonDocument = {
      kind: 'lesson',
      title: 'Урок',
      blocks: [
        {
          type: 'image',
          id: 'img1',
          src: 'javascript:alert(1)',
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).not.toContain('javascript:');
    expect(html).toContain('Изображение недоступно');
  });

  it('rejects image with empty src', () => {
    const doc: ExportLessonDocument = {
      kind: 'lesson',
      title: 'Урок',
      blocks: [
        {
          type: 'image',
          id: 'img1',
          src: '',
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('Изображение недоступно');
  });

  /* ── Inline mark validation ─────────────────────────────────────────── */

  it('valid simple mark is applied', () => {
    const doc: ExportExerciseDocument = {
      kind: 'exercise',
      title: 'Тест',
      exerciseType: 'QUIZ',
      questions: [
        {
          type: 'open',
          id: 'q1',
          index: 1,
          content: [
            {
              type: 'paragraph',
              children: [
                { type: 'text', text: 'Bold text', marks: ['bold'] },
              ],
            },
          ],
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('<strong>Bold text</strong>');
  });

  it('simple mark with invalid value is not applied', () => {
    const doc: ExportExerciseDocument = {
      kind: 'exercise',
      title: 'Тест',
      exerciseType: 'QUIZ',
      questions: [
        {
          type: 'open',
          id: 'q1',
          index: 1,
          content: [
            {
              type: 'paragraph',
              children: [
                { type: 'text', text: 'Text', marks: [{ type: 'simple', value: 'invalidMark' }] },
              ],
            },
          ],
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('Text');
    expect(html).not.toContain('<strong>Text</strong>');
    expect(html).not.toContain('<em>Text</em>');
  });

  /* ── textColor validation ───────────────────────────────────────────── */

  it('valid hex color is applied', () => {
    const doc: ExportExerciseDocument = {
      kind: 'exercise',
      title: 'Тест',
      exerciseType: 'QUIZ',
      questions: [
        {
          type: 'open',
          id: 'q1',
          index: 1,
          content: [
            {
              type: 'paragraph',
              children: [
                { type: 'text', text: 'Red', marks: [{ type: 'textColor', color: '#FF0000' }] },
              ],
            },
          ],
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('color:#FF0000');
  });

  it('valid rgb color is applied', () => {
    const doc: ExportExerciseDocument = {
      kind: 'exercise',
      title: 'Тест',
      exerciseType: 'QUIZ',
      questions: [
        {
          type: 'open',
          id: 'q1',
          index: 1,
          content: [
            {
              type: 'paragraph',
              children: [
                { type: 'text', text: 'Blue', marks: [{ type: 'textColor', color: 'rgb(0,0,255)' }] },
              ],
            },
          ],
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('color:rgb(0,0,255)');
  });

  it('invalid color (CSS injection) is rejected', () => {
    const doc: ExportExerciseDocument = {
      kind: 'exercise',
      title: 'Тест',
      exerciseType: 'QUIZ',
      questions: [
        {
          type: 'open',
          id: 'q1',
          index: 1,
          content: [
            {
              type: 'paragraph',
              children: [
                { type: 'text', text: 'Evil', marks: [{ type: 'textColor', color: 'red; background-image: url(evil.com)' }] },
              ],
            },
          ],
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('Evil');
    expect(html).not.toContain('background-image');
    expect(html).not.toContain('evil.com');
  });

  it('invalid color (out of range) is rejected', () => {
    const doc: ExportExerciseDocument = {
      kind: 'exercise',
      title: 'Тест',
      exerciseType: 'QUIZ',
      questions: [
        {
          type: 'open',
          id: 'q1',
          index: 1,
          content: [
            {
              type: 'paragraph',
              children: [
                { type: 'text', text: 'Bad', marks: [{ type: 'textColor', color: 'rgb(300,0,0)' }] },
              ],
            },
          ],
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('Bad');
    expect(html).not.toMatch(/style="[^"]*color:/);
  });

  /* ── fontSize validation ────────────────────────────────────────────── */

  it('valid fontSize is applied', () => {
    const doc: ExportExerciseDocument = {
      kind: 'exercise',
      title: 'Тест',
      exerciseType: 'QUIZ',
      questions: [
        {
          type: 'open',
          id: 'q1',
          index: 1,
          content: [
            {
              type: 'paragraph',
              children: [
                { type: 'text', text: 'Big', marks: [{ type: 'fontSize', value: 24 }] },
              ],
            },
          ],
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('font-size:24px');
  });

  it('fontSize 0 is rejected', () => {
    const doc: ExportExerciseDocument = {
      kind: 'exercise',
      title: 'Тест',
      exerciseType: 'QUIZ',
      questions: [
        {
          type: 'open',
          id: 'q1',
          index: 1,
          content: [
            {
              type: 'paragraph',
              children: [
                { type: 'text', text: 'Zero', marks: [{ type: 'fontSize', value: 0 }] },
              ],
            },
          ],
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('Zero');
    expect(html).not.toMatch(/style="[^"]*font-size:/);
  });

  it('negative fontSize is rejected', () => {
    const doc: ExportExerciseDocument = {
      kind: 'exercise',
      title: 'Тест',
      exerciseType: 'QUIZ',
      questions: [
        {
          type: 'open',
          id: 'q1',
          index: 1,
          content: [
            {
              type: 'paragraph',
              children: [
                { type: 'text', text: 'Neg', marks: [{ type: 'fontSize', value: -10 }] },
              ],
            },
          ],
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).not.toMatch(/style="[^"]*font-size:/);
  });

  it('huge fontSize (>200) is rejected', () => {
    const doc: ExportExerciseDocument = {
      kind: 'exercise',
      title: 'Тест',
      exerciseType: 'QUIZ',
      questions: [
        {
          type: 'open',
          id: 'q1',
          index: 1,
          content: [
            {
              type: 'paragraph',
              children: [
                { type: 'text', text: 'Huge', marks: [{ type: 'fontSize', value: 9999 }] },
              ],
            },
          ],
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).not.toMatch(/style="[^"]*font-size:/);
  });

  it('Infinity fontSize is rejected', () => {
    const doc: ExportExerciseDocument = {
      kind: 'exercise',
      title: 'Тест',
      exerciseType: 'QUIZ',
      questions: [
        {
          type: 'open',
          id: 'q1',
          index: 1,
          content: [
            {
              type: 'paragraph',
              children: [
                { type: 'text', text: 'Inf', marks: [{ type: 'fontSize', value: Infinity }] },
              ],
            },
          ],
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).not.toMatch(/style="[^"]*font-size:/);
  });

  /* ── correctIndices uses index, not indexOf ─────────────────────────── */

  it('highlights correct option by index (not object reference)', () => {
    const doc: ExportExerciseDocument = {
      kind: 'exercise',
      title: 'Тест',
      exerciseType: 'QUIZ',
      questions: [
        {
          type: 'choice',
          id: 'q1',
          index: 1,
          content: [{ type: 'paragraph', children: [{ type: 'text', text: 'Q?' }] }],
          options: [
            { label: 'A', text: 'Wrong' },
            { label: 'B', text: 'Correct' },
          ],
          correctIndices: [1],
        },
      ],
    };

    const html = renderToHtml(doc);

    // The second option (index 1) should have "correct" class
    expect(html).toContain('choice-option correct');
    // Count occurrences — exactly 1 correct
    const correctCount = (html.match(/choice-option correct/g) || []).length;
    expect(correctCount).toBe(1);
  });

  /* ── Student/Teacher answer isolation ───────────────────────────────── */

  it('STUDENT document has no answer fields (open question)', () => {
    // Student ExportDocument physically cannot contain correctAnswer
    const doc: ExportExerciseDocument = {
      kind: 'exercise',
      title: 'Тест',
      exerciseType: 'QUIZ',
      questions: [
        {
          type: 'open',
          id: 'q1',
          index: 1,
          content: [{ type: 'paragraph', children: [{ type: 'text', text: 'Что такое HTTP?' }] }],
          // No correctAnswer — student view
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('answer-field');
    expect(html).toContain('_______________');
    expect(html).not.toMatch(/<div class="correct-answer"/);
  });

  it('TEACHER document shows correct answers (open question)', () => {
    const doc: ExportExerciseDocument = {
      kind: 'exercise',
      title: 'Тест',
      exerciseType: 'QUIZ',
      questions: [
        {
          type: 'open',
          id: 'q1',
          index: 1,
          content: [{ type: 'paragraph', children: [{ type: 'text', text: 'Что такое HTTP?' }] }],
          correctAnswer: 'Протокол передачи гипертекста',
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('correct-answer');
    expect(html).toContain('Протокол передачи гипертекста');
    expect(html).not.toContain('_______________');
  });

  it('STUDENT document has no correctIndices (choice question)', () => {
    const doc: ExportExerciseDocument = {
      kind: 'exercise',
      title: 'Тест',
      exerciseType: 'QUIZ',
      questions: [
        {
          type: 'choice',
          id: 'q1',
          index: 1,
          content: [{ type: 'paragraph', children: [{ type: 'text', text: '2+2?' }] }],
          options: [
            { label: 'A', text: '3' },
            { label: 'B', text: '4' },
          ],
          // No correctIndices — student view
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).not.toMatch(/choice-option\s+correct/);
  });

  it('STUDENT document has no correctAnswersByPlaceholder (input question)', () => {
    const doc: ExportExerciseDocument = {
      kind: 'exercise',
      title: 'Тест',
      exerciseType: 'QUIZ',
      questions: [
        {
          type: 'input',
          id: 'q1',
          index: 1,
          content: [{ type: 'paragraph', children: [
            { type: 'text', text: 'Заполните: ' },
            { type: 'input', inputId: 'inp_1', expectedType: 'TEXT' },
          ] }],
          inputFields: [{ placeholderId: 'inp_1', expectedType: 'TEXT' }],
          // No correctAnswersByPlaceholder — student view
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('&nbsp;');
    expect(html).toContain('answer-blank');
    // Student view should not have correct answers shown inline
    expect(html).not.toMatch(/class="answer-blank filled"/);
  });

  it('TEACHER document renders input blanks inline with correct answers', () => {
    const doc: ExportExerciseDocument = {
      kind: 'exercise',
      title: 'Повторение Present Simple',
      exerciseType: 'FILL_GAPS',
      questions: [
        {
          type: 'input',
          id: 'q1',
          index: 1,
          content: [{ type: 'paragraph', children: [
            { type: 'text', text: 'Emma usually ' },
            { type: 'input', inputId: 'gap_1', expectedType: 'TEXT', correctAnswer: 'gets' },
            { type: 'text', text: ' up at 7 o\'clock. She ' },
            { type: 'input', inputId: 'gap_2', expectedType: 'TEXT', correctAnswer: 'has' },
            { type: 'text', text: ' breakfast at 7:30.' },
          ] }],
          inputFields: [
            { placeholderId: 'gap_1', expectedType: 'TEXT' },
            { placeholderId: 'gap_2', expectedType: 'TEXT' },
          ],
          correctAnswersByPlaceholder: { gap_1: 'gets', gap_2: 'has' },
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('Emma usually ');
    expect(html).toContain('gets');
    expect(html).toContain(' up at 7');
    expect(html).toContain('has');
    expect(html).toContain('breakfast at 7:30');
    expect(html).toContain('answer-blank filled');
    expect(html).toContain('data-placeholder="gap_1"');
    expect(html).toContain('data-placeholder="gap_2"');
  });

  it('STUDENT document has no correctPairs (matching question)', () => {
    const doc: ExportExerciseDocument = {
      kind: 'exercise',
      title: 'Тест',
      exerciseType: 'QUIZ',
      questions: [
        {
          type: 'matching',
          id: 'q1',
          index: 1,
          content: [{ type: 'paragraph', children: [{ type: 'text', text: 'Соедините:' }] }],
          pairs: [
            { leftId: 'l1', leftText: 'Стол', rightId: 'r1', rightText: 'Table' },
          ],
          // No correctPairs — student view
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('matching-pair');
    expect(html).toContain('Стол');
  });

  it('STUDENT document has no correctOrder (ordering question)', () => {
    const doc: ExportExerciseDocument = {
      kind: 'exercise',
      title: 'Тест',
      exerciseType: 'QUIZ',
      questions: [
        {
          type: 'ordering',
          id: 'q1',
          index: 1,
          content: [{ type: 'paragraph', children: [{ type: 'text', text: 'Расставьте по порядку:' }] }],
          items: [
            { id: 'i1', text: 'Первый' },
            { id: 'i2', text: 'Второй' },
          ],
          // No correctOrder — student view
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).toContain('ordering-item');
    expect(html).toContain('Первый');
  });

  // ── Regression: Student FILL_GAPS blanks ───────────────────────────

  describe('Student FILL_GAPS blanks', () => {
    it('STUDENT FILL_GAPS renders answer-blank spans at correct positions', () => {
      const doc: ExportExerciseDocument = {
        kind: 'exercise',
        title: 'Повторение Present Simple',
        exerciseType: 'FILL_GAPS',
        questions: [
          {
            type: 'input',
            id: 'q1',
            index: 1,
            content: [{ type: 'paragraph', children: [
              { type: 'text', text: 'Emma usually ' },
              { type: 'input', inputId: 'gap_1', expectedType: 'TEXT' },
              { type: 'text', text: ' (get) up at 7 o\'clock. She ' },
              { type: 'input', inputId: 'gap_2', expectedType: 'TEXT' },
              { type: 'text', text: ' (wash) her face.' },
            ] }],
            inputFields: [
              { placeholderId: 'gap_1', expectedType: 'TEXT' },
              { placeholderId: 'gap_2', expectedType: 'TEXT' },
            ],
          },
        ],
      };

      const html = renderToHtml(doc);

      expect(html).toContain('Emma usually ');
      expect(html).toContain('answer-blank');
      expect(html).toContain('&nbsp;');
      expect(html).toContain(' (get) up at 7');
      expect(html).toContain(' (wash) her face');
      expect(html).toContain('data-placeholder="gap_1"');
      expect(html).toContain('data-placeholder="gap_2"');
      expect(html).not.toMatch(/class="answer-blank filled"/);
    });

    it('STUDENT FILL_GAPS: blanks appear between text nodes, not after', () => {
      const doc: ExportExerciseDocument = {
        kind: 'exercise',
        title: 'PositionTest',
        exerciseType: 'FILL_GAPS',
        questions: [
          {
            type: 'input',
            id: 'q1',
            index: 1,
            content: [{ type: 'paragraph', children: [
              { type: 'text', text: 'The capital of France is ' },
              { type: 'input', inputId: 'gap_1', expectedType: 'TEXT' },
              { type: 'text', text: 'ENDPOS' },
            ] }],
            inputFields: [{ placeholderId: 'gap_1', expectedType: 'TEXT' }],
          },
        ],
      };

      const html = renderToHtml(doc);

      const match = html.match(/The capital of France is.*?answer-blank.*?ENDPOS/s);
      expect(match).not.toBeNull();
    });

    it('STUDENT FILL_GAPS: correctAnswer is absent from HTML', () => {
      const doc: ExportExerciseDocument = {
        kind: 'exercise',
        title: 'Test',
        exerciseType: 'FILL_GAPS',
        questions: [
          {
            type: 'input',
            id: 'q1',
            index: 1,
            content: [{ type: 'paragraph', children: [
              { type: 'text', text: 'Value: ' },
              { type: 'input', inputId: 'gap_1', expectedType: 'TEXT' },
            ] }],
            inputFields: [{ placeholderId: 'gap_1', expectedType: 'TEXT' }],
          },
        ],
      };

      const html = renderToHtml(doc);

      expect(html).toContain('answer-blank');
      expect(html).toContain('&nbsp;');
      expect(html).not.toMatch(/class="answer-blank filled"/);
    });

    it('TEACHER FILL_GAPS: shows correct answers in filled blanks', () => {
      const doc: ExportExerciseDocument = {
        kind: 'exercise',
        title: 'Test',
        exerciseType: 'FILL_GAPS',
        questions: [
          {
            type: 'input',
            id: 'q1',
            index: 1,
            content: [{ type: 'paragraph', children: [
              { type: 'text', text: 'Value: ' },
              { type: 'input', inputId: 'gap_1', expectedType: 'TEXT', correctAnswer: 'Paris' },
            ] }],
            inputFields: [{ placeholderId: 'gap_1', expectedType: 'TEXT' }],
            correctAnswersByPlaceholder: { gap_1: 'Paris' },
          },
        ],
      };

      const html = renderToHtml(doc);

      expect(html).toContain('answer-blank filled');
      expect(html).toContain('Paris');
      expect(html).not.toContain('&nbsp;');
    });

    it('STUDENT document has no correctAnswersByPlaceholder', () => {
      const doc: ExportExerciseDocument = {
        kind: 'exercise',
        title: 'Test',
        exerciseType: 'FILL_GAPS',
        questions: [
          {
            type: 'input',
            id: 'q1',
            index: 1,
            content: [{ type: 'paragraph', children: [
              { type: 'text', text: 'Name: ' },
              { type: 'input', inputId: 'gap_1', expectedType: 'TEXT' },
            ] }],
            inputFields: [{ placeholderId: 'gap_1', expectedType: 'TEXT' }],
          },
        ],
      };

      const html = renderToHtml(doc);

      expect(html).toContain('answer-blank');
      expect(html).not.toMatch(/class="answer-blank filled"/);
      expect(html).not.toContain('correctAnswer');
    });
  });
});
