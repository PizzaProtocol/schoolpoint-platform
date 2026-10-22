/**
 * Regression: removing a QUESTION_REFERENCE placement from the lesson must
 * NOT delete the linked Activity / Exercise / Question.
 *
 * The card is a placement (activityId + questionId pointers). The only
 * allowed write on delete is `editorStore.deleteBlock`. Explicit activity
 * deletion stays in LessonActivitiesWorkspace (`activitiesApi.delete`).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider, createTheme } from '@mui/material/styles';

import { QuestionReferenceCard } from './QuestionReferenceBlock';
import type { QuestionReferenceBlock } from '../../model/types';
import { useEditorStore } from '../../model/editorStore';
import { LessonEditorContext } from '../../components/LessonEditorContext';
import { activitiesApi } from '../../../content-studio/activities/api/activities.api';

vi.mock('../../../content-studio/questions/hooks/useQuestions', () => ({
  useQuestion: () => ({
    data: {
      id: 'q-1',
      exerciseId: 7,
      currentVersion: {
        questionType: 'SENTENCE_BUILDER',
        questionText: 'I work every day',
        points: 1,
        sentenceBuilderContent: { tokens: [{ id: 't1', text: 'work' }] },
      },
    },
    isLoading: false,
    error: null,
  }),
}));

function questionBlock(): QuestionReferenceBlock {
  return {
    id: '11111111-2222-4333-8444-555555555555',
    type: 'QUESTION_REFERENCE',
    version: 1,
    position: { x: 0, y: 0 },
    data: { activityId: 42, questionId: 'q-1' },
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

function renderCard(block: QuestionReferenceBlock) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider theme={createTheme()}>
        <LessonEditorContext.Provider value={lessonCtx}>
          <QuestionReferenceCard block={block} />
        </LessonEditorContext.Provider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe('QUESTION_REFERENCE delete — placement only', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useEditorStore.getState().setReadOnly(false);
  });

  it('delete removes the canvas block and never calls activitiesApi.delete', () => {
    const block = questionBlock();
    useEditorStore.setState((s) => ({
      document: { ...s.document, blocks: [block] },
    }));
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const deleteBlockSpy = vi.spyOn(useEditorStore.getState(), 'deleteBlock');
    const apiDeleteSpy = vi.spyOn(activitiesApi, 'delete');

    renderCard(block);

    fireEvent.click(screen.getByLabelText('Удалить задание'));

    expect(apiDeleteSpy).not.toHaveBeenCalled();
    expect(deleteBlockSpy).toHaveBeenCalledWith(block.id);
  });

  it('cancel on confirm keeps the block and never deletes the activity', () => {
    const block = questionBlock();
    useEditorStore.setState((s) => ({
      document: { ...s.document, blocks: [block] },
    }));
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    const deleteBlockSpy = vi.spyOn(useEditorStore.getState(), 'deleteBlock');
    const apiDeleteSpy = vi.spyOn(activitiesApi, 'delete');

    renderCard(block);

    fireEvent.click(screen.getByLabelText('Удалить задание'));

    expect(apiDeleteSpy).not.toHaveBeenCalled();
    expect(deleteBlockSpy).not.toHaveBeenCalled();
  });
});
