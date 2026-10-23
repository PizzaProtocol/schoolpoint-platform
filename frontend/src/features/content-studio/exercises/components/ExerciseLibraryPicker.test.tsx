import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { BrowserRouter } from 'react-router-dom';
import { ExerciseLibraryPicker } from './ExerciseLibraryPicker';
import type { Exercise } from '../types/Exercise';

const hooksHarness = vi.hoisted(() => ({
  calls: [] as unknown[][],
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  result: null as any,
}));

vi.mock('../hooks/useExercises', () => ({
  useExercises: (...args: unknown[]) => {
    hooksHarness.calls.push(args);
    return hooksHarness.result;
  },
}));

vi.mock('../../questions/hooks/useQuestions', () => ({
  useQuestionsByExercise: () => ({ data: [], isLoading: false, error: null }),
}));

// Сценарий из отчёта: упражнение 26 «Повторение Present Simple»
// (тип TASK = «Задание», статус PUBLISHED) должно находиться в селекторе
// библиотеки при добавлении в урок.
const EXERCISE_26: Exercise = {
  id: 26,
  code: 'EX-000026',
  title: 'Повторение Present Simple',
  description: 'Упражнение на повторение Present Simple',
  exerciseType: 'TASK',
  basePoints: 10,
  estimatedTimeMinutes: 15,
  status: 'PUBLISHED',
  topicId: 834,
  schoolId: 1,
  subjectId: null,
  purpose: null,
  language: null,
  visibilityScope: 'SCHOOL',
  usageCount: 0,
  questionsCount: 3,
  totalPoints: 30,
  averageDifficultyLevel: null,
  gradeIds: [],
  topicIds: [834],
  tagIds: [],
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  version: 1,
};

const OTHER_EXERCISE: Exercise = {
  ...EXERCISE_26,
  id: 27,
  code: 'EX-000027',
  title: 'Другое упражнение',
};

function pageResponse(content: Exercise[]) {
  return {
    content,
    totalElements: content.length,
    totalPages: 1,
    page: 0,
    size: 20,
  };
}

const theme = createTheme();

function wrapper({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider theme={theme}>
      <BrowserRouter>{children}</BrowserRouter>
    </ThemeProvider>
  );
}

const defaultProps = {
  open: true,
  selectedExercise: null,
  onSelect: vi.fn(),
};

describe('ExerciseLibraryPicker', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hooksHarness.calls = [];
    hooksHarness.result = {
      data: pageResponse([]),
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
  });

  it('запрашивает библиотеку со статусом PUBLISHED и показывает упражнение 26', async () => {
    hooksHarness.result = {
      data: pageResponse([EXERCISE_26]),
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    render(<ExerciseLibraryPicker {...defaultProps} />, { wrapper });

    await waitFor(() => {
      expect(screen.getByText('Повторение Present Simple')).toBeInTheDocument();
    });
    expect(hooksHarness.calls[0][0]).toEqual({ search: undefined, status: 'PUBLISHED' });
  });

  it('выбирает упражнение 26 по клику', async () => {
    const onSelect = vi.fn();
    hooksHarness.result = {
      data: pageResponse([EXERCISE_26]),
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    render(<ExerciseLibraryPicker {...defaultProps} onSelect={onSelect} />, { wrapper });

    await waitFor(() => {
      expect(screen.getByText('Повторение Present Simple')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Повторение Present Simple'));
    expect(onSelect).toHaveBeenCalledWith(EXERCISE_26);
  });

  it('ошибка загрузки показывается как ошибка, а не как пустой список', async () => {
    const refetch = vi.fn();
    hooksHarness.result = {
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error('Network error'),
      refetch,
    };
    render(<ExerciseLibraryPicker {...defaultProps} />, { wrapper });

    await waitFor(() => {
      expect(
        screen.getByText('Не удалось загрузить упражнения из библиотеки.'),
      ).toBeInTheDocument();
    });
    expect(screen.queryByText('Нет доступных упражнений')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Повторить'));
    expect(refetch).toHaveBeenCalled();
  });

  it('пустое состояние только при действительно пустом результате', async () => {
    render(<ExerciseLibraryPicker {...defaultProps} />, { wrapper });

    await waitFor(() => {
      expect(screen.getByText('Нет доступных упражнений')).toBeInTheDocument();
    });
    expect(
      screen.getByText('В урок можно добавить только опубликованные упражнения из библиотеки.'),
    ).toBeInTheDocument();
  });

  it('скрывает уже добавленные в урок упражнения', async () => {
    hooksHarness.result = {
      data: pageResponse([EXERCISE_26, OTHER_EXERCISE]),
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    render(
      <ExerciseLibraryPicker {...defaultProps} existingExerciseIds={new Set([26])} />,
      { wrapper },
    );

    await waitFor(() => {
      expect(screen.getByText('Другое упражнение')).toBeInTheDocument();
    });
    expect(screen.queryByText('Повторение Present Simple')).not.toBeInTheDocument();
  });

  it('поиск без совпадений показывает поисковое пустое состояние', async () => {
    render(<ExerciseLibraryPicker {...defaultProps} />, { wrapper });

    fireEvent.change(screen.getByPlaceholderText('Поиск упражнений...'), {
      target: { value: 'несуществующее название' },
    });

    await waitFor(() => {
      expect(
        screen.getByText('По вашему запросу ничего не найдено. Измените поисковый запрос.'),
      ).toBeInTheDocument();
    });
  });
});
