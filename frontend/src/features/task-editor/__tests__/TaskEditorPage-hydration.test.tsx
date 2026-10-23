import React from 'react';
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { render, act, waitFor, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useTaskEditorStore } from '../model/editorStore';
import type { QuestionResponse } from '../../content-studio/questions/types/Question';
import type { TaskTextNode } from '../model/types';

vi.mock('react-router-dom', () => ({
  useParams: () => ({ topicId: '1', lessonId: '10', activityId: '100' }),
  useBlocker: () => ({ state: 'unblocked', proceed: vi.fn(), reset: vi.fn() }),
}));

vi.mock('../../content-studio/activities/hooks/useActivities', () => ({
  useActivity: () => ({
    data: { id: 100, title: 'Test Activity' },
    isLoading: false,
  }),
}));

vi.mock('../components/ActivityQuestionsPanel', () => ({
  ActivityQuestionsPanel: ({ selectedQuestionId, onSelectQuestion }: { selectedQuestionId?: string | null; onSelectQuestion: (id: string) => void }) => {
    return (
      <div data-testid="questions-panel">
        <button
          data-testid="select-q-1"
          onClick={() => onSelectQuestion('q-1')}
          data-selected={selectedQuestionId === 'q-1' ? 'true' : 'false'}
        >
          Select q-1
        </button>
      </div>
    );
  },
  UnsupportedQuestionDetail: () => <div data-testid="unsupported-detail">Unsupported</div>,
}));

const mockUseTaskDocument = vi.fn();
vi.mock('../hooks/useTaskDocument', async () => {
  const actual = await vi.importActual('../hooks/useTaskDocument');
  return {
    ...actual,
    useTaskDocument: (...args: unknown[]) => mockUseTaskDocument(...args),
  };
});

vi.mock('../hooks/useTaskEditorAutosave', () => ({
  useTaskEditorAutosave: () => ({
    flush: vi.fn().mockResolvedValue(true),
    hasUnsavedChanges: false,
    discardChanges: vi.fn(),
    scheduleSave: vi.fn(),
  }),
}));

vi.mock('../components/TaskEditorHeader', () => ({
  TaskEditorHeader: () => null,
}));

vi.mock('../components/TaskEditor', () => ({
  TaskEditor: () => null,
}));

vi.mock('../components/UnsavedChangesDialog', () => ({
  UnsavedChangesDialog: () => null,
}));

import { TaskEditorPage } from '../components/TaskEditorPage';

function makeQuestion(overrides: Partial<QuestionResponse> = {}): QuestionResponse {
  return {
    id: 'q-1',
    createdBy: 1,
    currentVersion: {
      sentenceBuilderContent: null,
      answerFeedbackMode: 'IMMEDIATE',
      id: 'v-1',
      versionNumber: 1,
      title: 'Original Title',
      questionText: 'Original question?',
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
      version: 1,
      tags: [],
      options: [],
      content: {
        content: [
          { type: 'TEXT', value: 'Original node text' },
          { type: 'INPUT', id: 'input_1' },
        ],
        inputs: [
          { id: 'input_1', inputType: 'TEXT', correctAnswers: ['42'], caseSensitive: false },
        ],
      },
      createdAt: new Date().toISOString(),
    },
    publishedVersion: null,
    snapshotId: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    version: 1,
    versions: [],
    exerciseId: null,
    ...overrides,
  };
}

let queryClient: QueryClient;

function renderPage() {
  return render(
    <QueryClientProvider client={queryClient}>
      <TaskEditorPage />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  mockUseTaskDocument.mockReturnValue({
    data: [makeQuestion()],
    isLoading: false,
  });
  useTaskEditorStore.getState().resetDocument('Test Activity');
});

afterEach(() => {
  queryClient.clear();
});

