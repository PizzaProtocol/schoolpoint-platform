/**
 * Regression: opening an activity shows the full question list and does NOT
 * auto-open any question. Content appears only after explicit selection;
 * «Назад к списку» clears the selection without mutating questions.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider, createTheme } from '@mui/material/styles';

import { resolveHydrationQuestion, canHydrateInTaskEditor } from '../hooks/useTaskDocument';
import { ActivityQuestionsPanel } from '../components/ActivityQuestionsPanel';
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
    },
  } as unknown as QuestionResponse;
}

const list = [
  q('q1', 'INPUT', { content: [], inputs: [] }),
  q('q2', 'INTERACTIVE_PDF', null),
  q('q3', 'SENTENCE_BUILDER', null),
];

describe('resolveHydrationQuestion — no auto-open', () => {
  it('returns null when nothing is selected (activity open = list only)', () => {
    expect(resolveHydrationQuestion(list, null)).toBeNull();
  });

  it('returns the selected question when explicitly chosen', () => {
    expect(resolveHydrationQuestion(list, 'q2')?.id).toBe('q2');
  });

  it('returns null for a stale selection id', () => {
    expect(resolveHydrationQuestion(list, 'gone')).toBeNull();
  });

  it('never falls back to questions[0]', () => {
    expect(resolveHydrationQuestion([q('only', 'INPUT', {})], null)).toBeNull();
  });
});

describe('Question list initial state', () => {
  it('shows every question with none highlighted when selectedQuestionId is null', () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <ThemeProvider theme={createTheme()}>
          <ActivityQuestionsPanel
            questions={list}
            isError={false}
            exerciseId={7}
            selectedQuestionId={null}
            onSelectQuestion={vi.fn()}
          />
        </ThemeProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByText('Q q1')).toBeInTheDocument();
    expect(screen.getByText('Q q2')).toBeInTheDocument();
    expect(screen.getByText('Q q3')).toBeInTheDocument();
    // no selected styling
    expect(document.querySelectorAll('.Mui-selected').length).toBe(0);
  });

  it('selection click reports the question id (content opens only after this)', () => {
    const onSelect = vi.fn();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <ThemeProvider theme={createTheme()}>
          <ActivityQuestionsPanel
            questions={list}
            isError={false}
            exerciseId={7}
            selectedQuestionId={null}
            onSelectQuestion={onSelect}
          />
        </ThemeProvider>
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByText('Q q3'));
    expect(onSelect).toHaveBeenCalledWith('q3');
  });

  it('selected row is marked; clearing selection highlights nothing', () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { rerender } = render(
      <QueryClientProvider client={client}>
        <ThemeProvider theme={createTheme()}>
          <ActivityQuestionsPanel
            questions={list}
            isError={false}
            exerciseId={7}
            selectedQuestionId="q1"
            onSelectQuestion={vi.fn()}
          />
        </ThemeProvider>
      </QueryClientProvider>,
    );
    expect(document.querySelectorAll('.Mui-selected').length).toBe(1);

    rerender(
      <QueryClientProvider client={client}>
        <ThemeProvider theme={createTheme()}>
          <ActivityQuestionsPanel
            questions={list}
            isError={false}
            exerciseId={7}
            selectedQuestionId={null}
            onSelectQuestion={vi.fn()}
          />
        </ThemeProvider>
      </QueryClientProvider>,
    );
    expect(document.querySelectorAll('.Mui-selected').length).toBe(0);
  });
});

describe('Unsupported types open only after selection', () => {
  it('canHydrateInTaskEditor is false for INTERACTIVE_PDF — view mode after click', () => {
    expect(canHydrateInTaskEditor(list[1])).toBe(false);
    expect(resolveHydrationQuestion(list, 'q2')?.id).toBe('q2');
  });
});
