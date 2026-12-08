import React from 'react';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { QuestionComposer } from './QuestionComposer';
import { MathResultPanel } from '../../../lesson-editor/blocks/math/MathResultPanel';
import { analyzeLatex } from '../../../lesson-editor/model/math';

/**
 * Regression: `calculatedResult !== correctAnswer`, gated by explicit `=`.
 *
 * Right-column contracts (single-field, no duplication):
 * - No result panel under the formula — the FINAL engine result lives inline
 *   in the answer context (`MathAnswerAssist`: «Вычислено:» + formula +
 *   «Использовать как ответ»), with NO separate «Математический результат»
 *   card and NO repeated assigned/stored lines (the ПРАВИЛЬНЫЙ ОТВЕТ field
 *   itself is the single source of truth).
 * - NO separate «Пошаговое решение» panel — steps reach the user only
 *   through the single existing ОБЪЯСНЕНИЕ field via the explicit,
 *   non-destructive «Вставить шаги Примера N» action (never auto-written,
 *   user text is appended to, never replaced).
 * - Assignment still requires the explicit «Использовать как ответ» click
 *   and always assigns the final result (e.g. `10`, never `20/2`).
 *
 * - No `=` → formula only: no computed UI, no button, no assignment.
 * - Trailing `=` → the part before the first `=` is evaluated; the right
 *   column shows the final + the insert action; assignment needs the click.
 * - The isolated `MathResultPanel` describes below cover the lesson-editor
 *   panel contract, which is unchanged.
 */

const mockGetQuestion = vi.fn();
const mockCreateQuestion = vi.fn();
const mockUpdateQuestion = vi.fn();

function makeMathQuestion(questionType: string, mathLatex: string, extra?: {
  inputs?: Array<{ id: string; inputType: string; correctAnswers: string[]; caseSensitive: boolean }>;
  extraBlocks?: Array<{ type: string; id?: string }>;
  options?: Array<{ text: string; correct: boolean }>;
  explanation?: string;
}) {
  const contentBlocks: Array<Record<string, unknown>> = [{ type: 'MATH', value: mathLatex }];
  for (const b of extra?.extraBlocks ?? []) {
    contentBlocks.push({ type: b.type, id: b.id });
  }
  return {
    id: 'qm',
    currentVersion: {
      id: 'vm',
      title: 'Math question',
      questionType,
      questionText: mathLatex,
      explanation: extra?.explanation ?? '',
      points: 5,
      difficultyLevel: 3,
      status: 'DRAFT',
      version: 1,
      content: { content: contentBlocks, inputs: extra?.inputs ?? [] },
      options: extra?.options ?? [],
    },
  };
}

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

function renderThemed(ui: React.ReactElement) {
  return render(<ThemeProvider theme={createTheme()}>{ui}</ThemeProvider>);
}

/**
 * Canvas formula preview. The right column now renders KaTeX previews too
 * (final result + steps), so the bare `equation-preview` testid is ambiguous —
 * the canvas block always comes first in DOM order (left column before right).
 */
function canvasPreview(): HTMLElement {
  const all = screen.getAllByTestId('equation-preview');
  if (all.length === 0) throw new Error('no equation-preview found');
  return all[0]!;
}

/**
 * Visual-explanation model: steps live in per-example accordions
 * (`MathExampleExplanations` + `ExplanationVisualEditor`), not in a single
 * textarea. Helpers below scope queries to the Example-1 / general editors.
 */
function exampleEditor(): HTMLElement {
  const accordion = document.querySelector('[data-example-index="1"]');
  if (accordion == null) throw new Error('example 1 accordion not found');
  return within(accordion as HTMLElement).getByTestId('explanation-visual-editor');
}

function generalEditor(): HTMLElement {
  const accordion = document.querySelector('[data-general="true"]');
  if (accordion == null) throw new Error('general explanation accordion not found');
  return within(accordion as HTMLElement).getByTestId('explanation-visual-editor');
}

function exampleEditorIsEmpty(): boolean {
  return within(exampleEditor()).queryByText('Пока нет объяснения') != null;
}

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
});

const defaultProps = {
  open: true,
  exerciseId: 42,
  questionId: null as string | null,
  onClose: vi.fn(),
};

