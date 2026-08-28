import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { TaskActivityEditor } from '../components/TaskActivityEditor';
import { questionsApi } from '../../questions/api/questions.api';
import type { QuestionResponse } from '../../questions/types/Question';

vi.mock('../../questions/api/questions.api', () => ({
  questionsApi: {
    listByActivity: vi.fn(),
    create: vi.fn(),
    updateVersion: vi.fn(),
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

const MOCK_EMPTY_QUESTIONS: QuestionResponse[] = [];

const MOCK_QUESTION_WITH_INPUT: QuestionResponse[] = [
  {
    id: 'q-001',
    createdBy: 1,
    activityId: 5,
    currentVersion: {
      id: 'qv-001',
      versionNumber: 1,
      title: 'Решение уравнения',
      questionText: 'Реши уравнение',
      explanation: 'Перенеси 5',
      questionType: 'INPUT',
      difficultyLevel: 2,
      points: 10,
      xpReward: null,
      status: 'DRAFT',
      contentScope: 'PRIVATE',
      subjectId: null,
      topicId: null,
      chapterId: null,
      version: 1,
      tags: [],
      options: [],
      content: {
        content: [
          { type: 'TEXT', value: 'x + 5 = 12\n\nОтвет: ' },
          { type: 'INPUT', id: 'input_1' },
        ],
        inputs: [
          { id: 'input_1', inputType: 'NUMBER', correctAnswers: ['7'], caseSensitive: false },
        ],
      },
      createdAt: '2025-01-01T00:00:00Z',
    },
    publishedVersion: null,
    snapshotId: null,
    createdAt: '2025-01-01T00:00:00Z',
    updatedAt: '2025-01-01T00:00:00Z',
    version: 1,
    versions: [],
  },
];

describe('TaskActivityEditor', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders dialog when opened', () => {
    render(
      <TaskActivityEditor
        open={true}
        lessonId={10}
        activityId={5}
        activityTitle="Решаем уравнение"
        onClose={vi.fn()}
      />,
      { wrapper },
    );
    expect(screen.getByText('Создать содержимое задания')).toBeInTheDocument();
  });

  it('shows create state when no questions exist', async () => {
    vi.mocked(questionsApi.listByActivity).mockResolvedValue(MOCK_EMPTY_QUESTIONS);
    render(
      <TaskActivityEditor
        open={true}
        lessonId={10}
        activityId={5}
        activityTitle="Решаем уравнение"
        onClose={vi.fn()}
      />,
      { wrapper },
    );
    await waitFor(() => {
      expect(screen.getByText('Создать содержимое задания')).toBeInTheDocument();
    });
    expect(screen.getByText('Создать')).toBeInTheDocument();
  });

  it('shows edit state when question exists', async () => {
    vi.mocked(questionsApi.listByActivity).mockResolvedValue(MOCK_QUESTION_WITH_INPUT);
    render(
      <TaskActivityEditor
        open={true}
        lessonId={10}
        activityId={5}
        activityTitle="Решаем уравнение"
        onClose={vi.fn()}
      />,
      { wrapper },
    );
    await waitFor(() => {
      expect(screen.getByText('Редактировать содержимое задания')).toBeInTheDocument();
    });
    expect(screen.getByText('Черновик')).toBeInTheDocument();
  });

  it('pre-fills form from existing question', async () => {
    vi.mocked(questionsApi.listByActivity).mockResolvedValue(MOCK_QUESTION_WITH_INPUT);
    render(
      <TaskActivityEditor
        open={true}
        lessonId={10}
        activityId={5}
        activityTitle="Решаем уравнение"
        onClose={vi.fn()}
      />,
      { wrapper },
    );
    await waitFor(() => {
      expect(screen.getByDisplayValue('Решение уравнения')).toBeInTheDocument();
    });
    expect(screen.getByDisplayValue('Реши уравнение')).toBeInTheDocument();
    expect(screen.getByDisplayValue('7')).toBeInTheDocument();
  });

  it('disables save when required fields are empty', async () => {
    vi.mocked(questionsApi.listByActivity).mockResolvedValue(MOCK_EMPTY_QUESTIONS);
    render(
      <TaskActivityEditor
        open={true}
        lessonId={10}
        activityId={5}
        activityTitle="Решаем уравнение"
        onClose={vi.fn()}
      />,
      { wrapper },
    );
    await waitFor(() => {
      expect(screen.getByText('Создать содержимое задания')).toBeInTheDocument();
    });
    const saveButton = screen.getByRole('button', { name: /Создать/i });
    expect(saveButton).toBeDisabled();
  });

  it('enables save when all required fields are filled', async () => {
    vi.mocked(questionsApi.listByActivity).mockResolvedValue(MOCK_EMPTY_QUESTIONS);
    render(
      <TaskActivityEditor
        open={true}
        lessonId={10}
        activityId={5}
        activityTitle="Решаем уравнение"
        onClose={vi.fn()}
      />,
      { wrapper },
    );
    await waitFor(() => {
      expect(screen.getByText('Создать содержимое задания')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByDisplayValue('Решаем уравнение'), { target: { value: 'Мой вопрос' } });
    fireEvent.change(screen.getByRole('textbox', { name: /текст задания/i }), { target: { value: 'Реши' } });
    fireEvent.change(screen.getByRole('textbox', { name: /правильный ответ/i }), { target: { value: '7' } });

    const saveButton = screen.getByRole('button', { name: /Создать/i });
    expect(saveButton).toBeEnabled();
  });

  it('sends correct payload on create', async () => {
    vi.mocked(questionsApi.listByActivity).mockResolvedValue(MOCK_EMPTY_QUESTIONS);
    const mockCreate = vi.mocked(questionsApi.create).mockResolvedValue({} as QuestionResponse);
    const onClose = vi.fn();

    render(
      <TaskActivityEditor
        open={true}
        lessonId={10}
        activityId={5}
        activityTitle="Решаем уравнение"
        onClose={onClose}
      />,
      { wrapper },
    );

    await waitFor(() => {
      expect(screen.getByText('Создать содержимое задания')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByRole('textbox', { name: /текст задания/i }), { target: { value: 'Реши уравнение' } });
    fireEvent.change(screen.getByRole('textbox', { name: /текст перед полем ответа/i }), { target: { value: 'x + 5 = 12. Ответ: ' } });
    fireEvent.change(screen.getByRole('textbox', { name: /правильный ответ/i }), { target: { value: '7' } });

    fireEvent.click(screen.getByRole('button', { name: /Создать/i }));

    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledWith(10, 5, expect.objectContaining({
        questionType: 'INPUT',
        content: expect.objectContaining({
          inputs: expect.arrayContaining([
            expect.objectContaining({ inputType: 'NUMBER', correctAnswers: ['7'] }),
          ]),
        }),
      }));
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('closes on cancel without saving', async () => {
    vi.mocked(questionsApi.listByActivity).mockResolvedValue(MOCK_EMPTY_QUESTIONS);
    const onClose = vi.fn();

    render(
      <TaskActivityEditor
        open={true}
        lessonId={10}
        activityId={5}
        activityTitle="Решаем уравнение"
        onClose={onClose}
      />,
      { wrapper },
    );

    await waitFor(() => {
      expect(screen.getByText('Создать содержимое задания')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Отмена/i }));
    expect(onClose).toHaveBeenCalled();
    expect(questionsApi.create).not.toHaveBeenCalled();
  });
});