describe('TaskEditorPage hydration lifecycle', () => {
  describe('Invariant E: React Query refetch does not destroy local state', () => {
    it('TEST E1: local edit persists after React Query refetch with same question.id', async () => {
      renderPage();

      // Explicit selection of q-1 — component requires selectedQuestionId.
      await waitFor(() => {
        expect(screen.getByTestId('select-q-1')).toBeInTheDocument();
      }, { timeout: 5000 });
      fireEvent.click(screen.getByTestId('select-q-1'));

      await waitFor(() => {
        expect(useTaskEditorStore.getState().document.questionId).toBe('q-1');
      });

      const nodesAfterHydration = useTaskEditorStore.getState().document.nodes;
      const textNode = nodesAfterHydration.find((n) => n.type === 'TEXT') as TaskTextNode;
      expect(textNode).toBeDefined();
      expect(textNode.data.children).toEqual([
        {
          type: 'paragraph',
          children: [
            { type: 'text', text: 'Original node text' },
            { type: 'inline-answer', id: 'input_1', answerType: 'TEXT' },
          ],
        },
      ]);

      act(() => {
        useTaskEditorStore.getState().updateTextNodeChildren(textNode.id, [
          { type: 'paragraph', children: [{ type: 'text', text: 'USER EDIT' }] },
        ]);
      });

      expect(useTaskEditorStore.getState().isDirty).toBe(true);
      const textNodeAfterEdit = useTaskEditorStore.getState().document.nodes.find(
        (n) => n.id === textNode.id,
      ) as TaskTextNode;
      expect(textNodeAfterEdit.data.children).toEqual([
        { type: 'paragraph', children: [{ type: 'text', text: 'USER EDIT' }] },
      ]);

      act(() => {
        mockUseTaskDocument.mockReturnValue({
          data: [makeQuestion()],
          isLoading: false,
        });
      });

      await waitFor(() => {});

      expect(useTaskEditorStore.getState().document.questionId).toBe('q-1');
      expect(useTaskEditorStore.getState().isDirty).toBe(true);

      const textNodeFinal = useTaskEditorStore.getState().document.nodes.find(
        (n) => n.id === textNode.id,
      ) as TaskTextNode;
      expect(textNodeFinal.data.children).toEqual([
        { type: 'paragraph', children: [{ type: 'text', text: 'USER EDIT' }] },
      ]);
    });

    it('TEST E2: refetch with modified backend content preserves local edits (same question.id)', async () => {
      renderPage();

      await waitFor(() => {
        expect(screen.getByTestId('select-q-1')).toBeInTheDocument();
      }, { timeout: 5000 });
      fireEvent.click(screen.getByTestId('select-q-1'));

      await waitFor(() => {
        expect(useTaskEditorStore.getState().document.questionId).toBe('q-1');
      });

      const nodesAfterHydration = useTaskEditorStore.getState().document.nodes;
      const textNode = nodesAfterHydration.find((n) => n.type === 'TEXT') as TaskTextNode;
      expect(textNode).toBeDefined();

      act(() => {
        useTaskEditorStore.getState().updateTextNodeChildren(textNode.id, [
          { type: 'paragraph', children: [{ type: 'text', text: 'LOCAL EDIT' }] },
        ]);
      });

      expect(useTaskEditorStore.getState().isDirty).toBe(true);

      const changedQuestion = makeQuestion();
      changedQuestion.currentVersion!.title = 'Backend Changed Title';
      changedQuestion.currentVersion!.content!.content[0].value = 'Backend changed node text';

      act(() => {
        mockUseTaskDocument.mockReturnValue({
          data: [changedQuestion],
          isLoading: false,
        });
      });

      await waitFor(() => {});

      expect(useTaskEditorStore.getState().document.questionId).toBe('q-1');
      expect(useTaskEditorStore.getState().isDirty).toBe(true);

      const textNodeFinal = useTaskEditorStore.getState().document.nodes.find(
        (n) => n.id === textNode.id,
      ) as TaskTextNode;
      expect(textNodeFinal.data.children).toEqual([
        { type: 'paragraph', children: [{ type: 'text', text: 'LOCAL EDIT' }] },
      ]);
    });

    it('TEST E3: node object reference survives refetch (no setDocument call)', async () => {
      renderPage();

      await waitFor(() => {
        expect(screen.getByTestId('select-q-1')).toBeInTheDocument();
      }, { timeout: 5000 });
      fireEvent.click(screen.getByTestId('select-q-1'));

      await waitFor(() => {
        expect(useTaskEditorStore.getState().document.questionId).toBe('q-1');
      });

      const nodesBeforeRefetch = useTaskEditorStore.getState().document.nodes;
      const textNodeBefore = nodesBeforeRefetch.find((n) => n.type === 'TEXT')!;

      act(() => {
        mockUseTaskDocument.mockReturnValue({
          data: [makeQuestion()],
          isLoading: false,
        });
      });

      await waitFor(() => {});

      const nodesAfterRefetch = useTaskEditorStore.getState().document.nodes;
      const textNodeAfter = nodesAfterRefetch.find((n) => n.id === textNodeBefore.id)!;

      expect(textNodeAfter).toBe(textNodeBefore);
    });

    it('TEST E4: refetch with empty questions does NOT reset dirty document', async () => {
      renderPage();

      await waitFor(() => {
        expect(screen.getByTestId('select-q-1')).toBeInTheDocument();
      }, { timeout: 5000 });
      fireEvent.click(screen.getByTestId('select-q-1'));

      await waitFor(() => {
        expect(useTaskEditorStore.getState().document.questionId).toBe('q-1');
      });

      // Simulate user edit
      act(() => {
        useTaskEditorStore.getState().setTitle('User Edit');
      });
      expect(useTaskEditorStore.getState().isDirty).toBe(true);
      expect(useTaskEditorStore.getState().document.title).toBe('User Edit');

      // React Query refetch returns empty array (network glitch, cache invalidation)
      act(() => {
        mockUseTaskDocument.mockReturnValue({
          data: [],
          isLoading: false,
        });
      });

      await waitFor(() => {});

      // Document must NOT be reset — user edits preserved
      expect(useTaskEditorStore.getState().isDirty).toBe(true);
      expect(useTaskEditorStore.getState().document.title).toBe('User Edit');
      expect(useTaskEditorStore.getState().document.questionId).toBe('q-1');
    });
  });

  describe('Invariant F: options-based question does not loop or attach', () => {
    it('TEST F1: SINGLE_CHOICE (content null) renders without update-depth loop and stays unattached', async () => {
      // Regression: choice-based versions store data in `options` with
      // `contentJson` = null (backend SSOT). Hydration must neither throw
      // "Maximum update depth exceeded" (resetDocument re-firing its own
      // effect) nor attach the unsupported question to the store — attaching
      // would arm the autosave UPDATE path (questionType INPUT, options []),
      // silently converting the choice question on the next save.
      const base = makeQuestion({ id: 'q-choice-1' });
      const choiceQuestion: QuestionResponse = {
        ...base,
        currentVersion: {
          ...base.currentVersion!,
          questionType: 'SINGLE_CHOICE',
          content: null,
          options: [
            { id: 'o-1', text: 'go', correct: false, orderNumber: 0 },
            { id: 'o-2', text: 'goes', correct: true, orderNumber: 1 },
          ],
        },
      };
      mockUseTaskDocument.mockReturnValue({
        data: [choiceQuestion],
        isLoading: false,
      });

      renderPage();

      // Settles without throwing: pre-fix this render looped resetDocument
      // until React raised "Maximum update depth exceeded".
      await waitFor(() => {
        expect(useTaskEditorStore.getState().document.title).toBe('Test Activity');
      });

      // Unsupported question stays unattached: no questionId/versionId, clean
      // state, so autosave can only CREATE (never UPDATE/clobber it).
      expect(useTaskEditorStore.getState().document.questionId).toBeNull();
      expect(useTaskEditorStore.getState().document.versionId).toBeNull();
      expect(useTaskEditorStore.getState().isDirty).toBe(false);
    });
  });
});
