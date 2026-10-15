import React, { Suspense } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import {
  RouterProvider,
  createMemoryRouter,
  useLocation,
} from 'react-router-dom';
import ContentStudioRoutes from './ContentStudioRoutes';
import { NotifierProvider } from '../../app/providers/NotifierProvider';
import { useAcademicContextStore } from '../../shared/context/academic/AcademicContextStore';
import type { Lesson } from '../content-studio/lessons/types/Lesson';
import type { Topic } from '../content-studio/topics/types/Topic';

/**
 * Интеграционный тест навигации Content Studio: реальные Layout + Routes +
 * страницы ContentStudioRoutes, мокаются только API и периферия
 * (permissions, контекстные query-хуки).
 *
 * Канонические маршруты:
 *   /content/topics/:topicId/lessons          → список уроков темы
 *   /content/topics/:topicId/lessons/:lessonId → рабочая область урока
 *   /content/topics/:topicId/lessons/:lessonId/edit → единственный редактор
 *
 * Регресс-защита сценариев пользователя: клик по уроку никогда не резолвится
 * в /content/topics; Back возвращает в уроки темы; создание/удаление урока
 * не выходит из контекста темы; action-кнопки строки не запускают переход.
 */

const fixture = vi.hoisted(() => {
  const topic: Topic = {
    id: 307,
    code: 'TOP-307',
    title: 'Сложение и вычитание',
    sortOrder: 1,
    status: 'DRAFT',
    currentVersion: 1,
    createdAt: '2026-08-01T10:00:00Z',
    updatedAt: '2026-08-01T10:00:00Z',
    lessonCount: 1,
    activityCount: 0,
  };

  const lesson: Lesson = {
    id: 42,
    topicId: 307,
    topicTitle: 'Сложение и вычитание',
    code: 'LES-000042',
    title: 'Test 1',
    description: null,
    estimatedMinutes: 45,
    sortOrder: 1,
    status: 'DRAFT',
    currentVersion: 3,
    publishedVersion: null,
    createdAt: '2026-08-01T10:00:00Z',
    updatedAt: '2026-08-01T10:00:00Z',
  };

  const newLesson: Lesson = {
    ...lesson,
    id: 43,
    title: null,
    code: 'LES-000043',
    currentVersion: 1,
  };

  return { topic, lesson, newLesson, hasPermission: vi.fn((..._args: unknown[]) => true) };
});

const SAVED_CONTEXT = {
  educationSystemId: 1,
  educationSystemName: 'Россия',
  programId: 10,
  programName: 'ООП НОО',
  gradeId: 101,
  gradeName: '1 класс',
  subjectId: 201,
  subjectName: 'Математика',
  programStatus: 'DRAFT' as const,
};

vi.mock('@/shared/rbac/hooks/usePermissions', () => ({
  usePermissions: () => ({ hasPermission: fixture.hasPermission, isAuthorized: fixture.hasPermission, can: fixture.hasPermission }),
}));

vi.mock('@/shared/hooks/useProgramGradeSubjectId', () => ({
  useProgramGradeSubjectId: () => ({ data: 501, isLoading: false }),
}));

vi.mock('@/shared/context/academic/useActivePrograms', () => ({
  useActivePrograms: () => ({ data: [] }),
}));
vi.mock("@/shared/context/academic/useAcademicContext", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    useHasAcademicContext: () => true,
  };
});


vi.mock('@/features/content-studio/topics/api/topics.api', () => ({
  topicsApi: {
    listBySubject: async () => [fixture.topic],
    getBySubject: async () => fixture.topic,
    createBySubject: async () => fixture.topic,
    updateBySubject: async () => fixture.topic,
    deleteBySubject: async () => undefined,
    archiveBySubject: async () => fixture.topic,
    restoreBySubject: async () => fixture.topic,
    duplicateBySubject: async () => fixture.topic,
    changeVisibilityBySubject: async () => fixture.topic,
    reorderBySubject: async () => undefined,
  },
}));

vi.mock('@/features/content-studio/lessons/api/lessons.api', () => ({
  lessonsApi: {
    listByTopic: async () => [fixture.lesson],
    getById: async () => fixture.lesson,
    create: async () => fixture.newLesson,
    patch: async () => fixture.lesson,
    delete: async () => undefined,
    move: async () => fixture.lesson,
    reorder: async () => undefined,
  },
}));

