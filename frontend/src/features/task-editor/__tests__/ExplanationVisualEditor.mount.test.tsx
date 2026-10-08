import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ExplanationVisualEditor } from '../components/ExplanationVisualEditor';
import { MathExampleExplanations } from '../../content-studio/exercises/components/MathExampleExplanations';

vi.mock('../../lesson-editor/blocks/math/MathBlock', () => ({
  EquationPreview: ({ latex }: { latex: string }) => <span data-testid="equation-preview">{latex}</span>,
}));

vi.mock('../../lesson-editor/blocks/math/renderLatex', () => ({
  renderLatex: (latex: string) => `<span>${latex}</span>`,
}));

vi.mock('katex', () => ({
  default: { renderToString: (s: string) => `<span>${s}</span>` },
  renderToString: (s: string) => `<span>${s}</span>`,
}));

/**
 * Rendering proof: the free-flow explanation really mounts in the DOM —
 * one clean document per example, no rigid `Шаг N` capsules, no imposed
 * gap buttons, contextual add controls only.
 */
describe('ExplanationVisualEditor mounts the free flow', () => {
  const value =
    'Приводим к общему знаменателю\n$$\\frac{2}{3}$$\nУмножаем числитель и знаменатель\n$$\\frac{4}{6}$$';

  it('renders a single flow of alternating text and formulas, no step capsules', () => {
    render(<ExplanationVisualEditor value={value} onChange={() => {}} />);

    expect(screen.getByTestId('explanation-visual-editor')).toBeTruthy();
    expect(screen.getAllByTestId('explanation-text-block')).toHaveLength(2);
    expect(screen.getAllByTestId('explanation-formula-block')).toHaveLength(2);
    expect(screen.getByDisplayValue('Приводим к общему знаменателю')).toBeTruthy();
    expect(screen.getByDisplayValue('Умножаем числитель и знаменатель')).toBeTruthy();

    // No rigid step capsules or badges remain.
    expect(screen.queryByText('Шаг 1')).toBeNull();
    expect(screen.queryByText('Шаг 2')).toBeNull();
    // No imposed gap buttons between rows.
    expect(screen.queryByLabelText('Вставить комментарий здесь')).toBeNull();
  });

  it('every block drags and keeps ↑/↓; add controls are contextual', () => {
    render(<ExplanationVisualEditor value={value} onChange={() => {}} />);

    // One grip per flow block. (MUI Tooltip clones aria-label onto the
    // wrapping span only for disabled controls, so edge ↑/↓ queries below
    // use lower bounds.)
    expect(screen.getAllByLabelText('Перетащить блок')).toHaveLength(4);
    expect(screen.getAllByLabelText('Переместить выше').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByLabelText('Переместить ниже').length).toBeGreaterThanOrEqual(1);

    // Contextual per-row insert actions (hover controls), one pair per block.
    expect(screen.getAllByLabelText('Добавить текст ниже')).toHaveLength(4);
    expect(screen.getAllByLabelText('Добавить формулу ниже')).toHaveLength(4);
  });

  it('contextual insert really adds a paragraph below the picked block', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ExplanationVisualEditor value={'Первый абзац\n$a$'} onChange={onChange} />);

    expect(screen.getAllByTestId('explanation-text-block')).toHaveLength(1);
    await user.click(screen.getAllByLabelText('Добавить текст ниже')[0]!);
    expect(screen.getAllByTestId('explanation-text-block')).toHaveLength(2);
    // Empty paragraphs never leak into storage.
    expect(onChange).toHaveBeenCalledWith('Первый абзац\n$a$');
  });

  it('legacy `Шаг N:` markers flow through without capsules', () => {
    render(<ExplanationVisualEditor value={'Шаг 1:\n$a$\nШаг 2:\nПояснение\n$b$'} onChange={() => {}} />);
    expect(screen.queryByText('Шаг 1')).toBeNull();
    expect(screen.getAllByTestId('explanation-formula-block')).toHaveLength(2);
    expect(screen.getByDisplayValue('Пояснение')).toBeTruthy();
  });
});

describe('MathExampleExplanations titles examples as «Пример N»', () => {
  it('renders Пример 1 / Пример 2 accordions for two canvas math blocks', () => {
    render(
      <MathExampleExplanations
        contentBlocks={[
          { type: 'math', id: 'm1', latex: '\\frac{2}{3}' },
          { type: 'math', id: 'm2', latex: '\\frac{7}{6}' },
        ]}
        mathInsights={{}}
        explanation=""
        onExplanationChange={() => {}}
        focusedBlockId={null}
        onSelectBlock={() => {}}
      />,
    );
    expect(screen.getByText('Пример 1')).toBeTruthy();
    expect(screen.getByText('Пример 2')).toBeTruthy();
    // No «Формула N» section headers remain in the right panel.
    expect(screen.queryByText('Формула 1')).toBeNull();
    expect(screen.queryByText('Формула 2')).toBeNull();
  });
});
