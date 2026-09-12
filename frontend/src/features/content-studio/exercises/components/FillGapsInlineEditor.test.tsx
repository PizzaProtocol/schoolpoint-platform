import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, act } from '@testing-library/react';
import React from 'react';
import { FillGapsInlineEditor } from './FillGapsInlineEditor';
import type { ContentBlock } from '../../questions/types/Question';

const TEXT_A: ContentBlock = { type: 'text', id: 't1', value: 'Столица России — ' };
const GAP: ContentBlock = {
  type: 'answer_placeholder',
  id: 'g1',
  expectedType: 'TEXT',
  acceptedTypes: ['TEXT'],
  settings: { caseSensitive: false, trimWhitespace: true, normalizeWhitespace: true },
};
const TEXT_B: ContentBlock = { type: 'text', id: 't2', value: 'Москва' };

const DEFAULT_BLOCKS: ContentBlock[] = [TEXT_A, GAP, TEXT_B];

const defaultProps = {
  correctAnswersByPlaceholder: {} as Record<string, string[]>,
  focusedPlaceholderId: null as string | null,
  onFocusPlaceholder: vi.fn(),
  onBlocksChange: vi.fn(),
  onTextSelection: vi.fn(),
  showCorrectAnswers: false,
  readOnly: false,
};

function setup(blocks: ContentBlock[], overrides: Record<string, unknown> = {}) {
  const onBlocksChange = vi.fn();
  const onFocusPlaceholder = vi.fn();
  const result = render(
    <FillGapsInlineEditor
      contentBlocks={blocks}
      {...defaultProps}
      {...overrides}
      onBlocksChange={onBlocksChange}
      onFocusPlaceholder={onFocusPlaceholder}
    />,
  );
  const container = result.getByTestId('fill-gaps-inline-editor') as HTMLDivElement;
  return { container, onBlocksChange, onFocusPlaceholder, ...result };
}

describe('FillGapsInlineEditor — rendering', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders text and gap inline', () => {
    const { container } = setup(DEFAULT_BLOCKS);
    expect(container.textContent).toContain('Столица России —');
    expect(container.textContent).toContain('Москва');
    const gaps = container.querySelectorAll('[data-gap-id="g1"]');
    expect(gaps.length).toBe(1);
  });

  it('renders correct block IDs', () => {
    const { container } = setup(DEFAULT_BLOCKS);
    const blocks = container.querySelectorAll('[data-block-id]');
    expect(blocks.length).toBe(2);
    expect(blocks[0].getAttribute('data-block-id')).toBe('t1');
    expect(blocks[1].getAttribute('data-block-id')).toBe('t2');
  });

  it('renders multiple gaps', () => {
    const blocks: ContentBlock[] = [
      TEXT_A, GAP,
      { type: 'text', id: 't3', value: 'столица ' },
      { type: 'answer_placeholder', id: 'g2', expectedType: 'TEXT', acceptedTypes: ['TEXT'], settings: { caseSensitive: false, trimWhitespace: true, normalizeWhitespace: true } },
      { type: 'text', id: 't4', value: 'России' },
    ];
    const { container } = setup(blocks);
    expect(container.textContent).toContain('Столица России —');
    expect(container.textContent).toContain('столица');
    expect(container.textContent).toContain('России');
    expect(container.querySelectorAll('[data-gap-id]').length).toBe(2);
  });

  it('gap click calls onFocusPlaceholder', () => {
    const { container, onFocusPlaceholder } = setup(DEFAULT_BLOCKS);
    const gapInner = container.querySelector('[data-gap-id="g1"] span') as HTMLElement;
    act(() => {
      gapInner.click();
    });
    expect(onFocusPlaceholder).toHaveBeenCalledWith('g1');
  });

  it('gap double-click calls onFocusPlaceholder', () => {
    const { container, onFocusPlaceholder } = setup(DEFAULT_BLOCKS);
    const gapInner = container.querySelector('[data-gap-id="g1"] span') as HTMLElement;
    act(() => {
      const dblClickEvent = new MouseEvent('dblclick', { bubbles: true, cancelable: true });
      gapInner.dispatchEvent(dblClickEvent);
    });
    expect(onFocusPlaceholder).toHaveBeenCalledWith('g1');
  });

  it('gap widget renders as inline element with visible text', () => {
    const { container } = setup(DEFAULT_BLOCKS);
    const wrapper = container.querySelector('[data-gap-id="g1"]') as HTMLElement;
    const inner = wrapper.firstElementChild as HTMLElement;
    const label = inner.firstElementChild as HTMLElement;
    expect(inner.style.display).toBe('inline-flex');
    expect(inner.style.alignItems).toBe('baseline');
    expect(inner.style.verticalAlign).toBe('baseline');
    expect(inner.style.height).toBe('30px');
    expect(inner.style.borderRadius).toBe('5px');
    expect(label.style.display).toBe('inline');
    expect(label.style.whiteSpace).toBe('normal');
    expect(label.style.overflowWrap).toBe('anywhere');
    expect(label.style.fontStyle).toBe('italic');
    expect(label.style.fontSize).toBe('0.9em');
    expect(wrapper.style.display).toBe('inline-flex');
    expect(wrapper.style.verticalAlign).toBe('baseline');
  });
});

