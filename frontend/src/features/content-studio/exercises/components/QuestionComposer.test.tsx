import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { QuestionComposer } from './QuestionComposer';

const mockGetQuestion = vi.fn();
const mockCreateQuestion = vi.fn();
const mockUpdateQuestion = vi.fn();

const numberQuestion = {
  id: 'q1',
  currentVersion: {
    id: 'v1',
    title: 'Test Question',
    questionType: 'NUMBER',
    questionText: '14 − x = 7',
    explanation: '',
    points: 10,
    difficultyLevel: 3,
    status: 'DRAFT',
    version: 1,
    content: {
      blocks: [
        { id: 'b1', type: 'math', latex: '14 - x = 7' },
      ],
      inputs: [],
    },
    options: [],
  },
};

vi.mock('../../questions/hooks/useQuestions', () => ({
  useQuestion: (id: string | null) => {
    if (!id) return { data: null, isLoading: false };
    return { data: mockGetQuestion(id), isLoading: false };
  },
  useCreateQuestion: () => ({
    mutateAsync: (...args: unknown[]) => mockCreateQuestion(...args),
    isPending: false,
  }),
  useUpdateQuestion: () => ({
    mutateAsync: (...args: unknown[]) => mockUpdateQuestion(...args),
    isPending: false,
  }),
}));

vi.mock('../../../task-editor/components/ExplanationEditor', () => ({
  ExplanationEditor: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
    <textarea data-testid="explanation-editor" value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));

vi.mock('../../../lesson-editor/blocks/math/MathBlock', () => ({
  EquationPreview: ({ latex }: { latex: string }) => <span data-testid="equation-preview">{latex}</span>,
}));

vi.mock('../../../lesson-editor/blocks/math/renderLatex', () => ({
  renderLatex: (latex: string) => `<span>${latex}</span>`,
}));

vi.mock('katex', () => ({
  default: { renderToString: (s: string) => `<span>${s}</span>` },
  renderToString: (s: string) => `<span>${s}</span>`,
}));

vi.mock('katex/dist/katex.min.css', () => ({}));

function renderInRouter(ui: React.ReactElement) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [{ path: '/content/exercises/:exerciseId/edit', element: ui }],
    { initialEntries: ['/content/exercises/42/edit'] },
  );
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={createTheme()}>
        <RouterProvider router={router} />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('QuestionComposer', () => {
  const defaultProps = {
    open: true,
    exerciseId: 42,
    questionId: null,
    onClose: vi.fn(),
  };

  describe('Math toolbar', () => {
    it('renders all primary math symbol buttons for NUMBER type', async () => {
      mockGetQuestion.mockReturnValue(numberQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q1" />);

      const expectedLabels = [
        'Сложение', 'Вычитание', 'Умножение', 'Деление',
        'Равно', 'Не равно', 'Плюс-минус', 'Корень',
        'Квадрат числа', 'Степень', 'Дробь', 'Скобки',
      ];
      for (const label of expectedLabels) {
        await waitFor(() => {
          expect(screen.getByLabelText(label)).toBeInTheDocument();
        });
      }
    });

    it('renders overflow menu button for NUMBER type', async () => {
      mockGetQuestion.mockReturnValue(numberQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q1" />);
      await waitFor(() => {
        expect(screen.getByLabelText('Ещё символы')).toBeInTheDocument();
      });
    });

    it('does not render math toolbar for SINGLE_CHOICE type', () => {
      renderInRouter(<QuestionComposer {...defaultProps} />);
      expect(screen.queryByLabelText('Сложение')).not.toBeInTheDocument();
    });
  });

  describe('Back button', () => {
    it('renders back button in header', () => {
      renderInRouter(<QuestionComposer {...defaultProps} />);
      expect(screen.getByRole('button', { name: 'Назад' })).toBeInTheDocument();
    });

    it('calls onClose directly when no changes (not dirty)', async () => {
      const onClose = vi.fn();
      const user = userEvent.setup();
      renderInRouter(<QuestionComposer {...defaultProps} onClose={onClose} />);

      await user.click(screen.getByRole('button', { name: 'Назад' }));
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('shows exit dialog when dirty and back is clicked', async () => {
      const user = userEvent.setup();
      renderInRouter(<QuestionComposer {...defaultProps} />);

      // Make the form dirty by changing the points value
      const pointsInput = screen.getAllByRole('spinbutton')[0];
      await user.clear(pointsInput);
      await user.type(pointsInput, '5');

      // Click back
      await user.click(screen.getByRole('button', { name: 'Назад' }));

      // Exit dialog should appear
      await waitFor(() => {
        expect(screen.getByText('Несохранённые изменения')).toBeInTheDocument();
      });
    });
  });

  describe('Dirty state', () => {
    it('is not dirty initially', () => {
      renderInRouter(<QuestionComposer {...defaultProps} />);
      // Back button should close directly (no dialog)
      // We verify by checking no dialog exists initially
      expect(screen.queryByText('Несохранённые изменения')).not.toBeInTheDocument();
    });

    it('becomes dirty after modifying points', async () => {
      const onClose = vi.fn();
      const user = userEvent.setup();
      renderInRouter(<QuestionComposer {...defaultProps} onClose={onClose} />);

      // Change points to make form dirty
      const pointsInput = screen.getAllByRole('spinbutton')[0];
      await user.clear(pointsInput);
      await user.type(pointsInput, '5');

      // Click back - should show dialog because dirty
      await user.click(screen.getByRole('button', { name: 'Назад' }));

      await waitFor(() => {
        expect(screen.getByText('Несохранённые изменения')).toBeInTheDocument();
      });

      // onClose should NOT have been called (dialog is open)
      expect(onClose).not.toHaveBeenCalled();
    });
  });

  describe('Cancel button', () => {
    it('calls onClose directly when not dirty', async () => {
      const onClose = vi.fn();
      const user = userEvent.setup();
      renderInRouter(<QuestionComposer {...defaultProps} onClose={onClose} />);

      await user.click(screen.getByRole('button', { name: /отмена/i }));
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });
});
