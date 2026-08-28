import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AddHomeworkItemDialog } from '../components/AddHomeworkItemDialog';

vi.mock('../../activities/hooks/useActivities', () => ({
  useActivities: (lessonId: number | null) => ({
    data: lessonId ? [
      { id: 1, title: 'Сложение чисел', description: 'Упражнение по математике', activityType: 'EXERCISE' },
      { id: 2, title: 'Вычитание чисел', description: null, activityType: 'EXERCISE' },
      { id: 3, title: 'Умножение', description: 'Продвинутое', activityType: 'EXERCISE' },
    ] : [],
    isLoading: false,
  }),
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
      <ThemeProvider theme={theme}>{children}</ThemeProvider>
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
    expect(screen.getByText('Выберите упражнение')).toBeInTheDocument();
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
    const radio = screen.getByRole('radio', { name: /Сложение чисел/i });
    fireEvent.click(radio);
    expect(radio).toBeChecked();
  });

  it('calls onConfirm with exercise when confirmed', async () => {
    const onConfirm = vi.fn();
    render(<AddHomeworkItemDialog {...defaultProps} onConfirm={onConfirm} />, { wrapper });
    await waitFor(() => {
      expect(screen.getByText('Сложение чисел')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('radio', { name: /Сложение чисел/i }));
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
    fireEvent.click(screen.getByRole('radio', { name: /Сложение чисел/i }));
    expect(screen.getByText('Добавить')).not.toBeDisabled();
  });

  it('disables submit during pending mutation', async () => {
    render(<AddHomeworkItemDialog {...defaultProps} isPending={true} />, { wrapper });
    await waitFor(() => {
      expect(screen.getByText('Сложение чисел')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('radio', { name: /Сложение чисел/i }));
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
      expect(screen.getByText('В этом уроке нет доступных упражнений.')).toBeInTheDocument();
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
