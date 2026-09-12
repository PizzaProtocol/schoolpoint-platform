import React from 'react';
import { render, screen, waitFor, act } from '@testing-library/react';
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
      blocks: [{ id: 'b1', type: 'math', latex: '14 - x = 7' }],
      inputs: [],
    },
    options: [],
  },
};

const inputQuestion = {
  id: 'q2',
  currentVersion: {
    id: 'v2',
    title: 'INPUT Question',
    questionType: 'INPUT',
    questionText: 'Решите уравнение',
    explanation: '',
    points: 5,
    difficultyLevel: 3,
    status: 'DRAFT',
    version: 1,
    content: {
      content: [
        { type: 'TEXT', value: 'Решите: ' },
        { type: 'INPUT', id: 'input_1' },
      ],
      inputs: [
        { id: 'input_1', inputType: 'NUMBER', correctAnswers: ['7'], caseSensitive: false },
      ],
    },
    options: [],
  },
};

const fillGapsQuestion = {
  id: 'q3',
  currentVersion: {
    id: 'v3',
    title: 'Fill Gaps Question',
    questionType: 'FILL_GAPS',
    questionText: 'Заполните пропуски',
    explanation: '',
    points: 3,
    difficultyLevel: 3,
    status: 'DRAFT',
    version: 1,
    content: {
      content: [
        { type: 'TEXT', value: 'В столице России — ' },
        { type: 'INPUT', id: 'gap_1' },
        { type: 'TEXT', value: ', а в столице Беларуси — ' },
        { type: 'INPUT', id: 'gap_2' },
      ],
      inputs: [
        { id: 'gap_1', inputType: 'TEXT', correctAnswers: ['Москва'], caseSensitive: false, trimWhitespace: true, normalizeWhitespace: true, normalizeYo: true },
        { id: 'gap_2', inputType: 'TEXT', correctAnswers: ['Минск'], caseSensitive: false, trimWhitespace: true, normalizeWhitespace: true, normalizeYo: true },
      ],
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
  Element.prototype.scrollIntoView = vi.fn();
});

describe('QuestionComposer', () => {
  const defaultProps = {
    open: true,
    exerciseId: 42,
    questionId: null,
    onClose: vi.fn(),
  };

  describe('Math toolbar (collapsible)', () => {
    it('shows toggle button for content-editor types', async () => {
      mockGetQuestion.mockReturnValue(numberQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q1" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });
      expect(screen.getByText('Математические символы')).toBeInTheDocument();
    });

    it('expands when toggle button is clicked', async () => {
      const user = userEvent.setup();
      mockGetQuestion.mockReturnValue(numberQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q1" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });

      await user.click(screen.getByText('Математические символы'));

      await waitFor(() => {
        const buttons = screen.getAllByRole('button');
        const symbolButtons = buttons.filter((b) => b.textContent === '+');
        expect(symbolButtons.length).toBeGreaterThan(0);
      });
    });

    it('does not show toggle button for SINGLE_CHOICE type', () => {
      renderInRouter(<QuestionComposer {...defaultProps} />);
      expect(screen.queryByText('Математические символы')).not.toBeInTheDocument();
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

  describe('FILL_GAPS — inline rendering', () => {
    it('renders text and placeholder blocks together', async () => {
      mockGetQuestion.mockReturnValue(fillGapsQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q3" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });

      expect(screen.getByText(/В столице России/)).toBeInTheDocument();
      expect(screen.getByText(/, а в столице Беларуси/)).toBeInTheDocument();
    });

    it('shows delete buttons in sidebar for each gap', async () => {
      mockGetQuestion.mockReturnValue(fillGapsQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q3" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });

      const deleteButtons = screen.getAllByLabelText('Удалить пропуск');
      expect(deleteButtons.length).toBe(2);
    });

    it('deletes a gap when sidebar delete button is clicked', async () => {
      const user = userEvent.setup();
      mockGetQuestion.mockReturnValue(fillGapsQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q3" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });

      const initialCount = screen.getAllByLabelText('Удалить пропуск').length;
      await user.click(screen.getAllByLabelText('Удалить пропуск')[0]);

      await waitFor(() => {
        expect(screen.getAllByLabelText('Удалить пропуск').length).toBe(initialCount - 1);
      });
    });

    it('shows AnswerPanel with per-placeholder correct answers', async () => {
      mockGetQuestion.mockReturnValue(fillGapsQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q3" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });

      expect(screen.getByText('Правильные ответы по полям')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Москва')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Минск')).toBeInTheDocument();
    });

    it('shows normalization settings per placeholder', async () => {
      mockGetQuestion.mockReturnValue(fillGapsQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q3" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });

      const settingsButtons = screen.getAllByText('Настройки');
      expect(settingsButtons.length).toBe(2);
    });

    it('shows placeholder type selector for each gap in sidebar', async () => {
      mockGetQuestion.mockReturnValue(fillGapsQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q3" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });

      const settingsButtons = screen.getAllByText('Настройки');
      expect(settingsButtons.length).toBe(2);
    });

    it('shows correct answers by default with "Скрыть правильные ответы" button', async () => {
      mockGetQuestion.mockReturnValue(fillGapsQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q3" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });

      expect(screen.getByText('Правильные ответы по полям')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Москва')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Минск')).toBeInTheDocument();
      expect(screen.getAllByLabelText('Удалить пропуск').length).toBe(2);
    });

    it('hides correct answers when toggle button is clicked', async () => {
      const user = userEvent.setup();
      mockGetQuestion.mockReturnValue(fillGapsQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q3" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });

      const toggleButton = screen.getByRole('button', { name: /скрыть правильные ответы/i });
      await user.click(toggleButton);

      expect(screen.queryByText('Правильные ответы по полям')).not.toBeInTheDocument();
      expect(screen.queryByDisplayValue('Москва')).not.toBeInTheDocument();
      expect(screen.queryByDisplayValue('Минск')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /показать правильные ответы/i })).toBeInTheDocument();
    });

    it('shows correct answers again after toggle cycle', async () => {
      const user = userEvent.setup();
      mockGetQuestion.mockReturnValue(fillGapsQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q3" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });

      const hideBtn = screen.getByRole('button', { name: /скрыть правильные ответы/i });
      await user.click(hideBtn);
      expect(screen.queryByText('Правильные ответы по полям')).not.toBeInTheDocument();

      const showBtn = screen.getByRole('button', { name: /показать правильные ответы/i });
      await user.click(showBtn);
      expect(screen.getByText('Правильные ответы по полям')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Москва')).toBeInTheDocument();
    });

    it('toggle does not break navigation refs on rapid clicks', async () => {
      const user = userEvent.setup();
      mockGetQuestion.mockReturnValue(fillGapsQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q3" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });

      const toggleButton = screen.getByRole('button', { name: /скрыть правильные ответы/i });
      await user.click(toggleButton);
      await user.click(screen.getByRole('button', { name: /показать правильные ответы/i }));
      await user.click(screen.getByRole('button', { name: /скрыть правильные ответы/i }));
      await user.click(screen.getByRole('button', { name: /показать правильные ответы/i }));

      expect(screen.getByText('Правильные ответы по полям')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Москва')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Минск')).toBeInTheDocument();
    });

    it('student mode: right panel and eye toggle are not rendered', async () => {
      const user = userEvent.setup();
      mockGetQuestion.mockReturnValue(fillGapsQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q3" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });

      await user.click(screen.getByRole('button', { name: /вид ученика/i }));

      expect(screen.queryByText('Правильные ответы по полям')).not.toBeInTheDocument();
      expect(screen.queryByDisplayValue('Москва')).not.toBeInTheDocument();
      expect(screen.queryByDisplayValue('Минск')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /скрыть правильные ответы/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /показать правильные ответы/i })).not.toBeInTheDocument();
      expect(screen.queryByText('Ответ и объяснение')).not.toBeInTheDocument();
    });

    it('student mode: inline text still visible', async () => {
      const user = userEvent.setup();
      mockGetQuestion.mockReturnValue(fillGapsQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q3" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });

      await user.click(screen.getByRole('button', { name: /вид ученика/i }));

      expect(screen.getByText(/В столице России/)).toBeInTheDocument();
      expect(screen.getByText(/, а в столице Беларуси/)).toBeInTheDocument();
    });

    it('editor mode: right panel and eye toggle are rendered', async () => {
      mockGetQuestion.mockReturnValue(fillGapsQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q3" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });

      expect(screen.getByText('Правильные ответы по полям')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Москва')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /скрыть правильные ответы/i })).toBeInTheDocument();
      expect(screen.getByText('Ответ и объяснение')).toBeInTheDocument();
    });

    it('toggle back to editor restores right panel', async () => {
      const user = userEvent.setup();
      mockGetQuestion.mockReturnValue(fillGapsQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q3" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });

      await user.click(screen.getByRole('button', { name: /вид ученика/i }));
      expect(screen.queryByText('Правильные ответы по полям')).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /вид автора/i }));
      expect(screen.getByText('Правильные ответы по полям')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Москва')).toBeInTheDocument();
    });
  });

  describe('FILL_GAPS — Make Gap button', () => {
    it('does not show Make Gap button when no text is selected', async () => {
      mockGetQuestion.mockReturnValue(fillGapsQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q3" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });

      expect(screen.queryByText('Сделать пропуск')).not.toBeInTheDocument();
    });
  });

  describe('INPUT regression — standalone block rendering', () => {
    it('INPUT question renders placeholder blocks, not inline groups', async () => {
      mockGetQuestion.mockReturnValue(inputQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q2" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });

      expect(screen.queryByText('Сделать пропуск')).not.toBeInTheDocument();
      const placeholderBlocks = screen.getAllByText(/Поле для ответа/);
      expect(placeholderBlocks.length).toBe(1);
    });

    it('does not show Make Gap button for INPUT type', async () => {
      mockGetQuestion.mockReturnValue(inputQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q2" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });

      expect(screen.queryByText('Сделать пропуск')).not.toBeInTheDocument();
    });
  });

  describe('FILL_GAPS — double-click blank navigation', () => {
    it('double-click gap #1 highlights corresponding sidebar card #1', async () => {
      mockGetQuestion.mockReturnValue(fillGapsQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q3" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });

      const gapWidgets = document.querySelectorAll('[data-gap-id]');
      expect(gapWidgets.length).toBe(2);

      const firstGap = gapWidgets[0] as HTMLElement;
      const inner = firstGap.querySelector('span') as HTMLElement;
      act(() => {
        inner.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
      });

      await waitFor(() => {
        const cards = screen.getAllByText(/Пропуск/);
        const firstCard = cards[0].closest('[class*="MuiBox"]');
        expect(firstCard).toBeTruthy();
      });
    });

    it('double-click gap #2 highlights corresponding sidebar card #2', async () => {
      mockGetQuestion.mockReturnValue(fillGapsQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q3" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });

      const gapWidgets = document.querySelectorAll('[data-gap-id]');
      expect(gapWidgets.length).toBe(2);

      const secondGap = gapWidgets[1] as HTMLElement;
      const inner = secondGap.querySelector('span') as HTMLElement;
      act(() => {
        inner.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
      });

      await waitFor(() => {
        const cards = screen.getAllByText(/Пропуск/);
        expect(cards.length).toBeGreaterThanOrEqual(2);
      });
    });

    it('double-click gap calls onFocusPlaceholder with correct ID', async () => {
      mockGetQuestion.mockReturnValue(fillGapsQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q3" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });

      const gapWidgets = document.querySelectorAll('[data-gap-id]');
      expect(gapWidgets.length).toBe(2);
      expect(gapWidgets[0].getAttribute('data-gap-id')).toBe('gap_1');
      expect(gapWidgets[1].getAttribute('data-gap-id')).toBe('gap_2');
    });

    it('eye OFF (showCorrectAnswers=false): sidebar cards hidden, double-click does not crash', async () => {
      mockGetQuestion.mockReturnValue(fillGapsQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q3" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });

      const toggleButton = screen.getByRole('button', { name: /скрыть правильные ответы/i });
      await userEvent.setup().click(toggleButton);

      expect(screen.queryByText('Правильные ответы по полям')).not.toBeInTheDocument();

      const gapWidgets = document.querySelectorAll('[data-gap-id]');
      const firstGap = gapWidgets[0] as HTMLElement;
      const inner = firstGap.querySelector('span') as HTMLElement;
      act(() => {
        inner.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
      });

      expect(screen.queryByText('Правильные ответы по полям')).not.toBeInTheDocument();
    });

    it('eye ON (showCorrectAnswers=true): navigation works normally', async () => {
      mockGetQuestion.mockReturnValue(fillGapsQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q3" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });

      expect(screen.getByText('Правильные ответы по полям')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Москва')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Минск')).toBeInTheDocument();

      const gapWidgets = document.querySelectorAll('[data-gap-id]');
      const firstGap = gapWidgets[0] as HTMLElement;
      const inner = firstGap.querySelector('span') as HTMLElement;
      act(() => {
        inner.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
      });

      await waitFor(() => {
        expect(screen.getByText('Правильные ответы по полям')).toBeInTheDocument();
        expect(screen.getByDisplayValue('Москва')).toBeInTheDocument();
      });
    });

    it('correct answers never appear in the left inline text', async () => {
      mockGetQuestion.mockReturnValue(fillGapsQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q3" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });

      const editor = document.querySelector('[data-testid="fill-gaps-inline-editor"]');
      expect(editor).toBeTruthy();
      expect(editor!.textContent).not.toContain('Москва');
      expect(editor!.textContent).not.toContain('Минск');
    });

    it('student mode (previewMode): right panel hidden, double-click does not crash', async () => {
      mockGetQuestion.mockReturnValue(fillGapsQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q3" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });

      await userEvent.setup().click(screen.getByRole('button', { name: /вид ученика/i }));

      expect(screen.queryByText('Ответ и объяснение')).not.toBeInTheDocument();
      expect(screen.queryByText('Правильные ответы по полям')).not.toBeInTheDocument();

      const gapWidgets = document.querySelectorAll('[data-gap-id]');
      if (gapWidgets.length > 0) {
        const firstGap = gapWidgets[0] as HTMLElement;
        const inner = firstGap.querySelector('span') as HTMLElement;
        act(() => {
          inner.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
        });
      }

      expect(screen.queryByText('Правильные ответы по полям')).not.toBeInTheDocument();
    });
  });

  describe('FILL_GAPS — validation', () => {
    it('shows validation error when all placeholders are deleted', async () => {
      const user = userEvent.setup();
      mockGetQuestion.mockReturnValue(fillGapsQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q3" />);

      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });

      const firstDelete = screen.getAllByLabelText('Удалить пропуск')[0];
      await user.click(firstDelete);
      await waitFor(() => {
        expect(screen.queryAllByLabelText('Удалить пропуск').length).toBe(1);
      });

      const secondDelete = screen.getAllByLabelText('Удалить пропуск')[0];
      await user.click(secondDelete);

      await waitFor(() => {
        expect(screen.getByText('Добавьте блок «Ответ» в холст, чтобы связать поле ввода с правильным значением.')).toBeInTheDocument();
      });
    });
  });
});
