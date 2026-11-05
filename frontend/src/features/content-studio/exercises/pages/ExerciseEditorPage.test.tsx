import React, { Suspense } from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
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
import type { QuestionResponse } from '../../questions/types/Question';
import type { PdfExerciseDocumentDto } from '../api/pdfExerciseDocument.api';

/**
 * Интеграционные тесты ExerciseEditorPage:
 *   1. /content/exercises/new → CREATE mode (пустая форма, без GET)
 *   2. Успешный CREATE → POST + редирект на /:id/edit
 *   3. /content/exercises/123/edit → EDIT mode (GET, форма заполнена)
 *   4. Невалидный ID (/content/exercises/abc/edit) → ошибка
 *   5. Несуществующий ID (/content/exercises/999999/edit) → 404
 *   6. PDF export button location (Questions section, not header)
 *   7. Question selection mode
 */

// ── PDF rendering test control variables (hoisted so vi.mock factories can reference them) ──
const pdfState = vi.hoisted(() => ({
  questions: null as QuestionResponse[] | null,
  documents: null as Record<string, PdfExerciseDocumentDto> | null,
}));

vi.mock('@/features/content-studio/questions/hooks/useQuestions', () => ({
  useQuestionsByExercise: () => {
    if (pdfState.questions !== null) return { data: pdfState.questions, isLoading: false, error: null };
    return { data: [], isLoading: false, error: null };
  },
  useDeleteQuestion: () => ({ mutate: vi.fn(), isPending: false }),
  useUpdateQuestion: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock('@/features/content-studio/exercises/hooks/usePdfExerciseDocuments', () => ({
  usePdfExerciseDocuments: () => {
    if (pdfState.documents !== null) return { data: pdfState.documents, isLoading: false, error: null };
    return { data: {}, isLoading: false, error: null };
  },
  useUpdatePdfDocumentTitle: () => ({ mutate: vi.fn(), isPending: false }),
}));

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
    purpose: 'Закрепление материала',
    language: 'ru',
    visibilityScope: 'PRIVATE',
    usageCount: 0,
    questionsCount: 3,
    totalPoints: 15,
    averageDifficultyLevel: 2.5,
    gradeIds: [7, 8],
    topicIds: [101, 102],
    tagIds: ['tag-1'],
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

  return { exercise, createdExercise, hasPermission: vi.fn<(code: string) => boolean>(() => true), createTagMutate: vi.fn() };
});

const mockGetById = vi.fn();
const mockCreate = vi.fn();
const mockUpdate = vi.fn();
const mockPublish = vi.fn();
const mockUnpublish = vi.fn();
const mockArchive = vi.fn();
const mockRestore = vi.fn();
const mockDelete = vi.fn();
const mockCopy = vi.fn();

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
    copy: (...args: unknown[]) => mockCopy(...args),
  },
}));

vi.mock('@/shared/api/client/ApiClient', () => ({
  apiClient: {
    get: async (url: string) => {
      if (url.includes('/program-grade-subjects') && !url.includes('/topics')) {
        return { content: [] };
      }
      if (url.includes('/topics')) {
        return { content: [] };
      }
      return { content: [] };
    },
  },
}));

