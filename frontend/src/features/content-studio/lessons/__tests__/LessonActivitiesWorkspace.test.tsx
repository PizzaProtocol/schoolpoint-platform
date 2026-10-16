import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { BrowserRouter } from 'react-router-dom';
import { LessonActivitiesWorkspace } from '../components/LessonActivitiesWorkspace';
import { activitiesApi } from '../../activities/api/activities.api';
import { exercisesApi } from '../../exercises/api/exercises.api';
import type { Activity } from '../../activities/types/Activity';
import type { Exercise } from '../../exercises/types/Exercise';

vi.mock('../../activities/api/activities.api', () => ({
  activitiesApi: {
    listByLesson: vi.fn(),
    create: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('../../exercises/api/exercises.api', () => ({
  exercisesApi: {
    list: vi.fn().mockResolvedValue({
      content: [],
      totalElements: 0,
      totalPages: 0,
      page: 0,
      size: 20,
    }),
    getById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    publish: vi.fn(),
    unpublish: vi.fn(),
    archive: vi.fn(),
    restore: vi.fn(),
  },
}));

vi.mock('@/shared/rbac', async () => {
  const actual = await vi.importActual('@/shared/rbac');
  return {
    ...actual,
    usePermissions: () => ({ hasPermission: () => true }),
  };
});

const questionsHarness = vi.hoisted(() => ({
  questions: [] as unknown[],
}));

vi.mock('../../questions/hooks/useQuestions', () => ({
  useQuestionsByExercise: () => ({ data: questionsHarness.questions, isLoading: false, error: null }),
  useQuestion: () => ({ data: null, isLoading: false }),
}));

const theme = createTheme();

const CREATED_EXERCISE: Exercise = {
  id: 99,
  code: 'EX-000099',
  title: 'Test',
  description: null,
  exerciseType: 'TASK',
  basePoints: 10,
  estimatedTimeMinutes: null,
  status: 'DRAFT',
  topicId: null,
  schoolId: 1,
  subjectId: null,
  purpose: null,
  language: null,
  visibilityScope: 'PRIVATE',
  usageCount: 0,
  questionsCount: 0,
  totalPoints: 10,
  averageDifficultyLevel: null,
  gradeIds: [],
  topicIds: [],
  tagIds: [],
  createdAt: '2025-01-01T00:00:00Z',
  updatedAt: '2025-01-01T00:00:00Z',
  version: 1,
};

function wrapper({ children }: { children: React.ReactNode }) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}>
        <BrowserRouter>{children}</BrowserRouter>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

const MOCK_ACTIVITIES: Activity[] = [
  {
    id: 1,
    lessonId: 10,
    code: 'ACT-000001',
    title: 'Сложение чисел',
    description: 'Упражнение на сложение',
    activityType: 'TASK',
    difficulty: 'EASY',
    basePoints: 10,
    sortOrder: 1,
    createdAt: '2025-01-01T00:00:00Z',
    updatedAt: '2025-01-01T00:00:00Z',
    version: 1,
    questionCount: 0,
  },
  {
    id: 2,
    lessonId: 10,
    code: 'ACT-000002',
    title: 'Умножение',
    description: null,
    activityType: 'TASK',
    difficulty: 'HARD',
    basePoints: 25,
    sortOrder: 2,
    createdAt: '2025-01-01T00:00:00Z',
    updatedAt: '2025-01-01T00:00:00Z',
    version: 1,
    questionCount: 0,
  },
  {
    id: 3,
    lessonId: 10,
    code: 'ACT-000003',
    title: 'Без метаданных',
    description: null,
    activityType: 'TASK',
    difficulty: null,
    basePoints: null,
    sortOrder: 3,
    createdAt: '2025-01-01T00:00:00Z',
    updatedAt: '2025-01-01T00:00:00Z',
    version: 1,
    questionCount: 0,
  },
];

describe('LessonActivitiesWorkspace', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    questionsHarness.questions = [];
  });

  it('renders activity list with difficulty chips', async () => {
    vi.mocked(activitiesApi.listByLesson).mockResolvedValue(MOCK_ACTIVITIES);
    render(<LessonActivitiesWorkspace lessonId={10} />, { wrapper });
    await waitFor(() => {
      expect(screen.getByText('Сложение чисел')).toBeInTheDocument();
    });
    expect(screen.getByText('Лёгкая')).toBeInTheDocument();
    expect(screen.getByText('Сложная')).toBeInTheDocument();
  });

  it('renders activity list with points', async () => {
    vi.mocked(activitiesApi.listByLesson).mockResolvedValue(MOCK_ACTIVITIES);
    render(<LessonActivitiesWorkspace lessonId={10} />, { wrapper });
    await waitFor(() => {
      expect(screen.getByText('10 баллов')).toBeInTheDocument();
    });
    expect(screen.getByText('25 баллов')).toBeInTheDocument();
  });

  it('renders dash for null difficulty and points', async () => {
    vi.mocked(activitiesApi.listByLesson).mockResolvedValue(MOCK_ACTIVITIES);
    render(<LessonActivitiesWorkspace lessonId={10} />, { wrapper });
    await waitFor(() => {
      expect(screen.getByText('Без метаданных')).toBeInTheDocument();
    });
    const dashes = screen.getAllByText('—');
    expect(dashes.length).toBeGreaterThanOrEqual(1);
  });

  it('opens create dialog with difficulty and basePoints fields', async () => {
    vi.mocked(activitiesApi.listByLesson).mockResolvedValue([]);
    render(<LessonActivitiesWorkspace lessonId={10} />, { wrapper });
    await waitFor(() => {
      expect(screen.getByText('Создать активность')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Создать активность'));
    await waitFor(() => {
      expect(screen.getByText('Добавить активность', { selector: '[class*="MuiDialogTitle"]' })).toBeInTheDocument();
    });
    // In refactored dialog, create form shows Тип and Базовые баллы (difficulty is derived, not direct input)
    expect(screen.getByLabelText(/Тип/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Базовые баллы/i)).toBeInTheDocument();
    expect(screen.queryByText('Код')).not.toBeInTheDocument();
    expect(screen.queryByText('Порядок сортировки')).not.toBeInTheDocument();
  });

  it('sets default basePoints to 10', async () => {
    vi.mocked(activitiesApi.listByLesson).mockResolvedValue([]);
    render(<LessonActivitiesWorkspace lessonId={10} />, { wrapper });
    fireEvent.click(screen.getByText('Создать активность'));
    await waitFor(() => {
      expect(screen.getByText('Добавить активность', { selector: '[class*="MuiDialogTitle"]' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Создать новое упражнение'));
    await waitFor(() => {
      expect(screen.getByLabelText(/Базовые баллы/i)).toBeInTheDocument();
    });
    const basePointsInput = screen.getByRole('spinbutton', { name: /баллы/i });
    expect(basePointsInput).toHaveValue(10);
  });

  it('allows changing basePoints', async () => {
    vi.mocked(activitiesApi.listByLesson).mockResolvedValue([]);
    render(<LessonActivitiesWorkspace lessonId={10} />, { wrapper });
    fireEvent.click(screen.getByText('Создать активность'));
    await waitFor(() => {
      expect(screen.getByText('Добавить активность', { selector: '[class*="MuiDialogTitle"]' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Создать новое упражнение'));
    await waitFor(() => {
      expect(screen.getByLabelText(/Базовые баллы/i)).toBeInTheDocument();
    });
    const basePointsInput = screen.getByRole('spinbutton', { name: /баллы/i });
    fireEvent.change(basePointsInput, { target: { value: '20' } });
    expect(basePointsInput).toHaveValue(20);
  });

  it('disables save when basePoints is 0', async () => {
    vi.mocked(activitiesApi.listByLesson).mockResolvedValue([]);
    render(<LessonActivitiesWorkspace lessonId={10} />, { wrapper });
    fireEvent.click(screen.getByText('Создать активность'));
    await waitFor(() => {
      expect(screen.getByText('Добавить активность', { selector: '[class*="MuiDialogTitle"]' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Создать новое упражнение'));
    await waitFor(() => {
      expect(screen.getByLabelText(/Базовые баллы/i)).toBeInTheDocument();
    });
    const basePointsInput = screen.getByRole('spinbutton', { name: /баллы/i });
    fireEvent.change(basePointsInput, { target: { value: '0' } });
    const saveButton = screen.getByRole('button', { name: 'Создать и перейти к вопросам' });
    expect(saveButton).toBeDisabled();
  });

  it('disables save when basePoints is negative', async () => {
    vi.mocked(activitiesApi.listByLesson).mockResolvedValue([]);
    render(<LessonActivitiesWorkspace lessonId={10} />, { wrapper });
    fireEvent.click(screen.getByText('Создать активность'));
    await waitFor(() => {
      expect(screen.getByText('Добавить активность', { selector: '[class*="MuiDialogTitle"]' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Создать новое упражнение'));
    await waitFor(() => {
      expect(screen.getByLabelText(/Базовые баллы/i)).toBeInTheDocument();
    });
    const basePointsInput = screen.getByRole('spinbutton', { name: /баллы/i });
    fireEvent.change(basePointsInput, { target: { value: '-5' } });
    const saveButton = screen.getByRole('button', { name: 'Создать и перейти к вопросам' });
    expect(saveButton).toBeDisabled();
  });

  it('allows clearing basePoints to empty string (no snap-back to previous value)', async () => {
    vi.mocked(activitiesApi.listByLesson).mockResolvedValue([]);
    render(<LessonActivitiesWorkspace lessonId={10} />, { wrapper });
    fireEvent.click(screen.getByText('Создать активность'));
    await waitFor(() => {
      expect(screen.getByText('Добавить активность', { selector: '[class*="MuiDialogTitle"]' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Создать новое упражнение'));
    await waitFor(() => {
      expect(screen.getByLabelText(/Базовые баллы/i)).toBeInTheDocument();
    });
    const basePointsInput = screen.getByRole('spinbutton', { name: /баллы/i }) as HTMLInputElement;
    expect(basePointsInput.value).toBe('10');
    // Clear the field: previously onChange clamped empty input to 1, preventing deletion.
    fireEvent.change(basePointsInput, { target: { value: '' } });
    expect(basePointsInput.value).toBe('');
    // Type a new value from scratch: no interference from residual state.
    fireEvent.change(basePointsInput, { target: { value: '25' } });
    expect(basePointsInput.value).toBe('25');
  });

  it('normalizes empty basePoints to 1 on blur (min-1 rule at edit completion)', async () => {
    vi.mocked(activitiesApi.listByLesson).mockResolvedValue([]);
    render(<LessonActivitiesWorkspace lessonId={10} />, { wrapper });
    fireEvent.click(screen.getByText('Создать активность'));
    await waitFor(() => {
      expect(screen.getByText('Добавить активность', { selector: '[class*="MuiDialogTitle"]' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Создать новое упражнение'));
    await waitFor(() => {
      expect(screen.getByLabelText(/Базовые баллы/i)).toBeInTheDocument();
    });
    const basePointsInput = screen.getByRole('spinbutton', { name: /баллы/i }) as HTMLInputElement;
    fireEvent.change(basePointsInput, { target: { value: '' } });
    fireEvent.blur(basePointsInput);
    expect(basePointsInput.value).toBe('1');
  });

  it('normalizes fractional basePoints to integer on blur', async () => {
    vi.mocked(activitiesApi.listByLesson).mockResolvedValue([]);
    render(<LessonActivitiesWorkspace lessonId={10} />, { wrapper });
    fireEvent.click(screen.getByText('Создать активность'));
    await waitFor(() => {
      expect(screen.getByText('Добавить активность', { selector: '[class*="MuiDialogTitle"]' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Создать новое упражнение'));
    await waitFor(() => {
      expect(screen.getByLabelText(/Базовые баллы/i)).toBeInTheDocument();
    });
    const basePointsInput = screen.getByRole('spinbutton', { name: /баллы/i }) as HTMLInputElement;
    fireEvent.change(basePointsInput, { target: { value: '7.6' } });
    fireEvent.blur(basePointsInput);
    expect(basePointsInput.value).toBe('7');
  });

  it('does not send code or sortOrder in create request', async () => {
    vi.mocked(activitiesApi.listByLesson).mockResolvedValue([]);
    vi.mocked(exercisesApi.create).mockResolvedValue(CREATED_EXERCISE);
    vi.mocked(activitiesApi.create).mockResolvedValue({
      id: 1,
      lessonId: 10,
      code: 'ACT-000001',
      title: 'Test',
      description: null,
      activityType: 'TASK',
      difficulty: 'MEDIUM',
      basePoints: 10,
      sortOrder: 1,
      createdAt: '2025-01-01T00:00:00Z',
      updatedAt: '2025-01-01T00:00:00Z',
      version: 1,
      questionCount: 0,
    });
    render(<LessonActivitiesWorkspace lessonId={10} />, { wrapper });
    fireEvent.click(screen.getByText('Создать активность'));
    await waitFor(() => {
      expect(screen.getByText('Добавить активность', { selector: '[class*="MuiDialogTitle"]' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Создать новое упражнение'));
    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: /название/i })).toBeInTheDocument();
    });
    const titleInput = screen.getByRole('textbox', { name: /название/i });
    fireEvent.change(titleInput, { target: { value: 'Test' } });
    fireEvent.click(screen.getByRole('button', { name: 'Создать и перейти к вопросам' }));
    await waitFor(() => {
      // Пейлоад строит mapExerciseToActivityPayload (exerciseId/estimatedTimeMinutes
      // добавляются маппером), поэтому проверяем вхождение + отсутствие code/sortOrder.
      expect(activitiesApi.create).toHaveBeenCalledWith(10, expect.objectContaining({
        title: 'Test',
        description: null,
        activityType: 'TASK',
        difficulty: 'MEDIUM',
        basePoints: 10,
      }));
    });
    const callArgs = vi.mocked(activitiesApi.create).mock.calls[0][1];
    expect(callArgs).not.toHaveProperty('code');
    expect(callArgs).not.toHaveProperty('sortOrder');
  });

  it('sends difficulty and basePoints in create request', async () => {
    vi.mocked(activitiesApi.listByLesson).mockResolvedValue([]);
    vi.mocked(exercisesApi.create).mockResolvedValue(CREATED_EXERCISE);
    vi.mocked(activitiesApi.create).mockResolvedValue({
      id: 1,
      lessonId: 10,
      code: 'ACT-000001',
      title: 'Test',
      description: null,
      activityType: 'TASK',
      difficulty: 'MEDIUM',
      basePoints: 10,
      sortOrder: 1,
      createdAt: '2025-01-01T00:00:00Z',
      updatedAt: '2025-01-01T00:00:00Z',
      version: 1,
      questionCount: 0,
    });
    render(<LessonActivitiesWorkspace lessonId={10} />, { wrapper });
    fireEvent.click(screen.getByText('Создать активность'));
    await waitFor(() => {
      expect(screen.getByText('Добавить активность', { selector: '[class*="MuiDialogTitle"]' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Создать новое упражнение'));
    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: /название/i })).toBeInTheDocument();
    });
    const titleInput = screen.getByRole('textbox', { name: /название/i });
    fireEvent.change(titleInput, { target: { value: 'Test' } });
    fireEvent.click(screen.getByRole('button', { name: 'Создать и перейти к вопросам' }));
    await waitFor(() => {
      expect(activitiesApi.create).toHaveBeenCalledWith(10, expect.objectContaining({
        difficulty: 'MEDIUM',
        basePoints: 10,
      }));
    });
  });

  it('displays Russian label for activity type in activity list', async () => {
    vi.mocked(activitiesApi.listByLesson).mockResolvedValue(MOCK_ACTIVITIES);
    render(<LessonActivitiesWorkspace lessonId={10} />, { wrapper });
    await waitFor(() => {
      expect(screen.getByText('Сложение чисел')).toBeInTheDocument();
    });
    const chips = screen.getAllByText('Задание');
    expect(chips.length).toBe(3);
    expect(screen.queryByText('TASK')).not.toBeInTheDocument();
  });

  it('displays Russian labels in activity type select dropdown', async () => {
    vi.mocked(activitiesApi.listByLesson).mockResolvedValue([]);
    render(<LessonActivitiesWorkspace lessonId={10} />, { wrapper });
    fireEvent.click(screen.getByText('Создать активность'));
    await waitFor(() => {
      expect(screen.getByText('Добавить активность', { selector: '[class*="MuiDialogTitle"]' })).toBeInTheDocument();
    });
    const typeSelect = screen.getByLabelText('Тип');
    fireEvent.mouseDown(typeSelect);
    await waitFor(() => {
      // Диалог создаёт упражнение: опции — типы упражнений (EXERCISE_TYPE_OPTIONS),
      // а не каталог типов активностей.
      expect(screen.getAllByText('Тест').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('Задание').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('Карточки').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('Игра').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('Симуляция').length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.queryByText('QUIZ')).not.toBeInTheDocument();
    expect(screen.queryByText('MEDIA')).not.toBeInTheDocument();
    expect(screen.queryByText('ASSIGNMENT')).not.toBeInTheDocument();
  });

  it('sends enum value TASK when "Задание" is selected', async () => {
    vi.mocked(activitiesApi.listByLesson).mockResolvedValue([]);
    vi.mocked(exercisesApi.create).mockResolvedValue(CREATED_EXERCISE);
    vi.mocked(activitiesApi.create).mockResolvedValue({
      id: 1,
      lessonId: 10,
      code: 'ACT-000001',
      title: 'Test',
      description: null,
      activityType: 'TASK',
      difficulty: 'MEDIUM',
      basePoints: 10,
      sortOrder: 1,
      createdAt: '2025-01-01T00:00:00Z',
      updatedAt: '2025-01-01T00:00:00Z',
      version: 1,
      questionCount: 0,
    });
    render(<LessonActivitiesWorkspace lessonId={10} />, { wrapper });
    fireEvent.click(screen.getByText('Создать активность'));
    await waitFor(() => {
      expect(screen.getByText('Добавить активность', { selector: '[class*="MuiDialogTitle"]' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Создать новое упражнение'));
    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: /название/i })).toBeInTheDocument();
    });
    const titleInput = screen.getByRole('textbox', { name: /название/i });
    fireEvent.change(titleInput, { target: { value: 'Test' } });
    const typeSelect = screen.getByLabelText('Тип');
    fireEvent.mouseDown(typeSelect);
    await waitFor(() => {
      expect(screen.getAllByText('Задание').length).toBeGreaterThanOrEqual(1);
    });
    fireEvent.click(screen.getByRole('option', { name: 'Задание' }));
    fireEvent.click(screen.getByRole('button', { name: 'Создать и перейти к вопросам' }));
    await waitFor(() => {
      expect(activitiesApi.create).toHaveBeenCalledWith(10, expect.objectContaining({
        activityType: 'TASK',
      }));
    });
  });

  it('sends enum value QUIZ when "Тест" is selected', async () => {
    vi.mocked(activitiesApi.listByLesson).mockResolvedValue([]);
    vi.mocked(exercisesApi.create).mockResolvedValue({ ...CREATED_EXERCISE, exerciseType: 'QUIZ' });
    vi.mocked(activitiesApi.create).mockResolvedValue({
      id: 1,
      lessonId: 10,
      code: 'ACT-000001',
      title: 'Test',
      description: null,
      activityType: 'QUIZ',
      difficulty: 'MEDIUM',
      basePoints: 10,
      sortOrder: 1,
      createdAt: '2025-01-01T00:00:00Z',
      updatedAt: '2025-01-01T00:00:00Z',
      version: 1,
      questionCount: 0,
    });
    render(<LessonActivitiesWorkspace lessonId={10} />, { wrapper });
    fireEvent.click(screen.getByText('Создать активность'));
    await waitFor(() => {
      expect(screen.getByText('Добавить активность', { selector: '[class*="MuiDialogTitle"]' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Создать новое упражнение'));
    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: /название/i })).toBeInTheDocument();
    });
    const titleInput = screen.getByRole('textbox', { name: /название/i });
    fireEvent.change(titleInput, { target: { value: 'Test' } });
    const typeSelect = screen.getByLabelText('Тип');
    fireEvent.mouseDown(typeSelect);
    await waitFor(() => {
      expect(screen.getAllByText('Тест').length).toBeGreaterThanOrEqual(1);
    });
    fireEvent.click(screen.getByRole('option', { name: 'Тест' }));
    fireEvent.click(screen.getByRole('button', { name: 'Создать и перейти к вопросам' }));
    await waitFor(() => {
      expect(activitiesApi.create).toHaveBeenCalledWith(10, expect.objectContaining({
        activityType: 'QUIZ',
      }));
    });
  });

  it('shows segmented control for creation mode', async () => {
    vi.mocked(activitiesApi.listByLesson).mockResolvedValue([]);
    render(<LessonActivitiesWorkspace lessonId={10} />, { wrapper });
    fireEvent.click(screen.getByText('Создать активность'));
    await waitFor(() => {
      expect(screen.getByText('Создать новое упражнение')).toBeInTheDocument();
      expect(screen.getByText('Из библиотеки')).toBeInTheDocument();
    });
  });

  it('switches to library mode and shows search field', async () => {
    vi.mocked(activitiesApi.listByLesson).mockResolvedValue([]);
    vi.mocked(exercisesApi.list).mockResolvedValue({
      content: [],
      totalElements: 0,
      totalPages: 0,
      page: 0,
      size: 20,
    });
    render(<LessonActivitiesWorkspace lessonId={10} />, { wrapper });
    fireEvent.click(screen.getByText('Создать активность'));
    await waitFor(() => {
      expect(screen.getByText('Из библиотеки')).toBeInTheDocument();
    });
    await waitFor(() => {
      expect(screen.getByPlaceholderText('Поиск упражнений...')).toBeInTheDocument();
    });
  });

  it('disables add button when no exercise is selected in library mode', async () => {
    vi.mocked(activitiesApi.listByLesson).mockResolvedValue([]);
    vi.mocked(exercisesApi.list).mockResolvedValue({
      content: [],
      totalElements: 0,
      totalPages: 0,
      page: 0,
      size: 20,
    });
    render(<LessonActivitiesWorkspace lessonId={10} />, { wrapper });
    fireEvent.click(screen.getByText('Создать активность'));
    await waitFor(() => {
      expect(screen.getByText('Из библиотеки')).toBeInTheDocument();
    });
    await waitFor(() => {
      expect(screen.getByText('Добавить в урок')).toBeInTheDocument();
    });
    const addButton = screen.getByText('Добавить в урок');
    expect(addButton).toBeDisabled();
  });

  it('enables add button for an exercise with questions without selecting a question', async () => {
    // handleAddFromLibrary создаёт Activity для целого упражнения и игнорирует
    // selectedQuestionId (у backend ActivityCreateRequest нет поля вопроса),
    // поэтому наличие вопросов не должно блокировать кнопку «Добавить в урок».
    const exerciseWithQuestions: Exercise = {
      ...CREATED_EXERCISE,
      id: 26,
      code: 'EX-000026',
      title: 'Повторение Present Simple',
      status: 'PUBLISHED',
      questionsCount: 3,
    };
    questionsHarness.questions = [
      { id: 'q-1', currentVersion: null, publishedVersion: null },
    ];
    vi.mocked(activitiesApi.listByLesson).mockResolvedValue([]);
    vi.mocked(exercisesApi.list).mockResolvedValue({
      content: [exerciseWithQuestions],
      totalElements: 1,
      totalPages: 1,
      page: 0,
      size: 20,
    });
    render(<LessonActivitiesWorkspace lessonId={10} />, { wrapper });
    fireEvent.click(screen.getByText('Создать активность'));
    await waitFor(() => {
      expect(screen.getByText('Повторение Present Simple')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Повторение Present Simple'));
    const addButton = await waitFor(() => {
      const button = screen.getByText('Добавить в урок');
      expect(button).toBeEnabled();
      return button;
    });
    expect(addButton).toBeEnabled();
  });

  it('adds the whole exercise without sending any question reference', async () => {
    const exerciseWithQuestions: Exercise = {
      ...CREATED_EXERCISE,
      id: 26,
      code: 'EX-000026',
      title: 'Повторение Present Simple',
      status: 'PUBLISHED',
      questionsCount: 3,
    };
    questionsHarness.questions = [
      { id: 'q-1', currentVersion: null, publishedVersion: null },
    ];
    vi.mocked(activitiesApi.listByLesson).mockResolvedValue([]);
    vi.mocked(exercisesApi.list).mockResolvedValue({
      content: [exerciseWithQuestions],
      totalElements: 1,
      totalPages: 1,
      page: 0,
      size: 20,
    });
    vi.mocked(activitiesApi.create).mockResolvedValue({
      id: 5,
      lessonId: 10,
      code: 'ACT-000005',
      title: 'Повторение Present Simple',
      description: null,
      activityType: 'TASK',
      difficulty: 'MEDIUM',
      basePoints: 10,
      sortOrder: 1,
      createdAt: '2025-01-01T00:00:00Z',
      updatedAt: '2025-01-01T00:00:00Z',
      version: 1,
      questionCount: 0,
    });
    render(<LessonActivitiesWorkspace lessonId={10} />, { wrapper });
    fireEvent.click(screen.getByText('Создать активность'));
    await waitFor(() => {
      expect(screen.getByText('Повторение Present Simple')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Повторение Present Simple'));
    const addButton = await waitFor(() => {
      const button = screen.getByText('Добавить в урок');
      expect(button).toBeEnabled();
      return button;
    });
    fireEvent.click(addButton);
    await waitFor(() => {
      expect(activitiesApi.create).toHaveBeenCalledWith(
        10,
        expect.objectContaining({ exerciseId: 26 }),
      );
    });
    const payload = vi.mocked(activitiesApi.create).mock.calls[0][1];
    expect(payload).not.toHaveProperty('questionId');
    expect(payload).not.toHaveProperty('question');
  });
});
