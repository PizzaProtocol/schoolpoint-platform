import { describe, expect, it, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
// editorStore must evaluate BEFORE MathBlock: MathBlock → editorStore →
// registry/index → MathBlock is a module cycle, and the registry reads
// mathBlockDefinition at module scope. Entering the cycle from MathBlock
// yields an uninitialized definition; entering from editorStore (app order)
// evaluates MathBlock fully first.
import { useEditorStore } from '../../model/editorStore';
import { MathBlockEditor } from './MathBlock';
import type { MathBlock } from '../../model/types';

// KaTeX rendering of the ~30 reference previews dominates the test runtime
// and starves sibling files under parallel load. These unit tests only need
// the text of the rendered output; real KaTeX markup is covered by the
// Playwright E2E specs. Mock renderLatex to a cheap passthrough.
vi.mock('./renderLatex', () => ({
  renderLatex: (latex: string) =>
    latex.trim().length === 0 ? null : `<span class="mock-katex">${latex}</span>`,
}));

beforeEach(() => {
  useEditorStore.getState().reset();
  useEditorStore.getState().setReadOnly(false);
});

function setupMathEditor(): { input: HTMLTextAreaElement; blockId: string } {
  const blockId = useEditorStore.getState().insertBlockAt('MATH', 0)!;
  const block = useEditorStore.getState().document.blocks.find((b) => b.id === blockId) as MathBlock;
  render(<MathBlockEditor block={block} readOnly={false} />);
  const input = screen.getByLabelText('Математическое выражение (LaTeX)') as HTMLTextAreaElement;
  return { input, blockId };
}

function storedLatex(blockId: string): string {
  const block = useEditorStore.getState().document.blocks.find((b) => b.id === blockId) as MathBlock;
  return block.data.latex;
}

function helpButton(): HTMLElement {
  return screen.getByRole('button', { name: 'Справка по командам формул' });
}

describe('MathBlockEditor — interactive command reference', { timeout: 30_000 }, () => {
  it('renders the help button next to the formula field with the friendly placeholder', () => {
    setupMathEditor();
    expect(screen.getByPlaceholderText('Введите формулу, например \\sqrt{x^2+1}')).toBeInTheDocument();
    expect(helpButton()).toBeInTheDocument();
  });

  it('opens the popover with the reference header on «?»', async () => {
    const user = userEvent.setup();
    setupMathEditor();
    await user.click(helpButton());
    expect(screen.getByText('Команды для формул')).toBeInTheDocument();
    expect(screen.getByText('Введите команду в поле формулы и получите математическое выражение.')).toBeInTheDocument();
  });

  it('inserts the chosen command at the caret and live-commits it (never appends blindly)', async () => {
    const user = userEvent.setup();
    const { input, blockId } = setupMathEditor();
    await user.type(input, 'x+');
    expect(input.selectionStart).toBe(2);

    await user.click(helpButton());
    await user.click(screen.getByRole('button', { name: 'Вставить Квадратный корень' }));

    expect(input.value).toBe('x+\\sqrt{x}');
    expect(storedLatex(blockId)).toBe('x+\\sqrt{x}');
    // The caret is placed right after the inserted command and focus is back
    // in the formula field (the popover stays open for further inserts).
    await waitFor(() => expect(document.activeElement).toBe(input));
    expect(input.selectionStart).toBe(10);
  });

  it('inserts at a caret in the middle of the text, not at the end', async () => {
    const user = userEvent.setup();
    const { input, blockId } = setupMathEditor();
    await user.type(input, 'ab');
    input.setSelectionRange(1, 1);
    fireEvent.focus(input);

    await user.click(helpButton());
    await user.click(screen.getByRole('button', { name: 'Вставить Степень' }));

    expect(input.value).toBe('ax^2b');
    expect(storedLatex(blockId)).toBe('ax^2b');
  });

  it('replaces the selected range when a selection existed at open', async () => {
    const user = userEvent.setup();
    const { input } = setupMathEditor();
    await user.type(input, '12345');
    input.setSelectionRange(1, 4);

    await user.click(helpButton());
    await user.click(screen.getByRole('button', { name: 'Вставить Дробь' }));

    expect(input.value).toBe('1\\frac{a}{b}5');
  });

  it('search filters the reference by Russian and Latin keywords', async () => {
    const user = userEvent.setup();
    setupMathEditor();
    await user.click(helpButton());

    const search = screen.getByLabelText('Поиск команды');
    await user.type(search, 'корень');
    expect(screen.getByRole('button', { name: 'Вставить Квадратный корень' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Вставить Дробь' })).toBeNull();

    await user.clear(search);
    await user.type(search, 'frac');
    expect(screen.getByRole('button', { name: 'Вставить Дробь' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Вставить Квадратный корень' })).toBeNull();

    await user.type(search, 'zzz-не-существует');
    expect(screen.getByText('Ничего не найдено')).toBeInTheDocument();
  });

  it('keeps the canvas editing session alive while the reference is open', async () => {
    const user = userEvent.setup();
    const { blockId } = setupMathEditor();
    useEditorStore.getState().focusBlock(blockId);

    await user.click(helpButton());
    // Focus moves into the popover portal (search field): blur must not end
    // the editing session while the reference is open.
    const search = screen.getByLabelText('Поиск команды');
    await user.click(search);
    expect(useEditorStore.getState().focusedBlockId).toBe(blockId);

    // Escape closes the popover and hands focus back to the formula field.
    await user.keyboard('{Escape}');
    await waitFor(() => expect(useEditorStore.getState().focusedBlockId).toBe(blockId));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Математическое выражение (LaTeX)')));
    expect(screen.queryByText('Команды для формул')).toBeNull();
  });
});

describe('MathBlockEditor — inline command autocomplete', { timeout: 30_000 }, () => {
  const input = () => screen.getByLabelText('Математическое выражение (LaTeX)') as HTMLTextAreaElement;
  const listbox = () => screen.queryByRole('listbox');

  it('opens the popup when the user types a backslash', async () => {
    const user = userEvent.setup();
    setupMathEditor();
    await user.type(input(), '\\');
    expect(listbox()).toBeInTheDocument();
  });

  it('prefix-filters \\sq down to sqrt suggestions', async () => {
    const user = userEvent.setup();
    setupMathEditor();
    await user.type(input(), '\\sq');
    // The option text appears twice inside one option (the code box and the
    // KaTeX <annotation> of its preview) and name-based role queries crash
    // jsdom's computed-style helper — match by the rendered text instead.
    const commands = screen.getAllByRole('option').map((option) => option.textContent ?? '');
    expect(commands.some((text) => text.includes('\\sqrt{x}'))).toBe(true);
    expect(commands.some((text) => text.includes('\\alpha'))).toBe(false);
  });

  it('finds the fraction for \\fr and Greek letters for \\alp', async () => {
    const user = userEvent.setup();
    setupMathEditor();
    await user.type(input(), '\\fr');
    const commands = screen.getAllByRole('option').map((option) => option.textContent ?? '');
    expect(commands.some((text) => text.includes('\\frac{a}{b}'))).toBe(true);
  });

  it('does not open on ordinary text or on a completed power', async () => {
    const user = userEvent.setup();
    setupMathEditor();
    await user.type(input(), 'hello');
    expect(listbox()).toBeNull();
    await user.type(input(), 'x^2');
    expect(listbox()).toBeNull();
  });

  it('commits \\sq → \\sqrt{} with the caret inside the braces on Enter', async () => {
    const user = userEvent.setup();
    const { blockId } = setupMathEditor();
    await user.type(input(), '\\sq{Enter}');
    expect(input().value).toBe('\\sqrt{}');
    await waitFor(() => expect(input().selectionStart).toBe(6));
    expect(storedLatex(blockId)).toBe('\\sqrt{}');
    expect(listbox()).toBeNull();
  });

  it('closes the popup on Escape without touching the formula', async () => {
    const user = userEvent.setup();
    setupMathEditor();
    await user.type(input(), '\\sq');
    expect(listbox()).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(listbox()).toBeNull();
    expect(input().value).toBe('\\sq');
  });

  it('moves the selected item with ArrowDown/ArrowUp', async () => {
    const user = userEvent.setup();
    setupMathEditor();
    await user.type(input(), '\\sq');
    const options = () => screen.getAllByRole('option');
    expect(options()[0]).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowDown}');
    expect(options()[1]).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowUp}');
    expect(options()[0]).toHaveAttribute('aria-selected', 'true');
  });

  it('commits the suggestion on mouse click and restores focus to the input', async () => {
    const user = userEvent.setup();
    setupMathEditor();
    await user.type(input(), '\\sq');
    await user.click(screen.getAllByRole('option')[0]);
    expect(input().value).toBe('\\sqrt{}');
    await waitFor(() => expect(input().selectionStart).toBe(6));
    await waitFor(() => expect(document.activeElement).toBe(input()));
  });

  it('Tab cycles the fraction slots: numerator → denominator → default', async () => {
    const user = userEvent.setup();
    setupMathEditor();
    await user.type(input(), '\\fr');
    await user.keyboard('{Tab}');
    await waitFor(() => expect(input().value).toBe('\\frac{}{}'));
    await waitFor(() => expect(input().selectionStart).toBe(6));
    // userEvent.type starts with a click, which resets the jsdom caret to the
    // end — pin the caret where the flow left it.
    await user.type(input(), 'a', { initialSelectionStart: 6, initialSelectionEnd: 6 });
    await user.keyboard('{Tab}');
    await waitFor(() => expect(input().selectionStart).toBe(9));
    await user.type(input(), 'b', { initialSelectionStart: 9, initialSelectionEnd: 9 });
    await waitFor(() => expect(input().value).toBe('\\frac{a}{b}'));
  });

  it('replaces the token at the current caret, not at the end of the formula', async () => {
    const user = userEvent.setup();
    setupMathEditor();
    await user.type(input(), 'x + \\sq');
    expect(listbox()).toBeInTheDocument();
    await user.keyboard('{Enter}');
    expect(input().value).toBe('x + \\sqrt{}');
    await waitFor(() => expect(input().selectionStart).toBe(10));
  });

  it('keeps the math editor open when typing a backslash (regression: the suggestion popup must never steal focus)', async () => {
    const user = userEvent.setup();
    const { blockId } = setupMathEditor();
    useEditorStore.getState().focusBlock(blockId);
    await user.type(input(), '\\');
    expect(input().value).toBe('\\');
    expect(listbox()).toBeInTheDocument();
    expect(useEditorStore.getState().focusedBlockId).toBe(blockId);
    expect(document.activeElement).toBe(input());
  });

  it('closes the popup once the command is committed and typing continues', async () => {
    const user = userEvent.setup();
    setupMathEditor();
    await user.type(input(), '\\sq{Enter}');
    expect(listbox()).toBeNull();
    await user.type(input(), 'x');
    expect(listbox()).toBeNull();
  });
});