describe('calculatedResult vs correctAnswer (NUMBER)', () => {
  it('completed expression with = shows the FINAL result inline, with no duplicate panels', async () => {
    mockGetQuestion.mockReturnValue(makeMathQuestion('NUMBER', '10 / 10 ='));
    renderInRouter(<QuestionComposer {...defaultProps} questionId="qm" />);
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });

    // 1. No big result panel under the formula anymore.
    expect(screen.queryByTestId('math-result')).toBeNull();
    expect(screen.queryByTestId('math-result-formula')).toBeNull();
    expect(screen.queryByText('Результат:')).toBeNull();

    // 2. The FINAL result (10/10 fully computed → 1) lives inline in the
    // answer context — never the intermediate unsimplified fraction, and
    // with NO separate «Математический результат» card header…
    await waitFor(() => {
      expect(screen.getByTestId('math-computed-answer')).toBeInTheDocument();
    });
    expect(screen.getByTestId('math-computed-formula').textContent).toBe('1');
    expect(screen.queryByText('Математический результат')).toBeNull();
    expect(screen.queryByTestId('math-computed-assigned')).toBeNull();
    expect(screen.queryByTestId('math-computed-stored')).toBeNull();
    expect(screen.getByRole('button', { name: 'Использовать как ответ' })).toBeInTheDocument();

    // …and there is NO separate step panel: steps are offered only through
    // the single existing explanation field (explicit insert action).
    expect(screen.queryByTestId('math-steps')).toBeNull();
    expect(screen.queryByTestId('math-step')).toBeNull();
    expect(screen.queryByText('Пошаговое решение')).toBeNull();
    expect(screen.getByRole('button', { name: 'Вставить шаги Примера 1' })).toBeInTheDocument();

    // 3. …but correctAnswer is still unset and explanation is NOT auto-written
    // (example section editor stays in its empty state).
    expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('');
    expect(exampleEditorIsEmpty()).toBe(true);
  });

  it('1/10 + 1/10 = keeps the computed panel focused on the answer and inserts steps into explanation', async () => {
    const user = userEvent.setup();
    mockGetQuestion.mockReturnValue(makeMathQuestion('NUMBER', '1/10 + 1/10 ='));
    renderInRouter(<QuestionComposer {...defaultProps} questionId="qm" />);
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });

    expect(screen.queryByTestId('math-computed-chain')).not.toBeInTheDocument();
    expect(screen.getByTestId('math-computed-formula')).toBeInTheDocument();

    // The generated steps are explicitly connected to the single explanation
    // field through the existing non-destructive insert action.
    await user.click(screen.getByRole('button', { name: 'Вставить шаги Примера 1' }));
    await waitFor(() => {
      expect(exampleEditorIsEmpty()).toBe(false);
    });
    expect(exampleEditor().textContent).toContain('\\frac{1}{10}');
    expect(exampleEditor().textContent).toContain('Знаменатели одинаковые, поэтому сразу складываем числители:');
    expect(exampleEditor().textContent).toContain('Складываем числители:');
    expect(exampleEditor().textContent).toContain('Сокращаем дробь на 2:');
    expect(exampleEditor().textContent).toContain('\\cancel{2}');

    // «Использовать как ответ» writes the FINAL simplified payload.
    await user.click(screen.getByRole('button', { name: 'Использовать как ответ' }));
    await waitFor(() => {
      expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('1/5');
    });
  });

  it('explicit click assigns the FINAL result; re-edit keeps the old answer until re-click', async () => {
    const user = userEvent.setup();
    mockGetQuestion.mockReturnValue(makeMathQuestion('NUMBER', '10 / 10 ='));
    renderInRouter(<QuestionComposer {...defaultProps} questionId="qm" />);
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });

    // 4/6. Explicit assignment → the single answer field holds the final value.
    await user.click(screen.getByRole('button', { name: 'Использовать как ответ' }));
    await waitFor(() => {
      expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('1');
    });
    // No duplicated assigned-state line: the ПРАВИЛЬНЫЙ ОТВЕТ field itself
    // is the single source of truth.
    expect(screen.queryByTestId('math-computed-assigned')).toBeNull();
    expect(screen.queryByTestId('math-computed-stored')).toBeNull();

    // 5/7. Change the expression: result updates to the new final, stored
    // answer does not; the answer field keeps showing the stale value.
    // The editor auto-opens on mount (block-count effect focuses the math
    // block), so click the canvas preview only when the input is closed:
    // clicking the inline preview while open merely blurs the focused input
    // and arms the 150ms blur-collapse timer, which unmounts it mid-scenario
    // and silently drops the change below (stale `1` in CI).
    if (screen.queryByLabelText('Математическое выражение (LaTeX)') == null) {
      await user.click(canvasPreview());
    }
    const input = await screen.findByLabelText('Математическое выражение (LaTeX)');
    fireEvent.change(input, { target: { value: '' } });
    // Let the `=`-gate commit `equals-absent` (anchor cleared, stale `1`
    // hidden per contract) before introducing the new expression — two
    // synchronous changes batch into one render and the intermediate state
    // is otherwise skipped, leaving a stale anchor.
    await waitFor(
      () => {
        expect(screen.queryByTestId('math-computed-answer')).toBeNull();
      },
      { timeout: 10000 },
    );
    // The blur-collapse timer may have unmounted the input while waiting:
    // re-open if needed. A cleared value renders the canvas placeholder
    // (no `equation-preview`), so prefer it over the KaTeX preview.
    if (screen.queryByLabelText('Математическое выражение (LaTeX)') == null) {
      const opener =
        screen.queryByText('Нажмите, чтобы ввести пример') ?? canvasPreview();
      await user.click(opener);
    }
    const reanchoredInput = await screen.findByLabelText('Математическое выражение (LaTeX)');
    // Используем fireEvent.change вместо user.clear/type, так как таймер blur (150ms)
    // может размонтировать инпут во время асинхронного userEvent, вызывая ошибку "element could not be focused".
    fireEvent.change(reanchoredInput, { target: { value: '10 / 2 =' } });
    await waitFor(
      () => {
        const formulaElement = screen.getByTestId('math-computed-formula');
        expect(formulaElement.textContent).toBe('5');
      },
      { timeout: 10000 },
    );
    expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('1');

    // 7. Repeated explicit use updates the answer to the new final.
    await user.click(screen.getByRole('button', { name: 'Использовать как ответ' }));
    await waitFor(() => {
      expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('5');
    });
  }, 10000);

  it('existing correctAnswer is preserved and restored as assigned', async () => {
    mockGetQuestion.mockReturnValue(
      makeMathQuestion('NUMBER', '10 / 10 =', { options: [{ text: '5', correct: true }] }),
    );
    renderInRouter(<QuestionComposer {...defaultProps} questionId="qm" />);
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });

    // 6/8/13. Reload restores: computed final 1, stored answer 5, no
    // auto-overwrite — the single answer field keeps the stored value.
    await waitFor(() => {
      expect(screen.getByTestId('math-computed-answer')).toBeInTheDocument();
    });
    expect(screen.getByTestId('math-computed-formula').textContent).toBe('1');
    expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('5');
    expect(screen.queryByTestId('math-computed-assigned')).toBeNull();
    expect(screen.queryByTestId('math-computed-stored')).toBeNull();
  });

  it('two math blocks never share a false assigned-state', async () => {
    mockGetQuestion.mockReturnValue({
      id: 'qm',
      currentVersion: {
        id: 'vm',
        title: 'Math question',
        questionType: 'NUMBER',
        questionText: 'two blocks',
        explanation: '',
        points: 5,
        difficultyLevel: 3,
        status: 'DRAFT',
        version: 1,
        content: {
          content: [
            { type: 'MATH', value: '10 / 10 =' },
            { type: 'MATH', value: '10 / 2 =' },
          ],
          inputs: [],
        },
        options: [{ text: '1', correct: true }],
      },
    });
    renderInRouter(<QuestionComposer {...defaultProps} questionId="qm" />);
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });

    // 14/16. Block A final (1) and block B final (5) each render their own
    // inline assist — never an intermediate — while the single answer field
    // keeps the stored value (1) with no auto-overwrite.
    const cards = await screen.findAllByTestId('math-computed-answer');
    expect(cards).toHaveLength(2);
    const formulas = screen.getAllByTestId('math-computed-formula').map((el) => el.textContent);
    expect(formulas).toEqual(['1', '5']);
    expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('1');
    expect(screen.queryByTestId('math-steps')).toBeNull();
  });

  it('manual correctAnswer edit keeps working and is not overwritten by re-calculation', async () => {
    const user = userEvent.setup();
    mockGetQuestion.mockReturnValue(makeMathQuestion('NUMBER', '10 / 10 ='));
    renderInRouter(<QuestionComposer {...defaultProps} questionId="qm" />);
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });

    // 11/14. Manual edit…
    await user.type(screen.getByPlaceholderText('Например: 42'), '42');
    expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('42');

    // …survives expression edits (no auto-sync in either direction).
    // The editor auto-opens on mount (see note above): click the canvas
    // preview only when the input is closed, otherwise the click merely
    // blurs the focused input and the 150ms blur-collapse timer unmounts it
    // mid-scenario, silently dropping the change below.
    if (screen.queryByLabelText('Математическое выражение (LaTeX)') == null) {
      await user.click(canvasPreview());
    }
    const input = await screen.findByLabelText('Математическое выражение (LaTeX)');
    fireEvent.change(input, { target: { value: '' } });
    // Same deterministic transition as above: commit `equals-absent` first
    // so the new `=` re-anchors from a clean gate state instead of racing
    // the stale `10 / 10` anchor.
    await waitFor(
      () => {
        expect(screen.queryByTestId('math-computed-answer')).toBeNull();
      },
      { timeout: 3000 },
    );
    // The blur-collapse timer may have unmounted the input while waiting:
    // re-open if needed (placeholder when the cleared canvas has no preview).
    if (screen.queryByLabelText('Математическое выражение (LaTeX)') == null) {
      const opener =
        screen.queryByText('Нажмите, чтобы ввести пример') ?? canvasPreview();
      await user.click(opener);
    }
    const reanchoredInput = await screen.findByLabelText('Математическое выражение (LaTeX)');
    fireEvent.change(reanchoredInput, { target: { value: '10 / 2 =' } });
    await waitFor(
      () => {
        const formulaElement = screen.getByTestId('math-computed-formula');
        expect(formulaElement.textContent).toBe('5');
      },
      { timeout: 10000 },
    );
    expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('42');
  }, 10000);

  it('invalid expression after = and division by zero offer no answer button and set nothing', async () => {
    mockGetQuestion.mockReturnValue(makeMathQuestion('NUMBER', '10/5 + ='));
    const { unmount } = renderInRouter(<QuestionComposer {...defaultProps} questionId="qm" />);
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });

    // 8. Invalid: error shown inline, no formula, no buttons, no answer,
    // and no explanation insert action.
    expect(await screen.findByTestId('math-computed-error')).toBeInTheDocument();
    expect(screen.queryByTestId('math-result')).toBeNull();
    expect(screen.queryByTestId('math-computed-formula')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Использовать как ответ' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Вставить шаги Примера 1' })).toBeNull();
    expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('');
    unmount();

    // 9. Division by zero: same contract, engine message, never NaN/Infinity.
    mockGetQuestion.mockReturnValue(makeMathQuestion('NUMBER', '1/0 ='));
    renderInRouter(<QuestionComposer {...defaultProps} questionId="qm" />);
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });
    const error = await screen.findByTestId('math-computed-error');
    expect(error.textContent).toContain('Деление на ноль');
    expect(error.textContent).not.toMatch(/NaN|Infinity|undefined/);
    expect(screen.queryByRole('button', { name: 'Использовать как ответ' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Вставить шаги Примера 1' })).toBeNull();
    expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('');
  });
});

