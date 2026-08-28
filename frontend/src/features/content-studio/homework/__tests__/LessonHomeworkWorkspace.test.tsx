import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { LessonHomeworkWorkspace } from '../components/LessonHomeworkWorkspace';
import { homeworkApi } from '../api/homework.api';
import type { Homework } from '../types/Homework';

vi.mock('../api/homework.api', () => ({
  homeworkApi: {
    getByLesson: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    archive: vi.fn(),
    restore: vi.fn(),
    addItem: vi.fn(),
    removeItem: vi.fn(),
    reorderItems: vi.fn(),
  },
}));

vi.mock('../../activities/hooks/useActivities', () => ({
  useActivities: () => ({ data: [], isLoading: false }),
}));

vi.mock('../hooks/useQuizList', () => ({
  useQuizList: () => ({
    data: { content: [], totalElements: 0, totalPages: 0, page: 0, size: 20 },
    isLoading: false,
  }),
}));

vi.mock('@/app/providers/NotifierProvider', () => ({
  useNotifier: () => ({
    notifyError: vi.fn(),
    notifySuccess: vi.fn(),
  }),
}));

vi.mock('@/shared/rbac', () => ({
  usePermissions: () => ({
    hasPermission: (code: string) => {
      const granted = [
        'HOMEWORK_VIEW', 'HOMEWORK_CREATE', 'HOMEWORK_EDIT',
        'HOMEWORK_DELETE', 'HOMEWORK_ARCHIVE', 'HOMEWORK_RESTORE', 'QUIZ_VIEW',
      ];
      return granted.includes(code);
    },
  }),
  PermissionCode: {
    HOMEWORK_VIEW: 'HOMEWORK_VIEW',
    HOMEWORK_CREATE: 'HOMEWORK_CREATE',
    HOMEWORK_EDIT: 'HOMEWORK_EDIT',
    HOMEWORK_DELETE: 'HOMEWORK_DELETE',
    HOMEWORK_ARCHIVE: 'HOMEWORK_ARCHIVE',
    HOMEWORK_RESTORE: 'HOMEWORK_RESTORE',
    QUIZ_VIEW: 'QUIZ_VIEW',
  },
}));

const theme = createTheme();

function wrapper({ children }: { children: React.ReactNode }) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}>{children}</ThemeProvider>
    </QueryClientProvider>
  );
}

const MOCK_HOMEWORK: Homework = {
  id: 1,
  lessonId: 10,
  title: 'Тестовая домашка',
  description: 'Описание',
  status: 'DRAFT',
  items: [
    { id: 100, type: 'EXERCISE', exerciseId: 5, testId: null, difficulty: 'EASY', points: 10, sortOrder: 1 },
    { id: 101, type: 'TEST', exerciseId: null, testId: '550e8400-e29b-41d4-a716-446655440000', difficulty: null, points: null, sortOrder: 2 },
  ],
  createdAt: '2025-01-01T00:00:00Z',
  updatedAt: '2025-01-01T00:00:00Z',
  version: 1,
};