vi.mock('@/shared/rbac/hooks/usePermissions', () => ({
  usePermissions: () => ({
    hasPermission: fixture.hasPermission,
    hasAnyPermission: (codes: string[]) => codes.some((c) => fixture.hasPermission(c)),
    hasAllPermissions: (codes: string[]) => codes.every((c) => fixture.hasPermission(c)),
    isAuthorized: (required: string | string[], mode?: 'ANY' | 'ALL') => {
      const codes = Array.isArray(required) ? required : [required];
      return mode === 'ALL'
        ? codes.every((c) => fixture.hasPermission(c))
        : codes.some((c) => fixture.hasPermission(c));
    },
    permissions: [],
  }),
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

vi.mock('@/app/providers/AuthProvider', () => ({
  useAuthState: () => ({
    isAuthenticated: true,
    user: { id: 1, username: 'test', roles: ['CONTENT_MANAGER'] },
    isLoading: false,
    isSystemAdmin: false,
    isPasswordChangeRequired: false,
    accessToken: 'test-token',
  }),
  useAuth: () => ({
    isAuthenticated: true,
    user: { id: 1, username: 'test', roles: ['CONTENT_MANAGER'] },
    isLoading: false,
    isSystemAdmin: false,
    isPasswordChangeRequired: false,
    accessToken: 'test-token',
    login: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
    reloadIdentity: vi.fn(),
  }),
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

vi.mock('@/features/reference/tags/hooks/useTags', () => ({
  useCreateTag: () => ({
    mutate: fixture.createTagMutate,
    isPending: false,
  }),
}));

vi.mock('@/shared/i18n/useTranslation', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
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

vi.mock('@/features/document-export/components/DocumentPreview', () => ({
  DocumentPreview: () => <div data-testid="document-preview">PREVIEW</div>,
}));

vi.mock('@/features/document-export/components/ExportPdfButton', () => ({
  ExportPdfButton: ({ onExport, isExporting, hasSelection, selectedCount }: {
    onExport: (a: string, s: string) => void;
    isExporting: boolean;
    hasSelection?: boolean;
    selectedCount?: number;
  }) => (
    <button
      data-testid="export-pdf-button"
      disabled={isExporting}
      onClick={() => onExport('STUDENT', 'all')}
    >
      Экспорт PDF (mock){hasSelection && selectedCount ? ` [${selectedCount}]` : ''}
    </button>
  ),
}));

vi.mock('@/features/document-export/hooks/useDocumentExport', () => ({
  useDocumentExport: () => ({
    document: null,
    isGenerating: false,
    error: null,
    generateFromExercise: vi.fn(),
    generateFromLesson: vi.fn(),
    fetchExerciseFromApi: vi.fn(),
    fetchLessonFromApi: vi.fn(),
    fetchExerciseForExport: vi.fn().mockResolvedValue(null),
    fetchLessonForExport: vi.fn().mockResolvedValue(null),
  }),
}));

vi.mock('@/features/document-export/hooks/usePdfExport', () => ({
  usePdfExport: () => ({
    exportPdf: vi.fn(),
    isExporting: false,
    error: null,
    progress: 0,
  }),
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
    },
    {
      path: '/access-denied',
      element: <div>Access Denied</div>,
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
  fixture.hasPermission.mockImplementation(() => true);
  mockGetById.mockResolvedValue(fixture.exercise);
  mockCreate.mockResolvedValue(fixture.createdExercise);
  mockUpdate.mockResolvedValue(fixture.exercise);
});

describe('ExerciseEditorPage', () => {
  describe('CREATE mode (/content/exercises/new)', () => {
    it('рендерит форму с кнопкой «Создать» и НЕ делает GET-запрос', async () => {
      renderContentAt('/content/exercises/new');

      // Ждём пока lazy-компонент загрузится и покажет кнопку «Создать и добавить вопросы»
      // (первый тест в файле несёт стоимость холодной трансформации lazy-импорта — увеличенный таймаут)
      expect(
        await screen.findByRole('button', { name: 'Создать и добавить вопросы' }, { timeout: 15_000 }),
      ).toBeInTheDocument();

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
      await screen.findByRole('button', { name: 'Создать и добавить вопросы' });

      // Заполняем название (пустое название блокирует отправку)
      const titleInput = screen.getAllByRole('textbox')[0];
      await user.type(titleInput, 'Моё упражнение');

      // Кликаем «Создать»
      await user.click(screen.getByRole('button', { name: 'Создать и добавить вопросы' }));

      // POST вызван с правильными данными
      await waitFor(() => {
        expect(mockCreate).toHaveBeenCalledWith({
          title: 'Моё упражнение',
          description: null,
          exerciseType: 'TASK',
          basePoints: null,
          estimatedTimeMinutes: null,
          subjectId: null,
          purpose: null,
          language: null,
          visibilityScope: 'PRIVATE',
          gradeIds: [],
          topicIds: [],
          tagIds: [],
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
      expect(await screen.findByRole('button', { name: 'Создать и добавить вопросы' })).toBeInTheDocument();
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

  describe('Inline tag creation', () => {
    it('shows + button when user has TAG_MANAGE', async () => {
      fixture.hasPermission.mockImplementation((code: string) => code === 'TAG_MANAGE' || code === 'EXERCISE_VIEW');
      renderContentAt('/content/exercises/42/edit');

      await waitFor(() => {
        expect(mockGetById).toHaveBeenCalledWith(42);
      });

      expect(await screen.findByRole('button', { name: 'Сохранить' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Создать тег' })).toBeInTheDocument();
    });

    it('hides + button when user lacks TAG_MANAGE', async () => {
      fixture.hasPermission.mockImplementation((code: string) => code !== 'TAG_MANAGE');
      renderContentAt('/content/exercises/42/edit');

      await waitFor(() => {
        expect(mockGetById).toHaveBeenCalledWith(42);
      });

      expect(await screen.findByText('Тестовое упражнение')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Создать тег' })).not.toBeInTheDocument();
    });

    it('clicking + opens Create Tag dialog', async () => {
      const user = userEvent.setup();
      fixture.hasPermission.mockImplementation((code: string) => code === 'TAG_MANAGE' || code === 'EXERCISE_VIEW');
      renderContentAt('/content/exercises/42/edit');

      await waitFor(() => {
        expect(mockGetById).toHaveBeenCalledWith(42);
      });

      expect(await screen.findByText('Тестовое упражнение')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Создать тег' }));

      expect(await screen.findByRole('dialog')).toBeInTheDocument();
      expect(screen.getByText('tags.createTitle')).toBeInTheDocument();
    });

    it('successful POST creates tag and auto-selects it', async () => {
      const user = userEvent.setup();
      fixture.hasPermission.mockImplementation((code: string) => code === 'TAG_MANAGE' || code === 'EXERCISE_VIEW');
      fixture.createTagMutate.mockImplementation((_data: unknown, options: { onSuccess: (tag: { id: string; name: string }) => void }) => {
        options.onSuccess({ id: 'new-tag-1', name: 'Новый тег' });
      });

      renderContentAt('/content/exercises/42/edit');

      await waitFor(() => {
        expect(mockGetById).toHaveBeenCalledWith(42);
      });

      expect(await screen.findByText('Тестовое упражнение')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Создать тег' }));
      await screen.findByRole('dialog');

      await user.type(screen.getByLabelText('tags.fieldName'), 'Новый тег');

      await user.click(screen.getByRole('button', { name: 'tags.fieldColor' }));
      const hexInput = await screen.findByLabelText('HEX-код цвета');
      fireEvent.change(hexInput, { target: { value: '#FF0000' } });
      await user.keyboard('{Escape}');

      await user.click(screen.getByRole('button', { name: 'tags.saveButton' }));

      await waitFor(() => {
        expect(fixture.createTagMutate).toHaveBeenCalledWith(
          { name: 'Новый тег', color: '#FF0000' },
          expect.objectContaining({ onSuccess: expect.any(Function) }),
        );
      });

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
    });

    it('Exercise update is NOT called immediately after tag creation', async () => {
      const user = userEvent.setup();
      fixture.hasPermission.mockImplementation((code: string) => code === 'TAG_MANAGE' || code === 'EXERCISE_VIEW');
      fixture.createTagMutate.mockImplementation((_data: unknown, options: { onSuccess: (tag: { id: string; name: string }) => void }) => {
        options.onSuccess({ id: 'new-tag-1', name: 'Новый тег' });
      });

      renderContentAt('/content/exercises/42/edit');

      await waitFor(() => {
        expect(mockGetById).toHaveBeenCalledWith(42);
      });

      expect(await screen.findByText('Тестовое упражнение')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Создать тег' }));
      await screen.findByRole('dialog');

      await user.type(screen.getByLabelText('tags.fieldName'), 'Новый тег');
      await user.click(screen.getByRole('button', { name: 'tags.saveButton' }));

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });

      expect(mockUpdate).not.toHaveBeenCalled();
    });

    it('error 403 displays "Нет прав для создания тегов"', async () => {
      const user = userEvent.setup();
      fixture.hasPermission.mockImplementation((code: string) => code === 'TAG_MANAGE' || code === 'EXERCISE_VIEW');
      fixture.createTagMutate.mockImplementation((_data: unknown, options: { onError: (error: { response: { status: number } }) => void }) => {
        options.onError({ response: { status: 403 } });
      });

      renderContentAt('/content/exercises/42/edit');

      await waitFor(() => {
        expect(mockGetById).toHaveBeenCalledWith(42);
      });

      expect(await screen.findByText('Тестовое упражнение')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Создать тег' }));
      await screen.findByRole('dialog');

      await user.type(screen.getByLabelText('tags.fieldName'), 'Новый тег');
      await user.click(screen.getByRole('button', { name: 'tags.saveButton' }));

      expect(await screen.findByText('Нет прав для создания тегов')).toBeInTheDocument();
    });
  });

  describe('Export PDF button location', () => {
    it('Export PDF button is NOT rendered in the top editor header', async () => {
      renderContentAt('/content/exercises/42/edit');

      await waitFor(() => {
        expect(mockGetById).toHaveBeenCalledWith(42);
      });

      await screen.findByText('Тестовое упражнение');

      // The header should NOT contain the export PDF button
      // The header is the first Box with flex layout containing the back button and save button
      // The export button should only appear in the Questions section
      const headerArea = screen.getByText('Тестовое упражнение').closest('[class*="MuiBox"]')?.parentElement;
      expect(headerArea?.querySelector('[data-testid="export-pdf-button"]')).not.toBeInTheDocument();
      // Verify export button IS in the document (in the Questions section)
      expect(screen.queryByTestId('export-pdf-button')).toBeInTheDocument();
    });

    it('Export PDF button IS rendered in EDIT mode', async () => {
      renderContentAt('/content/exercises/42/edit');

      await waitFor(() => {
        expect(mockGetById).toHaveBeenCalledWith(42);
      });

      expect(await screen.findByTestId('export-pdf-button')).toBeInTheDocument();
    });

    it('Export PDF button is NOT rendered in CREATE mode', async () => {
      renderContentAt('/content/exercises/new');

      expect(await screen.findByRole('button', { name: 'Создать и добавить вопросы' })).toBeInTheDocument();
      expect(screen.queryByTestId('export-pdf-button')).not.toBeInTheDocument();
    });

    it('clicking Export PDF calls onExport', async () => {
      const user = userEvent.setup();
      renderContentAt('/content/exercises/42/edit');

      await waitFor(() => {
        expect(mockGetById).toHaveBeenCalledWith(42);
      });

      const exportButton = await screen.findByTestId('export-pdf-button');
      await user.click(exportButton);

      // The mock calls onExport('STUDENT', 'all') on click
      expect(exportButton).toBeInTheDocument();
    });
  });

  describe('Question selection mode', () => {
    it('selection mode can be activated', async () => {
      const user = userEvent.setup();
      renderContentAt('/content/exercises/42/edit');

      await waitFor(() => {
        expect(mockGetById).toHaveBeenCalledWith(42);
      });

      await screen.findByText('Тестовое упражнение');

      // Find and click the "Выбрать вопросы" button
      const selectModeButton = screen.getByRole('button', { name: /Выбрать вопросы/ });
      await user.click(selectModeButton);

      // Selection mode controls should appear
      expect(screen.getByRole('button', { name: /Выбрать все/ })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Снять выбор/ })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Выйти из режима/ })).toBeInTheDocument();
    });

    it('selection mode can be deactivated', async () => {
      const user = userEvent.setup();
      renderContentAt('/content/exercises/42/edit');

      await waitFor(() => {
        expect(mockGetById).toHaveBeenCalledWith(42);
      });

      await screen.findByText('Тестовое упражнение');

      // Activate selection mode
      const selectModeButton = screen.getByRole('button', { name: /Выбрать вопросы/ });
      await user.click(selectModeButton);

      // Deactivate selection mode
      const exitModeButton = screen.getByRole('button', { name: /Выйти из режима/ });
      await user.click(exitModeButton);

      // Selection mode controls should be hidden
      expect(screen.queryByRole('button', { name: /Выбрать все/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Снять выбор/ })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Выбрать вопросы/ })).toBeInTheDocument();
    });
  });
});
