import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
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
 *   non-destructive «Вставить пошаговое решение» action (never auto-written,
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
    expect(screen.getByRole('button', { name: 'Вставить пошаговое решение' })).toBeInTheDocument();

    // 3. …but correctAnswer is still unset and explanation is NOT auto-written.
    expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('');
    expect(screen.getByPlaceholderText(/Пошаговое решение/)).toHaveValue('');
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
    await user.click(canvasPreview());
    const input = await screen.findByLabelText('Математическое выражение (LaTeX)');
    await user.clear(input);
    await user.type(input, '10 / 2 =');
    await waitFor(() => {
      expect(screen.getByTestId('math-computed-formula').textContent).toBe('5');
    });
    expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('1');

    // 7. Repeated explicit use updates the answer to the new final.
    await user.click(screen.getByRole('button', { name: 'Использовать как ответ' }));
    await waitFor(() => {
      expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('5');
    });
  });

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
    await user.click(canvasPreview());
    const input = await screen.findByLabelText('Математическое выражение (LaTeX)');
    await user.clear(input);
    await user.type(input, '10 / 2 =');
    await waitFor(() => {
      expect(screen.getByTestId('math-computed-formula').textContent).toBe('5');
    });
    expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('42');
  });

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
    expect(screen.queryByRole('button', { name: 'Вставить пошаговое решение' })).toBeNull();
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
    expect(screen.queryByRole('button', { name: 'Вставить пошаговое решение' })).toBeNull();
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
    // the single explanation field (explicit insert keeps the final + steps).
    expect(screen.queryByTestId('math-steps')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Вставить пошаговое решение' }));
    const explanation = screen.getByPlaceholderText(/Пошаговое решение/);
    expect(explanation).toHaveValue(expect.stringContaining('Пошаговое решение:'));
    expect(explanation).toHaveValue(expect.stringContaining('\\frac{5}{6}'));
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
    expect(screen.getByPlaceholderText(/Пошаговое решение/)).toHaveValue('');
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

    // Existing user explanation survives evaluation untouched (no auto-write).
    const explanation = screen.getByPlaceholderText(/Пошаговое решение/);
    expect(explanation).toHaveValue('Моё объяснение');
    expect(screen.queryByTestId('math-steps')).toBeNull();
    expect(screen.queryByText('Пошаговое решение')).toBeNull();

    // Explicit insert appends the generated sequence after the user text.
    await user.click(screen.getByRole('button', { name: 'Вставить пошаговое решение' }));
    expect(explanation).toHaveValue(expect.stringContaining('Моё объяснение'));
    expect(explanation).toHaveValue(expect.stringContaining('Пошаговое решение:'));
    expect(explanation).toHaveValue(expect.stringContaining('10'));

    // Inserted once → the offer hides, so no duplicate insertion is possible.
    expect(screen.queryByRole('button', { name: 'Вставить пошаговое решение' })).toBeNull();

    // The field stays editable.
    await user.type(explanation, ' (проверено)');
    expect(explanation).toHaveValue(expect.stringContaining('(проверено)'));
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
    await user.click(screen.getByRole('button', { name: 'Вставить пошаговое решение' }));
    const explanation = screen.getByPlaceholderText(/Пошаговое решение/);
    expect(explanation).toHaveValue(expect.stringContaining('Пошаговое решение:'));
    expect(explanation).toHaveValue(expect.stringContaining('\\frac{5}{6}'));
  });

  it('existing explanation question loads intact when there is no math to offer', async () => {
    mockGetQuestion.mockReturnValue(
      makeMathQuestion('NUMBER', '10 / 10', { explanation: 'Сохранённое объяснение' }),
    );
    renderInRouter(<QuestionComposer {...defaultProps} questionId="qm" />);
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });

    // No `=` → no computed UI and no insert action; stored text is intact.
    expect(screen.queryByTestId('math-computed-answer')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Вставить пошаговое решение' })).toBeNull();
    expect(screen.getByPlaceholderText(/Пошаговое решение/)).toHaveValue('Сохранённое объяснение');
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
    expect(screen.queryByRole('button', { name: 'Вставить пошаговое решение' })).toBeNull();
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
    const input = await screen.findByLabelText('Математическое выражение (LaTeX)');
    await user.type(input, '=');
    await waitFor(() => {
      expect(screen.getByTestId('math-computed-formula').textContent).toBe('1');
    });
    expect(screen.getByRole('button', { name: 'Использовать как ответ' })).toBeInTheDocument();

    // Assign, then remove = → computed UI gone, stored answer kept.
    await user.click(screen.getByRole('button', { name: 'Использовать как ответ' }));
    await waitFor(() => {
      expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('1');
    });
    await user.clear(input);
    await user.type(input, '10 / 10');
    await waitFor(() => {
      expect(screen.queryByTestId('math-computed-answer')).toBeNull();
    });
    expect(screen.queryByRole('button', { name: 'Использовать как ответ' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Вставить пошаговое решение' })).toBeNull();
    expect(screen.getByPlaceholderText('Например: 42')).toHaveValue('1');

    // Re-add = → final restored in the single answer field.
    await user.type(input, ' =');
    await waitFor(() => {
      expect(screen.getByTestId('math-computed-formula').textContent).toBe('1');
    });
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
    expect(screen.queryByRole('button', { name: 'Вставить пошаговое решение' })).toBeNull();

    await user.click(canvasPreview());
    const input = await screen.findByLabelText('Математическое выражение (LaTeX)') as HTMLInputElement;
    // First `=` inserts the character; the gate anchors and the answer
    // context shows the FINAL result (10) — never the first intermediate step.
    await user.type(input, '=');
    await waitFor(() => {
      expect(screen.getByTestId('math-computed-formula').textContent).toBe('10');
    });
    expect(input.value).toBe('10/2 + 10/2=');

    // The full engine sequence is available ONLY through the single
    // explanation field — no second panel…
    expect(screen.queryByTestId('math-steps')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Вставить пошаговое решение' }));
    const explanation = screen.getByPlaceholderText(/Пошаговое решение/);
    expect(explanation).toHaveValue(expect.stringContaining('10/2 + 10/2'));
    expect(explanation).toHaveValue(expect.stringContaining('10+10'));
    expect(explanation).toHaveValue(expect.stringContaining('\\frac{20}{2}'));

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
    const input = await screen.findByLabelText('Математическое выражение (LaTeX)') as HTMLInputElement;
    await user.type(input, '=');
    await waitFor(() => {
      expect(screen.getByTestId('math-computed-formula').textContent).toBe('10');
    });

    // Repeated `=` is consumed by the shared stepping transition (no insert).
    const live = await screen.findByLabelText('Математическое выражение (LaTeX)') as HTMLInputElement;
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
    await waitFor(() => {
      expect(screen.getByTestId('math-computed-formula').textContent).toBe('10');
    });

    // `=` is still present but the expression changed → the stale result
    // (and its insert action) must NOT leak; the column hides like the old panel did.
    fireEvent.change(input, { target: { value: '10/2 + 11/2=' } });
    await waitFor(() => {
      expect(screen.queryByTestId('math-computed-answer')).toBeNull();
    });
    expect(screen.queryByTestId('math-steps')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Вставить пошаговое решение' })).toBeNull();

    // Explicit `=` press is consumed as re-anchor (not inserted) and shows
    // the fresh final with its own insertable sequence.
    const live = (await screen.findByLabelText('Математическое выражение (LaTeX)')) as HTMLInputElement;
    fireEvent.keyDown(live, { key: '=' });
    await waitFor(() => {
      expect(screen.getByTestId('math-computed-answer')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Вставить пошаговое решение' })).toBeInTheDocument();
    expect(live.value).toBe('10/2 + 11/2=');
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
    await waitFor(() => {
      expect(screen.getByTestId('math-computed-formula').textContent).toBe('10');
    });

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