describe('calculatedResult vs correctAnswer (EXPRESSION placeholders)', () => {
  it('explicit click fills the existing placeholder with the FINAL result', async () => {
    const user = userEvent.setup();
    mockGetQuestion.mockReturnValue(
      makeMathQuestion('EXPRESSION', '1/2 + 1/3 =', {
        extraBlocks: [{ type: 'INPUT', id: 'ph_1' }],
        inputs: [{ id: 'ph_1', inputType: 'TEXT', correctAnswers: [], caseSensitive: false }],
      }),
    );
    renderInRouter(<QuestionComposer {...defaultProps} questionId="qm" />);
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });

    // Final 5/6 inline in the answer context…
    await waitFor(() => {
      expect(screen.getByTestId('math-computed-formula').textContent).toBe('\\frac{5}{6}');
    });
    // …with NO separate step panel: the full sequence is available only via
    // the Example-1 section editor (explicit insert; header line dropped by design).
    expect(screen.queryByTestId('math-steps')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Вставить шаги Примера 1' }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Вставить шаги Примера 1' })).toBeNull();
    });
    expect(exampleEditorIsEmpty()).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Использовать как ответ' }));
    await waitFor(() => {
      expect(screen.getByDisplayValue('5/6')).toBeInTheDocument();
    });
  });

  it('explicit click with no placeholder creates one prefilled (no silent no-op)', async () => {
    const user = userEvent.setup();
    mockGetQuestion.mockReturnValue(makeMathQuestion('EXPRESSION', '1/2 + 1/3 ='));
    renderInRouter(<QuestionComposer {...defaultProps} questionId="qm" />);
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(screen.getByTestId('math-computed-formula').textContent).toBe('\\frac{5}{6}');
    });
    await user.click(screen.getByRole('button', { name: 'Использовать как ответ' }));
    await waitFor(() => {
      expect(screen.getByDisplayValue('5/6')).toBeInTheDocument();
    });
  });
});

