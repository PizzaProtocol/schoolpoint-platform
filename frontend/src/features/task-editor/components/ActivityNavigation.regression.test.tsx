/**
 * Regression: TaskEditor navigation must not present an activity with real
 * (but non-canvas) questions as an empty exercise.
 *
 * INTERACTIVE_PDF / IMAGE / MATCHING / ORDERING have `content == null`.
 * Those questions are listed via ActivityQuestionsPanel; only questions with
 * canvas content (or SENTENCE_BUILDER tokens) hydrate into TaskEditor.
 */
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { canHydrateInTaskEditor } from '../hooks/useTaskDocument';
import { ActivityQuestionsPanel } from '../components/ActivityQuestionsPanel';
import type { QuestionResponse } from '../../content-studio/questions/types/Question';

function q(id: string, type: string, content: unknown, tokens?: unknown[]): QuestionResponse {
  return {
    id,
    currentVersion: {
      id: `${id}-v1`,
      questionType: type,
      content: content as never,
      sentenceBuilderContent: tokens
        ? ({ tokens } as never)
        : null,
      title: `Q ${id}`,
    },
  } as unknown as QuestionResponse;
}

describe('canHydrateInTaskEditor', () => {
  it('accepts questions with canvas content', () => {
    expect(canHydrateInTaskEditor(q('1', 'INPUT', { content: [], inputs: [] }))).toBe(true);
  });

  it('accepts SENTENCE_BUILDER with tokens', () => {
    expect(canHydrateInTaskEditor(q('2', 'SENTENCE_BUILDER', null, [{ id: 't', text: 'a' }]))).toBe(true);
  });

  it('rejects INTERACTIVE_PDF/IMAGE and MATCHING/ORDERING (content is always null)', () => {
    expect(canHydrateInTaskEditor(q('3', 'INTERACTIVE_PDF', null))).toBe(false);
    expect(canHydrateInTaskEditor(q('4', 'INTERACTIVE_IMAGE', null))).toBe(false);
    expect(canHydrateInTaskEditor(q('5', 'MATCHING', null))).toBe(false);
    expect(canHydrateInTaskEditor(q('6', 'ORDERING', null))).toBe(false);
  });

  it('rejects SENTENCE_BUILDER without tokens and missing version', () => {
    expect(canHydrateInTaskEditor(q('7', 'SENTENCE_BUILDER', null, []))).toBe(false);
    expect(canHydrateInTaskEditor({ currentVersion: null })).toBe(false);
  });
});

describe('ActivityQuestionsPanel', () => {
  function renderPanel(questions: QuestionResponse[], exerciseId: number | null, isError = false) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={client}>
        <ActivityQuestionsPanel
          questions={questions}
          isError={isError}
          exerciseId={exerciseId}
          onSelectQuestion={() => {}}
        />
      </QueryClientProvider>,
    );
  }

  it('lists existing non-canvas questions instead of an empty-exercise CTA', () => {
    renderPanel([q('a', 'INTERACTIVE_PDF', null), q('b', 'INTERACTIVE_IMAGE', null)], 7);

    expect(screen.getByText('Q a')).toBeInTheDocument();
    expect(screen.getByText('Q b')).toBeInTheDocument();
    // Never push the user to create a question when questions already exist.
    expect(screen.queryByText('Добавить вопрос')).toBeNull();
    expect(screen.queryByText('В упражнении пока нет вопросов')).toBeNull();
  });

  it('shows explicit empty state for a truly empty exercise (no create button in this panel)', () => {
    renderPanel([], 7);

    expect(screen.getByText('В упражнении пока нет вопросов.')).toBeInTheDocument();
    expect(screen.queryByText('Добавить вопрос')).toBeNull();
  });

  it('shows missing-exercise and error states explicitly', () => {
    renderPanel([], null);
    expect(screen.getByText('К этой активности не привязано упражнение.')).toBeInTheDocument();

    renderPanel(undefined, 7, true);
    expect(screen.getByText('Не удалось загрузить вопросы упражнения.')).toBeInTheDocument();
  });
});
