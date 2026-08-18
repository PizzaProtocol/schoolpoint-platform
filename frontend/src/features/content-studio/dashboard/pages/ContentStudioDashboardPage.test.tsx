import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { ContentStudioDashboardPage } from './ContentStudioDashboardPage';
import { formatDateTime } from '@/shared/utils/date-utils';
import type { PageResponse } from '../../../../shared/api/types/api-response.types';
import type { Topic } from '../../topics/types/Topic';

const fixtures = vi.hoisted(() => {
  const mockContext = {
    educationSystemId: 1,
    educationSystemName: 'Россия',
    programId: 1,
    programName: 'Основная образовательная программа',
    gradeId: 1,
    gradeName: '1',
    subjectId: 1,
    subjectName: 'Математика',
    programStatus: 'DRAFT' as const,
    isArchived: false,
  };

  const topicsByStatus = vi.fn<(subjectId: number, status: string) => Promise<PageResponse<Topic>>>();
  const hasPermission = vi.fn(() => true);

  return { mockContext, topicsByStatus, hasPermission };
});

vi.mock('@/shared/context/academic/useAcademicContext', () => ({
  ContextRequirement: { PROGRAM: 'PROGRAM', PROGRAM_GRADE: 'PROGRAM_GRADE', PROGRAM_GRADE_SUBJECT: 'PROGRAM_GRADE_SUBJECT' },
  useHasAcademicContext: () => true,
  useAcademicContext: () => fixtures.mockContext,
  useAcademicProgram: () => ({ id: 1, name: 'Основная образовательная программа' }),
  useIsAcademicContextReadOnly: () => false,
}));

vi.mock('@/shared/context/academic/AcademicContextUIStore', () => ({
  useAcademicContextUIStore: () => ({ openDrawer: vi.fn() }),
}));

vi.mock('@/shared/hooks/useProgramGradeSubjectId', () => ({
  useProgramGradeSubjectId: () => ({ data: 42, isLoading: false }),
}));

vi.mock('@/shared/rbac/hooks/usePermissions', () => ({
  usePermissions: () => ({
    hasPermission: fixtures.hasPermission,
    isAuthorized: () => fixtures.hasPermission(),
    hasAnyPermission: () => fixtures.hasPermission(),
    hasAllPermissions: () => fixtures.hasPermission(),
    permissions: [] as readonly string[],
  }),
}));

vi.mock('@/shared/i18n/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('@/shared/audit/AuditTimeline', () => ({
  AuditTimeline: () => <div data-testid="audit-timeline-stub" />,
}));

vi.mock('@/features/content-studio/dashboard/api/dashboard.api', () => ({
  dashboardApi: { topicsByStatus: fixtures.topicsByStatus },
}));

const makeTopic = (overrides: Partial<Topic>): Topic => ({
  id: 1,
  code: 'T1',
  title: 'Тема',
  sortOrder: 1,
  status: 'DRAFT',
  currentVersion: 1,
  publishedVersion: null,
  createdAt: '2026-08-01T10:00:00Z',
  updatedAt: '2026-08-05T10:00:00Z',
  ...overrides,
});

const makePage = (topics: Topic[]): PageResponse<Topic> => ({
  content: topics,
  totalElements: topics.length,
  totalPages: 1,
  number: 0,
  size: topics.length,
  pageable: { page: 0, size: topics.length, sort: [], offset: 0, paged: true, unpaged: false },
  first: true,
  last: true,
  empty: topics.length === 0,
  numberOfElements: topics.length,
});

