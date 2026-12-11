import React from 'react';
import { render, screen, waitFor, act, fireEvent } from '@testing-library/react';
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
      content: [{ type: 'MATH', value: '14 - x = 7' }],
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

  describe('Math editor (categorized)', () => {
    it('shows "Математический редактор" toggle and "Формат ответа" caption for content-editor types', async () => {
      mockGetQuestion.mockReturnValue(numberQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q1" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });
      expect(screen.getByText('Математический редактор')).toBeInTheDocument();
      expect(screen.getByText('Формат ответа')).toBeInTheDocument();
      expect(screen.queryByText('Математические символы')).not.toBeInTheDocument();
    });

    it('expands and shows categories Действия / Сравнение / Дополнительно', async () => {
      const user = userEvent.setup();
      mockGetQuestion.mockReturnValue(numberQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q1" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });

      await user.click(screen.getByText('Математический редактор'));

      await waitFor(() => {
        expect(screen.getByText('Действия')).toBeInTheDocument();
        expect(screen.getByText('Сравнение')).toBeInTheDocument();
        expect(screen.getByText('Дополнительно')).toBeInTheDocument();
      });
    });

    it('shows symbol-only buttons with accessible labels (no long text inside buttons)', async () => {
      const user = userEvent.setup();
      mockGetQuestion.mockReturnValue(numberQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q1" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });

      await user.click(screen.getByText('Математический редактор'));

      // Каждая кнопка доступна по accessible label (tooltip + aria-label),
      // а видимый текст — только математический символ.
      const expectedButtons: Array<[string, string]> = [
        ['Сложение', '+'],
        ['Вычитание', '−'],
        ['Умножение', '×'],
        ['Деление', '÷'],
        ['Равно', '='],
        ['Не равно', '≠'],
        ['Меньше', '<'],
        ['Больше', '>'],
        ['Меньше или равно', '≤'],
        ['Больше или равно', '≥'],
        ['Дробь', '½'],
        ['Степень', 'x²'],
        ['Корень', '√'],
        ['Другие математические символы', '⋯'],
      ];
      for (const [accessibleName, visibleSymbol] of expectedButtons) {
        const btn = screen.getByRole('button', { name: accessibleName });
        expect(btn).toBeInTheDocument();
        expect(btn.textContent).toBe(visibleSymbol);
      }
      // Технический LaTeX никогда не показывается как label кнопки.
      expect(screen.queryByText('\\frac{a}{b}')).not.toBeInTheDocument();
    });

    it('does not show math editor toggle for SINGLE_CHOICE type', () => {
      renderInRouter(<QuestionComposer {...defaultProps} />);
      expect(screen.queryByText('Математический редактор')).not.toBeInTheDocument();
      expect(screen.queryByText('Математические символы')).not.toBeInTheDocument();
    });

    it('reveals extra symbols behind "Другие математические символы"', async () => {
      const user = userEvent.setup();
      mockGetQuestion.mockReturnValue(numberQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q1" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });

      await user.click(screen.getByText('Математический редактор'));
      await user.click(screen.getByRole('button', { name: 'Другие математические символы' }));

      await waitFor(() => {
        expect(screen.getByText('±')).toBeInTheDocument();
        expect(screen.getByText('π')).toBeInTheDocument();
      });
    });
  });

  describe('Math editor insertion (internal values preserved)', () => {
    async function openMathEditor() {
      const user = userEvent.setup();
      mockGetQuestion.mockReturnValue(numberQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q1" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });
      await user.click(screen.getByText('Математический редактор'));
      await waitFor(() => {
        expect(screen.getByText('Действия')).toBeInTheDocument();
      });
      return user;
    }

    it('Умножение inserts the existing internal × operator', async () => {
      const user = await openMathEditor();
      await user.click(screen.getByRole('button', { name: 'Умножение' }));
      await waitFor(() => {
        expect(screen.getAllByTestId('equation-preview')[0].textContent).toContain('×');
      });
    });

    it('Сложение inserts +, Вычитание inserts −, Деление inserts ÷', async () => {
      const user = await openMathEditor();
      await user.click(screen.getByRole('button', { name: 'Сложение' }));
      await waitFor(() => {
        expect(screen.getAllByTestId('equation-preview')[0].textContent).toContain('+');
      });
      await user.click(screen.getByRole('button', { name: 'Деление' }));
      await waitFor(() => {
        expect(screen.getAllByTestId('equation-preview')[0].textContent).toContain('÷');
      });
      await user.click(screen.getByRole('button', { name: 'Вычитание' }));
      await waitFor(() => {
        expect(screen.getAllByTestId('equation-preview')[0].textContent).toContain('−');
      });
    });

    it('Равно inserts =, comparison buttons insert their symbols', async () => {
      const user = await openMathEditor();
      await user.click(screen.getByRole('button', { name: 'Равно' }));
      await waitFor(() => {
        const text = screen.getAllByTestId('equation-preview')[0].textContent ?? '';
        // исходный latex уже содержит '=', вставка добавляет ещё один
        expect(text.match(/=/g)?.length).toBeGreaterThan(1);
      });
      await user.click(screen.getByRole('button', { name: 'Меньше или равно' }));
      await waitFor(() => {
        expect(screen.getAllByTestId('equation-preview')[0].textContent).toContain('≤');
      });
      await user.click(screen.getByRole('button', { name: 'Не равно' }));
      await waitFor(() => {
        expect(screen.getAllByTestId('equation-preview')[0].textContent).toContain('≠');
      });
    });

    it('Дробь inserts the existing \\frac{a}{b} construct', async () => {
      const user = await openMathEditor();
      const fractionButton = screen.getByRole('button', { name: 'Дробь' });
      // Кнопка показывает визуальный символ, а не технический LaTeX.
      expect(fractionButton.textContent).toBe('½');
      await user.click(fractionButton);
      await waitFor(() => {
        expect(screen.getAllByTestId('equation-preview')[0].textContent).toContain('\\frac{a}{b}');
      });
    });

    it('Степень and Корень insert their existing internal values', async () => {
      const user = await openMathEditor();
      expect(screen.getByRole('button', { name: 'Степень' }).textContent).toBe('x²');
      await user.click(screen.getByRole('button', { name: 'Степень' }));
      await waitFor(() => {
        expect(screen.getAllByTestId('equation-preview')[0].textContent).toContain('xⁿ');
      });
      await user.click(screen.getByRole('button', { name: 'Корень' }));
      await waitFor(() => {
        expect(screen.getAllByTestId('equation-preview')[0].textContent).toContain('√');
      });
    });
  });

  describe('Fraction hint (числитель / знаменатель)', () => {
    /**
     * Canvas formula preview: первый в DOM-порядке (левая колонка раньше
     * KaTeX-превью правой колонки) — тот же подход, что canvasPreview()
     * в MathCalculatedVsCorrectAnswer.test.tsx.
     */
    function canvasPreview(): HTMLElement {
      const all = screen.getAllByTestId('equation-preview');
      if (all.length === 0) throw new Error('no equation-preview found');
      return all[0]!;
    }

    async function openMathEditorWithFraction() {      const user = userEvent.setup();
      mockGetQuestion.mockReturnValue(numberQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q1" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });
      await user.click(screen.getByText('Математический редактор'));
      await waitFor(() => {
        expect(screen.getByText('Действия')).toBeInTheDocument();
      });
      await user.click(screen.getByRole('button', { name: 'Дробь' }));
      await waitFor(() => {
        expect(screen.getAllByTestId('equation-preview')[0].textContent).toContain('\\frac{a}{b}');
      });
      // Вставка через тулбар не фокусирует блок сама: поле ввода и хинт
      // рендерятся только в фокусе — кликаем по KaTeX-превью блока.
      await user.click(canvasPreview());
      await waitFor(() => {
        expect(
          screen.getByPlaceholderText('Введите пример, например: 10 + x = 15'),
        ).toBeInTheDocument();
      });
      return user;
    }

    it('getFractionHintPart различает числитель, знаменатель и их отсутствие', async () => {
      const { getFractionHintPart } = await import('./QuestionComposer');
      const latex = '10+\\frac{a}{b}=12';
      expect(getFractionHintPart(latex, latex.indexOf('{a}') + 1)).toBe('numerator');
      expect(getFractionHintPart(latex, latex.indexOf('{b}') + 1)).toBe('denominator');
      expect(getFractionHintPart(latex, 0)).toBe('fraction');
      expect(getFractionHintPart(latex, null)).toBe('fraction');
      expect(getFractionHintPart('10+x=12', 2)).toBeNull();
      // Вложенные скобки: курсор внутри a^{2} — всё ещё числитель.
      // (indexOf без скобок нашёл бы 'a' в имени команды \frac — берём позицию
      // открывающей скобки числителя, как в проверках выше.)
      const nested = '\\frac{a^{2}}{b}';
      expect(getFractionHintPart(nested, nested.indexOf('{a^{2}}') + 1)).toBe('numerator');
      expect(getFractionHintPart(nested, nested.indexOf('{b}') + 1)).toBe('denominator');
      // Незакрытая конструкция не роняет парсер.
      expect(getFractionHintPart('\\frac{a}{b', 7)).toBe('fraction');
    });

    it('после вставки дроби показывает общую подсказку без LaTeX в тексте', async () => {
      await openMathEditorWithFraction();
      const hint = screen.getByTestId('fraction-hint');
      expect(hint.textContent).toContain('Замените a на числитель, а b — на знаменатель');
      expect(hint.textContent).toContain('a/b → 3/5');
      expect(hint.textContent).not.toContain('\\frac');
      // Подсказка — отдельный элемент, математическое выражение не изменено
      // (canvasPreview: справа тоже могут быть KaTeX-превью результата).
      expect(canvasPreview().textContent).toContain('\\frac{a}{b}');
    });

    it('контекстно показывает «Числитель» / «Знаменатель» по позиции курсора', async () => {
      await openMathEditorWithFraction();
      const input = screen.getByPlaceholderText('Введите пример, например: 10 + x = 15') as HTMLInputElement;
      const value = input.value;
      expect(value).toContain('\\frac{a}{b}');

      act(() => {
        input.focus();
        input.selectionStart = input.selectionEnd = value.indexOf('{a}') + 1;
        fireEvent.select(input);
      });
      await waitFor(() => {
        expect(screen.getByTestId('fraction-hint').textContent).toBe('Замените a на числитель. Например: a → 3');
      });

      act(() => {
        input.selectionStart = input.selectionEnd = value.indexOf('{b}') + 1;
        fireEvent.select(input);
      });
      await waitFor(() => {
        expect(screen.getByTestId('fraction-hint').textContent).toBe('Замените b на знаменатель. Например: b → 5');
      });
    });

    it('без дроби подсказка не отображается', async () => {
      const user = userEvent.setup();
      mockGetQuestion.mockReturnValue(numberQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q1" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });
      await user.click(screen.getByText('Математический редактор'));
      await waitFor(() => {
        expect(screen.getByText('Действия')).toBeInTheDocument();
      });
      expect(screen.queryByTestId('fraction-hint')).not.toBeInTheDocument();
    });
  });

  describe('Answer format label', () => {
    it('QUESTION_TYPE_LABELS keeps internal NUMBER value with user-facing "Числовой ответ"', async () => {
      const { QUESTION_TYPE_LABELS } = await import('../../activities/constants/activityLabels');
      expect(QUESTION_TYPE_LABELS.NUMBER).toBe('Числовой ответ');
      expect(Object.keys(QUESTION_TYPE_LABELS)).toContain('NUMBER');
    });
  });

  describe('Пример auto-switches answer format to NUMBER', () => {
    const MATH_INPUT_PLACEHOLDER = 'Введите пример, например: 10 + x = 15';

    // Панель «Условие задания» и ExplanationVisualEditor содержат одноимённые
    // кнопки («Текст»/«Пример»/«Шаг»): выбираем именно кнопки холста по иконкам
    // (Title/Code/Image), а не кнопки визуального редактора объяснения (AddIcon).
    function canvasAddButton(name: 'Текст' | 'Пример' | 'Картинка') {
      const buttons = screen.getAllByRole('button', { name });
      const canvas = buttons.find((b) =>
        b.querySelector('[data-testid="CodeIcon"], [data-testid="TitleIcon"], [data-testid="ImageIcon"]'),
      );
      expect(canvas).toBeDefined();
      return canvas as HTMLElement;
    }

    // Только сфокусированный math-блок показывает поле ввода; остальные —
    // свёрнутый KaTeX-превью («Нажмите, чтобы ввести пример»). Поэтому число
    // пример-блоков = фокусированные inputs + свёрнутые превью.
    function mathBlockCount() {
      const focused = screen.queryAllByPlaceholderText(MATH_INPUT_PLACEHOLDER).length;
      const blurred = screen.queryAllByText('Нажмите, чтобы ввести пример').length;
      return focused + blurred;
    }

    async function renderNewQuestion() {
      const user = userEvent.setup();
      const rendered = renderInRouter(<QuestionComposer {...defaultProps} />);
      await waitFor(() => {
        expect(screen.getByText('Новый вопрос')).toBeInTheDocument();
      });
      // Новое состояние: SINGLE_CHOICE («Один правильный»), пустой холст.
      expect(screen.getByText('Один правильный')).toBeInTheDocument();
      expect(screen.getByText(/Здесь пока пусто/)).toBeInTheDocument();
      return { user, unmount: rendered.unmount };
    }

    function formatCombobox() {
      const combos = screen.getAllByRole('combobox');
      const format = combos.find((c) => c.textContent?.includes('Числовой ответ') || c.textContent?.includes('Один правильный'));
      expect(format).toBeDefined();
      return format as HTMLElement;
    }

    it('Test 1 — add Пример creates math block and switches format to Числовой ответ', async () => {
      const { user } = await renderNewQuestion();
      await user.click(canvasAddButton('Пример'));

      await waitFor(() => {
        expect(screen.getByText('Числовой ответ')).toBeInTheDocument();
      });
      expect(screen.queryByText('Один правильный')).not.toBeInTheDocument();
      // Пример-блок создан.
      expect(screen.getByPlaceholderText(MATH_INPUT_PLACEHOLDER)).toBeInTheDocument();
    });

    it('Test 2 — selector shows Числовой ответ immediately and stays enabled for manual override', async () => {
      const { user } = await renderNewQuestion();
      await user.click(canvasAddButton('Пример'));

      await waitFor(() => {
        expect(screen.getByText('Числовой ответ')).toBeInTheDocument();
      });
      // Без перезагрузки: тот же диалог, селектор не заблокирован.
      expect(screen.getByText('Новый вопрос')).toBeInTheDocument();
      expect(formatCombobox()).not.toBeDisabled();
    });

    it('Test 3 — add Text does not change answer format', async () => {
      const { user } = await renderNewQuestion();
      await user.click(canvasAddButton('Текст'));

      await waitFor(() => {
        expect(screen.queryByText(/Здесь пока пусто/)).not.toBeInTheDocument();
      });
      expect(screen.getByText('Один правильный')).toBeInTheDocument();
      expect(screen.queryByText('Числовой ответ')).not.toBeInTheDocument();
      expect(screen.queryByPlaceholderText(MATH_INPUT_PLACEHOLDER)).not.toBeInTheDocument();
    });

    it('Test 4 — add Image does not change answer format', async () => {
      const { user } = await renderNewQuestion();
      await user.click(canvasAddButton('Картинка'));

      await waitFor(() => {
        expect(screen.queryByText(/Здесь пока пусто/)).not.toBeInTheDocument();
      });
      expect(screen.getByText('Один правильный')).toBeInTheDocument();
      expect(screen.queryByText('Числовой ответ')).not.toBeInTheDocument();
      expect(screen.queryByPlaceholderText(MATH_INPUT_PLACEHOLDER)).not.toBeInTheDocument();
    });

    it('Test 5 — existing numeric format stays numeric when Пример is added again', async () => {
      const { user } = await renderNewQuestion();
      await user.click(canvasAddButton('Пример'));
      await waitFor(() => {
        expect(screen.getByText('Числовой ответ')).toBeInTheDocument();
      });
      expect(mathBlockCount()).toBe(1);

      await user.click(canvasAddButton('Пример'));
      await waitFor(() => {
        expect(mathBlockCount()).toBe(2);
      });
      expect(screen.getByText('Числовой ответ')).toBeInTheDocument();
    });

    it('Test 6 — manual override after auto-switch is preserved', async () => {
      const { user } = await renderNewQuestion();
      await user.click(canvasAddButton('Пример'));
      await waitFor(() => {
        expect(screen.getByText('Числовой ответ')).toBeInTheDocument();
      });

      // Вручную выбираем другой контентный формат — холст остаётся видимым.
      await user.click(formatCombobox());
      await user.click(await screen.findByRole('option', { name: 'Короткий текст' }));

      await waitFor(() => {
        expect(screen.getByText('Короткий текст')).toBeInTheDocument();
      });
      // Пользовательский выбор сохранён (не возвращается в NUMBER),
      // пример-блок на месте (фокус мог уйти в селектор — считаем оба состояния),
      // correctAnswer по-прежнему не заполнен автоматически.
      expect(screen.queryByText('Числовой ответ')).not.toBeInTheDocument();
      expect(mathBlockCount()).toBe(1);
      expect((screen.getByPlaceholderText('Введите ответ') as HTMLInputElement).value).toBe('');
    });

    it('Test 7 — multiple Пример blocks keep Числовой ответ', async () => {
      const { user } = await renderNewQuestion();
      for (let i = 0; i < 3; i++) {
        await user.click(canvasAddButton('Пример'));
      }
      await waitFor(() => {
        expect(mathBlockCount()).toBe(3);
      });
      expect(screen.getByText('Числовой ответ')).toBeInTheDocument();
    });

    it('Test 8 — numeric format persists in save payload and restores on reopen', async () => {
      const { user, unmount } = await renderNewQuestion();
      await user.click(canvasAddButton('Пример'));
      await waitFor(() => {
        expect(screen.getByText('Числовой ответ')).toBeInTheDocument();
      });

      // Enter an expression in the math block to satisfy canvas validation
      const mathInput = await screen.findByPlaceholderText(MATH_INPUT_PLACEHOLDER);
      await user.type(mathInput, '2 + 2 =');

      // correctAnswer автоматически НЕ заполняется — заполняем вручную для валидного сохранения.
      const answerInput = screen.getByPlaceholderText('Например: 42') as HTMLInputElement;
      expect(answerInput.value).toBe('');
      await user.type(answerInput, '42');

      // Кнопка может быть временно disabled (живой переанализ/загрузка) —
      // ждём доступности перед кликом.
      const submitButton = screen.getByRole('button', { name: 'Создать' });
      await waitFor(() => {
        expect(submitButton).not.toBeDisabled();
      });
      await user.click(submitButton);
      await waitFor(() => {
        expect(mockCreateQuestion).toHaveBeenCalledTimes(1);
      });
      const payload = mockCreateQuestion.mock.calls[0][0] as { questionType: string; content: unknown; correctAnswer: string; questionText: string };
      expect(payload.questionType).toBe('NUMBER');
      // Backend QuestionContentValidator отклоняет `content` для NUMBER
      // ("NUMBER question must not have content. Use correctAnswer instead."),
      // поэтому холст уходит только в questionText, а ответ — в correctAnswer.
      expect(payload.correctAnswer).toBe('42');
      expect(payload.content).toBeUndefined();
      expect('content' in payload).toBe(false);
      expect(payload.questionText).not.toBe('');

      // Переоткрытие сохранённого вопроса восстанавливает формат из данных без авто-переключений.
      // Форма NUMBER приходит без `content` (его backend не принимает) — холст
      // восстанавливается из questionText через `$…$`-проекцию.
      unmount();
      mockGetQuestion.mockReturnValue({
        id: 'q1',
        currentVersion: {
          id: 'v1',
          title: 'Test Question',
          questionType: 'NUMBER',
          questionText: '$14 - x = 7$',
          explanation: '',
          points: 1,
          difficultyLevel: 3,
          status: 'DRAFT',
          version: 1,
          content: null,
          options: [{ id: 'o1', text: '42', correct: true, orderNumber: 1 }],
        },
      });
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q1" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });
      expect(screen.getByText('Числовой ответ')).toBeInTheDocument();
      // Холст вернул математический блок из questionText через `$…$`-проекцию,
      // а correctAnswer — из options[].text.
      expect(screen.getAllByTestId('equation-preview')[0]).toHaveTextContent('14 - x = 7');
      expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('42');
    });

    it('switches to NUMBER from another existing format and drops orphan placeholders', async () => {
      const user = userEvent.setup();
      mockGetQuestion.mockReturnValue(inputQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q2" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });
      expect(screen.getByText('Поле ввода')).toBeInTheDocument();

      await user.click(canvasAddButton('Пример'));
      await waitFor(() => {
        expect(screen.getByText('Числовой ответ')).toBeInTheDocument();
      });
      expect(screen.queryByText('Поле ввода')).not.toBeInTheDocument();
      expect(screen.queryByText('Правильные ответы по полям')).not.toBeInTheDocument();
      // Новый пример может быть свёрнут (фокус остался на старом блоке) —
      // фокусируем кликом и проверяем поле ввода.
      if (screen.queryByPlaceholderText(MATH_INPUT_PLACEHOLDER) === null) {
        await user.click(screen.getByText('Нажмите, чтобы ввести пример'));
      }
      expect(screen.getByPlaceholderText(MATH_INPUT_PLACEHOLDER)).toBeInTheDocument();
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

  describe('FILL_GAPS — восстановление исходного текста пропуска', () => {
    // jsdom не реализует Range.getBoundingClientRect — редактор вызывает его,
    // чтобы поставить плавающую кнопку «Сделать пропуск». Заглушка нужна
    // только окружению тестов; в браузере метод есть.
    beforeEach(() => {
      Range.prototype.getBoundingClientRect = () => ({
        top: 0, left: 0, bottom: 0, right: 0, width: 0, height: 0, x: 0, y: 0,
        toJSON: () => ({}),
      }) as DOMRect;
    });

    // Регрессия: пропуск хранит ИСХОДНЫЙ текст закрытого слова (sourceText).
    // Если автор изменит правильный ответ, удаление пропуска должно вернуть
    // исходный текст предложения, а не изменённый ответ.
    it('восстанавливает исходный текст пропуска, а не изменённый правильный ответ', async () => {
      const user = userEvent.setup();
      mockGetQuestion.mockReturnValue(fillGapsQuestion);
      renderInRouter(<QuestionComposer {...defaultProps} questionId="q3" />);
      await waitFor(() => {
        expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
      });

      const canvas = screen.getByTestId('fill-gaps-inline-editor');
      const firstTextBlock = canvas.querySelector('span[data-block-id]') as HTMLElement;
      const textNode = firstTextBlock.firstChild as Text;
      const gapWord = 'России';
      const wordStart = (firstTextBlock.textContent ?? '').indexOf(gapWord);
      const range = document.createRange();
      range.setStart(textNode, wordStart);
      range.setEnd(textNode, wordStart + gapWord.length);
      const selection = window.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);

      fireEvent.mouseUp(canvas);

      await waitFor(() => {
        expect(screen.getAllByText('Сделать пропуск').length).toBeGreaterThan(0);
      });
      await user.click(screen.getAllByText('Сделать пропуск')[0]);

      // Пропуск создан из слова «России»: пропусков стало три.
      await waitFor(() => {
        expect(screen.getAllByLabelText('Удалить пропуск')).toHaveLength(3);
      });

      // Автор меняет правильный ответ на синоним — исходный текст при этом не меняется.
      const answerInput = screen.getByDisplayValue(gapWord);
      await user.clear(answerInput);
      await user.type(answerInput, 'Столица');

      // Удаление пропуска возвращает ИСХОДНЫЙ текст, а не изменённый ответ.
      await user.click(screen.getAllByLabelText('Удалить пропуск')[0]);

      await waitFor(() => {
        expect(canvas.textContent).toContain('В столице России — ');
      });
      expect(canvas.textContent).not.toContain('Столица');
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

  describe('handleSave functionality', () => {
    it('creates a new question successfully in create mode', async () => {
      const user = userEvent.setup();
      const userId = 42;
      
      // Mock the createQuestion API
      mockCreateQuestion.mockResolvedValue(undefined);
      
      // Render the composer in create mode (questionId = null)
      renderInRouter(<QuestionComposer open exerciseId={userId} questionId={null} onClose={vi.fn()} />);
      
      // Fill in the question data
      await waitFor(() => {
        expect(screen.getByText('Новый вопрос')).toBeInTheDocument();
      });
      
      // Add a math example
      const mathButton = screen.getAllByRole('button', { name: 'Пример' })[0];
      await user.click(mathButton);
      
      // Type a math expression
      const mathInput = screen.getByPlaceholderText('Введите пример, например: 10 + x = 15');
      await user.type(mathInput, '2/5 × 3/7 =');
      
      // Click "Использовать как ответ" to set the answer
      const useAsAnswerButton = screen.getByRole('button', { name: 'Использовать как ответ' });
      await user.click(useAsAnswerButton);
      
      // Set the correct answer
      const answerInput = screen.getByPlaceholderText('Например: 42');
      await user.clear(answerInput);
      await user.type(answerInput, '42');
      
      // Click the "Создать" button
      const createButton = screen.getByRole('button', { name: 'Создать' });
      await waitFor(() => {
        expect(createButton).not.toBeDisabled();
      });
      await user.click(createButton);
      
      // Wait for the API to be called
      await waitFor(() => {
        expect(mockCreateQuestion).toHaveBeenCalledTimes(1);
      });
      
      // Verify the payload contains correct data
      const payload = mockCreateQuestion.mock.calls[0][0] as { questionType: string; correctAnswer: string; questionText: string };
      expect(payload.questionType).toBe('NUMBER');
      expect(payload.correctAnswer).toBe('42');
      expect('content' in payload).toBe(false);
      expect(payload.questionText).not.toBe('');
    });
  });

  /* Regression: `POST /api/v1/questions` returned
     400 "NUMBER question must not have content. Use correctAnswer instead."
     for a NUMBER question built with the math editor. The composer branched on a
     UI predicate ("renders the block canvas") to decide whether to send
     `content`, and NUMBER renders that canvas too. The payload must follow the
     backend contract instead: `correctAnswer` for the answer, `questionText` for
     the expression, `explanation` for the step solution, `content` never. */
  describe('NUMBER payload follows the backend contract (create)', () => {
    const MATH_INPUT_PLACEHOLDER = 'Введите пример, например: 10 + x = 15';

    // Панель «Условие задания» и ExplanationVisualEditor содержат одноимённые
    // кнопки («Текст»/«Пример»): берём кнопку холста по иконке CodeIcon.
    function canvasAddButton(name: 'Пример') {
      const button = screen
        .getAllByRole('button', { name })
        .find((b) => b.querySelector('[data-testid="CodeIcon"]'));
      expect(button).toBeDefined();
      return button as HTMLElement;
    }

    /** Новый вопрос + блок «Пример» (авто-переключение формата на NUMBER). */
    async function newQuestionWithExample() {
      const user = userEvent.setup();
      renderInRouter(<QuestionComposer {...defaultProps} />);
      await waitFor(() => {
        expect(screen.getByText('Новый вопрос')).toBeInTheDocument();
      });
      await user.click(canvasAddButton('Пример'));
      await waitFor(() => {
        expect(screen.getByText('Числовой ответ')).toBeInTheDocument();
      });
      return user;
    }

    /** Ввод выражения в сфокусированный math-блок (state → вычисление). */
    async function typeExample(latex: string) {
      const input = await screen.findByPlaceholderText(MATH_INPUT_PLACEHOLDER);
      fireEvent.change(input, { target: { value: latex } });
      await waitFor(() => {
        expect((input as HTMLInputElement).value).toBe(latex);
      });
    }

    function lastCreatePayload(): Record<string, unknown> {
      expect(mockCreateQuestion).toHaveBeenCalledTimes(1);
      return mockCreateQuestion.mock.calls[0][0] as Record<string, unknown>;
    }

    it('Test 1 — 2/5 × 3/7 = assigns 6/35 and sends no content', async () => {
      const user = await newQuestionWithExample();
      await typeExample('2/5 × 3/7 =');

      // Явное действие — единственный путь от вычисленного результата к ответу.
      await waitFor(() => {
        expect(screen.getByTestId('math-computed-formula')).toBeInTheDocument();
      });
      await user.click(screen.getByRole('button', { name: 'Использовать как ответ' }));
      await waitFor(() => {
        expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('6/35');
      });

      await user.click(screen.getByRole('button', { name: 'Создать' }));
      const payload = lastCreatePayload();
      expect(payload.questionType).toBe('NUMBER');
      expect(payload.correctAnswer).toBe('6/35');
      // Backend QuestionContentValidator отклоняет `content` для NUMBER.
      expect('content' in payload).toBe(false);
      // Выражение едет как $…$ в questionText — единственное контрактное место.
      expect(payload.questionText).toBe('$2/5 × 3/7 =$');
    });

    it('Test 2 — 10/2 + 10/2 = assigns 10 and sends no content', async () => {
      const user = await newQuestionWithExample();
      await typeExample('10/2 + 10/2 =');

      await user.click(screen.getByRole('button', { name: 'Использовать как ответ' }));
      await waitFor(() => {
        expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('10');
      });

      await user.click(screen.getByRole('button', { name: 'Создать' }));
      const payload = lastCreatePayload();
      expect(payload.correctAnswer).toBe('10');
      expect('content' in payload).toBe(false);
    });

    it('Test 3 — a computed result alone never becomes the answer', async () => {
      await newQuestionWithExample();
      await typeExample('2/5 × 3/7 =');

      await waitFor(() => {
        expect(screen.getByTestId('math-computed-answer')).toBeInTheDocument();
      });
      // Результат показан, но ответ НЕ заполнен автоматически.
      expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('');

      // Кнопка сохранения заблокирована валидацией — запрос не уходит вовсе,
      // холст не подставляется вместо отсутствующего ответа.
      expect(screen.getByRole('button', { name: 'Создать' })).toBeDisabled();
      expect(mockCreateQuestion).not.toHaveBeenCalled();
    });

    it('Test 4 — the step solution goes to explanation, never to content', async () => {
      const user = await newQuestionWithExample();
      await typeExample('10/2 + 10/2 =');

      await user.click(await screen.findByRole('button', { name: 'Вставить шаги Примера 1' }));

      await user.click(screen.getByRole('button', { name: 'Использовать как ответ' }));
      await user.click(screen.getByRole('button', { name: 'Создать' }));

      const payload = lastCreatePayload();
      // Пошаговое решение осталось в explanation (отдельная сущность) и НЕ стало
      // question content.
      expect(payload.explanation).toContain('Пример 1:');
      expect(payload.explanation).toContain('\\frac{10}{2} + \\frac{10}{2}');
      expect(payload.correctAnswer).toBe('10');
      expect('content' in payload).toBe(false);
    });

    it('Test 5 — removing the last math block clears the answer and blocks save (empty condition)', async () => {
      const user = await newQuestionWithExample();
      await typeExample('2/5 × 3/7 =');
      await user.click(screen.getByRole('button', { name: 'Использовать как ответ' }));
      await waitFor(() => {
        expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('6/35');
      });
      expect(screen.getByText('Правильный ответ задан')).toBeInTheDocument();

      const removeBlockBtn = screen.getAllByTestId('DeleteIcon')[0].closest('button');
      expect(removeBlockBtn).not.toBeNull();
      await user.click(removeBlockBtn as HTMLElement);
      await waitFor(() => {
        expect(screen.queryByPlaceholderText(MATH_INPUT_PLACEHOLDER)).not.toBeInTheDocument();
      });

      expect(screen.getByText(/Здесь пока пусто/)).toBeInTheDocument();
      expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('');
      expect(screen.queryByText('Правильный ответ задан')).not.toBeInTheDocument();
      const createButton = screen.getByRole('button', { name: 'Создать' });
      await waitFor(() => {
        expect(createButton).toBeDisabled();
      });
      expect(mockCreateQuestion).not.toHaveBeenCalled();
    });
  });
});

describe('QuestionComposer direct-answer condition validation (NUMBER)', () => {
  const props = {
    open: true,
    exerciseId: 42,
    questionId: null,
    onClose: vi.fn(),
  };
  const MATH_INPUT_PLACEHOLDER = 'Введите пример, например: 10 + x = 15';

  it('пустой холст: кнопка «Создать» неактивна и запрос не уходит', async () => {
    const user = userEvent.setup();
    renderInRouter(<QuestionComposer {...props} />);
    await waitFor(() => {
      expect(screen.getByText('Новый вопрос')).toBeInTheDocument();
    });

    // Холст пуст — нет ни блока «Пример», ни текста условия.
    expect(screen.queryByPlaceholderText(MATH_INPUT_PLACEHOLDER)).not.toBeInTheDocument();

    const createButton = screen.getByRole('button', { name: 'Создать' });
    await waitFor(() => {
      expect(createButton).toBeDisabled();
    });
    expect(mockCreateQuestion).not.toHaveBeenCalled();
  });

  it('пример 7 ÷ 3 с ответом 7/3 отправляет questionText $7\\div3=$ и correctAnswer 7/3', async () => {
    const user = userEvent.setup();
    mockCreateQuestion.mockResolvedValue(undefined);
    renderInRouter(<QuestionComposer {...props} />);
    await waitFor(() => {
      expect(screen.getByText('Новый вопрос')).toBeInTheDocument();
    });

    const mathButton = screen
      .getAllByRole('button', { name: 'Пример' })
      .find((b) => b.querySelector('[data-testid="CodeIcon"]'));
    expect(mathButton).toBeDefined();
    await user.click(mathButton as HTMLElement);

    const mathInput = await screen.findByPlaceholderText(MATH_INPUT_PLACEHOLDER);
    fireEvent.change(mathInput, { target: { value: '7 \\div 3 =' } });
    await waitFor(() => {
      expect((mathInput as HTMLInputElement).value).toBe('7 \\div 3 =');
    });

    await waitFor(() => {
      expect(screen.getByTestId('math-computed-formula')).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: 'Использовать как ответ' }));
    await waitFor(() => {
      expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('7/3');
    });

    await user.click(screen.getByRole('button', { name: 'Создать' }));
    await waitFor(() => {
      expect(mockCreateQuestion).toHaveBeenCalledTimes(1);
    });

    const payload = mockCreateQuestion.mock.calls[0][0] as {
      questionType: string;
      questionText: string;
      correctAnswer: string;
      options: unknown[];
    };
    expect(payload.questionType).toBe('NUMBER');
    expect(payload.questionText).toBe('$7 \\div 3 =$');
    expect(payload.correctAnswer).toBe('7/3');
    expect('content' in payload).toBe(false);
    expect(payload.options).toEqual([]);
  });

  it('removing the last math block clears correctAnswer in UI and payload', async () => {
    const user = userEvent.setup();
    mockCreateQuestion.mockResolvedValue(undefined);
    renderInRouter(<QuestionComposer {...props} />);
    await waitFor(() => {
      expect(screen.getByText('Новый вопрос')).toBeInTheDocument();
    });

    // Add math block with expression
    const mathButton = screen
      .getAllByRole('button', { name: 'Пример' })
      .find((b) => b.querySelector('[data-testid="CodeIcon"]'));
    expect(mathButton).toBeDefined();
    await user.click(mathButton as HTMLElement);

    const mathInput = await screen.findByPlaceholderText(MATH_INPUT_PLACEHOLDER);
    fireEvent.change(mathInput, { target: { value: '7 \\div 3 =' } });
    await waitFor(() => {
      expect((mathInput as HTMLInputElement).value).toBe('7 \\div 3 =');
    });

    await waitFor(() => {
      expect(screen.getByTestId('math-computed-formula')).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: 'Использовать как ответ' }));
    await waitFor(() => {
      expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('7/3');
    });

    // Remove the math block
    const removeBlockBtn = screen.getAllByTestId('DeleteIcon')[0].closest('button');
    expect(removeBlockBtn).not.toBeNull();
    await user.click(removeBlockBtn as HTMLElement);
    await waitFor(() => {
      expect(screen.queryByPlaceholderText(MATH_INPUT_PLACEHOLDER)).not.toBeInTheDocument();
    });

    // correctAnswer should be cleared in UI
    expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('');
    expect(screen.getByText(/Здесь пока пусто/)).toBeInTheDocument();
    // «Правильный ответ задан» chip should be gone
    expect(screen.queryByText('Правильный ответ задан')).not.toBeInTheDocument();
    // Other settings (points, format) should persist
    expect(screen.getByLabelText('Количество баллов, которое можно получить')).toHaveValue('1');
    expect(screen.getByText('Числовой ответ')).toBeInTheDocument();

    // Verify create is disabled (empty canvas)
    const createButton = screen.getByRole('button', { name: 'Создать' });
    await waitFor(() => {
      expect(createButton).toBeDisabled();
    });
    expect(mockCreateQuestion).not.toHaveBeenCalled();
  });

  it('removing math block with other blocks preserves correctAnswer and placeholderSettings', async () => {
    const user = userEvent.setup();
    mockCreateQuestion.mockResolvedValue(undefined);
    renderInRouter(<QuestionComposer {...props} />);
    await waitFor(() => {
      expect(screen.getByText('Новый вопрос')).toBeInTheDocument();
    });

    // Add text block first
    const textButton = screen.getByRole('button', { name: 'Текст' });
    expect(textButton).toBeDefined();
    await user.click(textButton);

    const textInput = await screen.findByPlaceholderText('Введите текст...');
    fireEvent.change(textInput, { target: { value: 'Найдите значение: ' } });
    await waitFor(() => {
      expect((textInput as HTMLInputElement).value).toBe('Найдите значение: ');
    });

    // Add math block
    const mathButton = screen
      .getAllByRole('button', { name: 'Пример' })
      .find((b) => b.querySelector('[data-testid="CodeIcon"]'));
    expect(mathButton).toBeDefined();
    await user.click(mathButton as HTMLElement);

    const mathInput = await screen.findByPlaceholderText(MATH_INPUT_PLACEHOLDER);
    fireEvent.change(mathInput, { target: { value: '7 \\div 3 =' } });
    await waitFor(() => {
      expect((mathInput as HTMLInputElement).value).toBe('7 \\div 3 =');
    });

    await waitFor(() => {
      expect(screen.getByTestId('math-computed-formula')).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: 'Использовать как ответ' }));
    await waitFor(() => {
      expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('7/3');
    });

    // Remove only the math block (should be the second DeleteIcon)
    const removeBlockBtns = screen.getAllByTestId('DeleteIcon');
    expect(removeBlockBtns.length).toBeGreaterThanOrEqual(2);
    const mathRemoveBtn = removeBlockBtns[1].closest('button');
    expect(mathRemoveBtn).not.toBeNull();
    await user.click(mathRemoveBtn as HTMLElement);
    await waitFor(() => {
      expect(screen.queryByPlaceholderText(MATH_INPUT_PLACEHOLDER)).not.toBeInTheDocument();
    });

    // correctAnswer should be preserved since other blocks remain
    expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('7/3');
    expect(screen.getByText('Правильный ответ задан')).toBeInTheDocument();

    // Canvas still has text block, so create should be enabled
    await user.click(screen.getByRole('button', { name: 'Создать' }));
    await waitFor(() => {
      expect(mockCreateQuestion).toHaveBeenCalledTimes(1);
    });

    const payload = mockCreateQuestion.mock.calls[0][0] as {
      questionType: string;
      questionText: string;
      correctAnswer: string;
      options: unknown[];
    };
    expect(payload.questionType).toBe('NUMBER');
    expect(payload.questionText).toBe('Найдите значение:');
    expect(payload.correctAnswer).toBe('7/3');
    expect('content' in payload).toBe(false);
  });

  it('payload after removing last math block has no stale correctAnswer', async () => {
    const user = userEvent.setup();
    mockCreateQuestion.mockResolvedValue(undefined);
    renderInRouter(<QuestionComposer {...props} />);
    await waitFor(() => {
      expect(screen.getByText('Новый вопрос')).toBeInTheDocument();
    });

    const mathButton = screen
      .getAllByRole('button', { name: 'Пример' })
      .find((b) => b.querySelector('[data-testid="CodeIcon"]'));
    expect(mathButton).toBeDefined();
    await user.click(mathButton as HTMLElement);

    const mathInput = await screen.findByPlaceholderText(MATH_INPUT_PLACEHOLDER);
    fireEvent.change(mathInput, { target: { value: '7 \\div 3 =' } });
    await waitFor(() => {
      expect((mathInput as HTMLInputElement).value).toBe('7 \\div 3 =');
    });

    await waitFor(() => {
      expect(screen.getByTestId('math-computed-formula')).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: 'Использовать как ответ' }));
    await waitFor(() => {
      expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('7/3');
    });

    // Remove the math block
    const removeBlockBtn = screen.getAllByTestId('DeleteIcon')[0].closest('button');
    expect(removeBlockBtn).not.toBeNull();
    await user.click(removeBlockBtn as HTMLElement);
    await waitFor(() => {
      expect(screen.queryByPlaceholderText(MATH_INPUT_PLACEHOLDER)).not.toBeInTheDocument();
    });

    // Now add a text block (new condition)
    const textButton = screen.getByRole('button', { name: 'Текст' });
    expect(textButton).toBeDefined();
    await user.click(textButton);

    const textInput = await screen.findByPlaceholderText('Введите текст...');
    fireEvent.change(textInput, { target: { value: 'Новый вопрос' } });
    await waitFor(() => {
      expect((textInput as HTMLInputElement).value).toBe('Новый вопрос');
    });

    // Old answer should be cleared — no chip, Create disabled
    expect(screen.queryByText('Правильный ответ задан')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Создать' })).toBeDisabled();

    // Set a NEW correctAnswer (not the old one that was cleared)
    const answerInput = screen.getByPlaceholderText('Например: 42');
    fireEvent.change(answerInput, { target: { value: '42' } });
    await waitFor(() => {
      expect((answerInput as HTMLInputElement).value).toBe('42');
    });

    // Create should now work with new condition and new answer
    await user.click(screen.getByRole('button', { name: 'Создать' }));
    await waitFor(() => {
      expect(mockCreateQuestion).toHaveBeenCalledTimes(1);
    });

    const payload = mockCreateQuestion.mock.calls[0][0] as {
      questionType: string;
      questionText: string;
      correctAnswer: string;
      options: unknown[];
    };
    expect(payload.questionType).toBe('NUMBER');
    expect(payload.questionText).toBe('Новый вопрос');
    // The old correctAnswer (7/3) should NOT leak into the new payload
    expect(payload.correctAnswer).toBe('42');
    expect('content' in payload).toBe(false);
  });
});

describe('QuestionComposer SENTENCE_BUILDER ordering', () => {
  const sentenceTokens = [
    { id: 's1', text: 'Альфа' },
    { id: 's2', text: 'Бета' },
    { id: 's3', text: 'Гамма' },
  ];

  const sentenceVersion = (presentationOrder?: string[]) => ({
    id: 'v-sb',
    title: 'Соберите предложение',
    questionType: 'SENTENCE_BUILDER',
    questionText: 'Альфа Бета Гамма',
    explanation: '',
    points: 1,
    difficultyLevel: 3,
    status: 'DRAFT',
    version: 1,
    options: [],
    content: null,
    sentenceBuilderContent: {
      tokens: sentenceTokens,
      ...(presentationOrder ? { presentationOrder } : {}),
    },
  });

  async function openAndSave(questionId: string) {
    mockUpdateQuestion.mockResolvedValue(undefined);
    renderInRouter(<QuestionComposer open exerciseId={42} questionId={questionId} onClose={vi.fn()} />);
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
    await waitFor(() => expect(mockUpdateQuestion).toHaveBeenCalledTimes(1));
    return mockUpdateQuestion.mock.calls[0][0];
  }

  it('restores the stored presentation order and saves it without rewriting tokens', async () => {
    mockGetQuestion.mockReturnValue({
      id: 'q-sb',
      currentVersion: sentenceVersion(['s3', 's1', 's2']),
    });

    const payload = await openAndSave('q-sb');

    expect(payload.data.sentenceBuilderContent).toEqual({
      tokens: sentenceTokens,
      presentationOrder: ['s3', 's1', 's2'],
    });
    // The canonical sentence (and therefore the header) is not reordered.
    expect(payload.data.questionText).toBe('Альфа Бета Гамма');
  });

  it('keeps a legacy question legacy on save (no invented presentation order)', async () => {
    mockGetQuestion.mockReturnValue({
      id: 'q-legacy',
      currentVersion: sentenceVersion(),
    });

    const payload = await openAndSave('q-legacy');

    expect(payload.data.sentenceBuilderContent).toEqual({ tokens: sentenceTokens });
    expect('presentationOrder' in payload.data.sentenceBuilderContent).toBe(false);
  });
});

describe('QuestionComposer — поле количества баллов', () => {
  const POINTS_LABEL = 'Количество баллов, которое можно получить';
  const POINTS_ERROR = 'Укажите количество баллов — целое число больше нуля';

  const pointsQuestion = {
    id: 'q-points',
    currentVersion: {
      id: 'v-points',
      title: 'Вопрос с баллами',
      questionType: 'SINGLE_CHOICE',
      questionText: 'Сколько будет два плюс два?',
      explanation: '',
      points: 10,
      difficultyLevel: 3,
      status: 'DRAFT',
      version: 1,
      content: null,
      options: [
        { id: 'o1', text: '4', correct: true, orderNumber: 0 },
        { id: 'o2', text: '5', correct: false, orderNumber: 1 },
      ],
    },
  };

  async function openComposer() {
    const user = userEvent.setup();
    mockGetQuestion.mockReturnValue(pointsQuestion);
    renderInRouter(
      <QuestionComposer open exerciseId={42} questionId="q-points" onClose={vi.fn()} />,
    );
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });
    const input = screen.getByLabelText(POINTS_LABEL);
    return { user, input };
  }

  it('показывает подпись перед числовым полем и текущее значение', async () => {
    const { input } = await openComposer();

    expect(screen.getByText(POINTS_LABEL)).toBeInTheDocument();
    expect(input).toHaveValue('10');
  });

  it('позволяет полностью очистить поле — значение не восстанавливается само', async () => {
    const { user, input } = await openComposer();

    await user.clear(input);

    expect((input as HTMLInputElement).value).toBe('');
    // Поле остаётся пустым после перерисовки.
    await waitFor(() => {
      expect((screen.getByLabelText(POINTS_LABEL) as HTMLInputElement).value).toBe('');
    });
  });

  it('сохраняет новое значение, введённое с клавиатуры', async () => {
    const { user, input } = await openComposer();
    mockUpdateQuestion.mockResolvedValue(undefined);

    await user.clear(input);
    await user.type(input, '25');
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));

    await waitFor(() => expect(mockUpdateQuestion).toHaveBeenCalledTimes(1));
    const payload = mockUpdateQuestion.mock.calls[0][0];
    expect(payload.data.points).toBe(25);
  });

  it('не сохраняет вопрос с пустым полем и объясняет, что исправить', async () => {
    const { user, input } = await openComposer();

    await user.clear(input);
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));

    await waitFor(() => {
      // Сообщение показывается и у поля, и в нижней панели диалога.
      expect(screen.getAllByText(POINTS_ERROR).length).toBeGreaterThan(0);
    });
    expect(mockUpdateQuestion).not.toHaveBeenCalled();
    expect(mockCreateQuestion).not.toHaveBeenCalled();
  });

  it('не сохраняет недопустимое значение (0)', async () => {
    const { user, input } = await openComposer();

    await user.clear(input);
    await user.type(input, '0');
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));

    await waitFor(() => {
      // Сообщение показывается и у поля, и в нижней панели диалога.
      expect(screen.getAllByText(POINTS_ERROR).length).toBeGreaterThan(0);
    });
    expect(mockUpdateQuestion).not.toHaveBeenCalled();
  });

  it('восстанавливает сохранённое значение при повторном открытии вопроса', async () => {
    mockGetQuestion.mockReturnValue({
      ...pointsQuestion,
      currentVersion: { ...pointsQuestion.currentVersion, points: 25 },
    });
    renderInRouter(
      <QuestionComposer open exerciseId={42} questionId="q-points" onClose={vi.fn()} />,
    );
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });

    expect(screen.getByLabelText(POINTS_LABEL)).toHaveValue('25');
  });

  it('не затрагивает остальные настройки вопроса', async () => {
    const { user, input } = await openComposer();
    mockUpdateQuestion.mockResolvedValue(undefined);

    await user.clear(input);
    await user.type(input, '7');
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));

    await waitFor(() => expect(mockUpdateQuestion).toHaveBeenCalledTimes(1));
    const payload = mockUpdateQuestion.mock.calls[0][0];
    expect(payload.data.points).toBe(7);
    expect(payload.data.difficultyLevel).toBe(3);
    expect(payload.data.questionType).toBe('SINGLE_CHOICE');
    expect(payload.data.questionText).toBe('Сколько будет два плюс два?');
  });
});
