import { describe, it, expect } from 'vitest';
import { renderToHtml } from './htmlRenderer';
import type { ExportExerciseDocument } from '../types/ExportDocument';

describe('Exercise export — YOUTUBE question block', () => {
  it('renders a safe placeholder with title/link and no iframe', () => {
    const doc: ExportExerciseDocument = {
      kind: 'exercise',
      title: 'Задание',
      exerciseType: 'quiz',
      questions: [
        {
          type: 'input',
          id: 'q-youtube',
          index: 1,
          inputFields: [{ placeholderId: 'input_1', expectedType: 'TEXT' }],
          content: [
            {
              type: 'paragraph',
              children: [
                { type: 'text', text: 'Посмотрите видео: ' },
                {
                  type: 'youtube',
                  url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
                  videoId: 'dQw4w9WgXcQ',
                  title: 'Учебное видео',
                },
                { type: 'input', inputId: 'input_1', expectedType: 'TEXT' },
              ],
            },
          ],
        },
      ],
    };

    const html = renderToHtml(doc);

    expect(html).not.toContain('<iframe');
    expect(html).not.toContain('youtube.com/embed');
    expect(html).toContain('youtube-placeholder');
    expect(html).toContain('youtube-question-placeholder');
    expect(html).toContain('Учебное видео');
    expect(html).toContain('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(html).toContain('answer-blank');
  });
});