describe('calculation alone creates nothing (no auto-answer, no auto-placeholder)', () => {
  it('result is shown while the answer side stays empty', async () => {
    mockGetQuestion.mockReturnValue(makeMathQuestion('EXPRESSION', '1/2 + 1/3 ='));
    renderInRouter(<QuestionComposer {...defaultProps} questionId="qm" />);
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });

    // 1–4. calculatedResult exists (final 5/6)…
    await waitFor(() => {
      expect(screen.getByTestId('math-computed-formula').textContent).toBe('\\frac{5}{6}');
    });
    expect(screen.queryByTestId('math-computed-assigned')).toBeNull();
    expect(screen.queryByTestId('math-computed-stored')).toBeNull();
    expect(screen.queryByTestId('math-steps')).toBeNull();
    // …but neither an answer nor a placeholder was created for it, and the
    // explanation was NOT auto-filled (explicit insert only).
    expect(exampleEditorIsEmpty()).toBe(true);
    expect(
      screen.getByText('Добавьте блок «Ответ» в холст, чтобы связать поле ввода с правильным значением.'),
    ).toBeInTheDocument();
  });

  it('multiple placeholders never produce a false assigned-state', async () => {
    mockGetQuestion.mockReturnValue(
      makeMathQuestion('EXPRESSION', '1/2 + 1/3 =', {
        extraBlocks: [
          { type: 'INPUT', id: 'ph_1' },
          { type: 'INPUT', id: 'ph_2' },
        ],
        inputs: [
          { id: 'ph_1', inputType: 'TEXT', correctAnswers: ['9'], caseSensitive: false },
          { id: 'ph_2', inputType: 'TEXT', correctAnswers: [], caseSensitive: false },
        ],
      }),
    );
    renderInRouter(<QuestionComposer {...defaultProps} questionId="qm" />);
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });

    // 15. Final 5/6 vs focused-or-first target answer 9 → the single
    // placeholder field keeps its stored value, no auto-overwrite.
    await waitFor(() => {
      expect(screen.getByTestId('math-computed-formula').textContent).toBe('\\frac{5}{6}');
    });
    expect(screen.getByDisplayValue('9')).toBeInTheDocument();
    expect(screen.queryByTestId('math-computed-assigned')).toBeNull();
    expect(screen.queryByTestId('math-computed-stored')).toBeNull();
  });
});

