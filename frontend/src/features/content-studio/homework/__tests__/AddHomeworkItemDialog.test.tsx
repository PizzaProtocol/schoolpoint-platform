import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import { AddHomeworkItemDialog } from '../components/AddHomeworkItemDialog';

vi.mock('../../exercises/hooks/useExercises', () => ({
  useExercises: () => ({
    data: {
      content: [
        { id: 1, code: 'EX-001', title: 'Сложение чисел', description: 'Упражнение по математике', exerciseType: 'TASK', questionsCount: 1, estimatedTimeMinutes: 10 },
        { id: 2, code: 'EX-002', title: 'Вычитание чисел', description: null, exerciseType: 'TASK', questionsCount: 0, estimatedTimeMinutes: 5 },
        { id: 3, code: 'EX-003', title: 'Умножение', description: 'Продвинутое', exerciseType: 'TASK', questionsCount: 2, estimatedTimeMinutes: 15 },
      ],
      totalElements: 3,
      totalPages: 1,
      page: 0,
      size: 20,
    },
    isLoading: false,
  }),
  useCreateExercise: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock('../../questions/hooks/useQuestions', () => ({
  useQuestionsByExercise: () => ({ data: [], isLoading: false, error: null }),
  useQuestions: () => ({ data: [], isLoading: false }),
  useQuestion: () => ({ data: null, isLoading: false }),
}));

vi.mock('../hooks/useQuizList', () => ({
  useQuizList: (params?: { search?: string; size?: number }) => ({
    data: params ? {
      content: [
        { id: 'q1', title: 'Тест по алгебре', quizType: 'POLL', status: 'PUBLISHED', questionCount: 5, createdBy: 'admin', createdAt: '', updatedAt: '' },
        { id: 'q2', title: 'Тест по геометрии', quizType: 'QUIZ', status: 'DRAFT', questionCount: 3, createdBy: 'admin', createdAt: '', updatedAt: '' },
      ],
      totalElements: 2,
      totalPages: 1,
      page: 0,
      size: 20,
    } : undefined,
    isLoading: false,
    isError: false,
  }),
}));

const theme = createTheme();

function wrapper({ children }: { children: React.ReactNode }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}><BrowserRouter>{children}</BrowserRouter></ThemeProvider>
    </QueryClientProvider>
  );
}

const defaultProps = {
  open: true,
  lessonId: 10,
  existingItemIds: new Set<number>(),
  existingTestIds: new Set<string>(),
  canViewQuiz: true,
  isPending: false,
  onConfirm: vi.fn(),
  onCancel: vi.fn(),
};

describe('AddHomeworkItemDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders with exercise tab active', () => {
    render(<AddHomeworkItemDialog {...defaultProps} />, { wrapper });
    expect(screen.getByText('Добавить задание')).toBeInTheDocument();
    expect(screen.getByText('Упражнение')).toBeInTheDocument();
    expect(screen.getByText('Выберите упражнение из библиотеки')).toBeInTheDocument();
  });

  it('displays exercise list', async () => {
    render(<AddHomeworkItemDialog {...defaultProps} />, { wrapper });
    await waitFor(() => {
      expect(screen.getByText('Сложение чисел')).toBeInTheDocument();
    });
    expect(screen.getByText('Вычитание чисел')).toBeInTheDocument();
  });

  it('excludes already-added exercises', async () => {
    render(
      <AddHomeworkItemDialog
        {...defaultProps}
        existingItemIds={new Set([1])}
      />,
      { wrapper },
    );
    await waitFor(() => {
      expect(screen.queryByText('Сложение чисел')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Вычитание чисел')).toBeInTheDocument();
  });

  it('allows selecting an exercise', async () => {
    render(<AddHomeworkItemDialog {...defaultProps} />, { wrapper });
    await waitFor(() => {
      expect(screen.getByText('Сложение чисел')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Сложение чисел'));
    await waitFor(() => {
      expect(screen.getByText('Активность будет создана на основе этого упражнения.')).toBeInTheDocument();
    });
  });

  it('calls onConfirm with exercise when confirmed', async () => {
    const onConfirm = vi.fn();
    render(<AddHomeworkItemDialog {...defaultProps} onConfirm={onConfirm} />, { wrapper });
    await waitFor(() => {
      expect(screen.getByText('Сложение чисел')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Сложение чисел'));
    fireEvent.click(screen.getByText('Добавить'));
    expect(onConfirm).toHaveBeenCalledWith('EXERCISE', 1, null);
  });

  it('shows test tab when canViewQuiz=true', () => {
    render(<AddHomeworkItemDialog {...defaultProps} canViewQuiz={true} />, { wrapper });
    expect(screen.getByText('Тест')).toBeInTheDocument();
  });

  it('hides test tab when canViewQuiz=false', () => {
    render(<AddHomeworkItemDialog {...defaultProps} canViewQuiz={false} />, { wrapper });
    expect(screen.queryByRole('radio', { name: /Тест/i })).not.toBeInTheDocument();
  });

  it('switches to test tab and shows quiz list', async () => {
    render(<AddHomeworkItemDialog {...defaultProps} />, { wrapper });
    fireEvent.click(screen.getByRole('radio', { name: /Тест/i }));
    await waitFor(() => {
      expect(screen.getByText('Тест по алгебре')).toBeInTheDocument();
    });
    expect(screen.getByText('Тест по геометрии')).toBeInTheDocument();
  });

  it('excludes already-added quizzes', async () => {
    render(
      <AddHomeworkItemDialog
        {...defaultProps}
        existingTestIds={new Set(['q1'])}
      />,
      { wrapper },
    );
    fireEvent.click(screen.getByRole('radio', { name: /Тест/i }));
    await waitFor(() => {
      expect(screen.queryByText('Тест по алгебре')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Тест по геометрии')).toBeInTheDocument();
  });

  it('disables submit when nothing is selected', () => {
    render(<AddHomeworkItemDialog {...defaultProps} />, { wrapper });
    const submitBtn = screen.getByText('Добавить');
    expect(submitBtn).toBeDisabled();
  });

  it('enables submit when exercise is selected', async () => {
    render(<AddHomeworkItemDialog {...defaultProps} />, { wrapper });
    await waitFor(() => {
      expect(screen.getByText('Сложение чисел')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Сложение чисел'));
    expect(screen.getByText('Добавить')).not.toBeDisabled();
  });

  it('disables submit during pending mutation', async () => {
    render(<AddHomeworkItemDialog {...defaultProps} isPending={true} />, { wrapper });
    await waitFor(() => {
      expect(screen.getByText('Сложение чисел')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Сложение чисел'));
    expect(screen.getByText('Добавить')).toBeDisabled();
  });

  it('shows empty state when no exercises available', async () => {
    render(
      <AddHomeworkItemDialog
        {...defaultProps}
        existingItemIds={new Set([1, 2, 3])}
      />,
      { wrapper },
    );
    await waitFor(() => {
      expect(screen.getByText('Нет доступных упражнений')).toBeInTheDocument();
    });
  });

  it('calls onCancel when cancel clicked', () => {
    const onCancel = vi.fn();
    render(<AddHomeworkItemDialog {...defaultProps} onCancel={onCancel} />, { wrapper });
    fireEvent.click(screen.getByText('Отмена'));
    expect(onCancel).toHaveBeenCalled();
  });

  it('search input triggers filter behavior', async () => {
    render(<AddHomeworkItemDialog {...defaultProps} />, { wrapper });
    fireEvent.click(screen.getByRole('radio', { name: /Тест/i }));
    await waitFor(() => {
      expect(screen.getByText('Тест по алгебре')).toBeInTheDocument();
    });
    const searchInput = screen.getByPlaceholderText('Поиск теста...');
    fireEvent.change(searchInput, { target: { value: 'алг' } });
    expect(searchInput).toHaveValue('алг');
  });
});
