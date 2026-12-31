import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useParams: () => ({ topicId: '1', lessonId: '10' }),
    useNavigate: () => vi.fn(),
  };
});

vi.mock('@/shared/context/academic/useAcademicContext', () => ({
  useAcademicContext: () => ({
    programId: 1,
    gradeId: 1,
    subjectId: 1,
    gradeName: '5 класс',
    subjectName: 'Математика',
  }),
  useIsAcademicContextReadOnly: () => false,
}));

vi.mock('@/shared/context/academic/AcademicContextUIStore', () => ({
  useAcademicContextUIStore: () => ({
    openDrawer: vi.fn(),
  }),
}));

vi.mock('@/shared/hooks/useProgramGradeSubjectId', () => ({
  useProgramGradeSubjectId: () => ({
    data: 'pgs-1',
    isLoading: false,
  }),
}));

vi.mock('../../topics/hooks/useTopics', () => ({
  useTopicDetail: () => ({
    data: { id: 1, title: 'Арифметика', status: 'DRAFT' },
    isLoading: false,
  }),
  useTopicContext: () => ({
    programId: 1,
    gradeId: 1,
    subjectId: 1,
  }),
}));

vi.mock('../hooks/useLessons', () => ({
  useLesson: () => ({
    data: {
      id: 10,
      title: 'Уравнения до 20',
      topicId: 1,
      description: 'Тест уравнений',
      estimatedMinutes: 45,
      status: 'DRAFT',
    },
    isLoading: false,
  }),
  usePatchLesson: () => ({
    mutate: vi.fn(),
    isPending: false,
  }),
  useDeleteLesson: () => ({
    mutate: vi.fn(),
    isPending: false,
  }),
}));

vi.mock('../../activities/hooks/useActivities', () => ({
  useActivities: () => ({
    data: [
      { id: 542, title: 'Решение уравнения', activityType: 'TASK' },
    ],
    isLoading: false,
  }),
}));

vi.mock('../components/LessonDetailHeader', () => ({
  LessonDetailHeader: () => <div data-testid="lesson-header" />,
}));

vi.mock('../components/LessonReadinessPanel', () => ({
  LessonReadinessPanel: () => <div data-testid="readiness-panel" />,
}));

vi.mock('../components/LessonActivitiesWorkspace', () => ({
  LessonActivitiesWorkspace: () => <div data-testid="activities-workspace" />,
}));

vi.mock('../components/LessonAudioSection', () => ({
  LessonAudioSection: () => <div data-testid="lesson-audio-section" />,
}));

vi.mock('../../homework/components/LessonHomeworkWorkspace', () => ({
  LessonHomeworkWorkspace: () => <div data-testid="homework-workspace" />,
}));

vi.mock('../components/LessonPublishFooter', () => ({
  LessonPublishFooter: () => null,
}));

vi.mock('../components/LessonDialog', () => ({
  LessonDialog: () => null,
}));

vi.mock('../../../../shared/design-system/components/ConfirmDialog', () => ({
  ConfirmDialog: () => null,
}));

vi.mock('../../layout/ContentStudioLayout', () => ({
  useContentStudioCrumb: () => vi.fn(),
}));

vi.mock('../lifecycle', () => ({
  buildLessonContentViewModel: () => ({
    canEdit: true,
    canPublish: true,
    canArchive: true,
    canRestore: true,
  }),
}));

vi.mock('../../topics/lifecycle', () => ({
  buildTopicContentViewModel: () => ({
    canEdit: true,
  }),
}));

vi.mock('../../../../app/router/routes', () => ({
  contentTopicRoute: (id: number) => `/content/topics/${id}`,
  contentTopicLessonsRoute: (id: number) => `/content/topics/${id}/lessons`,
  contentLessonEditRoute: (topicId: number, lessonId: number) =>
    `/content/topics/${topicId}/lessons/${lessonId}/edit`,
}));

import { LessonDetailPage } from '../pages/LessonDetailPage';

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

function renderPage(initialEntries: string[] = ['/content/topics/1/lessons/10']) {
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>
        <LessonDetailPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('LessonDetailPage URL state', () => {
  it('defaults to theory tab when no ?tab param', () => {
    renderPage();
    expect(screen.getByText('Теория и материалы')).toBeInTheDocument();
    expect(screen.queryByTestId('activities-workspace')).not.toBeInTheDocument();
  });

  it('opens practice tab when ?tab=practice', () => {
    renderPage(['/content/topics/1/lessons/10?tab=practice']);
    expect(screen.getByTestId('activities-workspace')).toBeInTheDocument();
    expect(screen.getByTestId('lesson-audio-section')).toBeInTheDocument();
  });

  it('opens homework tab when ?tab=homework', () => {
    renderPage(['/content/topics/1/lessons/10?tab=homework']);
    expect(screen.getByTestId('homework-workspace')).toBeInTheDocument();
  });

  it('displays activity count in practice tab label', () => {
    renderPage(['/content/topics/1/lessons/10?tab=practice']);
    expect(screen.getByText(/Практика и задания \(1\)/)).toBeInTheDocument();
  });

  it('shows theory content with link to lesson editor', () => {
    renderPage();
    expect(screen.getByText('Теоретический материал урока')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /открыть редактор урока/i })).toBeInTheDocument();
  });
});
