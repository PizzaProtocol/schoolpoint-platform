import React, { Suspense } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { NotifierProvider } from '../../../../app/providers/NotifierProvider';
import { ExercisesPage } from './ExercisesPage';
import type { Exercise } from '../types/Exercise';

const fixture = vi.hoisted(() => {
  const exercise: Exercise = {
    id: 42,
    code: 'EX-000042',
    title: 'Тестовое упражнение',
    description: 'Описание упражнения',
    exerciseType: 'TASK',
    basePoints: 10,
    estimatedTimeMinutes: 15,
    status: 'DRAFT',
    topicId: null,
    schoolId: 1,
    subjectId: 10,
    purpose: null,
    language: null,
    visibilityScope: 'PRIVATE',
    usageCount: 2,
    questionsCount: 5,
    totalPoints: 25,
    averageDifficultyLevel: 3.0,
    gradeIds: [7],
    topicIds: [101],
    tagIds: [],
    createdAt: '2026-08-01T10:00:00Z',
    updatedAt: '2026-08-01T10:00:00Z',
    version: 1,
  };

  const publishedExercise: Exercise = {
    ...exercise,
    id: 43,
    code: 'EX-000043',
    title: 'Опубликованное упражнение',
    status: 'PUBLISHED',
    usageCount: 0,
  };

  return {
    exercises: [exercise, publishedExercise],
    hasPermission: vi.fn(() => true),
  };
});

const mockList = vi.fn();
const mockDelete = vi.fn();
const mockBulkDelete = vi.fn();
const mockGet = vi.fn();

vi.mock('@/features/content-studio/exercises/api/exercises.api', () => ({
  exercisesApi: {
    list: (...args: unknown[]) => mockList(...args),
    getById: async () => fixture.exercises[0],
    create: async () => fixture.exercises[0],
    update: async () => fixture.exercises[0],
    delete: (...args: unknown[]) => mockDelete(...args),
    bulkDelete: (...args: unknown[]) => mockBulkDelete(...args),
    publish: async () => fixture.exercises[0],
    unpublish: async () => fixture.exercises[0],
    archive: async () => fixture.exercises[0],
    restore: async () => fixture.exercises[0],
  },
}));

vi.mock('@/shared/rbac/hooks/usePermissions', () => ({
  usePermissions: () => ({
    hasPermission: fixture.hasPermission,
    hasAnyPermission: fixture.hasPermission,
    hasAllPermissions: fixture.hasPermission,
    isAuthorized: fixture.hasPermission,
    permissions: [],
  }),
}));

vi.mock('@/shared/api/client/ApiClient', () => ({
  apiClient: {
    get: (...args: unknown[]) => mockGet(...args),
  },
}));

const mockApiGetCalls: Array<{ url: string | undefined; params?: Record<string, unknown> }> = [];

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

vi.mock('@/shared/context/academic/useAcademicContext', () => ({
  useAcademicContext: () => ({
    programId: 3799,
    gradeId: null,
    subjectId: null,
    schoolId: 1,
  }),
}));

function apiGetHandler(url: string | undefined, config?: { params?: Record<string, unknown> }) {
  mockApiGetCalls.push({ url, params: config?.params });
  if (typeof url === 'string') {
    // Subject by ID (check first since it's more specific)
    const subjectByIdMatch = url.match(/^\/api\/v1\/subjects\/(\d+)$/);
    if (subjectByIdMatch) {
      const id = Number(subjectByIdMatch[1]);
      const subjects: Record<number, { id: number; name: string; active: boolean }> = {
        10: { id: 10, name: 'Математика', active: true },
        20: { id: 20, name: 'Русский язык', active: true },
      };
      return subjects[id] ?? null;
    }
    // Subjects search endpoint
    if (url === '/api/v1/subjects') {
      return {
        content: [
          { id: 10, name: 'Математика', active: true },
          { id: 20, name: 'Русский язык', active: true },
        ],
      };
    }
    // Program grades
    if (url.includes('/api/v1/programs/') && url.includes('/grades')) {
      return [
        { id: 101, gradeLevel: { id: 1, name: '1 класс' } },
        { id: 102, gradeLevel: { id: 2, name: '2 класс' } },
        { id: 103, gradeLevel: { id: 3, name: '3 класс' } },
      ];
    }
    // Program-grade-subjects
    if (url === '/api/v1/program-grade-subjects') {
      return { content: [{ id: 501, subjectId: 10 }] };
    }
    // Topics
    if (url.includes('/api/v1/program-grade-subjects/') && url.includes('/topics')) {
      return {
        content: [
          { id: 201, title: 'Алгебра', code: 'T-001' },
          { id: 202, title: 'Геометрия', code: 'T-002' },
        ],
      };
    }
  }
  return { content: [] };
}

function renderExercisesPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const router = createMemoryRouter(
    [{
      path: '/content/exercises',
      element: <ExercisesPage />,
    }],
    { initialEntries: ['/content/exercises'] },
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

  return { queryClient };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockApiGetCalls.length = 0;
  mockList.mockResolvedValue({
    content: fixture.exercises,
    totalElements: fixture.exercises.length,
  });
  mockDelete.mockResolvedValue(undefined);
  mockBulkDelete.mockResolvedValue({ succeeded: [42], failed: [] });
  mockGet.mockImplementation(apiGetHandler);
});

describe('ExercisesPage', () => {
  describe('Rendering', () => {
    it('renders the page title', async () => {
      renderExercisesPage();

      expect(await screen.findByText('Библиотека упражнений')).toBeInTheDocument();
    });

    it('renders exercise data in the table', async () => {
      renderExercisesPage();

      expect(await screen.findByText('Тестовое упражнение')).toBeInTheDocument();
      expect(screen.getByText('EX-000042')).toBeInTheDocument();
    });

    it('renders status chips', async () => {
      renderExercisesPage();

      expect(await screen.findByText('Черновик')).toBeInTheDocument();
    });

    it('renders exercise type', async () => {
      renderExercisesPage();

      const zadanieElements = await screen.findAllByText('Задание');
      expect(zadanieElements.length).toBeGreaterThan(0);
    });
  });

  describe('Loading', () => {
    it('shows loading skeleton while fetching', () => {
      mockList.mockReturnValue(new Promise(() => {}));

      renderExercisesPage();

      expect(document.querySelector('.MuiSkeleton-root')).toBeInTheDocument();
    });
  });

  describe('Empty', () => {
    it('shows empty state when no exercises', async () => {
      mockList.mockResolvedValue({ content: [], totalElements: 0 });

      renderExercisesPage();

      expect(await screen.findByText('Упражнений пока нет')).toBeInTheDocument();
    });
  });

  describe('Error', () => {
    it('shows error state when API fails', async () => {
      mockList.mockRejectedValue(new Error('API error'));

      renderExercisesPage();

      expect(await screen.findByText('Ошибка загрузки упражнений. Попробуйте обновить страницу.')).toBeInTheDocument();
    });
  });

  describe('Search', () => {
    it('updates query when search changes', async () => {
      const user = userEvent.setup();
      renderExercisesPage();

      await screen.findByText('Тестовое упражнение');

      const searchInput = screen.getByPlaceholderText('Поиск по названию или коду');
      await user.type(searchInput, 'тест');

      await waitFor(() => {
        expect(mockList).toHaveBeenCalledWith(
          expect.objectContaining({ search: 'тест' }),
        );
      });
    });
  });

  describe('Filters', () => {
    it('renders filter controls', async () => {
      renderExercisesPage();

      expect(await screen.findByText('Библиотека упражнений')).toBeInTheDocument();
      const tipElements = screen.getAllByText('Тип');
      expect(tipElements.length).toBeGreaterThan(0);
      expect(screen.getAllByText('Статус').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Предмет').length).toBeGreaterThan(0);
    });
  });

  describe('Permissions', () => {
    it('shows create button when user has EXERCISE_CREATE permission', async () => {
      fixture.hasPermission.mockReturnValue(true);

      renderExercisesPage();

      expect(await screen.findByText('Создать упражнение')).toBeInTheDocument();
    });

    it('hides create button when user lacks EXERCISE_CREATE permission', async () => {
      fixture.hasPermission.mockReturnValue(false);

      renderExercisesPage();

      await screen.findByText('Библиотека упражнений');
      expect(screen.queryByText('Создать упражнение')).not.toBeInTheDocument();
    });
  });

  describe('Pagination', () => {
    it('renders pagination controls', async () => {
      renderExercisesPage();

      await screen.findByText('Тестовое упражнение');

      expect(screen.getByText('Строк на странице:')).toBeInTheDocument();
    });
  });

  describe('Subject filter', () => {
    it('renders subject selector with label', async () => {
      renderExercisesPage();
      await screen.findByText('Библиотека упражнений');
      expect(screen.getAllByText('Предмет').length).toBeGreaterThan(0);
    });

    it('passes subjectId to exercisesApi.list when subject is selected', async () => {
      const user = userEvent.setup();
      renderExercisesPage();
      await screen.findByText('Тестовое упражнение');

      const subjectInput = screen.getByPlaceholderText('Выберите предмет');
      await user.click(subjectInput);
      await user.type(subjectInput, 'Мат');

      const mathOption = await screen.findByText('Математика');
      await user.click(mathOption);

      await waitFor(() => {
        expect(mockList).toHaveBeenCalledWith(
          expect.objectContaining({ subjectId: 10 }),
        );
      });
    });

    it('clears topicId when subject changes', async () => {
      const user = userEvent.setup();
      renderExercisesPage();
      await screen.findByText('Тестовое упражнение');

      const subjectInput = screen.getByPlaceholderText('Выберите предмет');
      await user.click(subjectInput);
      await user.type(subjectInput, 'Мат');

      const mathOption = await screen.findByText('Математика');
      await user.click(mathOption);

      await waitFor(() => {
        const lastCall = mockList.mock.calls[mockList.mock.calls.length - 1][0];
        expect(lastCall.topicId).toBeUndefined();
      });
    });
  });

  describe('Grade filter', () => {
    it('renders grade selector with label', async () => {
      renderExercisesPage();
      await screen.findByText('Библиотека упражнений');
      expect(screen.getAllByText('Класс').length).toBeGreaterThan(0);
    });

    it('passes gradeId to exercisesApi.list when grade is selected', async () => {
      const user = userEvent.setup();
      renderExercisesPage();
      await screen.findByText('Тестовое упражнение');

      const gradeInput = screen.getByPlaceholderText('Выберите классы');
      await user.click(gradeInput);
      await user.type(gradeInput, '1 класс');

      const gradeOption = await screen.findByText('1 класс');
      await user.click(gradeOption);

      await waitFor(() => {
        expect(mockList).toHaveBeenCalledWith(
          expect.objectContaining({ gradeId: 101 }),
        );
      });
    });

    it('passes null gradeId when grade is cleared', async () => {
      const user = userEvent.setup();
      renderExercisesPage();
      await screen.findByText('Тестовое упражнение');

      // Select a grade first
      const gradeInput = screen.getByPlaceholderText('Выберите классы');
      await user.click(gradeInput);
      await user.type(gradeInput, '1 класс');
      const gradeOption = await screen.findByText('1 класс');
      await user.click(gradeOption);

      await waitFor(() => {
        expect(mockList).toHaveBeenCalledWith(
          expect.objectContaining({ gradeId: 101 }),
        );
      });

      // Clear it by clicking the chip delete
      const chips = document.querySelectorAll('.MuiChip-root');
      const chip1 = Array.from(chips).find((chip) => chip.textContent?.includes('1 класс'));
      const deleteIcon = chip1?.querySelector('[data-testid="CancelIcon"]');
      if (deleteIcon) {
        await user.click(deleteIcon);
      }

      await waitFor(() => {
        const calls = mockList.mock.calls.map((c) => c[0]);
        const lastCall = calls[calls.length - 1];
        expect(lastCall.gradeId).toBeUndefined();
      });
    });
  });

  describe('Topic filter', () => {
    it('renders topic selector with label', async () => {
      renderExercisesPage();
      await screen.findByText('Библиотека упражнений');
      expect(screen.getAllByText('Тема').length).toBeGreaterThan(0);
    });

    it('is disabled when no subject is selected', async () => {
      renderExercisesPage();
      await screen.findByText('Библиотека упражнений');

      const topicInput = screen.getByPlaceholderText('Сначала выберите предмет');
      expect(topicInput).toBeDisabled();
    });

    it('enables after subject selection', async () => {
      const user = userEvent.setup();
      renderExercisesPage();
      await screen.findByText('Тестовое упражнение');

      const subjectInput = screen.getByPlaceholderText('Выберите предмет');
      await user.click(subjectInput);
      await user.type(subjectInput, 'Мат');
      const mathOption = await screen.findByText('Математика');
      await user.click(mathOption);

      await waitFor(() => {
        const topicInput = screen.getByPlaceholderText('Выберите тему');
        expect(topicInput).not.toBeDisabled();
      });
    });

    it('passes topicId to exercisesApi.list when topic is selected', async () => {
      const user = userEvent.setup();
      renderExercisesPage();
      await screen.findByText('Тестовое упражнение');

      // Select subject first
      const subjectInput = screen.getByPlaceholderText('Выберите предмет');
      await user.click(subjectInput);
      await user.type(subjectInput, 'Мат');
      const mathOption = await screen.findByText('Математика');
      await user.click(mathOption);

      // Select topic
      await waitFor(() => {
        expect(screen.getByPlaceholderText('Выберите тему')).not.toBeDisabled();
      });
      const topicInput = screen.getByPlaceholderText('Выберите тему');
      await user.click(topicInput);
      await user.type(topicInput, 'Алг');

      const topicOption = await screen.findByText('Алгебра');
      await user.click(topicOption);

      await waitFor(() => {
        expect(mockList).toHaveBeenCalledWith(
          expect.objectContaining({ topicId: 201 }),
        );
      });
    });

    it('sends programId in PGS query when fetching topics', async () => {
      const user = userEvent.setup();
      renderExercisesPage();
      await screen.findByText('Тестовое упражнение');

      const subjectInput = screen.getByPlaceholderText('Выберите предмет');
      await user.click(subjectInput);
      await user.type(subjectInput, 'Мат');
      const mathOption = await screen.findByText('Математика');
      await user.click(mathOption);

      await waitFor(() => {
        const pgsCall = mockApiGetCalls.find(
          (c) => c.url === '/api/v1/program-grade-subjects',
        );
        expect(pgsCall?.params).toEqual(
          expect.objectContaining({ programId: 3799, subjectId: 10 }),
        );
      });
    });
  });

  describe('Filter reset', () => {
    it('resets all filters when reset button is clicked', async () => {
      const user = userEvent.setup();
      renderExercisesPage();
      await screen.findByText('Тестовое упражнение');

      // Apply search filter
      const searchInput = screen.getByPlaceholderText('Поиск по названию или коду');
      await user.type(searchInput, 'тест');

      await waitFor(() => {
        expect(mockList).toHaveBeenCalledWith(
          expect.objectContaining({ search: 'тест' }),
        );
      });

      // Reset button should now be visible (find by Tooltip title in portal)
      await waitFor(() => {
        expect(screen.queryByRole('button', { name: /сбросить/i })).toBeInTheDocument();
      });
      const resetButton = screen.getByRole('button', { name: /сбросить/i });
      await user.click(resetButton);

      await waitFor(() => {
        const calls = mockList.mock.calls.map((c) => c[0]);
        const lastCall = calls[calls.length - 1];
        expect(lastCall.search).toBeUndefined();
        expect(lastCall.type).toBeUndefined();
        expect(lastCall.subjectId).toBeUndefined();
        expect(lastCall.gradeId).toBeUndefined();
        expect(lastCall.topicId).toBeUndefined();
      });
    });
  });

  describe('Combined filters', () => {
    it('sends multiple filter params together', async () => {
      const user = userEvent.setup();
      renderExercisesPage();
      await screen.findByText('Тестовое упражнение');

      // Select subject
      const subjectInput = screen.getByPlaceholderText('Выберите предмет');
      await user.click(subjectInput);
      await user.type(subjectInput, 'Мат');
      const mathOption = await screen.findByText('Математика');
      await user.click(mathOption);

      await waitFor(() => {
        expect(mockList).toHaveBeenCalledWith(
          expect.objectContaining({ subjectId: 10 }),
        );
      });

      // Select grade
      const gradeInput = screen.getByPlaceholderText('Выберите классы');
      await user.click(gradeInput);
      await user.type(gradeInput, '2 класс');
      const gradeOption = await screen.findByText('2 класс');
      await user.click(gradeOption);

      await waitFor(() => {
        const calls = mockList.mock.calls.map((c) => c[0]);
        const lastCall = calls[calls.length - 1];
        expect(lastCall.subjectId).toBe(10);
        expect(lastCall.gradeId).toBe(102);
      });
    });

    it('resets page to 0 when filter changes', async () => {
      const user = userEvent.setup();
      renderExercisesPage();
      await screen.findByText('Тестовое упражнение');

      const subjectInput = screen.getByPlaceholderText('Выберите предмет');
      await user.click(subjectInput);
      await user.type(subjectInput, 'Мат');

      await waitFor(() => {
        expect(mockList).toHaveBeenCalledWith(
          expect.objectContaining({ page: 0 }),
        );
      });
    });
  });

  describe('API parameter serialization', () => {
    it('does not send undefined filter values in list call', async () => {
      renderExercisesPage();
      await screen.findByText('Тестовое упражнение');

      await waitFor(() => {
        expect(mockList).toHaveBeenCalled();
      });

      const firstCall = mockList.mock.calls[0][0];
      expect(firstCall.subjectId).toBeUndefined();
      expect(firstCall.gradeId).toBeUndefined();
      expect(firstCall.topicId).toBeUndefined();
      expect(firstCall.type).toBeUndefined();
      expect(firstCall.status).toBeUndefined();
    });
  });
});