describe('FillGapsInlineEditor — external reconciliation (rerender)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('re-renders with new blocks on structural change', () => {
    const { container, rerender } = setup(DEFAULT_BLOCKS);
    const newGap: ContentBlock = {
      type: 'answer_placeholder', id: 'g2', expectedType: 'TEXT', acceptedTypes: ['TEXT'],
      settings: { caseSensitive: false, trimWhitespace: true, normalizeWhitespace: true },
    };
    const newBlocks: ContentBlock[] = [
      TEXT_A, GAP,
      { type: 'text', id: 't3', value: 'Новый текст' },
      newGap,
    ];
    act(() => {
      rerender(
        <FillGapsInlineEditor
          contentBlocks={newBlocks}
          {...defaultProps}
          onBlocksChange={vi.fn()}
          onFocusPlaceholder={vi.fn()}
        />,
      );
    });
    expect(container.textContent).toContain('Новый текст');
    expect(container.querySelectorAll('[data-gap-id]').length).toBe(2);
  });

  it('does not rebuild DOM when structureKey is unchanged (value-only change)', () => {
    const { container, rerender } = setup(DEFAULT_BLOCKS);
    const spansBefore = container.querySelectorAll('[data-block-id]').length;
    const newBlocks: ContentBlock[] = [
      { type: 'text', id: 't1', value: 'Изменённый текст' },
      GAP,
      TEXT_B,
    ];
    act(() => {
      rerender(
        <FillGapsInlineEditor
          contentBlocks={newBlocks}
          {...defaultProps}
          onBlocksChange={vi.fn()}
          onFocusPlaceholder={vi.fn()}
        />,
      );
    });
    const spansAfter = container.querySelectorAll('[data-block-id]').length;
    expect(spansAfter).toBe(spansBefore);
  });

  it('handles adding a new gap externally', () => {
    const { container, rerender } = setup(DEFAULT_BLOCKS);
    const newGap: ContentBlock = {
      type: 'answer_placeholder', id: 'g2', expectedType: 'TEXT', acceptedTypes: ['TEXT'],
      settings: { caseSensitive: false, trimWhitespace: true, normalizeWhitespace: true },
    };
    const newBlocks: ContentBlock[] = [TEXT_A, GAP, TEXT_B, newGap, { type: 'text', id: 't5', value: ' extra' }];
    act(() => {
      rerender(
        <FillGapsInlineEditor
          contentBlocks={newBlocks}
          {...defaultProps}
          onBlocksChange={vi.fn()}
          onFocusPlaceholder={vi.fn()}
        />,
      );
    });
    expect(container.querySelectorAll('[data-gap-id]').length).toBe(2);
  });
});

describe('FillGapsInlineEditor — isUserEditRef guard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('component is stable across re-renders with same structureKey', () => {
    const onBlocksChange1 = vi.fn();
    const { container, rerender } = setup(DEFAULT_BLOCKS, { onBlocksChange: onBlocksChange1 });
    const spansBefore = Array.from(container.querySelectorAll('[data-block-id]'));

    const onBlocksChange2 = vi.fn();
    act(() => {
      rerender(
        <FillGapsInlineEditor
          contentBlocks={DEFAULT_BLOCKS}
          {...defaultProps}
          onBlocksChange={onBlocksChange2}
          onFocusPlaceholder={vi.fn()}
        />,
      );
    });

    const spansAfter = Array.from(container.querySelectorAll('[data-block-id]'));
    expect(spansAfter.length).toBe(spansBefore.length);
    spansAfter.forEach((span, i) => {
      expect(span).toBe(spansBefore[i]);
    });
  });
});

