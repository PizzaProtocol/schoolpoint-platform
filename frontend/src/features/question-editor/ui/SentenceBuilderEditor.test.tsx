import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import type { SentenceToken } from '@/entities/question/model/types';
import { SentenceBuilderEditor } from './SentenceBuilderEditor';
import type { SentenceBuilderEditorChange } from './SentenceBuilderEditor';

/**
 * framer-motion's Reorder needs real pointer geometry, which jsdom does not
 * provide. The drag itself is a one-liner (`onReorder` → presentation ids), so
 * the mock exposes the same callback while keeping every other export real.
 */
vi.mock('framer-motion', async (importOriginal) => {
  const actual = await importOriginal() as Record<string, unknown>;
  return {
    ...actual,
    Reorder: {
      Group: ({ values, onReorder, children }: {
        values: SentenceToken[];
        onReorder: (next: SentenceToken[]) => void;
        children: React.ReactNode;
      }) => (
        <div>
          <button
            type="button"
            data-testid="simulate-reorder"
            onClick={() => onReorder([...values].reverse())}
          >
            reorder
          </button>
          {children}
        </div>
      ),
      Item: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    },
  };
});

const canonical: SentenceToken[] = [
  { id: 't1', text: 'I' },
  { id: 't2', text: 'work' },
  { id: 't3', text: 'every' },
  { id: 't4', text: 'day' },
];

function renderEditor(presentationOrder: string[] | null = null) {
  const onChange = vi.fn<(next: SentenceBuilderEditorChange) => void>();
  render(
    <SentenceBuilderEditor
      tokens={canonical}
      presentationOrder={presentationOrder}
      onChange={onChange}
    />,
  );
  return onChange;
}

describe('SentenceBuilderEditor — canonical answer vs presentation order', () => {
  it('split defines canonical tokens and a shuffled (non-identity) presentation order', () => {
    const onChange = renderEditor();

    fireEvent.change(screen.getByPlaceholderText(/Введите предложение/), {
      target: { value: 'I work every day' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Разбить на слова/ }));

    const next = onChange.mock.calls[0][0];
    expect(next.tokens.map((t) => t.text)).toEqual(['I', 'work', 'every', 'day']);
    const canonicalIds = next.tokens.map((t) => t.id);
    expect([...next.presentationOrder!].sort()).toEqual([...canonicalIds].sort());
    expect(next.presentationOrder).not.toEqual(canonicalIds);
  });

  it('re-split replaces both the canonical answer and the presentation order', () => {
    const onChange = renderEditor(['t4', 't3', 't2', 't1']);

    fireEvent.change(screen.getByPlaceholderText(/Введите предложение/), {
      target: { value: 'Кот спит дома' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Разбить на слова/ }));

    const next = onChange.mock.calls[0][0];
    expect(next.tokens.map((t) => t.text)).toEqual(['Кот', 'спит', 'дома']);
    expect([...next.presentationOrder!].sort())
      .toEqual(next.tokens.map((t) => t.id).sort());
  });

  it('shuffle changes only the presentation order', () => {
    const onChange = renderEditor(['t1', 't2', 't3', 't4']);

    fireEvent.click(screen.getByRole('button', { name: /Перемешать/ }));

    const next = onChange.mock.calls[0][0];
    expect(next.tokens).toBe(canonical);
    expect(next.presentationOrder).not.toEqual(['t1', 't2', 't3', 't4']);
    expect([...next.presentationOrder!].sort()).toEqual(['t1', 't2', 't3', 't4']);
  });

  it('manual drag changes only the presentation order, never the canonical tokens', () => {
    const onChange = renderEditor(['t1', 't2', 't3', 't4']);

    fireEvent.click(screen.getByTestId('simulate-reorder'));

    const next = onChange.mock.calls[0][0];
    expect(next.tokens).toBe(canonical);
    expect(next.presentationOrder).toEqual(['t4', 't3', 't2', 't1']);
  });

  it('drag on a legacy question (no stored order) creates an explicit order', () => {
    const onChange = renderEditor(null);

    fireEvent.click(screen.getByTestId('simulate-reorder'));

    const next = onChange.mock.calls[0][0];
    expect(next.tokens).toBe(canonical);
    expect(next.presentationOrder).toEqual(['t4', 't3', 't2', 't1']);
  });

  it('adding a word keeps a legacy question legacy and appends to an explicit order', () => {
    const legacy = renderEditor(null);

    fireEvent.change(screen.getByPlaceholderText(/Добавить отдельное слово/), {
      target: { value: 'today' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Добавить$/ }));

    const legacyNext = legacy.mock.calls[0][0];
    expect(legacyNext.tokens.map((t) => t.text)).toEqual(['I', 'work', 'every', 'day', 'today']);
    expect(legacyNext.presentationOrder).toBeNull();
  });

  it('adding a word to an explicitly ordered question extends the order', () => {
    const onChange = renderEditor(['t3', 't1', 't4', 't2']);

    fireEvent.change(screen.getByPlaceholderText(/Добавить отдельное слово/), {
      target: { value: 'today' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Добавить$/ }));

    const next = onChange.mock.calls[0][0];
    expect(next.tokens.map((t) => t.text)).toEqual(['I', 'work', 'every', 'day', 'today']);
    expect(next.presentationOrder).toEqual([
      't3', 't1', 't4', 't2', next.tokens[4].id,
    ]);
  });

  it('removing a word removes it from both canonical tokens and the order', () => {
    const onChange = renderEditor(['t3', 't1', 't4', 't2']);

    fireEvent.click(screen.getByRole('button', { name: 'Удалить слово work' }));

    const next = onChange.mock.calls[0][0];
    expect(next.tokens.map((t) => t.id)).toEqual(['t1', 't3', 't4']);
    expect(next.presentationOrder).toEqual(['t3', 't1', 't4']);
  });

  it('a single token has no shuffle action', () => {
    const onChange = vi.fn<(next: SentenceBuilderEditorChange) => void>();
    render(
      <SentenceBuilderEditor
        tokens={[{ id: 't1', text: 'Hello' }]}
        presentationOrder={['t1']}
        onChange={onChange}
      />,
    );

    expect(screen.queryByRole('button', { name: /Перемешать/ })).toBeNull();
  });
});

