/**
 * Regression: TaskEditorPage must show ALL questions of the activity's
 * exercise (source order), not only questions[0].
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import { ActivityQuestionsPanel, UnsupportedQuestionDetail } from '../components/ActivityQuestionsPanel';
import { canHydrateInTaskEditor } from '../hooks/useTaskDocument';
import type { QuestionResponse } from '../../content-studio/questions/types/Question';

function q(id: string, type: string, content: unknown, title = `Q ${id}`): QuestionResponse {
  return {
    id,
    currentVersion: {
      id: `${id}-v1`,
      questionType: type,
      content: content as never,
      sentenceBuilderContent:
        type === 'SENTENCE_BUILDER' ? ({ tokens: [{ id: 't', text: 'a' }] } as never) : null,
      title,
      questionText: `Text of ${title}`,
      points: 1,
    },
  } as unknown as QuestionResponse;
}

function fiveQuestions(): QuestionResponse[] {
  return [
    q('q1', 'INPUT', { content: [], inputs: [] }, 'Первый'),
    q('q2', 'SINGLE_CHOICE', { content: [], options: [] }, 'Второй'),
    q('q3', 'INTERACTIVE_PDF', null, 'Третий PDF'),
    q('q4', 'SENTENCE_BUILDER', null, 'Четвёртый'),
    q('q5', 'MATCHING', null, 'Пятый'),
  ];
}

function renderPanel(questions: QuestionResponse[], onSelect = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ThemeProvider theme={createTheme()}>
        <ActivityQuestionsPanel
          questions={questions}
          isError={false}
          exerciseId={7}
          onSelectQuestion={onSelect}
          selectedQuestionId={null}
        />
      </ThemeProvider>
    </QueryClientProvider>,
  );
  return onSelect;
}

describe('Full question list for activity / exercise', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders all five questions in source order', () => {
    renderPanel(fiveQuestions());

    const items = screen.getAllByRole('button');
    const ids = items.map((b) => b.getAttribute('data-question-id'));
    expect(ids).toEqual(['q1', 'q2', 'q3', 'q4', 'q5']);
    expect(screen.getByText('Первый')).toBeInTheDocument();
    expect(screen.getByText('Пятый')).toBeInTheDocument();
  });

  it('does not hide unsupported types and does not offer “Добавить вопрос” when questions exist', () => {
    renderPanel(fiveQuestions());

    expect(screen.getByText('Третий PDF')).toBeInTheDocument();
    expect(screen.getByText('Пятый')).toBeInTheDocument();
    expect(screen.queryByText('Добавить вопрос')).toBeNull();
    expect(screen.queryByText('В упражнении пока нет вопросов')).toBeNull();
  });

  it('selecting a question reports its id (navigation into TaskEditor)', () => {
    const onSelect = renderPanel(fiveQuestions());

    fireEvent.click(screen.getByText('Третий PDF'));
    expect(onSelect).toHaveBeenCalledWith('q3');

    fireEvent.click(screen.getByText('Первый'));
    expect(onSelect).toHaveBeenCalledWith('q1');
  });

  it('marks editable vs view-only questions without dropping any row', () => {
    renderPanel(fiveQuestions());

    // INPUT / SINGLE_CHOICE / SENTENCE_BUILDER → Редактирование
    // INTERACTIVE_PDF / MATCHING → Просмотр
    expect(screen.getAllByText('Редактирование').length).toBe(3);
    expect(screen.getAllByText('Просмотр').length).toBe(2);
  });

  it('canHydrateInTaskEditor matches the list badges', () => {
    const qs = fiveQuestions();
    expect(qs.map(canHydrateInTaskEditor)).toEqual([true, true, false, true, false]);
  });

  it('content = null does not hide the question from the list', () => {
    renderPanel([q('pdf-only', 'INTERACTIVE_PDF', null, 'Only PDF')]);
    expect(screen.getByText('Only PDF')).toBeInTheDocument();
    expect(screen.queryByText('В упражнении пока нет вопросов')).toBeNull();
    expect(screen.queryByText('Добавить вопрос')).toBeNull();
  });

  it('empty exercise still shows empty state without inventing questions', () => {
    renderPanel([]);
    expect(screen.getByText('В упражнении пока нет вопросов.')).toBeInTheDocument();
  });

  it('load error is explicit, not an empty exercise', () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <ThemeProvider theme={createTheme()}>
          <ActivityQuestionsPanel
            questions={undefined}
            isError
            exerciseId={7}
            onSelectQuestion={() => {}}
          />
        </ThemeProvider>
      </QueryClientProvider>,
    );
    expect(screen.getByText('Не удалось загрузить вопросы упражнения.')).toBeInTheDocument();
    expect(screen.queryByText('Добавить вопрос')).toBeNull();
  });

  it('UnsupportedQuestionDetail shows existing question data without create CTA', () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <ThemeProvider theme={createTheme()}>
          <UnsupportedQuestionDetail question={q('x', 'INTERACTIVE_PDF', null, 'PDF task')} />
        </ThemeProvider>
      </QueryClientProvider>,
    );
    expect(screen.getByText('PDF task')).toBeInTheDocument();
    expect(screen.getByText('Text of PDF task')).toBeInTheDocument();
    expect(screen.queryByText('Добавить вопрос')).toBeNull();
  });
});