describe('single explanation field integration (no duplicate step panel)', () => {
  it('insert writes steps into the existing field; user text is appended to, never replaced', async () => {
    const user = userEvent.setup();
    mockGetQuestion.mockReturnValue(
      makeMathQuestion('NUMBER', '10/2 + 10/2=', { explanation: 'Моё объяснение' }),
    );
    renderInRouter(<QuestionComposer {...defaultProps} questionId="qm" />);
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });

    // Existing user explanation survives evaluation untouched (no auto-write):
    // general section intact, example section empty.
    expect(within(generalEditor()).getByText('Моё объяснение')).toBeInTheDocument();
    expect(exampleEditorIsEmpty()).toBe(true);
    expect(screen.queryByTestId('math-steps')).toBeNull();
    expect(screen.queryByText('Пошаговое решение')).toBeNull();

    // Explicit insert writes the generated sequence into the Example-1
    // section; the general user text is untouched.
    await user.click(screen.getByRole('button', { name: 'Вставить шаги Примера 1' }));
    expect(within(generalEditor()).getByText('Моё объяснение')).toBeInTheDocument();
    expect(exampleEditorIsEmpty()).toBe(false);

    // Inserted once → the offer hides, so no duplicate insertion is possible.
    expect(screen.queryByRole('button', { name: 'Вставить шаги Примера 1' })).toBeNull();

    // The section stays editable: append a block and type into it.
    await user.click(within(exampleEditor()).getByRole('button', { name: 'Текст' }));
    const fields = within(exampleEditor()).getAllByPlaceholderText('Пояснение…');
    const lastField = fields[fields.length - 1]!;
    await user.type(lastField, '(проверено)');
    expect((lastField as HTMLInputElement).value).toContain('(проверено)');
  });

  it('empty explanation is filled, not appended', async () => {
    const user = userEvent.setup();
    mockGetQuestion.mockReturnValue(makeMathQuestion('NUMBER', '1/2 + 1/3='));
    renderInRouter(<QuestionComposer {...defaultProps} questionId="qm" />);
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(screen.getByTestId('math-computed-formula').textContent).toBe('\\frac{5}{6}');
    });
    await user.click(screen.getByRole('button', { name: 'Вставить шаги Примера 1' }));
    // Steps land in the Example-1 section (header dropped by design);
    // the offer hides once inserted.
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Вставить шаги Примера 1' })).toBeNull();
    });
    expect(exampleEditorIsEmpty()).toBe(false);
  });

  it('existing explanation question loads intact when there is no math to offer', async () => {
    mockGetQuestion.mockReturnValue(
      makeMathQuestion('NUMBER', '10 / 10', { explanation: 'Сохранённое объяснение' }),
    );
    renderInRouter(<QuestionComposer {...defaultProps} questionId="qm" />);
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });

    // No `=` → no computed UI and no insert action; stored text is intact
    // in the general section.
    expect(screen.queryByTestId('math-computed-answer')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Вставить шаги Примера 1' })).toBeNull();
    expect(within(generalEditor()).getByText('Сохранённое объяснение')).toBeInTheDocument();
  });
});