describe('SentenceBuilderEditor — edge cases', () => {
  it('ignores an empty or blank sentence and keeps the split button disabled', () => {
    const onChange = renderEditor();

    const input = screen.getByPlaceholderText(/Введите предложение/);
    const splitButton = screen.getByRole('button', { name: /Разбить на слова/ });
    expect(splitButton).toBeDisabled();

    fireEvent.change(input, { target: { value: '   ' } });
    expect(splitButton).toBeDisabled();

    fireEvent.click(splitButton);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('keeps punctuation and apostrophes inside a single token', () => {
    const onChange = renderEditor();

    fireEvent.change(screen.getByPlaceholderText(/Введите предложение/), {
      target: { value: "I get up at seven o'clock." },
    });
    fireEvent.click(screen.getByRole('button', { name: /Разбить на слова/ }));

    const next = onChange.mock.calls[0][0];
    expect(next.tokens.map((t) => t.text)).toEqual([
      'I', 'get', 'up', 'at', 'seven', "o'clock.",
    ]);
  });

  it('gives repeated words distinct ids so the canonical answer stays unambiguous', () => {
    const onChange = renderEditor();

    fireEvent.change(screen.getByPlaceholderText(/Введите предложение/), {
      target: { value: 'the cat and the dog' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Разбить на слова/ }));

    const next = onChange.mock.calls[0][0];
    expect(next.tokens.map((t) => t.text)).toEqual(['the', 'cat', 'and', 'the', 'dog']);
    expect(new Set(next.tokens.map((t) => t.id)).size).toBe(next.tokens.length);
  });

  it('repeated shuffle keeps the same tokens and ids', () => {
    const onChange = renderEditor(['t1', 't2', 't3', 't4']);

    fireEvent.click(screen.getByRole('button', { name: /Перемешать/ }));
    fireEvent.click(screen.getByRole('button', { name: /Перемешать/ }));

    const last = onChange.mock.calls[onChange.mock.calls.length - 1][0];
    expect(last.tokens).toBe(canonical);
    expect([...last.presentationOrder!].sort()).toEqual(['t1', 't2', 't3', 't4']);
    expect(new Set(last.presentationOrder!).size).toBe(4);
  });
});