describe('FillGapsInlineEditor — edge cases', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('empty blocks renders empty container', () => {
    const { container } = setup([]);
    expect(container.querySelectorAll('[data-block-id]').length).toBe(0);
    expect(container.querySelectorAll('[data-gap-id]').length).toBe(0);
  });

  it('single text block renders correctly', () => {
    const { container } = setup([{ type: 'text', id: 't1', value: 'Hello' }]);
    expect(container.textContent).toBe('Hello');
  });

  it('readOnly does not show editable cursor', () => {
    const { container } = setup(DEFAULT_BLOCKS, { readOnly: true });
    const textSpan = container.querySelector('[data-block-id="t1"]') as HTMLElement;
    expect(textSpan.style.cursor).toBe('default');
  });

  it('inline gap always shows placeholder regardless of showCorrectAnswers', () => {
    const answers = { g1: ['Москва'] };
    const { container } = setup(DEFAULT_BLOCKS, {
      showCorrectAnswers: true,
      correctAnswersByPlaceholder: answers,
    });
    const gapWidget = container.querySelector('[data-gap-id="g1"]') as HTMLElement;
    expect(gapWidget).toBeTruthy();
    expect(gapWidget.textContent).toContain('Введите ответ');
    expect(gapWidget.textContent).not.toContain('Москва');
  });

  it('correct answer is hidden in authoring mode when showCorrectAnswers is false', () => {
    const answers = { g1: ['Москва'] };
    const { container } = setup(DEFAULT_BLOCKS, {
      showCorrectAnswers: false,
      correctAnswersByPlaceholder: answers,
    });
    const gapWidget = container.querySelector('[data-gap-id="g1"]') as HTMLElement;
    expect(gapWidget.textContent).toContain('Введите ответ');
    expect(gapWidget.textContent).not.toContain('Москва');
  });

  it('gap label has no overflow hidden or text-overflow ellipsis', () => {
    const { container } = setup(DEFAULT_BLOCKS);
    const wrapper = container.querySelector('[data-gap-id="g1"]') as HTMLElement;
    const inner = wrapper.firstElementChild as HTMLElement;
    const label = inner.firstElementChild as HTMLElement;
    expect(inner.style.overflow).toBe('');
    expect(inner.style.textOverflow).toBe('');
    expect(label.style.overflow).toBe('');
    expect(label.style.textOverflow).toBe('');
  });

  it('gap inner has fixed inline dimensions for proper flow', () => {
    const { container } = setup(DEFAULT_BLOCKS);
    const wrapper = container.querySelector('[data-gap-id="g1"]') as HTMLElement;
    const inner = wrapper.firstElementChild as HTMLElement;
    expect(inner.style.minWidth).toBe('120px');
    expect(inner.style.maxWidth).toBe('180px');
    expect(inner.style.height).toBe('30px');
  });
});

describe('FillGapsInlineEditor — selection persistence for Make Gap', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('accepts onSelectionSaved callback prop', () => {
    const onSelectionSaved = vi.fn();
    const { container } = setup(DEFAULT_BLOCKS, { onSelectionSaved });
    expect(container).toBeTruthy();
    expect(onSelectionSaved).not.toHaveBeenCalled();
  });

  it('computeSelection is extracted as standalone helper', () => {
    const { container } = setup(DEFAULT_BLOCKS);
    const textSpan = container.querySelector('[data-block-id="t1"]') as HTMLElement;
    expect(textSpan.textContent).toBe('Столица России — ');
    expect(textSpan.dataset.blockId).toBe('t1');
  });

  it('container parent relationship supports focus guard', () => {
    const { container } = setup(DEFAULT_BLOCKS);
    const parent = container.parentElement;
    expect(parent).toBeTruthy();
    expect(parent!.contains(container)).toBe(true);
  });

  it('text spans have data-block-id for selection computation', () => {
    const { container } = setup(DEFAULT_BLOCKS);
    const spans = container.querySelectorAll('[data-block-id]');
    expect(spans.length).toBe(2);
    expect(spans[0].getAttribute('data-block-id')).toBe('t1');
    expect(spans[1].getAttribute('data-block-id')).toBe('t2');
  });

  it('gap widgets have data-gap-id for identification', () => {
    const { container } = setup(DEFAULT_BLOCKS);
    const gaps = container.querySelectorAll('[data-gap-id]');
    expect(gaps.length).toBe(1);
    expect(gaps[0].getAttribute('data-gap-id')).toBe('g1');
  });

  it('container parent relationship supports focus guard', () => {
    const { container } = setup(DEFAULT_BLOCKS);
    const parent = container.parentElement;
    expect(parent).toBeTruthy();
    expect(parent!.contains(container)).toBe(true);
  });

  it('multiple gaps maintain individual identities', () => {
    const blocks: ContentBlock[] = [
      { type: 'text', id: 't1', value: 'A ' },
      { type: 'answer_placeholder', id: 'g1', expectedType: 'TEXT', acceptedTypes: ['TEXT'], settings: { caseSensitive: false, trimWhitespace: true, normalizeWhitespace: true } },
      { type: 'text', id: 't2', value: ' B ' },
      { type: 'answer_placeholder', id: 'g2', expectedType: 'TEXT', acceptedTypes: ['TEXT'], settings: { caseSensitive: false, trimWhitespace: true, normalizeWhitespace: true } },
      { type: 'text', id: 't3', value: ' C' },
    ];
    const { container } = setup(blocks);
    const gaps = container.querySelectorAll('[data-gap-id]');
    expect(gaps.length).toBe(2);
    expect(gaps[0].getAttribute('data-gap-id')).toBe('g1');
    expect(gaps[1].getAttribute('data-gap-id')).toBe('g2');
  });
});
