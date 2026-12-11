/**
 * Regression: QuestionReferenceCard must not break Rules of Hooks when
 * transitioning from loading state to loaded state.
 *
 * When isLoading flips from true to false, the component must render the
 * same set of hooks in the same order. Previously, handleGenerateSteps was
 * placed after the early returns, so React saw fewer hooks during loading
 * than after the data arrived — causing “Rendered more hooks than during
 * the previous render”.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import type { ReactNode } from 'react';

import { QuestionReferenceCard } from './QuestionReferenceBlock';
import type { QuestionReferenceBlock } from '../../model/types';
import { LessonEditorContext } from '../../components/LessonEditorContext';

const state = vi.hoisted(() => ({
  question: null as unknown,
}));

vi.mock('../../../content-studio/questions/hooks/useQuestions', () => ({
  useQuestion: () => state.question,
}));

function questionBlock(id = 'qr-1', questionId = 'q-1'): QuestionReferenceBlock {
  return {
    id,
    type: 'QUESTION_REFERENCE',
    version: 1,
    position: { x: 0, y: 0 },
    data: { activityId: 42, questionId },
  } as QuestionReferenceBlock;
}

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

function makeClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

function cardTree(client: QueryClient, block: QuestionReferenceBlock): ReactNode {
  return (
    <QueryClientProvider client={client}>
      <ThemeProvider theme={createTheme()}>
        <LessonEditorContext.Provider value={lessonCtx}>
          <QuestionReferenceCard block={block} />
        </LessonEditorContext.Provider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

function inputVersion(id = 'qv-1') {
  return {
    id,
    versionNumber: 1,
    title: 'Сложение',
    questionText: '2 + 2 = ?',
    explanation: '',
    questionType: 'SINGLE_CHOICE',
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
    content: null,
    sentenceBuilderContent: null,
    answerFeedbackMode: 'IMMEDIATE',
    createdAt: '2026-01-01T00:00:00Z',
  };
}

function questionResponse(version: unknown) {
  return {
    id: 'q-1',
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

beforeEach(() => {
  state.question = {
    data: undefined,
    isLoading: true,
    error: null,
  };
});

describe('QUESTION_REFERENCE loading → loaded transition', () => {
  it('renders without breaking Rules of Hooks when data arrives', () => {
    const client = makeClient();
    const block = questionBlock();

    // Render while loading — should show the loading indicator
    const { rerender } = render(cardTree(client, block));
    expect(screen.getByText('Загрузка вопроса...')).toBeDefined();

    // Data arrives — re-render with the question
    state.question = {
      data: questionResponse(inputVersion()),
      isLoading: false,
      error: null,
    };
    rerender(cardTree(client, block));

    // The question content should be visible
    expect(screen.getByText(/2 \+ 2 = \?/)).toBeDefined();
    expect(screen.queryByText('Загрузка вопроса...')).toBeNull();
  });
});
