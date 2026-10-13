import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTaskEditorAutosave } from '../hooks/useTaskEditorAutosave';
import { useTaskEditorStore } from '../model/editorStore';
import { questionsApi } from '../../content-studio/questions/api/questions.api';
import { createTextNode } from '../model/types';
import type { ParagraphNode } from '../../lesson-editor/model/types';
import type { QuestionResponse } from '../../content-studio/questions/types/Question';

vi.mock('../../content-studio/questions/api/questions.api', () => ({
  questionsApi: {
    create: vi.fn(),
    updateVersion: vi.fn(),
    listByExercise: vi.fn(),
    getById: vi.fn(),
    createNewVersion: vi.fn(),
    publishVersion: vi.fn(),
  },
}));

function p(text: string): ParagraphNode {
  return { type: 'paragraph', children: text.length > 0 ? [{ type: 'text', text }] : [] };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  useTaskEditorStore.getState().resetDocument('Test Activity');
});

afterEach(() => {
  vi.useRealTimers();
});

describe('repro race', () => {
  it('flush during autosave start should await in-flight, not return false', async () => {
    let resolvePut: (v: QuestionResponse) => void;
    const putPromise = new Promise<QuestionResponse>((resolve) => {
      resolvePut = resolve;
    });

    vi.mocked(questionsApi.updateVersion).mockReturnValue(putPromise);

    useTaskEditorStore.getState().setDocument({
      questionId: 'q-1',
      versionId: 'v-1',
      expectedVersion: 1,
      title: 'Test',
      questionText: 'What?',
      explanation: '',
      nodes: [
        createTextNode('text_1', { x: 0, y: 0 }, [p('Hello')]),
        createTextNode('input_1', { x: 0, y: 100 }),
      ],
      inputs: [],
    });

    const { result } = renderHook(() => useTaskEditorAutosave(403));

    act(() => {
      useTaskEditorStore.getState().setTitle('Updated');
    });

    // Trigger autosave
    await act(async () => {
      vi.advanceTimersByTime(1200);
    });

    // Now autosave is in-flight, call flush
    const flushPromise = result.current.flush();

    // Resolve the PUT
    await act(async () => {
      resolvePut!({
        id: 'q-1', createdBy: 1, activityId: 538,
        currentVersion: {
          sentenceBuilderContent: null,
          answerFeedbackMode: 'IMMEDIATE',
          id: 'v-1', versionNumber: 1, title: 'Updated', questionText: 'What?',
          explanation: '', questionType: 'INPUT', difficultyLevel: 2, points: 10,
          xpReward: null, status: 'DRAFT', contentScope: 'PRIVATE',
          subjectId: null, topicId: null, chapterId: null, version: 2,
          tags: [], options: [], content: { content: [], inputs: [] },
          createdAt: new Date().toISOString(),
        },
        publishedVersion: null, snapshotId: null,
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        version: 2, versions: [],
        exerciseId: null,
      } as QuestionResponse);
    });

    const flushResult = await flushPromise;

    expect(flushResult).toBe(true);
    expect(questionsApi.updateVersion).toHaveBeenCalledTimes(1);
  });
});
