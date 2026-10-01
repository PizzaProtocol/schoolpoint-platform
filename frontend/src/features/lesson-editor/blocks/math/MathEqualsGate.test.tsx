import { describe, expect, it, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
// See MathBlock.test.tsx: editorStore must evaluate before MathBlock because
// of the registry module cycle.
import { useEditorStore } from '../../model/editorStore';
import { MathBlockEditor } from './MathBlock';
import type { MathBlock } from '../../model/types';

// Same cheap renderLatex passthrough as MathBlock.test.tsx — these tests only
// need the produced LaTeX strings, not real KaTeX markup.
vi.mock('./renderLatex', () => ({
  renderLatex: (latex: string) =>
    latex.trim().length === 0 ? null : `<span class="mock-katex">${latex}</span>`,
}));

beforeEach(() => {
  useEditorStore.getState().reset();
  useEditorStore.getState().setReadOnly(false);
});

function setupMathEditor(): { input: HTMLTextAreaElement } {
  const blockId = useEditorStore.getState().insertBlockAt('MATH', 0)!;
  const block = useEditorStore.getState().document.blocks.find((b) => b.id === blockId) as MathBlock;
  render(<MathBlockEditor block={block} readOnly={false} />);
  const input = screen.getByLabelText('Математическое выражение (LaTeX)') as HTMLTextAreaElement;
  return { input };
}

function resultText(): string | null {
  return screen.queryByTestId('math-result')?.textContent ?? null;
}

async function typeExpression(input: HTMLTextAreaElement, expr: string): Promise<void> {
  const user = userEvent.setup();
  await user.type(input, expr);
}

describe('MathBlockEditor — strict = gate (no = → no result)', { timeout: 30_000 }, () => {
  it('shows no result while the expression has no =', async () => {
    const { input } = setupMathEditor();
    await typeExpression(input, '10/2+10/2');

    expect(input.value).toBe('10/2+10/2');
    expect(screen.queryByTestId('math-result')).toBeNull();
    expect(screen.queryByText('Результат:')).toBeNull();
    expect(screen.queryByText(/Использовать как ответ/)).toBeNull();
  });

  it('first = shows the first step, not the final value', async () => {
    const { input } = setupMathEditor();
    await typeExpression(input, '10/2+10/2=');

    await waitFor(() => expect(screen.getByTestId('math-result')).toBeInTheDocument());
    expect(resultText()).toContain('10+10');
    expect(screen.getByText(/Шаг 1/)).toBeInTheDocument();
  });

  it('second and third = advance through 20/2 to the final 10', async () => {
    const { input } = setupMathEditor();
    await typeExpression(input, '10/2+10/2=');
    await waitFor(() => expect(screen.getByTestId('math-result')).toBeInTheDocument());

    fireEvent.keyDown(input, { key: '=' });
    await waitFor(() => expect(resultText()).toContain('20'));
    expect(resultText()).not.toContain('10+10');

    fireEvent.keyDown(input, { key: '=' });
    await waitFor(() => expect(resultText()).not.toContain('10+10'));

    // Final step: the panel shows the bare final value with no step indicator.
    fireEvent.keyDown(input, { key: '=' });
    await waitFor(() => expect(screen.queryByText(/Шаг/)).toBeNull());
    expect(resultText()).toContain('10');
  });

  it('removing = hides the result and re-adding = restarts from the first step', async () => {
    const { input } = setupMathEditor();
    await typeExpression(input, '10/2+10/2=');
    await waitFor(() => expect(screen.getByTestId('math-result')).toBeInTheDocument());

    // Advance once so a restart is observable (step 0 → step 1).
    fireEvent.keyDown(input, { key: '=' });
    await waitFor(() => expect(resultText()).not.toContain('10+10'));

    // Delete the trailing = : result must disappear immediately.
    fireEvent.change(input, { target: { value: '10/2+10/2' } });
    expect(screen.queryByTestId('math-result')).toBeNull();

    // Re-adding = starts the sequence over from the first step.
    const user = userEvent.setup();
    await user.type(input, '=');
    await waitFor(() => expect(screen.getByTestId('math-result')).toBeInTheDocument());
    expect(resultText()).toContain('10+10');
  });

  it('editing the expression after = hides the result until a new = press', async () => {
    const { input } = setupMathEditor();
    await typeExpression(input, '10/2+10/2=');
    await waitFor(() => expect(screen.getByTestId('math-result')).toBeInTheDocument());

    // = is still present, but the expression changed → stale result hides.
    fireEvent.change(input, { target: { value: '10/2+11/2=' } });
    expect(screen.queryByTestId('math-result')).toBeNull();

    // Explicit = press (consumed as an action, not inserted) starts fresh.
    fireEvent.keyDown(input, { key: '=' });
    await waitFor(() => expect(screen.getByTestId('math-result')).toBeInTheDocument());
    expect(resultText()).toContain('10+11');
    expect(input.value).toBe('10/2+11/2=');
  });

  it('invalid expression after = keeps the existing invalid behavior', async () => {
    const { input } = setupMathEditor();
    await typeExpression(input, '10/+=');

    await waitFor(() => expect(screen.getByTestId('math-result-error')).toBeInTheDocument());
  });

  it('empty expression shows no result', () => {
    setupMathEditor();
    expect(screen.queryByTestId('math-result')).toBeNull();
    expect(screen.queryByTestId('math-result-error')).toBeNull();
  });
});