describe('MathResultPanel separation contract (isolated)', () => {
  it('stored answer equal to result shows «✓ Ответ назначен: X»; button stays for re-assign', () => {
    renderThemed(<MathResultPanel analysis={analyzeLatex('10 / 10 =')} storedAnswer="10/10" onUseAsAnswer={vi.fn()} />);
    expect(screen.getByTestId('math-result-formula').textContent).toContain('\\frac{10}{10}');
    expect(screen.getByTestId('math-result-assigned').textContent).toContain('✓ Ответ назначен: 10/10');
    expect(screen.queryByTestId('math-result-stored')).toBeNull();
    expect(screen.getByRole('button', { name: 'Использовать как ответ' })).toBeInTheDocument();
  });

  it('different stored answer shows divergence «Ответ: Y», never a false assigned-state', () => {
    renderThemed(<MathResultPanel analysis={analyzeLatex('10 / 2 =')} storedAnswer="1" onUseAsAnswer={vi.fn()} />);
    expect(screen.getByTestId('math-result-formula').textContent).toContain('\\frac{10}{2}');
    expect(screen.queryByTestId('math-result-assigned')).toBeNull();
    expect(screen.getByTestId('math-result-stored').textContent).toContain('Ответ: 1');
    expect(screen.getByRole('button', { name: 'Использовать как ответ' })).toBeInTheDocument();
  });

  it('no stored answer shows neither assigned nor stored lines', () => {
    renderThemed(<MathResultPanel analysis={analyzeLatex('10 / 10 =')} onUseAsAnswer={vi.fn()} />);
    expect(screen.getByTestId('math-result-formula').textContent).toContain('\\frac{10}{10}');
    expect(screen.queryByTestId('math-result-assigned')).toBeNull();
    expect(screen.queryByTestId('math-result-stored')).toBeNull();
  });

  it('lesson-editor mode (no onUseAsAnswer) shows the result with no button', () => {
    renderThemed(<MathResultPanel analysis={analyzeLatex('2 + 3 * 4 =')} />);
    expect(screen.getByTestId('math-result-formula').textContent).toContain('14');
    expect(screen.queryByRole('button', { name: 'Использовать как ответ' })).toBeNull();
  });

  it('invalid analysis never offers the button', () => {
    renderThemed(<MathResultPanel analysis={analyzeLatex('1/0 =')} onUseAsAnswer={vi.fn()} />);
    expect(screen.getByTestId('math-result-error')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Использовать как ответ' })).toBeNull();
  });

  it('awaiting-equals analysis renders nothing at all', () => {
    const { container } = renderThemed(
      <MathResultPanel analysis={analyzeLatex('10 / 10')} onUseAsAnswer={vi.fn()} />,
    );
    expect(container.textContent).toBe('');
  });

  it('showFullChain=true renders CalculationStep[] with RU reduction explanation', () => {
    renderThemed(
      <MathResultPanel
        analysis={analyzeLatex('1/10 + 1/10 =')}
        onUseAsAnswer={vi.fn()}
        showFullChain
      />,
    );

    const fullChain = screen.getByTestId('math-result-full-chain');
    expect(fullChain).toBeInTheDocument();
    const chain = within(fullChain).getByTestId('calculation-chain');
    const reductionExplanation = within(chain).getByText('Сократили на 2');
    const reductionRow = reductionExplanation.closest('[data-testid^="step-row-"]');
    expect(reductionRow?.querySelector('[data-testid^="step-formula-"]')?.innerHTML).toContain('\\cancel{2}');
    expect(within(chain).getByText('Сократили на 2')).toBeInTheDocument();
  });
});

describe('explicit = gate (no = → formula only)', () => {
  it('expression without = shows no result, button, hint, or error — and no answer', async () => {
    mockGetQuestion.mockReturnValue(makeMathQuestion('NUMBER', '10 / 10'));
    renderInRouter(<QuestionComposer {...defaultProps} questionId="qm" />);
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });

    expect(canvasPreview()).toBeInTheDocument();
    expect(screen.queryByTestId('math-result')).toBeNull();
    expect(screen.queryByTestId('math-computed-answer')).toBeNull();
    expect(screen.queryByTestId('math-computed-formula')).toBeNull();
    expect(screen.queryByTestId('math-computed-error')).toBeNull();
    expect(screen.queryByTestId('math-computed-hint')).toBeNull();
    expect(screen.queryByTestId('math-steps')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Использовать как ответ' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Вставить шаги Примера 1' })).toBeNull();
    expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('');
  });

  it('typing = reveals the final result; removing = hides it while correctAnswer survives', async () => {
    const user = userEvent.setup();
    mockGetQuestion.mockReturnValue(makeMathQuestion('NUMBER', '10 / 10'));
    renderInRouter(<QuestionComposer {...defaultProps} questionId="qm" />);
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });
    expect(screen.queryByTestId('math-computed-answer')).toBeNull();

    // Add = → final result appears in the right column.
    await user.click(canvasPreview());
    // The blur-collapse timer can swallow the open: re-open if needed.
    if (screen.queryByLabelText('Математическое выражение (LaTeX)') == null) {
      await user.click(canvasPreview());
    }
    const input = await screen.findByLabelText('Математическое выражение (LaTeX)');
    // Deterministic '=' insertion: real keystrokes race the blur-collapse
    // timer under load (keystroke lands, then the pending recompute is
    // dropped and the formula never appears). Route through a change event
    // like the 5/7 transition above — same value transition, same assertions.
    fireEvent.change(input, { target: { value: '10 / 10 =' } });
    await waitFor(
      () => {
        const formulaElement = screen.getByTestId('math-computed-formula');
        expect(formulaElement.textContent).toBe('1');
      },
      { timeout: 5000 },
    );
    expect(screen.getByRole('button', { name: 'Использовать как ответ' })).toBeInTheDocument();

    // Assign, then remove = → computed UI gone, stored answer kept.
    // Refocus first: the assign-button click may have collapsed the editor
    // via the blur timer.
    await user.click(screen.getByRole('button', { name: 'Использовать как ответ' }));
    await waitFor(() => {
      expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('1');
    });
    await user.click(canvasPreview());
    const liveInput = await screen.findByLabelText('Математическое выражение (LaTeX)');
    await user.clear(liveInput);
    // `clear` may drop focus (blur-collapse timer unmounts the input):
    // re-focus the math field before typing so keystrokes reach it.
    if (screen.queryByLabelText('Математическое выражение (LaTeX)') == null) {
      await user.click(canvasPreview());
    }
    const focusedInput =
      (await screen.findByLabelText('Математическое выражение (LaTeX)')) as HTMLInputElement;
    // Atomic rewrite (not keystrokes): under load the blur-collapse timer
    // can remount the input mid-typing and the tail keystrokes are lost,
    // committing a partial prefix (e.g. '10' → stale final '10').
    fireEvent.change(focusedInput, { target: { value: '10 / 10' } });
    await waitFor(
      () => {
        expect(screen.queryByTestId('math-computed-answer')).toBeNull();
      },
      { timeout: 3000 },
    );
    expect(screen.queryByRole('button', { name: 'Использовать как ответ' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Вставить шаги Примера 1' })).toBeNull();
    expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('1');

    // Re-add = → final restored in the single answer field.
    // Re-query: the element reference may be stale after re-renders.
    // The blur-collapse timer (150ms) may have unmounted the input back
    // into the KaTeX preview — re-open the editor if needed.
    if (screen.queryByLabelText('Математическое выражение (LaTeX)') == null) {
      await user.click(canvasPreview());
    }
    const reliveInput =
      (await screen.findByLabelText('Математическое выражение (LaTeX)')) as HTMLInputElement;
    // Atomic rewrite for the same reason: re-add '=' to the known expression.
    fireEvent.change(reliveInput, { target: { value: '10 / 10 =' } });
    await waitFor(
      () => {
        expect(screen.getByTestId('math-computed-formula').textContent).toBe('1');
      },
      { timeout: 3000 },
    );
    expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('1');
  });

  it('completed equality evaluates the left part; variable equation stays a hint', () => {
    const { unmount } = renderThemed(
      <MathResultPanel analysis={analyzeLatex('2 + 3 = 5')} onUseAsAnswer={vi.fn()} />,
    );
    expect(screen.getByTestId('math-result-formula').textContent).toContain('5');
    unmount();

    renderThemed(
      <MathResultPanel analysis={analyzeLatex('2x + 5 = 17')} onUseAsAnswer={vi.fn()} />,
    );
    expect(screen.getByTestId('math-result-hint')).toBeInTheDocument();
    expect(screen.queryByTestId('math-result')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Использовать как ответ' })).toBeNull();
  });

  it('lone = renders nothing and assigns nothing', () => {
    const { container } = renderThemed(
      <MathResultPanel analysis={analyzeLatex(' = ')} onUseAsAnswer={vi.fn()} />,
    );
    expect(container.textContent).toBe('');
  });
});

