import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { Activity } from '../../content-studio/activities/types/Activity';

const mockActivity: Activity = {
  id: 100,
  lessonId: 10,
  code: 'ACT-100',
  title: 'Решение уравнения с числами до 20',
  activityType: 'TASK',
  questionCount: 0,
  difficulty: 'MEDIUM',
  basePoints: 20,
  sortOrder: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  version: 1,
};

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useParams: () => ({ topicId: '1', lessonId: '10', activityId: '100' }),
    useBlocker: () => ({ state: 'unblocked', proceed: vi.fn(), reset: vi.fn() }),
    useSearchParams: () => [new URLSearchParams(), vi.fn()],
    useNavigate: () => vi.fn(),
  };
});

vi.mock('../../content-studio/topics/hooks/useTopics', () => ({
  useTopicDetail: () => ({
    data: { id: 1, title: 'Арифметика' },
    isLoading: false,
  }),
  useTopicContext: () => ({
    programId: 1,
    gradeId: 1,
    subjectId: 1,
  }),
}));

vi.mock('../../content-studio/lessons/hooks/useLessons', () => ({
  useLesson: () => ({
    data: { id: 10, title: 'Уравнения до 20' },
    isLoading: false,
  }),
}));

vi.mock('../../../app/router/routes', () => ({
  contentTopicRoute: (id: number) => `/content/topics/${id}`,
  contentLessonRoute: (topicId: number, lessonId: number) => `/content/topics/${topicId}/lessons/${lessonId}`,
  contentLessonEditRoute: (topicId: number, lessonId: number) => `/content/topics/${topicId}/lessons/${lessonId}/edit`,
}));

vi.mock('../components/TaskEditorContext', () => ({
  useTaskEditorContext: () => ({
    readOnly: false,
    previewMode: false,
    setPreviewMode: vi.fn(),
  }),
}));

vi.mock('../model/editorStore', () => ({
  useTaskEditorDocument: () => ({
    title: 'Решение уравнения с числами до 20',
    nodes: [],
  }),
  useTaskEditorSaveState: () => 'idle',
  useTaskEditorStore: (selector: (state: Record<string, unknown>) => unknown) => {
    const state = {
      lastError: null,
      setTitle: vi.fn(),
      selectedNodeIds: [],
      mergeSelectedTextNodes: vi.fn(),
    };
    return selector(state);
  },
  useTaskEditorCanUndo: () => false,
  useTaskEditorCanRedo: () => false,
}));

vi.mock('../model/contentAdapter', () => ({
  extractPromptFromCanvas: () => '',
}));

import { TaskEditorHeader } from '../components/TaskEditorHeader';

let queryClient: QueryClient;

beforeEach(() => {
  vi.clearAllMocks();
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
});

afterEach(() => {
  queryClient.clear();
});

function renderHeader() {
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <TaskEditorHeader
          topicId={1}
          lessonId={10}
          activity={mockActivity}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('TaskEditorHeader breadcrumbs', () => {
  it('renders topic name', () => {
    renderHeader();
    expect(screen.getByText('Арифметика')).toBeInTheDocument();
  });

  it('renders lesson name', () => {
    renderHeader();
    const elements = screen.getAllByText(/Урок: Уравнения до 20/);
    expect(elements.length).toBeGreaterThan(0);
  });

  it('renders activity name', () => {
    renderHeader();
    const elements = screen.getAllByText(/Упражнение: Решение уравнения с числами до 20/);
    expect(elements.length).toBeGreaterThan(0);
  });

  it('renders "Вопросы" as non-clickable last element', () => {
    renderHeader();
    const questionsElements = screen.getAllByText('Вопросы');
    expect(questionsElements.length).toBeGreaterThan(0);
    const lastElement = questionsElements[questionsElements.length - 1];
    expect(lastElement.closest('a')).toBeNull();
  });
});

describe('TaskEditorHeader activity metadata', () => {
  it('displays activity type label', () => {
    renderHeader();
    const elements = screen.getAllByText('Задание');
    expect(elements.length).toBeGreaterThan(0);
  });

  it('displays difficulty label', () => {
    renderHeader();
    const elements = screen.getAllByText('Средняя');
    expect(elements.length).toBeGreaterThan(0);
  });

  it('displays base points', () => {
    renderHeader();
    const elements = screen.getAllByText('20 баллов');
    expect(elements.length).toBeGreaterThan(0);
  });
});
