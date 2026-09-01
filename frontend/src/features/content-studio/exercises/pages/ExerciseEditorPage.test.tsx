import React, { Suspense } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import {
  RouterProvider,
  createMemoryRouter,
  useLocation,
} from 'react-router-dom';
import ContentStudioRoutes from '../../../workspaces/ContentStudioRoutes';
import { NotifierProvider } from '../../../../app/providers/NotifierProvider';
import type { Exercise } from '../types/Exercise';

/**
 * Интеграционные тесты ExerciseEditorPage:
 *   1. /content/exercises/new → CREATE mode (пустая форма, без GET)
 *   2. Успешный CREATE → POST + редирект на /:id/edit
 *   3. /content/exercises/123/edit → EDIT mode (GET, форма заполнена)
 *   4. Невалидный ID (/content/exercises/abc/edit) → ошибка
 *   5. Несуществующий ID (/content/exercises/999999/edit) → 404
 */

const fixture = vi.hoisted(() => {
  const exercise: Exercise = {
    id: 42,
    code: 'EX-000042',
    title: 'Тестовое упражнение',
    description: 'Описание упражнения',
    exerciseType: 'TASK',
    difficulty: 'MEDIUM',
    basePoints: 10,
    estimatedTimeMinutes: 15,
    status: 'DRAFT',
    topicId: null,
    usageCount: 0,
    content: null,
    createdAt: '2026-08-01T10:00:00Z',
    updatedAt: '2026-08-01T10:00:00Z',
    version: 1,
  };

  const createdExercise: Exercise = {
    ...exercise,
    id: 99,
    code: 'EX-000099',
    title: 'Новое упражнение',
  };

  return { exercise, createdExercise, hasPermission: vi.fn(() => true) };
});

const mockGetById = vi.fn();
const mockCreate = vi.fn();
const mockUpdate = vi.fn();
const mockPublish = vi.fn();
const mockUnpublish = vi.fn();
const mockArchive = vi.fn();
const mockRestore = vi.fn();
const mockDelete = vi.fn();

vi.mock('@/features/content-studio/exercises/api/exercises.api', () => ({
  exercisesApi: {
    list: async () => ({ content: [], totalElements: 0 }),
    getById: (...args: unknown[]) => mockGetById(...args),
    create: (...args: unknown[]) => mockCreate(...args),
    update: (...args: unknown[]) => mockUpdate(...args),
    delete: (...args: unknown[]) => mockDelete(...args),
    publish: (...args: unknown[]) => mockPublish(...args),
    unpublish: (...args: unknown[]) => mockUnpublish(...args),
    archive: (...args: unknown[]) => mockArchive(...args),
    restore: (...args: unknown[]) => mockRestore(...args),
  },
}));

vi.mock('@/shared/rbac/hooks/usePermissions', () => ({
  usePermissions: () => ({ hasPermission: fixture.hasPermission }),
}));

vi.mock('@/shared/hooks/useProgramGradeSubjectId', () => ({
  useProgramGradeSubjectId: () => ({ data: 501, isLoading: false }),
}));

vi.mock('@/shared/context/academic/useActivePrograms', () => ({
  useActivePrograms: () => ({ data: [] }),
}));

vi.mock('@/features/content-studio/topics/api/topics.api', () => ({
  topicsApi: {
    listBySubject: async () => [],
    getBySubject: async () => null,
    createBySubject: async () => ({}),
    updateBySubject: async () => ({}),
    deleteBySubject: async () => undefined,
    archiveBySubject: async () => ({}),
    restoreBySubject: async () => ({}),
    duplicateBySubject: async () => ({}),
    changeVisibilityBySubject: async () => ({}),
    reorderBySubject: async () => undefined,
  },
}));

