import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTaskEditorAutosave } from '../hooks/useTaskEditorAutosave';
import { useTaskEditorStore } from '../model/editorStore';
import { questionsApi } from '../../content-studio/questions/api/questions.api';
import { createTextNode } from '../model/types';
import type { ParagraphNode } from '../../lesson-editor/model/types';
import type { QuestionResponse, UpdateQuestionRequest } from '../../content-studio/questions/types/Question';
import type { RequestOptions } from '../../../shared/api/types/api-request.types';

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

function setupExistingQuestion() {
  useTaskEditorStore.getState().setDocument({
    questionId: 'q-1',
    versionId: 'v-1',
    expectedVersion: 1,
    title: 'Test',
    questionText: 'What?',
    explanation: '',
        nodes: [
          createTextNode('text_1', { x: 0, y: 0 }, [p('Hello')]),
          createTextNode('input_1', { x: 0, y: 160 }),
        ],
    inputs: [{ id: 'answer_1', inputType: 'TEXT', correctAnswers: ['42'], caseSensitive: false }],
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  useTaskEditorStore.getState().resetDocument('Test Activity');
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useTaskEditorAutosave', () => {
  describe('normal save flow', () => {
    it('saves when revision changes and debounce fires', async () => {
      vi.mocked(questionsApi.updateVersion).mockResolvedValue({
        id: 'q-1',
        createdBy: 1,
        activityId: 538,
        currentVersion: {
          sentenceBuilderContent: null,
          answerFeedbackMode: 'IMMEDIATE',
          id: 'v-1',
          versionNumber: 1,
          title: 'Test',
          questionText: 'What?',
          explanation: '',
          questionType: 'INPUT',
          difficultyLevel: 2,
          points: 10,
          xpReward: null,
          status: 'DRAFT',
          contentScope: 'PRIVATE',
          subjectId: null,
          topicId: null,
          chapterId: null,
          version: 2,
          tags: [],
          options: [],
          content: { content: [], inputs: [] },
          createdAt: new Date().toISOString(),
        },
        publishedVersion: null,
        snapshotId: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        version: 2,
        versions: [],
        exerciseId: null,
      } as QuestionResponse);

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(1));

      act(() => {
        useTaskEditorStore.getState().setTitle('Updated Title');
      });

      expect(result.current.hasUnsavedChanges).toBe(true);

      await act(async () => {
        vi.advanceTimersByTime(1200);
      });

      expect(questionsApi.updateVersion).toHaveBeenCalledTimes(1);
      expect(useTaskEditorStore.getState().saveState).toBe('saved');
    });

    it('Ctrl+S triggers immediate save', async () => {
      vi.mocked(questionsApi.updateVersion).mockResolvedValue({
        id: 'q-1',
        createdBy: 1,
        activityId: 538,
        currentVersion: {
          sentenceBuilderContent: null,
          answerFeedbackMode: 'IMMEDIATE',
          id: 'v-1', versionNumber: 1, title: 'Test', questionText: 'What?',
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

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(1));

      act(() => {
        useTaskEditorStore.getState().setTitle('Updated');
      });

      const ok = await act(async () => result.current.flush());
      expect(ok).toBe(true);
      expect(questionsApi.updateVersion).toHaveBeenCalledTimes(1);
    });
  });

  describe('flush() during in-flight autosave (race condition)', () => {
    it('flush() awaits in-flight save instead of returning false', async () => {
      let resolvePut: (v: QuestionResponse) => void;
      const putPromise = new Promise<QuestionResponse>((resolve) => {
        resolvePut = resolve;
      });

      vi.mocked(questionsApi.updateVersion).mockReturnValue(putPromise);

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(1));

      act(() => {
        useTaskEditorStore.getState().setTitle('Updated');
      });

      // Trigger autosave debounce
      await act(async () => {
        vi.advanceTimersByTime(1200);
      });

      expect(useTaskEditorStore.getState().saveState).toBe('saving');

      // Simultaneously call flush() — this is the Save & Exit scenario
      const flushPromise = act(async () => result.current.flush());

      // Resolve the in-flight PUT
      await act(async () => {
        resolvePut!({
          id: 'q-1', createdBy: 1, activityId: 538,
          currentVersion: {
            sentenceBuilderContent: null,
            answerFeedbackMode: 'IMMEDIATE',
            id: 'v-1', versionNumber: 1, title: 'Test', questionText: 'What?',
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
      expect(useTaskEditorStore.getState().saveState).toBe('saved');
    });

    it('flush() does not start duplicate request during in-flight save', async () => {
      let resolvePut: (v: QuestionResponse) => void;
      const putPromise = new Promise<QuestionResponse>((resolve) => {
        resolvePut = resolve;
      });

      vi.mocked(questionsApi.updateVersion).mockReturnValue(putPromise);

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(1));

      act(() => {
        useTaskEditorStore.getState().setTitle('Updated');
      });

      // Trigger autosave
      await act(async () => {
        vi.advanceTimersByTime(1200);
      });

      // Call flush while save is in flight
      const flushPromise = act(async () => result.current.flush());

      await act(async () => {
        resolvePut!({
          id: 'q-1', createdBy: 1, activityId: 538,
          currentVersion: {
            sentenceBuilderContent: null,
            answerFeedbackMode: 'IMMEDIATE',
            id: 'v-1', versionNumber: 1, title: 'Test', questionText: 'What?',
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

      await flushPromise;

      // Only one HTTP request should have been made
      expect(questionsApi.updateVersion).toHaveBeenCalledTimes(1);
    });

    it('failed in-flight save causes flush() to return false', async () => {
      vi.mocked(questionsApi.updateVersion).mockRejectedValue(new Error('Network error'));

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(1));

      act(() => {
        useTaskEditorStore.getState().setTitle('Updated');
      });

      // Trigger autosave
      await act(async () => {
        vi.advanceTimersByTime(1200);
      });

      // flush() should also fail
      const ok = await act(async () => result.current.flush());
      expect(ok).toBe(false);
      // Note: saveState is reset to 'unsaved' by the revision effect immediately
      // after the error. The important thing is that isDirty stays true and
      // navigation is blocked.
      expect(useTaskEditorStore.getState().isDirty).toBe(true);
    });
  });

  describe('hasUnsavedChanges', () => {
    it('is true after mutation', () => {
      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(1));

      act(() => {
        useTaskEditorStore.getState().setTitle('Updated');
      });

      expect(result.current.hasUnsavedChanges).toBe(true);
    });

    it('is false after successful save', async () => {
      vi.mocked(questionsApi.updateVersion).mockResolvedValue({
        id: 'q-1', createdBy: 1, activityId: 538,
        currentVersion: {
          sentenceBuilderContent: null,
          answerFeedbackMode: 'IMMEDIATE',
          id: 'v-1', versionNumber: 1, title: 'Test', questionText: 'What?',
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

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(1));

      act(() => {
        useTaskEditorStore.getState().setTitle('Updated');
      });
      expect(result.current.hasUnsavedChanges).toBe(true);

      await act(async () => result.current.flush());
      expect(result.current.hasUnsavedChanges).toBe(false);
    });

    it('is false after discardChanges', () => {
      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(1));

      act(() => {
        useTaskEditorStore.getState().setTitle('Updated');
      });
      expect(result.current.hasUnsavedChanges).toBe(true);

      act(() => {
        result.current.discardChanges();
      });
      expect(result.current.hasUnsavedChanges).toBe(false);
    });
  });

  describe('save failure preserves dirty state', () => {
    it('keeps dirty state after save error', async () => {
      vi.mocked(questionsApi.updateVersion).mockRejectedValue(new Error('Server error'));

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(1));

      act(() => {
        useTaskEditorStore.getState().setTitle('Updated');
      });

      await act(async () => result.current.flush());

      // After error, isDirty should remain true so navigation guard blocks exit.
      // saveState may be reset to 'unsaved' by the revision effect, but the
      // key invariant is that the document is still dirty.
      expect(useTaskEditorStore.getState().isDirty).toBe(true);
      expect(result.current.hasUnsavedChanges).toBe(true);
    });
  });

  describe('new question (create flow)', () => {
    it('creates question on first save', async () => {
      vi.mocked(questionsApi.create).mockResolvedValue({
        id: 'q-new',
        createdBy: 1,
        activityId: 538,
        currentVersion: {
          sentenceBuilderContent: null,
          answerFeedbackMode: 'IMMEDIATE',
          id: 'v-new', versionNumber: 1, title: 'New', questionText: 'Q?',
          explanation: '', questionType: 'INPUT', difficultyLevel: 2, points: 10,
          xpReward: null, status: 'DRAFT', contentScope: 'PRIVATE',
          subjectId: null, topicId: null, chapterId: null, version: 1,
          tags: [], options: [], content: { content: [], inputs: [] },
          createdAt: new Date().toISOString(),
        },
        publishedVersion: null, snapshotId: null,
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        version: 1, versions: [],
        exerciseId: null,
      } as QuestionResponse);

      useTaskEditorStore.getState().setDocument({
        questionId: null,
        versionId: null,
        expectedVersion: 0,
        title: 'New',
        questionText: 'Q?',
        explanation: '',
        nodes: [createTextNode('input_1', { x: 0, y: 0 }, [p('Q?')])],
        inputs: [{ id: 'answer_1', inputType: 'TEXT', correctAnswers: ['42'], caseSensitive: false }],
      });

      const { result } = renderHook(() => useTaskEditorAutosave(1));

      act(() => {
        useTaskEditorStore.getState().setTitle('New');
      });

      const ok = await act(async () => result.current.flush());
      expect(ok).toBe(true);
      expect(questionsApi.create).toHaveBeenCalledTimes(1);
      expect(useTaskEditorStore.getState().document.questionId).toBe('q-new');
    });
  });

  describe('Save & Exit regression (race / flush semantics)', () => {
    it('TEST 1: dirty document + immediate Save & Exit performs PUT and allows navigation', async () => {
      vi.mocked(questionsApi.updateVersion).mockResolvedValue({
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

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(403));

      act(() => {
        useTaskEditorStore.getState().updateTextNodeChildren('text_1', [p('Changed text')]);
      });

      expect(result.current.hasUnsavedChanges).toBe(true);

      const ok = await act(async () => result.current.flush());

      expect(ok).toBe(true);
      expect(questionsApi.updateVersion).toHaveBeenCalledTimes(1);
      expect(useTaskEditorStore.getState().saveState).toBe('saved');
      expect(result.current.hasUnsavedChanges).toBe(false);
    });

    it('TEST 2: Save & Exit after debounce save completed does not send duplicate PUT', async () => {
      vi.mocked(questionsApi.updateVersion).mockResolvedValue({
        id: 'q-1', createdBy: 1, activityId: 538,
        currentVersion: {
          sentenceBuilderContent: null,
          answerFeedbackMode: 'IMMEDIATE',
          id: 'v-1', versionNumber: 1, title: 'Test', questionText: 'What?',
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

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(403));

      act(() => {
        useTaskEditorStore.getState().setTitle('Updated');
      });

      await act(async () => {
        vi.advanceTimersByTime(1200);
      });

      expect(questionsApi.updateVersion).toHaveBeenCalledTimes(1);
      expect(useTaskEditorStore.getState().saveState).toBe('saved');

      const ok = await act(async () => result.current.flush());

      expect(ok).toBe(true);
      expect(questionsApi.updateVersion).toHaveBeenCalledTimes(1);
    });

    it('TEST 3: Save & Exit while autosave is in-flight awaits the same PUT (no duplicate)', async () => {
      let resolvePut: (v: QuestionResponse) => void;
      const putPromise = new Promise<QuestionResponse>((resolve) => {
        resolvePut = resolve;
      });

      vi.mocked(questionsApi.updateVersion).mockReturnValue(putPromise);

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(403));

      act(() => {
        useTaskEditorStore.getState().setTitle('Updated');
      });

      // Trigger autosave; the PUT is now in-flight.
      const autosavePromise = act(async () => {
        vi.advanceTimersByTime(1200);
      });

      // Save & Exit before the autosave finishes.
      const flushPromise = act(async () => result.current.flush());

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
      await autosavePromise;

      expect(flushResult).toBe(true);
      expect(questionsApi.updateVersion).toHaveBeenCalledTimes(1);
      expect(useTaskEditorStore.getState().saveState).toBe('saved');
    });

    it('TEST 4: failed in-flight save causes Save & Exit to fail and blocks navigation', async () => {
      vi.mocked(questionsApi.updateVersion).mockRejectedValue(new Error('Network error'));

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(403));

      act(() => {
        useTaskEditorStore.getState().setTitle('Updated');
      });

      await act(async () => {
        vi.advanceTimersByTime(1200);
      });

      const ok = await act(async () => result.current.flush());

      expect(ok).toBe(false);
      expect(useTaskEditorStore.getState().isDirty).toBe(true);
      expect(result.current.hasUnsavedChanges).toBe(true);
    });

    it('TEST 5: 409 conflict blocks Save & Exit navigation', async () => {
      class ConflictError extends Error {
        constructor() {
          super('Conflict');
          this.name = 'ConflictError';
        }
      }

      vi.mocked(questionsApi.updateVersion).mockRejectedValue(new ConflictError());

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(403));

      act(() => {
        useTaskEditorStore.getState().setTitle('Updated');
      });

      await act(async () => {
        vi.advanceTimersByTime(1200);
      });

      const ok = await act(async () => result.current.flush());

      expect(ok).toBe(false);
      expect(useTaskEditorStore.getState().isDirty).toBe(true);
    });

    it('TEST 6: flush when document is already saved does not send PUT', async () => {
      vi.mocked(questionsApi.updateVersion).mockResolvedValue({
        id: 'q-1', createdBy: 1, activityId: 538,
        currentVersion: {
          sentenceBuilderContent: null,
          answerFeedbackMode: 'IMMEDIATE',
          id: 'v-1', versionNumber: 1, title: 'Test', questionText: 'What?',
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

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(403));

      const ok = await act(async () => result.current.flush());

      expect(ok).toBe(true);
      expect(questionsApi.updateVersion).not.toHaveBeenCalled();
    });

    it('TEST 7: revision change during in-flight save is persisted by Save & Exit', async () => {
      let resolveFirst: (v: QuestionResponse) => void;
      const firstPromise = new Promise<QuestionResponse>((resolve) => {
        resolveFirst = resolve;
      });

      vi.mocked(questionsApi.updateVersion).mockReturnValueOnce(firstPromise).mockResolvedValueOnce({
        id: 'q-1', createdBy: 1, activityId: 538,
        currentVersion: {
          sentenceBuilderContent: null,
          answerFeedbackMode: 'IMMEDIATE',
          id: 'v-1', versionNumber: 1, title: 'Second', questionText: 'What?',
          explanation: '', questionType: 'INPUT', difficultyLevel: 2, points: 10,
          xpReward: null, status: 'DRAFT', contentScope: 'PRIVATE',
          subjectId: null, topicId: null, chapterId: null, version: 3,
          tags: [], options: [], content: { content: [], inputs: [] },
          createdAt: new Date().toISOString(),
        },
        publishedVersion: null, snapshotId: null,
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        version: 3, versions: [],
        exerciseId: null,
      } as QuestionResponse);

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(403));

      act(() => {
        useTaskEditorStore.getState().setTitle('First');
      });

      // First autosave is in-flight.
      const autosavePromise = act(async () => {
        vi.advanceTimersByTime(1200);
      });

      // New edit lands while first save is in-flight.
      act(() => {
        useTaskEditorStore.getState().setTitle('Second');
      });

      // Save & Exit should trigger a follow-up save for the latest revision.
      const flushPromise = act(async () => result.current.flush());

      await act(async () => {
        resolveFirst!({
          id: 'q-1', createdBy: 1, activityId: 538,
          currentVersion: {
            sentenceBuilderContent: null,
            answerFeedbackMode: 'IMMEDIATE',
            id: 'v-1', versionNumber: 1, title: 'First', questionText: 'What?',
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

      // The changedDuringSave path schedules a retry via setTimeout(rsr, 100).
      // Advance timers to let the retry fire and complete.
      await act(async () => {
        vi.advanceTimersByTime(200);
      });

      const flushResult = await flushPromise;
      await autosavePromise;

      expect(flushResult).toBe(true);
      expect(questionsApi.updateVersion).toHaveBeenCalledTimes(2);
      expect(useTaskEditorStore.getState().saveState).toBe('saved');
    });

    it('regression: concurrent flush during autosave start must not return false', async () => {
      let resolvePut: (v: QuestionResponse) => void;
      const putPromise = new Promise<QuestionResponse>((resolve) => {
        resolvePut = resolve;
      });

      vi.mocked(questionsApi.updateVersion).mockReturnValue(putPromise);

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(403));

      act(() => {
        useTaskEditorStore.getState().setTitle('Updated');
      });

      // Fire autosave and flush as close together as possible.
      const autosavePromise = act(async () => {
        vi.advanceTimersByTime(1200);
      });
      const flushPromise = act(async () => result.current.flush());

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
      await autosavePromise;

      expect(flushResult).toBe(true);
      expect(questionsApi.updateVersion).toHaveBeenCalledTimes(1);
    });
  });

  describe('drag + autosave: nodes must not disappear', () => {
    it('successful autosave preserves all node object references (no React Flow re-init)', async () => {
      vi.mocked(questionsApi.updateVersion).mockResolvedValue({
        id: 'q-1', createdBy: 1, activityId: 538,
        currentVersion: {
          sentenceBuilderContent: null,
          answerFeedbackMode: 'IMMEDIATE',
          id: 'v-1', versionNumber: 1, title: 'Test', questionText: 'What?',
          explanation: '', questionType: 'INPUT', difficultyLevel: 2, points: 10,
          xpReward: null, status: 'DRAFT', contentScope: 'PRIVATE',
          subjectId: null, topicId: null, chapterId: null, version: 50,
          tags: [], options: [], content: { content: [], inputs: [] },
          createdAt: new Date().toISOString(),
        },
        publishedVersion: null, snapshotId: null,
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        version: 50, versions: [],
        exerciseId: null,
      } as QuestionResponse);

      useTaskEditorStore.getState().setDocument({
        questionId: 'q-1',
        versionId: 'v-1',
        expectedVersion: 49,
        title: 'Test',
        questionText: 'What?',
        explanation: '',
        nodes: [
          createTextNode('text_1', { x: 0, y: 0 }, [p('Hello')]),
          createTextNode('input_1', { x: 0, y: 160 }),
        ],
        inputs: [{ id: 'answer_1', inputType: 'TEXT', correctAnswers: ['42'], caseSensitive: false }],
      });

      const { result } = renderHook(() => useTaskEditorAutosave(1));

      act(() => {
        useTaskEditorStore.getState().setTitle('Updated Title');
      });

      expect(result.current.hasUnsavedChanges).toBe(true);

      const nodesAfterMutation = useTaskEditorStore.getState().document.nodes;
      const nodeRefsAfterMutation = nodesAfterMutation.map((n) => n);

      await act(async () => {
        vi.advanceTimersByTime(1200);
      });

      expect(questionsApi.updateVersion).toHaveBeenCalledTimes(1);
      expect(useTaskEditorStore.getState().saveState).toBe('saved');

      const nodesAfter = useTaskEditorStore.getState().document.nodes;

      expect(nodesAfter.length).toBe(2);
      expect(nodesAfter.map((n) => n.id)).toEqual(['text_1', 'input_1']);

      for (let i = 0; i < nodeRefsAfterMutation.length; i++) {
        expect(nodesAfter[i]).toBe(nodeRefsAfterMutation[i]);
      }

      // Positions are UI-only (not serialized), so they remain at original values
      expect(nodesAfter[0].position).toEqual({ x: 0, y: 0 });
      expect(useTaskEditorStore.getState().document.expectedVersion).toBe(50);
      expect(useTaskEditorStore.getState().isDirty).toBe(false);
    });

    it('changedDuringSave keeps document dirty and reschedules save', async () => {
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
      createTextNode('input_1', { x: 0, y: 160 }),
    ],
        inputs: [{ id: 'answer_1', inputType: 'TEXT', correctAnswers: ['42'], caseSensitive: false }],
      });

      renderHook(() => useTaskEditorAutosave(1));

      act(() => {
        useTaskEditorStore.getState().setTitle('First');
      });

      const autosavePromise = act(async () => {
        vi.advanceTimersByTime(1200);
      });

      act(() => {
        useTaskEditorStore.getState().setTitle('Second');
      });

      const nodesBeforeResolve = useTaskEditorStore.getState().document.nodes;
      expect(nodesBeforeResolve.length).toBe(2);

      await act(async () => {
        resolvePut!({
          id: 'q-1', createdBy: 1, activityId: 538,
          currentVersion: {
            sentenceBuilderContent: null,
            answerFeedbackMode: 'IMMEDIATE',
            id: 'v-1', versionNumber: 1, title: 'First', questionText: 'What?',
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

      await autosavePromise;

      expect(useTaskEditorStore.getState().document.nodes.length).toBe(2);
      expect(useTaskEditorStore.getState().document.nodes[0].id).toBe('text_1');
      expect(useTaskEditorStore.getState().document.nodes[1].id).toBe('input_1');
      expect(useTaskEditorStore.getState().isDirty).toBe(true);
    });
  });

  describe('validation error handling', () => {
    it('CREATE validation failure (missing title) does not set creating state', async () => {
      useTaskEditorStore.getState().setDocument({
        questionId: null,
        versionId: null,
        expectedVersion: 0,
        title: '',
        questionText: 'What?',
        explanation: '',
        nodes: [createTextNode('input_1', { x: 0, y: 0 }, [p('What?')])],
        inputs: [],
      });

      const { result } = renderHook(() => useTaskEditorAutosave(1));

      act(() => {
        useTaskEditorStore.getState().setQuestionText('Changed');
      });

      await act(async () => result.current.flush());

      expect(questionsApi.create).not.toHaveBeenCalled();
      expect(useTaskEditorStore.getState().saveState).toBe('unsaved');
      expect(useTaskEditorStore.getState().lastError).toBeTruthy();
      expect(useTaskEditorStore.getState().isDirty).toBe(true);
    });

    it('CREATE validation failure (no answer element) does not set creating state', async () => {
      useTaskEditorStore.getState().setDocument({
        questionId: null,
        versionId: null,
        expectedVersion: 0,
        title: 'Title',
        questionText: 'What?',
        explanation: '',
        nodes: [{
          id: 'text_1',
          type: 'TEXT',
          position: { x: 0, y: 0 },
          data: {
            children: [
              { type: 'paragraph', children: [
                { type: 'text', text: 'What? ' },
                { type: 'inline-answer', id: 'answer_1', answerType: 'TEXT' },
              ] },
            ],
          },
        }],
        inputs: [],
      });

      const { result } = renderHook(() => useTaskEditorAutosave(1));

      act(() => {
        useTaskEditorStore.getState().setTitle('Title');
      });

      await act(async () => result.current.flush());

      expect(questionsApi.create).not.toHaveBeenCalled();
      expect(useTaskEditorStore.getState().saveState).toBe('unsaved');
      expect(useTaskEditorStore.getState().lastError).toContain('правильный ответ');
    });

    it('CREATE network error resets creatingRef allowing retry', async () => {
      vi.mocked(questionsApi.create).mockRejectedValueOnce(new Error('Network error'));
      vi.mocked(questionsApi.create).mockResolvedValueOnce({
        id: 'q-new', createdBy: 1, activityId: 538,
        currentVersion: {
          sentenceBuilderContent: null,
          answerFeedbackMode: 'IMMEDIATE',
          id: 'v-new', versionNumber: 1, title: 'New', questionText: 'Q?',
          explanation: '', questionType: 'INPUT', difficultyLevel: 2, points: 10,
          xpReward: null, status: 'DRAFT', contentScope: 'PRIVATE',
          subjectId: null, topicId: null, chapterId: null, version: 1,
          tags: [], options: [], content: { content: [], inputs: [] },
          createdAt: new Date().toISOString(),
        },
        publishedVersion: null, snapshotId: null,
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        version: 1, versions: [],
        exerciseId: null,
      } as QuestionResponse);

      useTaskEditorStore.getState().setDocument({
        questionId: null,
        versionId: null,
        expectedVersion: 0,
        title: 'New',
        questionText: 'Q?',
        explanation: '',
        nodes: [createTextNode('input_1', { x: 0, y: 0 }, [p('Q?')])],
        inputs: [],
      });

      const { result } = renderHook(() => useTaskEditorAutosave(1));

      act(() => {
        useTaskEditorStore.getState().setTitle('New');
      });

      // First attempt fails
      const ok1 = await act(async () => result.current.flush());
      expect(ok1).toBe(false);
      expect(useTaskEditorStore.getState().saveState).toBe('error');
      expect(useTaskEditorStore.getState().isDirty).toBe(true);

      // After error, user edits again → triggers retry
      act(() => {
        useTaskEditorStore.getState().setTitle('New v2');
      });

      const ok2 = await act(async () => result.current.flush());
      expect(ok2).toBe(true);
      expect(questionsApi.create).toHaveBeenCalledTimes(2);
      expect(useTaskEditorStore.getState().document.questionId).toBe('q-new');
    });
  });

  describe('abort/discard state', () => {
    it('discardChanges sets idle state', () => {
      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(1));

      act(() => {
        useTaskEditorStore.getState().setTitle('Changed');
      });

      act(() => {
        result.current.discardChanges();
      });

      expect(useTaskEditorStore.getState().isDirty).toBe(false);
      expect(useTaskEditorStore.getState().saveState).toBe('idle');
      expect(useTaskEditorStore.getState().lastError).toBeNull();
    });

    it('discard during in-flight save prevents stale response from re-dirtying', async () => {
      let resolvePut: (v: QuestionResponse) => void;
      const putPromise = new Promise<QuestionResponse>((resolve) => {
        resolvePut = resolve;
      });

      vi.mocked(questionsApi.updateVersion).mockReturnValue(putPromise);

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(1));

      act(() => {
        useTaskEditorStore.getState().setTitle('Updated');
      });

      // Trigger autosave
      await act(async () => {
        vi.advanceTimersByTime(1200);
      });

      expect(useTaskEditorStore.getState().saveState).toBe('saving');

      // Discard while in-flight
      act(() => {
        result.current.discardChanges();
      });

      expect(useTaskEditorStore.getState().isDirty).toBe(false);
      expect(useTaskEditorStore.getState().saveState).toBe('idle');

      // Resolve the PUT — stale response should not re-dirty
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

      // Should remain clean after stale response
      expect(useTaskEditorStore.getState().isDirty).toBe(false);
      expect(useTaskEditorStore.getState().saveState).toBe('idle');
    });

    it('timeout sets idle state allowing next edit to retry', async () => {
      let rejectPut: (e: Error) => void;
      const putPromise = new Promise<QuestionResponse>((_resolve, reject) => {
        rejectPut = reject;
      });

      vi.mocked(questionsApi.updateVersion).mockReturnValue(putPromise);

      setupExistingQuestion();
      renderHook(() => useTaskEditorAutosave(1));

      act(() => {
        useTaskEditorStore.getState().setTitle('Updated');
      });

      // Trigger autosave
      await act(async () => {
        vi.advanceTimersByTime(1200);
      });

      expect(useTaskEditorStore.getState().saveState).toBe('saving');

      // Simulate timeout: abort the controller and reject with AbortError
      await act(async () => {
        vi.advanceTimersByTime(30_000);
      });

      // The timeout triggers controller.abort(), which causes the fetch to reject
      // with AbortError. Since our mock doesn't respond to abort, we need to
      // manually reject with the AbortError that the real fetch would produce.
      await act(async () => {
        const abortError = new DOMException('The operation was aborted.', 'AbortError');
        rejectPut!(abortError);
      });

      // AbortError should set idle, not error
      expect(useTaskEditorStore.getState().saveState).toBe('idle');
      expect(useTaskEditorStore.getState().isDirty).toBe(true);
    });
  });

  describe('no infinite retry loop', () => {
    it('error does not cause infinite autosave retries', async () => {
      vi.mocked(questionsApi.updateVersion).mockRejectedValue(new Error('Server error'));

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(1));

      act(() => {
        useTaskEditorStore.getState().setTitle('Updated');
      });

      await act(async () => result.current.flush());

      expect(questionsApi.updateVersion).toHaveBeenCalledTimes(1);
      expect(useTaskEditorStore.getState().saveState).toBe('error');
      expect(useTaskEditorStore.getState().isDirty).toBe(true);

      // Advance timers — should NOT trigger another save
      await act(async () => {
        vi.advanceTimersByTime(5000);
      });

      expect(questionsApi.updateVersion).toHaveBeenCalledTimes(1);
    });

    it('new edit after error re-triggers autosave (revision dependency)', async () => {
      vi.mocked(questionsApi.updateVersion)
        .mockRejectedValueOnce(new Error('Server error'))
        .mockResolvedValueOnce({
          id: 'q-1', createdBy: 1, activityId: 538,
          currentVersion: {
            sentenceBuilderContent: null,
            answerFeedbackMode: 'IMMEDIATE',
            id: 'v-1', versionNumber: 1, title: 'Second', questionText: 'What?',
            explanation: '', questionType: 'INPUT', difficultyLevel: 2, points: 10,
            xpReward: null, status: 'DRAFT', contentScope: 'PRIVATE',
            subjectId: null, topicId: null, chapterId: null, version: 3,
            tags: [], options: [], content: { content: [], inputs: [] },
            createdAt: new Date().toISOString(),
          },
          publishedVersion: null, snapshotId: null,
          createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
          version: 3, versions: [],
          exerciseId: null,
        } as QuestionResponse);

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(1));

      // First edit → fails
      act(() => { useTaskEditorStore.getState().setTitle('First'); });
      await act(async () => result.current.flush());

      expect(questionsApi.updateVersion).toHaveBeenCalledTimes(1);
      expect(useTaskEditorStore.getState().saveState).toBe('error');
      expect(useTaskEditorStore.getState().isDirty).toBe(true);

      // Second edit after error → should re-trigger autosave
      act(() => { useTaskEditorStore.getState().setTitle('Second'); });

      // Autosave should fire (revision changed → effect re-runs)
      await act(async () => { vi.advanceTimersByTime(1200); });

      expect(questionsApi.updateVersion).toHaveBeenCalledTimes(2);
      expect(useTaskEditorStore.getState().saveState).toBe('saved');
      expect(useTaskEditorStore.getState().isDirty).toBe(false);
    });
  });

  describe('inFlightRef lifecycle', () => {
    it('INVARIANT 1: inFlightRef is null when no save is running', async () => {
      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(1));

      // No edits, no saves — inFlightRef should be null
      expect(result.current.hasUnsavedChanges).toBe(false);

      // After successful save, inFlightRef should be cleared
      vi.mocked(questionsApi.updateVersion).mockResolvedValue({
        id: 'q-1', createdBy: 1, activityId: 538,
        currentVersion: {
          sentenceBuilderContent: null,
          answerFeedbackMode: 'IMMEDIATE',
          id: 'v-1', versionNumber: 1, title: 'Test', questionText: 'What?',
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

      act(() => { useTaskEditorStore.getState().setTitle('Updated'); });
      await act(async () => result.current.flush());

      expect(useTaskEditorStore.getState().saveState).toBe('saved');
    });

    it('savingRef guard: savingRef=true blocks doRunSave, no inFlightRef created', async () => {
      let resolveFirst: (v: QuestionResponse) => void;
      const firstPromise = new Promise<QuestionResponse>((resolve) => { resolveFirst = resolve; });

      vi.mocked(questionsApi.updateVersion).mockReturnValue(firstPromise);

      setupExistingQuestion();
      renderHook(() => useTaskEditorAutosave(1));

      // Start first save
      act(() => { useTaskEditorStore.getState().setTitle('First'); });
      await act(async () => { vi.advanceTimersByTime(1200); });

      expect(useTaskEditorStore.getState().saveState).toBe('saving');

      // Second runSave while first is in-flight — savingRef guard should block it
      act(() => { useTaskEditorStore.getState().setTitle('Second'); });

      // Trigger another runSave — should be blocked by savingRef
      const secondRunPromise = act(async () => { vi.advanceTimersByTime(1200); });

      // Resolve first save
      await act(async () => {
        resolveFirst!({
          id: 'q-1', createdBy: 1, activityId: 538,
          currentVersion: {
            sentenceBuilderContent: null,
            answerFeedbackMode: 'IMMEDIATE',
            id: 'v-1', versionNumber: 1, title: 'First', questionText: 'What?',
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

      await secondRunPromise;

      // Only one HTTP request — second was blocked by savingRef
      expect(questionsApi.updateVersion).toHaveBeenCalledTimes(1);
      // Document is dirty (second edit wasn't saved)
      expect(useTaskEditorStore.getState().isDirty).toBe(true);
    });

    it('edit during save keeps revision dirty, next save captures latest', async () => {
      let resolveFirst: (v: QuestionResponse) => void;
      const firstPromise = new Promise<QuestionResponse>((resolve) => { resolveFirst = resolve; });

      vi.mocked(questionsApi.updateVersion).mockReturnValueOnce(firstPromise).mockResolvedValueOnce({
        id: 'q-1', createdBy: 1, activityId: 538,
        currentVersion: {
          sentenceBuilderContent: null,
          answerFeedbackMode: 'IMMEDIATE',
          id: 'v-1', versionNumber: 1, title: 'Second', questionText: 'What?',
          explanation: '', questionType: 'INPUT', difficultyLevel: 2, points: 10,
          xpReward: null, status: 'DRAFT', contentScope: 'PRIVATE',
          subjectId: null, topicId: null, chapterId: null, version: 3,
          tags: [], options: [], content: { content: [], inputs: [] },
          createdAt: new Date().toISOString(),
        },
        publishedVersion: null, snapshotId: null,
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        version: 3, versions: [],
        exerciseId: null,
      } as QuestionResponse);

      setupExistingQuestion();
      renderHook(() => useTaskEditorAutosave(1));

      // Start first save
      act(() => { useTaskEditorStore.getState().setTitle('First'); });
      await act(async () => { vi.advanceTimersByTime(1200); });

      // Edit while save in-flight — revision changes
      act(() => { useTaskEditorStore.getState().setTitle('Second'); });

      // Resolve first save — changedDuringSave should re-dirty
      await act(async () => {
        resolveFirst!({
          id: 'q-1', createdBy: 1, activityId: 538,
          currentVersion: {
            sentenceBuilderContent: null,
            answerFeedbackMode: 'IMMEDIATE',
            id: 'v-1', versionNumber: 1, title: 'First', questionText: 'What?',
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

      // Let the changedDuringSave debounce + second save complete
      // changedDuringSave calls scheduleSave (1000ms debounce) then runSave
      await act(async () => { vi.advanceTimersByTime(1500); });

      // Second save should have been triggered
      expect(questionsApi.updateVersion).toHaveBeenCalledTimes(2);
      expect(useTaskEditorStore.getState().saveState).toBe('saved');
    });

    it('revision A save does not mark revision B clean', async () => {
      let resolveFirst: (v: QuestionResponse) => void;
      const firstPromise = new Promise<QuestionResponse>((resolve) => { resolveFirst = resolve; });

      vi.mocked(questionsApi.updateVersion).mockReturnValue(firstPromise);

      setupExistingQuestion();
      renderHook(() => useTaskEditorAutosave(1));

      // Start save at revision 1
      act(() => { useTaskEditorStore.getState().setTitle('Rev1'); });
      await act(async () => { vi.advanceTimersByTime(1200); });

      // Edit to revision 2 while first save in-flight
      act(() => { useTaskEditorStore.getState().setTitle('Rev2'); });

      expect(useTaskEditorStore.getState().revision).toBe(2);
      expect(useTaskEditorStore.getState().isDirty).toBe(true);

      // Resolve first save (saved revision 1)
      await act(async () => {
        resolveFirst!({
          id: 'q-1', createdBy: 1, activityId: 538,
          currentVersion: {
            sentenceBuilderContent: null,
            answerFeedbackMode: 'IMMEDIATE',
            id: 'v-1', versionNumber: 1, title: 'Rev1', questionText: 'What?',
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

      // Document should STILL be dirty — revision 2 wasn't saved
      expect(useTaskEditorStore.getState().isDirty).toBe(true);
      expect(useTaskEditorStore.getState().revision).toBe(2);
    });

    it('flush after completed save does not start duplicate request', async () => {
      vi.mocked(questionsApi.updateVersion).mockResolvedValue({
        id: 'q-1', createdBy: 1, activityId: 538,
        currentVersion: {
          sentenceBuilderContent: null,
          answerFeedbackMode: 'IMMEDIATE',
          id: 'v-1', versionNumber: 1, title: 'Test', questionText: 'What?',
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

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(1));

      // Save via debounce
      act(() => { useTaskEditorStore.getState().setTitle('Updated'); });
      await act(async () => { vi.advanceTimersByTime(1200); });

      expect(questionsApi.updateVersion).toHaveBeenCalledTimes(1);
      expect(useTaskEditorStore.getState().saveState).toBe('saved');

      // flush after save — should not start another request
      const ok = await act(async () => result.current.flush());
      expect(ok).toBe(true);
      expect(questionsApi.updateVersion).toHaveBeenCalledTimes(1);
    });

    it('discard during save clears inFlightRef, stale response ignored', async () => {
      let resolvePut: (v: QuestionResponse) => void;
      const putPromise = new Promise<QuestionResponse>((resolve) => { resolvePut = resolve; });

      vi.mocked(questionsApi.updateVersion).mockReturnValue(putPromise);

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(1));

      act(() => { useTaskEditorStore.getState().setTitle('Updated'); });
      await act(async () => { vi.advanceTimersByTime(1200); });

      expect(useTaskEditorStore.getState().saveState).toBe('saving');

      // Discard — clears inFlightRef, aborts request
      act(() => { result.current.discardChanges(); });

      expect(useTaskEditorStore.getState().isDirty).toBe(false);
      expect(useTaskEditorStore.getState().saveState).toBe('idle');

      // Resolve the aborted request — should not re-dirty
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

      expect(useTaskEditorStore.getState().isDirty).toBe(false);
      expect(useTaskEditorStore.getState().saveState).toBe('idle');
    });

    it('save after discard starts fresh, no stale deduplication', async () => {
      let resolveFirst: (v: QuestionResponse) => void;
      const firstPromise = new Promise<QuestionResponse>((resolve) => { resolveFirst = resolve; });

      vi.mocked(questionsApi.updateVersion).mockReturnValueOnce(firstPromise).mockResolvedValueOnce({
        id: 'q-1', createdBy: 1, activityId: 538,
        currentVersion: {
          sentenceBuilderContent: null,
          answerFeedbackMode: 'IMMEDIATE',
          id: 'v-1', versionNumber: 1, title: 'Second', questionText: 'What?',
          explanation: '', questionType: 'INPUT', difficultyLevel: 2, points: 10,
          xpReward: null, status: 'DRAFT', contentScope: 'PRIVATE',
          subjectId: null, topicId: null, chapterId: null, version: 3,
          tags: [], options: [], content: { content: [], inputs: [] },
          createdAt: new Date().toISOString(),
        },
        publishedVersion: null, snapshotId: null,
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        version: 3, versions: [],
        exerciseId: null,
      } as QuestionResponse);

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(1));

      // Start first save
      act(() => { useTaskEditorStore.getState().setTitle('First'); });
      await act(async () => { vi.advanceTimersByTime(1200); });

      // Discard during in-flight save
      act(() => { result.current.discardChanges(); });
      expect(useTaskEditorStore.getState().isDirty).toBe(false);

      // Resolve first save (stale)
      await act(async () => {
        resolveFirst!({
          id: 'q-1', createdBy: 1, activityId: 538,
          currentVersion: {
            sentenceBuilderContent: null,
            answerFeedbackMode: 'IMMEDIATE',
            id: 'v-1', versionNumber: 1, title: 'First', questionText: 'What?',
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

      // Still clean after stale response
      expect(useTaskEditorStore.getState().isDirty).toBe(false);

      // New edit → new save — should NOT deduplicate against discarded save
      act(() => { useTaskEditorStore.getState().setTitle('Second'); });
      const ok = await act(async () => result.current.flush());

      expect(ok).toBe(true);
      expect(questionsApi.updateVersion).toHaveBeenCalledTimes(2);
    });

    it('flush during save awaits the same request, no duplicate', async () => {
      let resolvePut: (v: QuestionResponse) => void;
      const putPromise = new Promise<QuestionResponse>((resolve) => { resolvePut = resolve; });

      vi.mocked(questionsApi.updateVersion).mockReturnValue(putPromise);

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(1));

      act(() => { useTaskEditorStore.getState().setTitle('Updated'); });
      await act(async () => { vi.advanceTimersByTime(1200); });

      // flush while save is in-flight
      const flushPromise = act(async () => result.current.flush());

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
      // Only one HTTP request — flush deduplicated against in-flight save
      expect(questionsApi.updateVersion).toHaveBeenCalledTimes(1);
    });

    it('stale inFlightRef entry is not returned by flush after context change', async () => {
      let resolvePut: (v: QuestionResponse) => void;
      const putPromise = new Promise<QuestionResponse>((resolve) => { resolvePut = resolve; });

      vi.mocked(questionsApi.updateVersion).mockReturnValue(putPromise);

      setupExistingQuestion();
      const { unmount } = renderHook(() => useTaskEditorAutosave(1));

      act(() => { useTaskEditorStore.getState().setTitle('Updated'); });
      await act(async () => { vi.advanceTimersByTime(1200); });

      // Unmount — clears inFlightRef and resets saveState via cleanup
      unmount();

      // Mount with different context
      const { result: result2 } = renderHook(() => useTaskEditorAutosave(2));

      // flush should NOT find the old inFlightRef and should start a fresh save
      act(() => { useTaskEditorStore.getState().setTitle('New Context'); });

      // Resolve putPromise in parallel — both old and new saves resolve
      const flushPromise = act(async () => {
        resolvePut!({
          id: 'q-1', createdBy: 1, activityId: 999,
          currentVersion: {
            sentenceBuilderContent: null,
            answerFeedbackMode: 'IMMEDIATE',
            id: 'v-1', versionNumber: 1, title: 'New Context', questionText: 'What?',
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
        return result2.current.flush();
      });

      const ok = await flushPromise;

      expect(ok).toBe(true);
      // New context should have started its own save (second HTTP call)
      expect(questionsApi.updateVersion).toHaveBeenCalledTimes(2);
    });
  });

  describe('discardChanges race condition lifecycle', () => {
    it('TEST A: start save → discard → abort → new edit → new save', async () => {
      let rejectPut: (e: Error) => void;
      const putPromise = new Promise<QuestionResponse>((_resolve, reject) => { rejectPut = reject; });
      vi.mocked(questionsApi.updateVersion).mockReturnValue(putPromise);

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(1));

      // 1. Start save
      act(() => { useTaskEditorStore.getState().setTitle('First'); });
      await act(async () => { vi.advanceTimersByTime(1200); });
      expect(useTaskEditorStore.getState().saveState).toBe('saving');

      // 2. Discard → abort
      act(() => { result.current.discardChanges(); });
      expect(useTaskEditorStore.getState().isDirty).toBe(false);
      expect(useTaskEditorStore.getState().saveState).toBe('idle');

      // 3. Resolve old save (AbortError) — old doRunSave catch/finally runs
      await act(async () => {
        const abortError = new DOMException('The operation was aborted.', 'AbortError');
        rejectPut!(abortError);
      });

      // Old save finished: state is still clean
      expect(useTaskEditorStore.getState().isDirty).toBe(false);
      expect(useTaskEditorStore.getState().saveState).toBe('idle');

      // 4. New edit
      act(() => { useTaskEditorStore.getState().setTitle('Second'); });
      expect(useTaskEditorStore.getState().isDirty).toBe(true);

      // 5. New save via flush
      vi.mocked(questionsApi.updateVersion).mockResolvedValueOnce({
        id: 'q-1', createdBy: 1, activityId: 538,
        currentVersion: {
          sentenceBuilderContent: null,
          answerFeedbackMode: 'IMMEDIATE',
          id: 'v-1', versionNumber: 1, title: 'Second', questionText: 'What?',
          explanation: '', questionType: 'INPUT', difficultyLevel: 2, points: 10,
          xpReward: null, status: 'DRAFT', contentScope: 'PRIVATE',
          subjectId: null, topicId: null, chapterId: null, version: 3,
          tags: [], options: [], content: { content: [], inputs: [] },
          createdAt: new Date().toISOString(),
        },
        publishedVersion: null, snapshotId: null,
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        version: 3, versions: [],
        exerciseId: null,
      } as QuestionResponse);

      const ok = await act(async () => result.current.flush());
      expect(ok).toBe(true);
      expect(useTaskEditorStore.getState().isDirty).toBe(false);
      expect(useTaskEditorStore.getState().saveState).toBe('saved');
      expect(useTaskEditorStore.getState().document.title).toBe('Second');
    });

    it('TEST B: start save → discard → old save resolves later → new save already active', async () => {
      let rejectFirst: (e: Error) => void;
      const firstPromise = new Promise<QuestionResponse>((_resolve, reject) => { rejectFirst = reject; });

      vi.mocked(questionsApi.updateVersion)
        .mockReturnValueOnce(firstPromise)
        .mockResolvedValueOnce({
          id: 'q-1', createdBy: 1, activityId: 538,
          currentVersion: {
            sentenceBuilderContent: null,
            answerFeedbackMode: 'IMMEDIATE',
            id: 'v-1', versionNumber: 1, title: 'Second', questionText: 'What?',
            explanation: '', questionType: 'INPUT', difficultyLevel: 2, points: 10,
            xpReward: null, status: 'DRAFT', contentScope: 'PRIVATE',
            subjectId: null, topicId: null, chapterId: null, version: 3,
            tags: [], options: [], content: { content: [], inputs: [] },
            createdAt: new Date().toISOString(),
          },
          publishedVersion: null, snapshotId: null,
          createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
          version: 3, versions: [],
          exerciseId: null,
        } as QuestionResponse);

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(1));

      // 1. Start save A
      act(() => { useTaskEditorStore.getState().setTitle('First'); });
      await act(async () => { vi.advanceTimersByTime(1200); });
      expect(useTaskEditorStore.getState().saveState).toBe('saving');

      // 2. Discard save A — savingRef stays true (old finally owns reset)
      act(() => { result.current.discardChanges(); });
      expect(useTaskEditorStore.getState().isDirty).toBe(false);

      // 3. Resolve old save A (AbortError) — old doRunSave catch/finally runs
      await act(async () => {
        const abortError = new DOMException('The operation was aborted.', 'AbortError');
        rejectFirst!(abortError);
      });

      // Old save finished: savingRef is now false
      expect(useTaskEditorStore.getState().saveState).toBe('idle');

      // 4. New edit → start save B
      act(() => { useTaskEditorStore.getState().setTitle('Second'); });
      expect(useTaskEditorStore.getState().isDirty).toBe(true);

      const ok = await act(async () => result.current.flush());
      expect(ok).toBe(true);

      // 5. Old save A resolved AFTER save B completed — must not corrupt state
      expect(useTaskEditorStore.getState().isDirty).toBe(false);
      expect(useTaskEditorStore.getState().saveState).toBe('saved');
      expect(useTaskEditorStore.getState().document.title).toBe('Second');
      expect(useTaskEditorStore.getState().document.expectedVersion).toBe(3);
      expect(questionsApi.updateVersion).toHaveBeenCalledTimes(2);
    });

    it('TEST C: start save → discard → old promise resolves successfully despite abort', async () => {
      let resolvePut: (v: QuestionResponse) => void;
      const putPromise = new Promise<QuestionResponse>((resolve) => { resolvePut = resolve; });
      vi.mocked(questionsApi.updateVersion).mockReturnValue(putPromise);

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(1));

      // 1. Start save
      act(() => { useTaskEditorStore.getState().setTitle('Updated'); });
      await act(async () => { vi.advanceTimersByTime(1200); });
      expect(useTaskEditorStore.getState().saveState).toBe('saving');

      // 2. Discard
      act(() => { result.current.discardChanges(); });
      expect(useTaskEditorStore.getState().isDirty).toBe(false);
      expect(useTaskEditorStore.getState().saveState).toBe('idle');

      // 3. Resolve old save with success (simulates server responding despite abort)
      await act(async () => {
        resolvePut!({
          id: 'q-1', createdBy: 1,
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
        });
      });

      // State must remain clean — discarded save's success is silently ignored
      expect(useTaskEditorStore.getState().isDirty).toBe(false);
      expect(useTaskEditorStore.getState().saveState).toBe('idle');
    });

    it('TEST D: start save → discard → old promise rejects AbortError', async () => {
      vi.mocked(questionsApi.updateVersion).mockImplementation((_qId: string, _vId: string, _req: UpdateQuestionRequest, opts?: RequestOptions) => {
        return new Promise((_resolve, reject) => {
          opts?.signal?.addEventListener('abort', () => {
            reject(new DOMException('The operation was aborted.', 'AbortError'));
          });
        });
      });

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(1));

      // 1. Start save
      act(() => { useTaskEditorStore.getState().setTitle('Updated'); });
      await act(async () => { vi.advanceTimersByTime(1200); });
      expect(useTaskEditorStore.getState().saveState).toBe('saving');

      // 2. Discard
      act(() => { result.current.discardChanges(); });
      expect(useTaskEditorStore.getState().isDirty).toBe(false);
      expect(useTaskEditorStore.getState().saveState).toBe('idle');

      // 3. Let abort trigger and settle
      await act(async () => { vi.advanceTimersByTime(100); });

      // AbortError must set idle (not error)
      expect(useTaskEditorStore.getState().saveState).toBe('idle');
      expect(useTaskEditorStore.getState().isDirty).toBe(false);

      // 4. New edit + save should work
      act(() => { useTaskEditorStore.getState().setTitle('New'); });
      expect(useTaskEditorStore.getState().isDirty).toBe(true);

      vi.mocked(questionsApi.updateVersion).mockResolvedValueOnce({
        id: 'q-1', createdBy: 1, activityId: 538,
        currentVersion: {
          sentenceBuilderContent: null,
          answerFeedbackMode: 'IMMEDIATE',
          id: 'v-1', versionNumber: 1, title: 'New', questionText: 'What?',
          explanation: '', questionType: 'INPUT', difficultyLevel: 2, points: 10,
          xpReward: null, status: 'DRAFT', contentScope: 'PRIVATE',
          subjectId: null, topicId: null, chapterId: null, version: 3,
          tags: [], options: [], content: { content: [], inputs: [] },
          createdAt: new Date().toISOString(),
        },
        publishedVersion: null, snapshotId: null,
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        version: 3, versions: [],
        exerciseId: null,
      } as QuestionResponse);

      const ok = await act(async () => result.current.flush());
      expect(ok).toBe(true);
      expect(useTaskEditorStore.getState().isDirty).toBe(false);
      expect(useTaskEditorStore.getState().saveState).toBe('saved');
    });

    it('TEST E: discard + immediate flush triggers new save (savingRef not corrupted)', async () => {
      let rejectFirst: (e: Error) => void;
      const firstPromise = new Promise<QuestionResponse>((_resolve, reject) => { rejectFirst = reject; });

      vi.mocked(questionsApi.updateVersion)
        .mockReturnValueOnce(firstPromise)
        .mockResolvedValueOnce({
          id: 'q-1', createdBy: 1, activityId: 538,
          currentVersion: {
            sentenceBuilderContent: null,
            answerFeedbackMode: 'IMMEDIATE',
            id: 'v-1', versionNumber: 1, title: 'Second', questionText: 'What?',
            explanation: '', questionType: 'INPUT', difficultyLevel: 2, points: 10,
            xpReward: null, status: 'DRAFT', contentScope: 'PRIVATE',
            subjectId: null, topicId: null, chapterId: null, version: 3,
            tags: [], options: [], content: { content: [], inputs: [] },
            createdAt: new Date().toISOString(),
          },
          publishedVersion: null, snapshotId: null,
          createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
          version: 3, versions: [],
          exerciseId: null,
        } as QuestionResponse);

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(1));

      // 1. Start save
      act(() => { useTaskEditorStore.getState().setTitle('First'); });
      await act(async () => { vi.advanceTimersByTime(1200); });
      expect(useTaskEditorStore.getState().saveState).toBe('saving');

      // 2. Discard — savingRef stays true (old finally owns reset)
      act(() => { result.current.discardChanges(); });
      expect(useTaskEditorStore.getState().isDirty).toBe(false);

      // 3. Resolve old save (AbortError) — old doRunSave catch/finally runs
      await act(async () => {
        const abortError = new DOMException('The operation was aborted.', 'AbortError');
        rejectFirst!(abortError);
      });

      // Old save finished: savingRef is now false
      expect(useTaskEditorStore.getState().saveState).toBe('idle');

      // 4. New edit + flush
      act(() => { useTaskEditorStore.getState().setTitle('Second'); });

      const ok = await act(async () => result.current.flush());

      expect(ok).toBe(true);
      expect(useTaskEditorStore.getState().isDirty).toBe(false);
      expect(useTaskEditorStore.getState().saveState).toBe('saved');
      expect(useTaskEditorStore.getState().document.title).toBe('Second');
    });
  });

  describe('beforeunload handler', () => {
    let handler: ((e: BeforeUnloadEvent) => void) | null = null;

    beforeEach(() => {
      handler = null;
      vi.spyOn(window, 'addEventListener').mockImplementation((event, cb) => {
        if (event === 'beforeunload') {
          handler = cb as (e: BeforeUnloadEvent) => void;
        }
      });
      vi.spyOn(window, 'removeEventListener').mockImplementation(() => {});
    });

    function fireBeforeUnload(): { prevented: boolean } {
      let prevented = false;
      const e = { preventDefault: () => { prevented = true; } } as unknown as BeforeUnloadEvent;
      handler?.(e);
      return { prevented };
    }

    it('TEST 1: clean + idle → no warning', () => {
      setupExistingQuestion();
      renderHook(() => useTaskEditorAutosave(1));

      expect(fireBeforeUnload().prevented).toBe(false);
    });

    it('TEST 2: dirty + idle → warning', () => {
      setupExistingQuestion();
      renderHook(() => useTaskEditorAutosave(1));

      act(() => { useTaskEditorStore.getState().setTitle('Changed'); });

      expect(fireBeforeUnload().prevented).toBe(true);
    });

    it('TEST 3: dirty + saving → warning', async () => {
      let resolvePut: (v: QuestionResponse) => void;
      const putPromise = new Promise<QuestionResponse>((resolve) => { resolvePut = resolve; });
      vi.mocked(questionsApi.updateVersion).mockReturnValue(putPromise);

      setupExistingQuestion();
      renderHook(() => useTaskEditorAutosave(1));

      act(() => { useTaskEditorStore.getState().setTitle('Changed'); });
      await act(async () => { vi.advanceTimersByTime(1200); });

      expect(useTaskEditorStore.getState().saveState).toBe('saving');
      expect(fireBeforeUnload().prevented).toBe(true);

      // Cleanup
      await act(async () => {
        resolvePut!({
          id: 'q-1', createdBy: 1, activityId: 538,
          currentVersion: {
            sentenceBuilderContent: null,
            answerFeedbackMode: 'IMMEDIATE',
            id: 'v-1', versionNumber: 1, title: 'Changed', questionText: 'What?',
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
    });

    it('TEST 4: creating → warning', async () => {
      let resolveCreate: (v: QuestionResponse) => void;
      const createPromise = new Promise<QuestionResponse>((resolve) => { resolveCreate = resolve; });
      vi.mocked(questionsApi.create).mockReturnValue(createPromise);

      useTaskEditorStore.getState().setDocument({
        questionId: null,
        versionId: null,
        expectedVersion: 0,
        title: 'New',
        questionText: 'Q?',
        explanation: '',
        nodes: [createTextNode('input_1', { x: 0, y: 0 }, [p('Q?')])],
        inputs: [{ id: 'answer_1', inputType: 'TEXT', correctAnswers: ['42'], caseSensitive: false }],
      });

      renderHook(() => useTaskEditorAutosave(1));

      act(() => { useTaskEditorStore.getState().setTitle('New'); });
      await act(async () => { vi.advanceTimersByTime(1200); });

      expect(useTaskEditorStore.getState().saveState).toBe('creating');
      expect(fireBeforeUnload().prevented).toBe(true);

      // Cleanup
      await act(async () => {
        resolveCreate!({
          id: 'q-new', createdBy: 1, activityId: 538,
          currentVersion: {
            sentenceBuilderContent: null,
            answerFeedbackMode: 'IMMEDIATE',
            id: 'v-new', versionNumber: 1, title: 'New', questionText: 'Q?',
            explanation: '', questionType: 'INPUT', difficultyLevel: 2, points: 10,
            xpReward: null, status: 'DRAFT', contentScope: 'PRIVATE',
            subjectId: null, topicId: null, chapterId: null, version: 1,
            tags: [], options: [], content: { content: [], inputs: [] },
            createdAt: new Date().toISOString(),
          },
          publishedVersion: null, snapshotId: null,
          createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
          version: 1, versions: [],
          exerciseId: null,
        } as QuestionResponse);
      });
    });

    it('TEST 5: saved + clean → no warning', async () => {
      vi.mocked(questionsApi.updateVersion).mockResolvedValue({
        id: 'q-1', createdBy: 1, activityId: 538,
        currentVersion: {
          sentenceBuilderContent: null,
          answerFeedbackMode: 'IMMEDIATE',
          id: 'v-1', versionNumber: 1, title: 'Test', questionText: 'What?',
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

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(1));

      act(() => { useTaskEditorStore.getState().setTitle('Updated'); });
      await act(async () => result.current.flush());

      expect(useTaskEditorStore.getState().saveState).toBe('saved');
      expect(useTaskEditorStore.getState().isDirty).toBe(false);
      expect(fireBeforeUnload().prevented).toBe(false);
    });

    it('TEST 6: error + dirty → warning', async () => {
      vi.mocked(questionsApi.updateVersion).mockRejectedValue(new Error('Server error'));

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(1));

      act(() => { useTaskEditorStore.getState().setTitle('Updated'); });
      await act(async () => result.current.flush());

      expect(useTaskEditorStore.getState().saveState).toBe('error');
      expect(useTaskEditorStore.getState().isDirty).toBe(true);
      expect(fireBeforeUnload().prevented).toBe(true);
    });

    it('TEST 7: abort + dirty → warning', async () => {
      vi.mocked(questionsApi.updateVersion).mockImplementation(
        (_qId: string, _vId: string, _req: UpdateQuestionRequest, opts?: RequestOptions) =>
          new Promise((_resolve, reject) => {
            opts?.signal?.addEventListener('abort', () => {
              reject(new DOMException('The operation was aborted.', 'AbortError'));
            });
          }),
      );

      setupExistingQuestion();
      renderHook(() => useTaskEditorAutosave(1));

      act(() => { useTaskEditorStore.getState().setTitle('Changed'); });
      await act(async () => { vi.advanceTimersByTime(1200); });

      expect(useTaskEditorStore.getState().saveState).toBe('saving');

      // Trigger abort via flush (which will cause AbortError)
      // Instead, abort directly via the store's abort controller isn't accessible.
      // Use the timeout mechanism.
      await act(async () => { vi.advanceTimersByTime(30_000); });

      // isDirty should remain true after abort
      expect(useTaskEditorStore.getState().isDirty).toBe(true);
      expect(fireBeforeUnload().prevented).toBe(true);
    });

    it('TEST 8: save finished successfully → no warning', async () => {
      vi.mocked(questionsApi.updateVersion).mockResolvedValue({
        id: 'q-1', createdBy: 1, activityId: 538,
        currentVersion: {
          sentenceBuilderContent: null,
          answerFeedbackMode: 'IMMEDIATE',
          id: 'v-1', versionNumber: 1, title: 'Test', questionText: 'What?',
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

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(1));

      act(() => { useTaskEditorStore.getState().setTitle('Updated'); });
      expect(fireBeforeUnload().prevented).toBe(true);

      await act(async () => result.current.flush());

      expect(useTaskEditorStore.getState().saveState).toBe('saved');
      expect(useTaskEditorStore.getState().isDirty).toBe(false);
      expect(fireBeforeUnload().prevented).toBe(false);
    });

    it('TEST 9: new edit during save → warning', async () => {
      let resolvePut: (v: QuestionResponse) => void;
      const putPromise = new Promise<QuestionResponse>((resolve) => { resolvePut = resolve; });
      vi.mocked(questionsApi.updateVersion).mockReturnValue(putPromise);

      setupExistingQuestion();
      renderHook(() => useTaskEditorAutosave(1));

      act(() => { useTaskEditorStore.getState().setTitle('First'); });
      await act(async () => { vi.advanceTimersByTime(1200); });

      expect(useTaskEditorStore.getState().saveState).toBe('saving');

      act(() => { useTaskEditorStore.getState().setTitle('Second'); });

      // Both isDirty=true and saveState='saving' — should warn
      expect(fireBeforeUnload().prevented).toBe(true);

      // Cleanup
      await act(async () => {
        resolvePut!({
          id: 'q-1', createdBy: 1, activityId: 538,
          currentVersion: {
            sentenceBuilderContent: null,
            answerFeedbackMode: 'IMMEDIATE',
            id: 'v-1', versionNumber: 1, title: 'First', questionText: 'What?',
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
    });
  });

  // ── Critical regression tests: context isolation ─────────────────

  describe('context isolation (A: old save never mutates new context)', () => {
    it('TEST A1: old save response after context change does not corrupt new document', async () => {
      let resolvePut: (v: QuestionResponse) => void;
      const putPromise = new Promise<QuestionResponse>((resolve) => { resolvePut = resolve; });
      vi.mocked(questionsApi.updateVersion).mockReturnValue(putPromise);

      // Setup context A
      setupExistingQuestion();
      const { unmount } = renderHook(() => useTaskEditorAutosave(1));

      // Start save in context A
      act(() => { useTaskEditorStore.getState().setTitle('Context A Title'); });
      await act(async () => { vi.advanceTimersByTime(1200); });
      expect(useTaskEditorStore.getState().saveState).toBe('saving');

      // Unmount context A
      unmount();

      // Mount context B with different question
      useTaskEditorStore.getState().setDocument({
        questionId: 'q-2',
        versionId: 'v-2',
        expectedVersion: 1,
        title: 'Context B',
        questionText: 'Different question?',
        explanation: '',
        nodes: [createTextNode('input_1', { x: 0, y: 0 }, [p('Different question?')])],
        inputs: [{ id: 'answer_1', inputType: 'TEXT', correctAnswers: ['42'], caseSensitive: false }],
      });

      const { result: result2 } = renderHook(() => useTaskEditorAutosave(2));

      // Edit in context B
      act(() => { useTaskEditorStore.getState().setTitle('Context B Title'); });

      // Resolve old save A — it should NOT corrupt context B
      await act(async () => {
        resolvePut!({
          id: 'q-1', createdBy: 1, activityId: 538,
          currentVersion: {
            sentenceBuilderContent: null,
            answerFeedbackMode: 'IMMEDIATE',
            id: 'v-1', versionNumber: 1, title: 'Context A Title', questionText: 'What?',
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

      // Context B document must remain intact
      expect(useTaskEditorStore.getState().document.questionId).toBe('q-2');
      expect(useTaskEditorStore.getState().document.title).toBe('Context B Title');
      expect(useTaskEditorStore.getState().isDirty).toBe(true);

      // Context B should be able to save successfully
      vi.mocked(questionsApi.updateVersion).mockResolvedValueOnce({
        id: 'q-2', createdBy: 1, activityId: 999,
        currentVersion: {
          sentenceBuilderContent: null,
          answerFeedbackMode: 'IMMEDIATE',
          id: 'v-2', versionNumber: 1, title: 'Context B Title', questionText: 'Different question?',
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

      const ok = await act(async () => result2.current.flush());
      expect(ok).toBe(true);
      expect(useTaskEditorStore.getState().document.title).toBe('Context B Title');
    });

    it('TEST A2: old CREATE response after context change does not corrupt new document', async () => {
      let resolveCreate: (v: QuestionResponse) => void;
      const createPromise = new Promise<QuestionResponse>((resolve) => { resolveCreate = resolve; });
      vi.mocked(questionsApi.create).mockReturnValue(createPromise);

      // Setup context A (new question)
      useTaskEditorStore.getState().setDocument({
        questionId: null,
        versionId: null,
        expectedVersion: 0,
        title: 'New A',
        questionText: 'Q?',
        explanation: '',
        nodes: [createTextNode('input_1', { x: 0, y: 0 }, [p('Q?')])],
        inputs: [],
      });

      const { unmount } = renderHook(() => useTaskEditorAutosave(1));

      // Start CREATE in context A
      act(() => { useTaskEditorStore.getState().setTitle('New A'); });
      await act(async () => { vi.advanceTimersByTime(1200); });
      expect(useTaskEditorStore.getState().saveState).toBe('creating');

      // Unmount context A
      unmount();

      // Mount context B with different question
      useTaskEditorStore.getState().setDocument({
        questionId: 'q-2',
        versionId: 'v-2',
        expectedVersion: 1,
        title: 'Context B',
        questionText: 'Different?',
        explanation: '',
        nodes: [createTextNode('input_1', { x: 0, y: 0 }, [p('Different?')])],
        inputs: [{ id: 'answer_1', inputType: 'TEXT', correctAnswers: ['42'], caseSensitive: false }],
      });

      renderHook(() => useTaskEditorAutosave(2));

      // Resolve old CREATE A — it should NOT corrupt context B
      await act(async () => {
        resolveCreate!({
          id: 'q-new-a', createdBy: 1, activityId: 538,
          currentVersion: {
            sentenceBuilderContent: null,
            answerFeedbackMode: 'IMMEDIATE',
            id: 'v-new-a', versionNumber: 1, title: 'New A', questionText: 'Q?',
            explanation: '', questionType: 'INPUT', difficultyLevel: 2, points: 10,
            xpReward: null, status: 'DRAFT', contentScope: 'PRIVATE',
            subjectId: null, topicId: null, chapterId: null, version: 1,
            tags: [], options: [], content: { content: [], inputs: [] },
            createdAt: new Date().toISOString(),
          },
          publishedVersion: null, snapshotId: null,
          createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
          version: 1, versions: [],
          exerciseId: null,
        } as QuestionResponse);
      });

      // Context B must NOT have questionId from context A
      expect(useTaskEditorStore.getState().document.questionId).toBe('q-2');
      expect(useTaskEditorStore.getState().document.title).toBe('Context B');
    });
  });

  // ── Edit during CREATE ──────────────────────────────────────────

  describe('edit during CREATE', () => {
    it('TEST: edit during in-flight CREATE preserves changes', async () => {
      let resolveCreate: (v: QuestionResponse) => void;
      const createPromise = new Promise<QuestionResponse>((resolve) => { resolveCreate = resolve; });
      vi.mocked(questionsApi.create).mockReturnValue(createPromise);

      useTaskEditorStore.getState().setDocument({
        questionId: null,
        versionId: null,
        expectedVersion: 0,
        title: 'New',
        questionText: 'Q?',
        explanation: '',
        nodes: [createTextNode('input_1', { x: 0, y: 0 }, [p('Q?')])],
        inputs: [{ id: 'answer_1', inputType: 'TEXT', correctAnswers: ['42'], caseSensitive: false }],
      });

      renderHook(() => useTaskEditorAutosave(1));

      // Start CREATE
      act(() => { useTaskEditorStore.getState().setTitle('New'); });
      await act(async () => { vi.advanceTimersByTime(1200); });
      expect(useTaskEditorStore.getState().saveState).toBe('creating');

      // Edit while CREATE in-flight
      act(() => { useTaskEditorStore.getState().setTitle('New Edited'); });
      expect(useTaskEditorStore.getState().isDirty).toBe(true);

      // Resolve CREATE
      await act(async () => {
        resolveCreate!({
          id: 'q-new', createdBy: 1, activityId: 538,
          currentVersion: {
            sentenceBuilderContent: null,
            answerFeedbackMode: 'IMMEDIATE',
            id: 'v-new', versionNumber: 1, title: 'New', questionText: 'Q?',
            explanation: '', questionType: 'INPUT', difficultyLevel: 2, points: 10,
            xpReward: null, status: 'DRAFT', contentScope: 'PRIVATE',
            subjectId: null, topicId: null, chapterId: null, version: 1,
            tags: [], options: [], content: { content: [], inputs: [] },
            createdAt: new Date().toISOString(),
          },
          publishedVersion: null, snapshotId: null,
          createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
          version: 1, versions: [],
          exerciseId: null,
        } as QuestionResponse);
      });

      // After CREATE: questionId should be set, but document should still be dirty
      expect(useTaskEditorStore.getState().document.questionId).toBe('q-new');
      expect(useTaskEditorStore.getState().document.title).toBe('New Edited');
      expect(useTaskEditorStore.getState().isDirty).toBe(true);
    });
  });

  // ── context change aborts old save, new context unaffected ──────

  describe('context change aborts old save cleanly', () => {
    it('abort via context change does not corrupt new context save', async () => {
      let resolvePut: (v: QuestionResponse) => void;
      const putPromise = new Promise<QuestionResponse>((resolve) => { resolvePut = resolve; });
      vi.mocked(questionsApi.updateVersion).mockReturnValue(putPromise);

      setupExistingQuestion();
      const { unmount } = renderHook(() => useTaskEditorAutosave(1));

      // Start save in context A
      act(() => { useTaskEditorStore.getState().setTitle('Context A'); });
      await act(async () => { vi.advanceTimersByTime(1200); });
      expect(useTaskEditorStore.getState().saveState).toBe('saving');

      // Unmount → cleanup aborts old save
      unmount();

      // Old save A resolves with AbortError (or success — both must be ignored)
      await act(async () => {
        resolvePut!({
          id: 'q-1', createdBy: 1, activityId: 538,
          currentVersion: {
            sentenceBuilderContent: null,
            answerFeedbackMode: 'IMMEDIATE',
            id: 'v-1', versionNumber: 1, title: 'Context A', questionText: 'What?',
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

      // New context B
      useTaskEditorStore.getState().setDocument({
        questionId: 'q-2', versionId: 'v-2', expectedVersion: 1,
        title: 'Context B', questionText: 'Different?', explanation: '',
        nodes: [createTextNode('input_1', { x: 0, y: 0 }, [p('Different?')])],
        inputs: [{ id: 'answer_1', inputType: 'TEXT', correctAnswers: ['42'], caseSensitive: false }],
      });
      const { result: result2 } = renderHook(() => useTaskEditorAutosave(2));

      vi.mocked(questionsApi.updateVersion).mockResolvedValueOnce({
        id: 'q-2', createdBy: 1, activityId: 999,
        currentVersion: {
          sentenceBuilderContent: null,
          answerFeedbackMode: 'IMMEDIATE',
          id: 'v-2', versionNumber: 1, title: 'Context B', questionText: 'Different?',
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

      act(() => { useTaskEditorStore.getState().setTitle('Context B Edited'); });
      const ok = await act(async () => result2.current.flush());

      expect(ok).toBe(true);
      expect(useTaskEditorStore.getState().document.questionId).toBe('q-2');
      expect(useTaskEditorStore.getState().document.title).toBe('Context B Edited');
    });
  });

  // ── position-only changes trigger autosave (positions are persistent) ──────

  describe('position-only changes trigger autosave', () => {
    it('position update sets dirty and triggers save', async () => {
      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(1));

      expect(result.current.hasUnsavedChanges).toBe(false);

      act(() => {
        useTaskEditorStore.getState().updateNodePositions([
          { id: 'text_1', position: { x: 100, y: 200 } },
        ]);
      });

      expect(result.current.hasUnsavedChanges).toBe(true);
      expect(useTaskEditorStore.getState().isDirty).toBe(true);

      await act(async () => { vi.advanceTimersByTime(5000); });
      expect(questionsApi.updateVersion).toHaveBeenCalled();
    });
  });

  // ── concurrent flush deduplicates ──────────────────────────────

  describe('concurrent flush deduplicates', () => {
    it('two flush() calls during in-flight save share the same HTTP request', async () => {
      let resolvePut: (v: QuestionResponse) => void;
      const putPromise = new Promise<QuestionResponse>((resolve) => { resolvePut = resolve; });
      vi.mocked(questionsApi.updateVersion).mockReturnValue(putPromise);

      setupExistingQuestion();
      const { result } = renderHook(() => useTaskEditorAutosave(1));

      act(() => { useTaskEditorStore.getState().setTitle('Updated'); });
      await act(async () => { vi.advanceTimersByTime(1200); });

      // Two concurrent flushes
      const flush1 = act(async () => result.current.flush());
      const flush2 = act(async () => result.current.flush());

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

      const [r1, r2] = await Promise.all([flush1, flush2]);
      expect(r1).toBe(true);
      expect(r2).toBe(true);
      // Only one HTTP request
      expect(questionsApi.updateVersion).toHaveBeenCalledTimes(1);
    });
  });
});
