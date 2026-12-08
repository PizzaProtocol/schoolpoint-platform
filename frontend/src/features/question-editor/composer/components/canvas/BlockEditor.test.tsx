import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Dialog from '@mui/material/Dialog';
import type { MathContentBlock } from '@/features/content-studio/questions/types/Question';
import type { BlockEditorProps } from '../../types';
import { BlockEditor } from './BlockEditor';

vi.mock('@/features/lesson-editor/blocks/math/MathBlock', () => ({
  EquationPreview: () => null,
}));

vi.mock('@/features/lesson-editor/blocks/math/useMathStepEvaluation', () => ({
  useMathStepEvaluation: () => ({
    analysis: null,
    anchored: false,
    pressEquals: () => false,
  }),
}));

function ControlledMathBlock({ insideDialog = false }: { insideDialog?: boolean }) {
  const [block, setBlock] = useState<MathContentBlock>({
    type: 'math',
    id: 'math-block',
    latex: '',
  });
  const [dialogContainer, setDialogContainer] = useState<HTMLDivElement | null>(null);
  const props: BlockEditorProps = {
    block,
    index: 0,
    total: 1,
    questionType: 'NUMBER',
    onChange: (_id, nextBlock) => {
      if (nextBlock.type === 'math') setBlock(nextBlock);
    },
    onRemove: vi.fn(),
    onMoveToTop: vi.fn(),
    onMoveDown: vi.fn(),
    isMathFocused: true,
    onFocusMathBlock: vi.fn(),
    onBlurMathBlock: vi.fn(),
    autocompletePortalContainer: insideDialog ? dialogContainer : undefined,
    focusedPlaceholderId: null,
    onFocusPlaceholder: vi.fn(),
    onTextSelection: vi.fn(),
  };

  const editor = <BlockEditor {...props} />;
  return insideDialog
    ? (
      <Dialog
        open
        slotProps={{ container: { ref: setDialogContainer } }}
      >
        {editor}
      </Dialog>
    )
    : editor;
}

describe('BlockEditor math autocomplete focus', () => {
  it('keeps the same input focused while controlled block state updates for every typed character', async () => {
    const user = userEvent.setup();
    render(<ControlledMathBlock />);

    const input = screen.getByRole('textbox', {
      name: 'Математическое выражение (LaTeX)',
    }) as HTMLInputElement;
    input.focus();
    const initialInput = input;

    await user.type(input, '\\frac');

    expect(screen.getByRole('textbox', {
      name: 'Математическое выражение (LaTeX)',
    })).toBe(initialInput);
    expect(initialInput).toHaveValue('\\frac');
    expect(initialInput.selectionStart).toBe('\\frac'.length);
    expect(document.activeElement).toBe(initialInput);
    await waitFor(() => {
      expect(screen.getByRole('listbox')).toBeInTheDocument();
      expect(screen.getAllByRole('option').some((option) =>
        option.textContent?.includes('\\frac{a}{b}'),
      )).toBe(true);
    });
  });

  it('retains continuous ordinary text entry without opening suggestions', async () => {
    const user = userEvent.setup();
    render(<ControlledMathBlock />);
    const input = screen.getByRole('textbox', {
      name: 'Математическое выражение (LaTeX)',
    }) as HTMLInputElement;

    await user.type(input, 'x+y');

    expect(input).toHaveValue('x+y');
    expect(document.activeElement).toBe(input);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('keeps focus and continuous input inside the owning MUI Dialog FocusTrap', async () => {
    const user = userEvent.setup();
    render(<ControlledMathBlock insideDialog />);
    const input = screen.getByRole('textbox', {
      name: 'Математическое выражение (LaTeX)',
    }) as HTMLInputElement;
    input.focus();

    await user.type(input, '\\frac');

    expect(input).toHaveValue('\\frac');
    expect(input.selectionStart).toBe('\\frac'.length);
    expect(document.activeElement).toBe(input);
    expect(screen.getByRole('dialog').parentElement).toContainElement(
      screen.getByRole('listbox'),
    );
    expect(screen.getAllByRole('option').some((option) =>
      option.textContent?.includes('\\frac{a}{b}'),
    )).toBe(true);
  });

  it('commits with Enter and keeps the editor focused', async () => {
    const user = userEvent.setup();
    render(<ControlledMathBlock insideDialog />);
    const input = screen.getByRole('textbox', {
      name: 'Математическое выражение (LaTeX)',
    }) as HTMLInputElement;
    input.focus();

    await user.type(input, '\\sq');
    await user.keyboard('{Enter}');
    expect(input).toHaveValue('\\sqrt{}');
    await waitFor(() => expect(document.activeElement).toBe(input));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('commits a mouse selection inside the dialog without losing the input focus', async () => {
    const user = userEvent.setup();
    render(<ControlledMathBlock insideDialog />);
    const input = screen.getByRole('textbox', {
      name: 'Математическое выражение (LaTeX)',
    }) as HTMLInputElement;
    input.focus();

    await user.type(input, '\\sq');
    const option = screen.getAllByRole('option')[0];
    const command = option.querySelector('code')?.textContent;
    expect(command).toBeTruthy();
    await user.click(option);

    await waitFor(() => expect(input).toHaveValue('\\sqrt{}'));
    await waitFor(() => expect(document.activeElement).toBe(input));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('closes suggestions with Escape without leaving the dialog editor', async () => {
    const user = userEvent.setup();
    render(<ControlledMathBlock insideDialog />);
    const input = screen.getByRole('textbox', {
      name: 'Математическое выражение (LaTeX)',
    }) as HTMLInputElement;
    input.focus();

    await user.type(input, '\\fr');
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(document.activeElement).toBe(input);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    expect(document.activeElement).toBe(input);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.type(input, 'a');
    expect(input).toHaveValue('\\fra');
    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });
});