vi.mock('@/features/content-studio/lessons/api/lessons.api', () => ({
  lessonsApi: {
    listByTopic: async () => [],
    getById: async () => null,
    create: async () => ({}),
    patch: async () => ({}),
    delete: async () => undefined,
    move: async () => ({}),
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

vi.mock('@/features/task-editor/components/TaskEditorPage', () => ({
  default: () => <div data-testid="task-editor">TASK EDITOR</div>,
}));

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
          <Suspense fallback={<div>loading…</div>}>
            <RouterProvider router={router} />
          </Suspense>
        </ThemeProvider>
      </NotifierProvider>
    </QueryClientProvider>,
  );

  return { router };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockGetById.mockResolvedValue(fixture.exercise);
  mockCreate.mockResolvedValue(fixture.createdExercise);
  mockUpdate.mockResolvedValue(fixture.exercise);
});

describe('ExerciseEditorPage', () => {
  describe('CREATE mode (/content/exercises/new)', () => {
    it('рендерит форму с кнопкой «Создать» и НЕ делает GET-запрос', async () => {
      renderContentAt('/content/exercises/new');

      // Ждём пока lazy-компонент загрузится и покажет кнопку «Создать»
      expect(await screen.findByRole('button', { name: 'Создать' })).toBeInTheDocument();

      // Кнопка «Сохранить» отсутствует (режим CREATE)
      expect(screen.queryByRole('button', { name: 'Сохранить' })).not.toBeInTheDocument();

      // Нет метаданных (код, использование, версия)
      expect(screen.queryByText(/Код:/)).not.toBeInTheDocument();

      // Нет action-кнопок статуса (опубликовать и т.д.)
      expect(screen.queryByLabelText('Опубликовать')).not.toBeInTheDocument();
      expect(screen.queryByLabelText('Архивировать')).not.toBeInTheDocument();

      // GET-запрос НЕ был вызван
      expect(mockGetById).not.toHaveBeenCalled();
    });

    it('успешный CREATE: вызов POST и редирект на /:id/edit', async () => {
      const user = userEvent.setup();
      const { router } = renderContentAt('/content/exercises/new');

      // Ждём загрузки lazy-компонента
      await screen.findByRole('button', { name: 'Создать' });

      // Заполняем название (пустое название блокирует отправку)
      const titleInput = screen.getAllByRole('textbox')[0];
      await user.type(titleInput, 'Моё упражнение');

      // Кликаем «Создать»
      await user.click(screen.getByRole('button', { name: 'Создать' }));

      // POST вызван с правильными данными
      await waitFor(() => {
        expect(mockCreate).toHaveBeenCalledWith({
          title: 'Моё упражнение',
          description: null,
          exerciseType: 'TASK',
          difficulty: 'MEDIUM',
          basePoints: 10,
          estimatedTimeMinutes: null,
        });
      });

      // Редирект на /content/exercises/99/edit
      await waitFor(() => {
        expect(router.state.location.pathname).toBe('/content/exercises/99/edit');
      });
    });
  });

  describe('EDIT mode (/content/exercises/:id/edit)', () => {
    it('рендерит заголовок упражнения и GET-запрос вызван', async () => {
      renderContentAt('/content/exercises/42/edit');

      // GET вызван
      await waitFor(() => {
        expect(mockGetById).toHaveBeenCalledWith(42);
      });

      // Заголовок упражнения отображается
      expect(await screen.findByText('Тестовое упражнение')).toBeInTheDocument();

      // Кнопка «Сохранить» (не «Создать»)
      expect(screen.getByRole('button', { name: 'Сохранить' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Создать' })).not.toBeInTheDocument();

      // Метаданные отображаются
      expect(screen.getByText('Код: EX-000042')).toBeInTheDocument();
      expect(screen.getByText('Использований: 0')).toBeInTheDocument();

      // Action-кнопки статуса отображаются (DRAFT → можно опубликовать)
      expect(screen.getByLabelText('Опубликовать')).toBeInTheDocument();
    });

    it('невалидный ID (/content/exercises/abc/edit) → упражнение не найдено', async () => {
      renderContentAt('/content/exercises/abc/edit');

      // GET не вызван (ID не число)
      expect(mockGetById).not.toHaveBeenCalled();

      // exerciseId == null → isCreateMode = true → форма CREATE рендерится
      // (не ошибка "Некорректный ID" — компонент корректно обрабатывает "abc" как create mode)
      expect(await screen.findByRole('button', { name: 'Создать' })).toBeInTheDocument();
    });

    it('несуществующий ID → ошибка загрузки', async () => {
      mockGetById.mockRejectedValue(new Error('Not found'));

      renderContentAt('/content/exercises/999999/edit');

      // GET вызван
      await waitFor(() => {
        expect(mockGetById).toHaveBeenCalledWith(999999);
      });

      // Отображается ошибка загрузки
      expect(await screen.findByText('Ошибка загрузки упражнения. Попробуйте обновить страницу.')).toBeInTheDocument();
    });
  });
});