const fixtureData = () => {
  fixtures.topicsByStatus.mockImplementation(async (_subjectId, status) => {
    if (status === 'DRAFT') {
      return makePage([
        makeTopic({ id: 1, title: 'Свойства сложения', status: 'DRAFT', updatedAt: '2026-08-05T10:00:00Z', lessonCount: 2, activityCount: 5 }),
        makeTopic({ id: 2, title: 'Числа и величины', status: 'DRAFT', updatedAt: '2026-08-04T10:00:00Z' }),
      ]);
    }
    if (status === 'PUBLISHED') {
      return makePage([
        makeTopic({ id: 3, title: 'Геометрические фигуры', status: 'PUBLISHED', updatedAt: '2026-08-07T11:00:00Z', lessonCount: 1, activityCount: 2 }),
        makeTopic({ id: 4, title: 'Целые числа', status: 'PUBLISHED', updatedAt: '2026-08-07T10:00:00Z', lessonCount: 3, activityCount: 4 }),
        makeTopic({ id: 5, title: 'Дроби', status: 'PUBLISHED', updatedAt: '2026-08-08T10:00:00Z', lessonCount: 0, activityCount: 0 }),
        makeTopic({ id: 7, title: 'Периметр', status: 'PUBLISHED', updatedAt: '2026-08-09T10:00:00Z', lessonCount: 2, activityCount: 3 }),
        makeTopic({ id: 8, title: 'Площадь', status: 'PUBLISHED', updatedAt: '2026-08-10T10:00:00Z', lessonCount: 1, activityCount: 1 }),
        makeTopic({ id: 9, title: 'Объём', status: 'PUBLISHED', updatedAt: '2026-08-11T10:00:00Z', lessonCount: 4, activityCount: 6 }),
      ]);
    }
    return makePage([
      makeTopic({ id: 6, title: 'Архивная тема', status: 'ARCHIVED', updatedAt: '2026-08-02T10:00:00Z' }),
    ]);
  });
};

const renderPage = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  );
  render(<ContentStudioDashboardPage />, { wrapper });
};

beforeEach(() => {
  fixtures.hasPermission.mockReturnValue(true);
  fixtures.topicsByStatus.mockReset();
});