describe('QuestionComposer math — right column shows final, steps live in the explanation field', () => {
  it('first = reveals the FINAL result; the button assigns the final', async () => {
    const user = userEvent.setup();
    mockGetQuestion.mockReturnValue(makeMathQuestion('NUMBER', '10/2 + 10/2'));
    renderInRouter(<QuestionComposer {...defaultProps} questionId="qm" />);
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });
    // No `=` yet → formula only, answer context empty, no insert action.
    expect(screen.queryByTestId('math-computed-answer')).toBeNull();
    expect(screen.queryByTestId('math-steps')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Вставить шаги Примера 1' })).toBeNull();

    await user.click(canvasPreview());
    // The blur-collapse timer can swallow the open: re-open if needed.
    if (screen.queryByLabelText('Математическое выражение (LaTeX)') == null) {
      await user.click(canvasPreview());
    }
    const input = await screen.findByLabelText('Математическое выражение (LaTeX)') as HTMLInputElement;
    // First `=` inserts the character; the gate anchors and the answer
    // context shows the FINAL result (10) — never the first intermediate step.
    await user.type(input, '=');
    await waitFor(
      () => {
        expect(screen.getByTestId('math-computed-formula').textContent).toBe('10');
      },
      { timeout: 3000 },
    );
    expect(input.value).toBe('10/2 + 10/2=');

    // The full engine sequence is available ONLY through the Example-1
    // section editor — no second panel…
    expect(screen.queryByTestId('math-steps')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Вставить шаги Примера 1' }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Вставить шаги Примера 1' })).toBeNull();
    });
    expect(exampleEditorIsEmpty()).toBe(false);

    // …and the answer button assigns the final, not an intermediate step.
    await user.click(screen.getByRole('button', { name: 'Использовать как ответ' }));
    await waitFor(() => {
      expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('10');
    });
  });

  it('repeated = keeps the final result and never accumulates = characters', async () => {
    const user = userEvent.setup();
    mockGetQuestion.mockReturnValue(makeMathQuestion('NUMBER', '10/2 + 10/2'));
    renderInRouter(<QuestionComposer {...defaultProps} questionId="qm" />);
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });

    await user.click(canvasPreview());
    // The blur-collapse timer can swallow the open: re-open if needed.
    if (screen.queryByLabelText('Математическое выражение (LaTeX)') == null) {
      await user.click(canvasPreview());
    }
    const input = await screen.findByLabelText('Математическое выражение (LaTeX)') as HTMLInputElement;
    await user.type(input, '=');
    await waitFor(
      () => {
        expect(screen.getByTestId('math-computed-formula').textContent).toBe('10');
      },
      { timeout: 3000 },
    );

    // Repeated `=` is consumed by the shared stepping transition (no insert).
    // Reuse the focused node: re-querying here races the blur-collapse timer
    // (the input unmounts 150ms after blur), yielding a stale/detached lookup.
    const live = (
      screen.queryByLabelText('Математическое выражение (LaTeX)') ?? input
    ) as HTMLInputElement;
    fireEvent.keyDown(live, { key: '=' });
    fireEvent.keyDown(live, { key: '=' });
    fireEvent.keyDown(live, { key: '=' });
    expect(screen.getByTestId('math-computed-formula').textContent).toBe('10');
    expect(live.value).toBe('10/2 + 10/2=');
    expect(canvasPreview().textContent?.match(/=/g)?.length).toBe(1);
  });

  it('editing the expression after = hides the stale result until a new = press', async () => {
    mockGetQuestion.mockReturnValue(makeMathQuestion('NUMBER', '10/2 + 10/2'));
    renderInRouter(<QuestionComposer {...defaultProps} questionId="qm" />);
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });
    expect(screen.queryByTestId('math-computed-answer')).toBeNull();

    // FireEvent-driven: mount the editor, then drive the value through
    // onChange like a real keystroke would.
    fireEvent.mouseDown(canvasPreview());
    const input = (await screen.findByLabelText('Математическое выражение (LaTeX)')) as HTMLInputElement;
    fireEvent.change(input, { target: { value: '10/2 + 10/2=' } });
    await waitFor(
      () => {
        expect(screen.getByTestId('math-computed-formula').textContent).toBe('10');
      },
      { timeout: 3000 },
    );

    // `=` is still present but the expression changed → the stale result
    // (and its insert action) must NOT leak; the column hides like the old panel did.
    // Both hide: `MathAnswerAssist` filters on `anchored`, and
    // `MathExampleExplanations.renderInsertButton` returns null when
    // `!example.anchored` — so the button-null assertion below is correct.
    fireEvent.change(input, { target: { value: '10/2 + 11/2=' } });
    await waitFor(
      () => {
        expect(screen.queryByTestId('math-computed-answer')).toBeNull();
      },
      { timeout: 3000 },
    );
    expect(screen.queryByTestId('math-steps')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Вставить шаги Примера 1' })).toBeNull();

    // Explicit `=` press is consumed as re-anchor (not inserted) and shows
    // the fresh final with its own insertable sequence.
    const live = (await screen.findByLabelText('Математическое выражение (LaTeX)')) as HTMLInputElement;
    fireEvent.keyDown(live, { key: '=' });
    await waitFor(
      () => {
        expect(screen.getByTestId('math-computed-answer')).toBeInTheDocument();
      },
      { timeout: 3000 },
    );
    expect(screen.getByRole('button', { name: 'Вставить шаги Примера 1' })).toBeInTheDocument();
    expect(live.value).toBe('10/2 + 11/2=');
  });

  it('blur → refocus inside the 150ms grace keeps the editor open', async () => {
    mockGetQuestion.mockReturnValue(makeMathQuestion('NUMBER', '10 / 10 ='));
    renderInRouter(<QuestionComposer {...defaultProps} questionId="qm" />);
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });
    const input = (await screen.findByLabelText(
      'Математическое выражение (LaTeX)',
    )) as HTMLInputElement;
    // Real focus round-trip inside the grace window: the delayed blur used
    // to collapse anyway, unmounting a focused, actively edited input —
    // any edit dispatched in that window was silently dropped (the change
    // never reached React because the node was already detached).
    input.focus();
    expect(input).toHaveFocus();
    input.blur();
    input.focus();
    expect(input).toHaveFocus();
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(screen.queryByLabelText('Математическое выражение (LaTeX)')).toBeInTheDocument();
    expect(input).toHaveFocus();
  });

  it('unfocused dialog-toolbar = keeps the final result instead of appending =', async () => {
    mockGetQuestion.mockReturnValue(makeMathQuestion('NUMBER', '10/2 + 10/2'));
    renderInRouter(<QuestionComposer {...defaultProps} questionId="qm" />);
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });

    fireEvent.mouseDown(canvasPreview());
    const input = (await screen.findByLabelText('Математическое выражение (LaTeX)')) as HTMLInputElement;
    fireEvent.change(input, { target: { value: '10/2 + 10/2=' } });
    await waitFor(
      () => {
        expect(screen.getByTestId('math-computed-formula').textContent).toBe('10');
      },
      { timeout: 3000 },
    );

    // Blur the math input → the editor falls back to the blurred view (the
    // input unmounts after the 150ms blur timer) and the keyboard `=` path
    // is gone. The dialog-level toolbar must still use the shared transition.
    fireEvent.blur(input);
    await waitFor(() => {
      expect(screen.queryByLabelText('Математическое выражение (LaTeX)')).toBeNull();
    });

    fireEvent.click(screen.getByText('Математический редактор'));
    fireEvent.click(screen.getByRole('button', { name: 'Равно' }));
    // Still the final — and still a single `=`.
    expect(screen.getByTestId('math-computed-formula').textContent).toBe('10');
    expect(canvasPreview().textContent?.match(/=/g)?.length).toBe(1);
  });
});
// force rebuild вторник,  8 декабря 2026 г. 17:21:22 (MSK)