vi.mock('@/features/content-studio/activities/hooks/useActivities', () => ({
  useActivities: () => ({ data: [], isLoading: false }),
  useCreateActivity: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteActivity: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock('@/features/lesson-editor/pages/LessonEditorPage', async () => {
  const { useParams } = await import('react-router-dom');
  const LessonEditorStub: React.FC = () => {
    const { topicId, lessonId } = useParams<{ topicId: string; lessonId: string }>();
    return (
      <div data-testid="lesson-editor">
        LESSON EDITOR topic={topicId} lesson={lessonId}
      </div>
    );
  };
  return { default: LessonEditorStub };
});

const LocationProbe: React.FC = () => {
  const location = useLocation();
  return <output data-testid="location">{location.pathname}</output>;
};

function renderContentAt(path: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const router = createMemoryRouter(
    [{
      path: 'content/*',
      element: (
        <>
          <ContentStudioRoutes />
          <LocationProbe />
        </>
      ),
    }],
    { initialEntries: [path] },
  );

  render(
    <QueryClientProvider client={queryClient}>
      <NotifierProvider>
        <ThemeProvider theme={createTheme()}>
          <Suspense fallback={<div>loading content…</div>}>
            <RouterProvider router={router} />
          </Suspense>
        </ThemeProvider>
      </NotifierProvider>
    </QueryClientProvider>,
  );

  return { router };
}

const locationText = (): string =>
  (screen.getByTestId('location') as HTMLOutputElement).textContent ?? '';

async function expectLocation(path: string): Promise<void> {
  await waitFor(() => expect(locationText()).toBe(path));
}

beforeEach(() => {
  vi.clearAllMocks();
  fixture.hasPermission.mockReturnValue(true);
  useAcademicContextStore.setState({
    savedContext: { ...SAVED_CONTEXT },
    editingContext: { ...SAVED_CONTEXT },
  });
});

describe('Content Studio navigation: Topics → Topic → Lessons → Lesson', () => {
  it('Сценарий B: клик по названию урока в списке открывает его рабочую область, а не /content/topics', async () => {
    const user = userEvent.setup();
    renderContentAt('/content/topics/307/lessons');

    // Список уроков темы на месте
    expect(await screen.findByText('Уроки')).toBeInTheDocument();
    expect(await screen.findByText('Test 1')).toBeInTheDocument();
    expect(locationText()).toBe('/content/topics/307/lessons');

    // Клик по названию урока
    await user.click(screen.getByText('Test 1'));

    // URL — конкретный урок, НЕ список тем
    await expectLocation('/content/topics/307/lessons/42');
    expect(await screen.findByRole('heading', { name: 'Test 1' })).toBeInTheDocument();
    await screen.findByText('Публикация');

    // Страница списка тем НЕ отрендерена
    expect(screen.queryByText('Поиск и выбор темы')).not.toBeInTheDocument();
  });

  it('Сценарий C: клик по основной области строки (чип статуса) открывает урок', async () => {
    const user = userEvent.setup();
    renderContentAt('/content/topics/307/lessons');

    await user.click(await screen.findByText('Черновик'));

    await expectLocation('/content/topics/307/lessons/42');
    expect(await screen.findByRole('heading', { name: 'Test 1' })).toBeInTheDocument();
  });

  it('Сценарий A: список тем → тема → «Уроки» → клик по уроку → рабочая область урока', async () => {
    const user = userEvent.setup();
    renderContentAt('/content/topics');

    // Список тем
    expect(await screen.findByText(/Поиск и выбор темы/)).toBeInTheDocument();
    await user.click(await screen.findByText('Сложение и вычитание'));

    // Тема: детальная страница с вкладками, уроки видны
    await expectLocation('/content/topics/307');
    expect(await screen.findByRole('heading', { name: 'Сложение и вычитание' })).toBeInTheDocument();
    expect(await screen.findByText('Test 1')).toBeInTheDocument();

    // Клик по уроку из детальной страницы темы
    await user.click(screen.getByText('Test 1'));

    await expectLocation('/content/topics/307/lessons/42');
    expect(await screen.findByRole('heading', { name: 'Test 1' })).toBeInTheDocument();
  });

  it('Сценарий D: «Создать урок» создаёт урок и открывает редактор созданного урока', async () => {
    const user = userEvent.setup();
    renderContentAt('/content/topics/307/lessons');

    await user.click(await screen.findByRole('button', { name: 'Создать урок' }));

    // Редактор созданного урока (response.id=43), а не список тем
    await expectLocation('/content/topics/307/lessons/43/edit');
    expect(await screen.findByTestId('lesson-editor')).toHaveTextContent('LESSON EDITOR topic=307 lesson=43');
  });

  it('Сценарий E: browser Back из урока возвращает в список уроков темы', async () => {
    const user = userEvent.setup();
    const { router } = renderContentAt('/content/topics/307/lessons');

    await user.click(await screen.findByText('Test 1'));
    await expectLocation('/content/topics/307/lessons/42');
    await screen.findByRole('heading', { name: 'Test 1' });

    // Back → список уроков темы (предыдущий history entry — не список тем)
    router.navigate(-1);

    await expectLocation('/content/topics/307/lessons');
    expect(await screen.findByText('Test 1')).toBeInTheDocument();
    expect(screen.queryByText('Поиск и выбор темы')).not.toBeInTheDocument();
  });

  it('Сценарий F: удаление урока возвращает в список уроков текущей темы', async () => {
    const user = userEvent.setup();
    renderContentAt('/content/topics/307/lessons/42');

    expect(await screen.findByRole('heading', { name: 'Test 1' })).toBeInTheDocument();

    // Меню «⋮» → «Удалить» (меню не запускает навигацию строки)
    await user.click(screen.getByRole('button', { name: 'Действия' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Удалить' }));

    // Подтверждение в диалоге
    await user.click(await screen.findByRole('button', { name: 'Удалить' }));

    // Возврат именно в уроки темы
    await expectLocation('/content/topics/307/lessons');
    expect(await screen.findByText('Test 1')).toBeInTheDocument();
    expect(screen.queryByText('Поиск и выбор темы')).not.toBeInTheDocument();
  });

  it('прямое открытие URL урока (refresh) рендерит рабочую область урока без списка тем', async () => {
    renderContentAt('/content/topics/307/lessons/42');

    expect(await screen.findByRole('heading', { name: 'Test 1' })).toBeInTheDocument();
    await screen.findByText('Публикация');
    expect(locationText()).toBe('/content/topics/307/lessons/42');
    expect(screen.queryByText('Поиск и выбор темы')).not.toBeInTheDocument();
  });

  it('breadcrumb урока: Тема — ссылка на тему, урок — текущее место; переход по крошке работает', async () => {
    const user = userEvent.setup();
    renderContentAt('/content/topics/307/lessons/42');

    await screen.findByRole('heading', { name: 'Test 1' });

    const nav = await screen.findByLabelText('Навигация');
    const topicLink = within(nav).getByRole('link', { name: 'Сложение и вычитание' });
    expect(topicLink).toHaveAttribute('href', '/content/topics/307');
    const lessonsSectionLink = within(nav).getByRole('link', { name: 'Темы' });
    expect(lessonsSectionLink).toHaveAttribute('href', '/content/topics');
    // «Test 1» — текущее место, не ссылка
    expect(within(nav).queryByRole('link', { name: 'Test 1' })).not.toBeInTheDocument();

    // Переход по крошке темы
    await user.click(topicLink);
    await expectLocation('/content/topics/307');
    expect(await screen.findByRole('heading', { name: 'Сложение и вычитание' })).toBeInTheDocument();
  });

  it('маршрут редактора урока открывает редактор', async () => {
    renderContentAt('/content/topics/307/lessons/42/edit');

    await expectLocation('/content/topics/307/lessons/42/edit');
    expect(await screen.findByTestId('lesson-editor')).toBeInTheDocument();
  });

  it('read-only (нет permission LESSON_EDIT): клик по уроку всё равно открывает рабочую область', async () => {
    const user = userEvent.setup();
    fixture.hasPermission.mockImplementation((perm?: unknown) => perm !== 'LESSON_EDIT');
    renderContentAt('/content/topics/307/lessons');

    await user.click(await screen.findByText('Test 1'));

    await expectLocation('/content/topics/307/lessons/42');
    expect(await screen.findByRole('heading', { name: 'Test 1' })).toBeInTheDocument();
  });
});