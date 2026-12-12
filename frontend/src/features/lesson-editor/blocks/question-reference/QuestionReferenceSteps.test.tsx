import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider, createTheme } from '@mui/material/styles';

import { QuestionReferenceCard } from './QuestionReferenceBlock';
import type { QuestionReferenceBlock } from '../../model/types';
import { LessonEditorContext } from '../../components/LessonEditorContext';
import type { QuestionVersionResponse } from '../../../content-studio/questions/types/Question';

const state = vi.hoisted(() => ({
  question: null as unknown,
}));

vi.mock('../../../content-studio/questions/hooks/useQuestions', () => ({
  useQuestion: () => state.question,
}));

const lessonCtx = {
  topicId: 1,
  lessonId: 734,
  lessonTitle: 'Test',
  readOnly: false,
  disabled: false,
  canEdit: true,
  canPublish: true,
  canArchive: true,
  canRestore: true,
  canUnpublish: true,
};

function questionBlock(): QuestionReferenceBlock {
  return {
    id: 'qr-steps',
    type: 'QUESTION_REFERENCE',
    version: 1,
    position: { x: 0, y: 0 },
    data: { activityId: 42, questionId: 'q-steps' },
  } as QuestionReferenceBlock;
}

function questionResponse(
  latex: string,
  overrides: Partial<QuestionVersionResponse> = {},
) {
  const version = {
    id: 'qv-steps',
    versionNumber: 1,
    title: 'Числовой ответ',
    questionText: '[11111111-1111-4111-8111-111111111111]',
    explanation: '',
    questionType: 'EXPRESSION',
    difficultyLevel: 1,
    points: 2,
    xpReward: null,
    status: 'DRAFT',
    contentScope: 'SCHOOL',
    subjectId: null,
    topicId: null,
    chapterId: null,
    version: 1,
    tags: [],
    options: [],
    content: {
      content: [{ type: 'MATH', value: latex }],
      inputs: [],
    },
    sentenceBuilderContent: null,
    answerFeedbackMode: 'IMMEDIATE',
    createdAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };

  return {
    id: 'q-steps',
    createdBy: 1,
    exerciseId: 7,
    currentVersion: version,
    publishedVersion: null,
    snapshotId: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    version: 1,
    versions: [version],
  };
}

function renderCard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider theme={createTheme()}>
        <LessonEditorContext.Provider value={lessonCtx}>
          <QuestionReferenceCard block={questionBlock()} />
        </LessonEditorContext.Provider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  state.question = null;
});

describe('QUESTION_REFERENCE generated math steps', () => {
  it('uses the structured math expression to generate and insert steps', () => {
    state.question = {
      data: questionResponse('\\frac{3}{6} \\cdot \\frac{4}{6} ='),
      isLoading: false,
      error: null,
    };

    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
    renderCard();

    const button = screen.getByRole('button', { name: 'Вставить шаги' });
    expect(button).toBeEnabled();
    fireEvent.click(button);

    expect(screen.getByText('Объяснение')).toBeInTheDocument();
    expect(alert).not.toHaveBeenCalled();
  });

  it('uses LaTeX from legacy NUMBER questionText when content is absent', () => {
    state.question = {
      data: questionResponse('', {
        questionType: 'NUMBER',
        questionText: '$\\frac{3}{6}*\\frac{4}{6}=$',
        content: null,
      }),
      isLoading: false,
      error: null,
    };

    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
    renderCard();

    const button = screen.getByRole('button', { name: 'Вставить шаги' });
    expect(button).toBeEnabled();
    fireEvent.click(button);

    expect(screen.getByText('Объяснение')).toBeInTheDocument();
    expect(alert).not.toHaveBeenCalled();
  });

  it('disables insertion and explains when the expression is not recognized', () => {
    state.question = {
      data: questionResponse('x + 1 ='),
      isLoading: false,
      error: null,
    };

    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
    renderCard();

    expect(screen.getByRole('button', { name: 'Вставить шаги' })).toBeDisabled();
    expect(screen.getByText('Выражение не распознано, пошаговое решение недоступно')).toBeInTheDocument();
    expect(alert).not.toHaveBeenCalled();
  });
});