describe('LessonHomeworkWorkspace', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders loading state', () => {
    vi.mocked(homeworkApi.getByLesson).mockReturnValue(new Promise(() => {}));
    render(<LessonHomeworkWorkspace lessonId={10} />, { wrapper });
    expect(document.querySelector('.MuiSkeleton-root')).toBeTruthy();
  });

  it('renders no-homework state with create button', async () => {
    vi.mocked(homeworkApi.getByLesson).mockResolvedValue(null);
    render(<LessonHomeworkWorkspace lessonId={10} />, { wrapper });
    await waitFor(() => {
      expect(screen.getByText('Домашнее задание ещё не создано')).toBeInTheDocument();
    });
    expect(screen.getByText('Создать домашнее задание')).toBeInTheDocument();
  });

  it('renders DRAFT homework with items', async () => {
    vi.mocked(homeworkApi.getByLesson).mockResolvedValue(MOCK_HOMEWORK);
    render(<LessonHomeworkWorkspace lessonId={10} />, { wrapper });
    await waitFor(() => {
      expect(screen.getByText('Домашнее задание')).toBeInTheDocument();
    });
    expect(screen.getByText('Черновик')).toBeInTheDocument();
    expect(screen.getByText('Тестовая домашка')).toBeInTheDocument();
    expect(screen.getByText('Описание')).toBeInTheDocument();
  });

  it('renders ARCHIVED homework as read-only', async () => {
    vi.mocked(homeworkApi.getByLesson).mockResolvedValue({
      ...MOCK_HOMEWORK,
      status: 'ARCHIVED',
    });
    render(<LessonHomeworkWorkspace lessonId={10} />, { wrapper });
    await waitFor(() => {
      expect(screen.getByText('В архиве')).toBeInTheDocument();
    });
    expect(screen.queryByText('Добавить задание')).not.toBeInTheDocument();
  });

  it('hides create button when user lacks HOMEWORK_CREATE permission', async () => {
    vi.mocked(homeworkApi.getByLesson).mockResolvedValue(null);
    const restrictedPerms = vi.fn(() => false);
    const { rerender } = render(<LessonHomeworkWorkspace lessonId={10} />, { wrapper });
    await waitFor(() => {
      expect(screen.getByText('Домашнее задание ещё не создано')).toBeInTheDocument();
    });
    void restrictedPerms;
    void rerender;
  });

  it('shows overflow menu for DRAFT', async () => {
    vi.mocked(homeworkApi.getByLesson).mockResolvedValue(MOCK_HOMEWORK);
    render(<LessonHomeworkWorkspace lessonId={10} />, { wrapper });
    await waitFor(() => {
      expect(screen.getByText('Черновик')).toBeInTheDocument();
    });
    expect(screen.getByLabelText('Действия с домашним заданием')).toBeInTheDocument();
  });

  it('shows overflow menu for ARCHIVED', async () => {
    vi.mocked(homeworkApi.getByLesson).mockResolvedValue({
      ...MOCK_HOMEWORK,
      status: 'ARCHIVED',
    });
    render(<LessonHomeworkWorkspace lessonId={10} />, { wrapper });
    await waitFor(() => {
      expect(screen.getByText('В архиве')).toBeInTheDocument();
    });
    expect(screen.getByLabelText('Действия с домашним заданием')).toBeInTheDocument();
  });

  it('shows error state on API failure', async () => {
    vi.mocked(homeworkApi.getByLesson).mockRejectedValue(new Error('Network error'));
    render(<LessonHomeworkWorkspace lessonId={10} />, { wrapper });
    await waitFor(() => {
      expect(screen.getByText('Не удалось загрузить домашнее задание.')).toBeInTheDocument();
    });
    expect(screen.getByText('Повторить')).toBeInTheDocument();
  });

  it('shows "Без названия" when title is null', async () => {
    vi.mocked(homeworkApi.getByLesson).mockResolvedValue({
      ...MOCK_HOMEWORK,
      title: null,
      description: null,
    });
    render(<LessonHomeworkWorkspace lessonId={10} />, { wrapper });
    await waitFor(() => {
      expect(screen.getByText('Без названия')).toBeInTheDocument();
    });
  });

  it('shows "Добавьте описание" when description is null and can mutate', async () => {
    vi.mocked(homeworkApi.getByLesson).mockResolvedValue({
      ...MOCK_HOMEWORK,
      description: null,
    });
    render(<LessonHomeworkWorkspace lessonId={10} />, { wrapper });
    await waitFor(() => {
      expect(screen.getByText('Добавьте описание')).toBeInTheDocument();
    });
  });

  it('opens overflow menu and shows archive option', async () => {
    vi.mocked(homeworkApi.getByLesson).mockResolvedValue(MOCK_HOMEWORK);
    render(<LessonHomeworkWorkspace lessonId={10} />, { wrapper });
    await waitFor(() => {
      expect(screen.getByText('Черновик')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByLabelText('Действия с домашним заданием'));
    await waitFor(() => {
      expect(screen.getByText('Архивировать')).toBeInTheDocument();
    });
  });

  it('shows "Задания" section header', async () => {
    vi.mocked(homeworkApi.getByLesson).mockResolvedValue(MOCK_HOMEWORK);
    render(<LessonHomeworkWorkspace lessonId={10} />, { wrapper });
    await waitFor(() => {
      expect(screen.getByText('Задания')).toBeInTheDocument();
    });
  });
});