describe('ContentStudioDashboardPage', () => {
  it('показывает реальные данные и не содержит mock-данных', async () => {
    fixtureData();
    renderPage();

    await screen.findByText('Свойства сложения');
    expect(screen.getByText('Числа и величины')).toBeInTheDocument();
    expect(screen.getByText('Геометрические фигуры')).toBeInTheDocument();

    expect(screen.getByRole('button', { name: /Черновики/ })).toHaveTextContent('2');
    expect(screen.getByRole('button', { name: /Опубликовано/ })).toHaveTextContent('6');
    expect(screen.getByRole('button', { name: /В архиве/ })).toHaveTextContent('1');

    expect(screen.queryByText('Сложение и вычитание')).not.toBeInTheDocument();
    expect(screen.queryByText('Натуральные числа')).not.toBeInTheDocument();
    expect(screen.queryByText('Входной контроль')).not.toBeInTheDocument();
    expect(screen.queryByText('На проверке')).not.toBeInTheDocument();
    expect(screen.queryByText('Высокий приоритет')).not.toBeInTheDocument();
    expect(screen.queryByText(/AI/i)).not.toBeInTheDocument();
    expect(screen.queryByText('10 мин назад')).not.toBeInTheDocument();
    expect(screen.queryByText('1 час назад')).not.toBeInTheDocument();
    expect(screen.queryByText('58')).not.toBeInTheDocument();
    expect(screen.queryByText('12')).not.toBeInTheDocument();
  });

  it('запрашивает данные в контексте текущего ProgramGradeSubject', async () => {
    fixtureData();
    renderPage();
    await screen.findByText('Свойства сложения');

    expect(fixtures.topicsByStatus).toHaveBeenCalledWith(42, 'DRAFT');
    expect(fixtures.topicsByStatus).toHaveBeenCalledWith(42, 'PUBLISHED');
    expect(fixtures.topicsByStatus).toHaveBeenCalledWith(42, 'ARCHIVED');
  });

  it('показывает loading state, пока данные загружаются', async () => {
    fixtures.topicsByStatus.mockImplementation(() => new Promise(() => {}));
    renderPage();

    expect(document.querySelector('.MuiSkeleton-root')).not.toBeNull();
    expect(screen.queryByText('Свойства сложения')).not.toBeInTheDocument();
  });

  it('показывает empty state с CTA, когда контента нет', async () => {
    fixtures.topicsByStatus.mockImplementation(async () => makePage([]));
    renderPage();

    expect(await screen.findByText('Контент пока не создан')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Создать тему' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Создать урок' })).toBeInTheDocument();
  });

  it('показывает error state при ошибке API и повторяет запрос по кнопке', async () => {
    fixtures.topicsByStatus
      .mockRejectedValueOnce(new Error('boom'))
      .mockImplementation(async (_subjectId, status) => {
        if (status === 'DRAFT') return makePage([makeTopic({ id: 1, title: 'После ретрая', status: 'DRAFT' })]);
        if (status === 'PUBLISHED') {
          return makePage([
            makeTopic({ id: 2, title: 'Готовая тема', status: 'PUBLISHED', updatedAt: '2026-08-12T10:00:00Z' }),
            makeTopic({ id: 3, title: 'Ещё одна тема', status: 'PUBLISHED', updatedAt: '2026-08-11T10:00:00Z' }),
            makeTopic({ id: 4, title: 'И ещё одна', status: 'PUBLISHED', updatedAt: '2026-08-10T10:00:00Z' }),
            makeTopic({ id: 5, title: 'Четвёртая тема', status: 'PUBLISHED', updatedAt: '2026-08-09T10:00:00Z' }),
            makeTopic({ id: 6, title: 'Пятая тема', status: 'PUBLISHED', updatedAt: '2026-08-08T10:00:00Z' }),
          ]);
        }
        return makePage([]);
      });
    renderPage();

    expect(await screen.findByText('Ошибка загрузки')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /повторить|retry/i }));

    expect(await screen.findByText('После ретрая')).toBeInTheDocument();
    expect(screen.queryByText('Ошибка загрузки')).not.toBeInTheDocument();
  });

  it('не выводит архивные темы в активные списки Dashboard', async () => {
    fixtureData();
    renderPage();

    await screen.findByText('Свойства сложения');

    expect(screen.getByText('Свойства сложения')).toBeInTheDocument();
    expect(screen.getByText('Геометрические фигуры')).toBeInTheDocument();
    expect(screen.queryByText('Архивная тема')).not.toBeInTheDocument();
  });

  it('скрывает CTA и быстрые действия без permissions', async () => {
    fixtures.hasPermission.mockReturnValue(false);
    fixtures.topicsByStatus.mockImplementation(async () => makePage([]));
    renderPage();

    await screen.findByText('Контент пока не создан');

    expect(screen.queryByText('Создать тему')).not.toBeInTheDocument();
    expect(screen.queryByText('Создать урок')).not.toBeInTheDocument();
    expect(screen.queryByText('Урок')).not.toBeInTheDocument();
    expect(screen.queryByText('Упражнение')).not.toBeInTheDocument();
    expect(screen.queryByText('Тест')).not.toBeInTheDocument();
  });

  it('показывает реальные данные и форматированные даты с backend', async () => {
    fixtureData();
    renderPage();

    await screen.findByText('Свойства сложения');
    // В карточке «Продолжить работу» видна агрегация из backend (4 урока · 6 активностей у темы «Объём»)
    expect(await screen.findByText(/4 урока · 6 активностей/)).toBeInTheDocument();
    expect(screen.getByText('Объём')).toBeInTheDocument();

    const expectedDate = formatDateTime('2026-08-05T10:00:00Z');
    expect(screen.getByText(expectedDate)).toBeInTheDocument();

    expect(screen.queryByText(/мин назад/)).not.toBeInTheDocument();
    expect(screen.queryByText(/час.? назад/)).not.toBeInTheDocument();
  });
});