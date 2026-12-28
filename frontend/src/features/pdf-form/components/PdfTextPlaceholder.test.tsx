import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import type { PageViewport } from 'pdfjs-dist';
import { PdfTextAnnotationLayer } from './PdfTextAnnotationLayer';
import type { PdfAnnotation } from '../model/annotationTypes';
import { TEXT_BOX_DEFAULT_TEXT } from '../model/textBoxLogic';

/**
 * Shared placeholder lifecycle (PDF + IMAGE use this exact layer):
 * a fresh default opens empty on first edit; user-owned text — including a
 * deliberately typed "Текст" — is never cleared; boxes are independent.
 */
const SCALE = 0.625;
const viewport = {
  width: 500,
  height: 375,
  scale: SCALE,
  convertToViewportPoint: (x: number, y: number): [number, number] => [x * SCALE, y * SCALE],
  convertToPdfPoint: (x: number, y: number): [number, number] => [x / SCALE, y / SCALE],
} as unknown as PageViewport;

function box(id: string, text: string): PdfAnnotation {
  return {
    id,
    pageIndex: 0,
    type: 'TEXT_BOX',
    color: '#000000',
    opacity: 1,
    fontSize: 16,
    text,
    points: [{ x: 16, y: 16 }],
    sortOrder: 0,
    createdAt: 1,
  };
}

interface Harness {
  onUpdate: ReturnType<typeof vi.fn>;
  onDelete: ReturnType<typeof vi.fn>;
  rerenderWith: (annotations: PdfAnnotation[]) => void;
}

function renderLayer(annotations: PdfAnnotation[]): Harness {
  const onUpdate = vi.fn();
  const onDelete = vi.fn();
  const props = {
    viewport,
    pageIndex: 0,
    containerRef: { current: document.createElement('div') } as React.RefObject<HTMLDivElement | null>,
    annotations,
    enabled: true,
    style: { color: '#000000', fontSize: 16 },
    sortOrderBase: annotations.length,
    onCommit: vi.fn(),
    onUpdate,
    onDelete,
  };
  const { rerender } = render(<PdfTextAnnotationLayer {...props} />);
  return { onUpdate, onDelete, rerenderWith: (next: PdfAnnotation[]) => rerender(<PdfTextAnnotationLayer {...props} annotations={next} />) };
}

function editInput(): HTMLElement {
  return screen.getByLabelText('Редактирование текста');
}

describe('PdfTextAnnotationLayer — placeholder lifecycle', () => {
  it('fresh default opens empty + focused; Enter commits; re-edit preserves', () => {
    const { onUpdate, rerenderWith } = renderLayer([box('a', TEXT_BOX_DEFAULT_TEXT)]);
    fireEvent.doubleClick(document.querySelector('[data-text-box-id="a"]')!);
    const input = editInput() as HTMLInputElement;
    expect(input.value).toBe('');
    expect(document.activeElement).toBe(input);

    fireEvent.change(input, { target: { value: 'Hello' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onUpdate.mock.calls[0][0]).toMatchObject({ id: 'a', text: 'Hello' });

    // Parent applies the commit; re-edit must show the user text verbatim.
    rerenderWith([box('a', 'Hello')]);
    fireEvent.doubleClick(document.querySelector('[data-text-box-id="a"]')!);
    expect((editInput() as HTMLInputElement).value).toBe('Hello');
  });

  it('an explicitly typed "Текст" is user-owned and never cleared', () => {
    const { rerenderWith } = renderLayer([box('a', TEXT_BOX_DEFAULT_TEXT)]);
    fireEvent.doubleClick(document.querySelector('[data-text-box-id="a"]')!);
    const input = editInput();
    expect((input as HTMLInputElement).value).toBe('');
    fireEvent.change(input, { target: { value: TEXT_BOX_DEFAULT_TEXT } });
    fireEvent.keyDown(input, { key: 'Enter' });

    rerenderWith([box('a', TEXT_BOX_DEFAULT_TEXT)]);
    fireEvent.doubleClick(document.querySelector('[data-text-box-id="a"]')!);
    expect((editInput() as HTMLInputElement).value).toBe(TEXT_BOX_DEFAULT_TEXT);
  });

  it('pre-existing user text is preserved on first edit', () => {
    renderLayer([box('a', 'Привет')]);
    fireEvent.doubleClick(document.querySelector('[data-text-box-id="a"]')!);
    expect((editInput() as HTMLInputElement).value).toBe('Привет');
  });

  it('Escape on a fresh empty box keeps the default and stays fresh', () => {
    const { onUpdate } = renderLayer([box('a', TEXT_BOX_DEFAULT_TEXT)]);
    fireEvent.doubleClick(document.querySelector('[data-text-box-id="a"]')!);
    const input = editInput();
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onUpdate).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('Редактирование текста')).toBeNull();
    // Still fresh: the next edit clears again instead of erroring empty.
    fireEvent.doubleClick(document.querySelector('[data-text-box-id="a"]')!);
    expect((editInput() as HTMLInputElement).value).toBe('');
  });

  it('outside click commits through the canonical path (armed deselect layer)', () => {
    const { onUpdate } = renderLayer([box('a', TEXT_BOX_DEFAULT_TEXT)]);
    fireEvent.doubleClick(document.querySelector('[data-text-box-id="a"]')!);
    const input = editInput();
    fireEvent.change(input, { target: { value: 'Main idea is' } });
    // ЛКМ по пустому месту: commit → close editor → deselect.
    fireEvent.pointerDown(document.querySelector('[data-text-placement-layer]')!, { button: 0 });
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onUpdate.mock.calls[0][0]).toMatchObject({ id: 'a', text: 'Main idea is' });
    expect(screen.queryByLabelText('Редактирование текста')).toBeNull();
    expect(document.querySelector('[data-text-box-id="a"]')).not.toHaveAttribute('data-text-box-selected');
  });

  it('outside click commits in transparent SELECT mode (no overlay)', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    try {
      const onUpdate = vi.fn();
      const props = {
        viewport,
        pageIndex: 0,
        containerRef: { current: container } as React.RefObject<HTMLDivElement | null>,
        annotations: [box('a', TEXT_BOX_DEFAULT_TEXT)],
        enabled: true,
        deselectTransparent: true,
        style: { color: '#000000', fontSize: 16 },
        sortOrderBase: 1,
        onCommit: vi.fn(),
        onUpdate,
        onDelete: vi.fn(),
      };
      render(<PdfTextAnnotationLayer {...props} />, { container });
      expect(container.querySelector('[data-text-placement-layer]')).toBeNull();
      fireEvent.doubleClick(container.querySelector('[data-text-box-id="a"]')!);
      const input = editInput();
      fireEvent.change(input, { target: { value: 'Hello' } });
      // Press inside the container but outside any box.
      fireEvent.pointerDown(container, { button: 0 });
      expect(onUpdate).toHaveBeenCalledTimes(1);
      expect(onUpdate.mock.calls[0][0]).toMatchObject({ id: 'a', text: 'Hello' });
      expect(screen.queryByLabelText('Редактирование текста')).toBeNull();
    } finally {
      container.remove();
    }
  });

  it('blank outside-click keeps existing semantics (no phantom update)', () => {
    const { onUpdate } = renderLayer([box('a', TEXT_BOX_DEFAULT_TEXT)]);
    fireEvent.doubleClick(document.querySelector('[data-text-box-id="a"]')!);
    // Empty input + click outside: nothing to commit, default stays.
    fireEvent.pointerDown(document.querySelector('[data-text-placement-layer]')!, { button: 0 });
    expect(onUpdate).not.toHaveBeenCalled();
    expect(document.querySelector('[data-text-box-id="a"]')?.textContent).toBe(TEXT_BOX_DEFAULT_TEXT);
  });

  it('re-edit + outside click preserves existing text, user "Текст" survives too', () => {
    const { onUpdate, rerenderWith } = renderLayer([box('a', 'Hello')]);
    fireEvent.doubleClick(document.querySelector('[data-text-box-id="a"]')!);
    const input = editInput();
    fireEvent.change(input, { target: { value: 'Hello world' } });
    fireEvent.pointerDown(document.querySelector('[data-text-placement-layer]')!, { button: 0 });
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onUpdate.mock.calls[0][0]).toMatchObject({ id: 'a', text: 'Hello world' });

    rerenderWith([box('b', TEXT_BOX_DEFAULT_TEXT)]);
    fireEvent.doubleClick(document.querySelector('[data-text-box-id="b"]')!);
    const inputB = editInput();
    fireEvent.change(inputB, { target: { value: TEXT_BOX_DEFAULT_TEXT } });
    fireEvent.pointerDown(document.querySelector('[data-text-placement-layer]')!, { button: 0 });
    // Unchanged text needs no persist call, but the explicit confirm marks
    // the box user-owned: the next edit must not clear it.
    expect(onUpdate).toHaveBeenCalledTimes(1);
    fireEvent.doubleClick(document.querySelector('[data-text-box-id="b"]')!);
    expect((editInput() as HTMLInputElement).value).toBe(TEXT_BOX_DEFAULT_TEXT);
  });

  it('selected Delete shields window-bubble parents (capture interception)', () => {
    const parentCalls: string[] = [];
    const parentBubble = (): void => {
      parentCalls.push('parent');
    };
    window.addEventListener('keydown', parentBubble);
    try {
      const { onDelete } = renderLayer([box('a', 'Hello')]);
      const el = document.querySelector('[data-text-box-id="a"]') as HTMLElement;
      fireEvent.pointerDown(el, { button: 0, clientX: 10, clientY: 10, pointerId: 1 });
      fireEvent.pointerUp(window, { pointerId: 1, clientX: 10, clientY: 10 });
      expect(el).toHaveAttribute('data-text-box-selected');

      // Layer capture runs first and stops propagation: the parent bubble
      // listener (question/block delete) never fires; the box goes through
      // the single delete entry point (parent removes it from annotations).
      fireEvent.keyDown(document.body, { key: 'Delete' });
      expect(parentCalls).toEqual([]);
      expect(onDelete).toHaveBeenCalledWith('a');
    } finally {
      window.removeEventListener('keydown', parentBubble);
    }
  });

  it('without selection the parent Delete still runs (no over-blocking)', () => {
    const parentCalls: string[] = [];
    const parentBubble = (): void => {
      parentCalls.push('parent');
    };
    window.addEventListener('keydown', parentBubble);
    try {
      const { onDelete } = renderLayer([box('a', 'Hello')]);
      fireEvent.keyDown(document.body, { key: 'Delete' });
      // No selected box: layer effect is off, parent receives Delete, box stays.
      expect(parentCalls).toEqual(['parent']);
      expect(onDelete).not.toHaveBeenCalled();
      expect(document.querySelector('[data-text-box-id="a"]')).not.toBeNull();
    } finally {
      window.removeEventListener('keydown', parentBubble);
    }
  });

  it('boxes keep independent lifecycles', () => {
    const { onUpdate, rerenderWith } = renderLayer([box('a', TEXT_BOX_DEFAULT_TEXT), box('b', TEXT_BOX_DEFAULT_TEXT)]);
    fireEvent.doubleClick(document.querySelector('[data-text-box-id="b"]')!);
    const input = editInput() as HTMLInputElement;
    expect(input.value).toBe('');
    fireEvent.change(input, { target: { value: 'Bee' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onUpdate.mock.calls[0][0]).toMatchObject({ id: 'b', text: 'Bee' });

    // A is untouched and still fresh while B is user-owned.
    rerenderWith([box('a', TEXT_BOX_DEFAULT_TEXT), box('b', 'Bee')]);
    expect(document.querySelector('[data-text-box-id="a"]')?.textContent).toBe(TEXT_BOX_DEFAULT_TEXT);
    fireEvent.doubleClick(document.querySelector('[data-text-box-id="a"]')!);
    expect((editInput() as HTMLInputElement).value).toBe('');
  });
});

describe('PdfTextAnnotationLayer — cross-tree delete claim', () => {
  it('select arms the claim, Delete removes the box and disarms', async () => {
    const { hasArmedTextBoxDelete } = await import('../model/textBoxDeleteClaim');
    expect(hasArmedTextBoxDelete()).toBe(false);
    const { onDelete } = renderLayer([box('a', 'Hello')]);
    expect(hasArmedTextBoxDelete()).toBe(false);

    const el = document.querySelector('[data-text-box-id="a"]') as HTMLElement;
    fireEvent.pointerDown(el, { button: 0, clientX: 10, clientY: 10, pointerId: 1 });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 10, clientY: 10 });
    expect(el).toHaveAttribute('data-text-box-selected');
    // Claim mirrors the capture-listener armed condition 1:1 — a window-bubble
    // parent (question-delete) reading this guard skips while armed.
    expect(hasArmedTextBoxDelete()).toBe(true);

    fireEvent.keyDown(document.body, { key: 'Delete' });
    expect(onDelete).toHaveBeenCalledWith('a');
    expect(hasArmedTextBoxDelete()).toBe(false);
  });

  it('editing disarms the claim (deletion keys stay text-editing keys)', async () => {
    const { hasArmedTextBoxDelete } = await import('../model/textBoxDeleteClaim');
    renderLayer([box('a', 'Hello')]);
    const el = document.querySelector('[data-text-box-id="a"]') as HTMLElement;
    fireEvent.pointerDown(el, { button: 0, clientX: 10, clientY: 10, pointerId: 1 });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 10, clientY: 10 });
    expect(hasArmedTextBoxDelete()).toBe(true);

    fireEvent.doubleClick(document.querySelector('[data-text-box-id="a"]')!);
    expect(screen.getByLabelText('Редактирование текста')).not.toBeNull();
    expect(hasArmedTextBoxDelete()).toBe(false);
  });
});

describe('PdfTextAnnotationLayer — edit/view geometry stability', () => {
  const longCyrillic = 'фывфывфывфывфыв';

  it('view mode shows full long Cyrillic line without left truncation', () => {
    renderLayer([box('a', longCyrillic)]);
    const boxEl = document.querySelector('[data-text-box-id="a"]')!;
    expect(boxEl.textContent).toBe(longCyrillic);
    // No horizontal clipping: the box maxWidth extends to page bounds.
    const sx = window.getComputedStyle(boxEl);
    expect(sx.overflowX).not.toBe('hidden');
  });

  it('entering edit mode does not shrink the box width below text width', () => {
    renderLayer([box('a', longCyrillic)]);
    fireEvent.doubleClick(document.querySelector('[data-text-box-id="a"]')!);
    const input = editInput() as HTMLInputElement;
    expect(input.value).toBe(longCyrillic);
    // The input must not have a fixed 220px width that squeezes long text.
    expect(input.style.width).toBe('100%');
    expect(input.style.maxWidth).toBe('100%');
    expect(input.style.boxSizing).toBe('border-box');
    // Typography matches view mode.
    expect(input.style.fontFamily).toBe('inherit');
    expect(input.style.lineHeight).toBe('1.25');
  });

  it('after edit commit, box width and position remain stable on re-enter', () => {
    const { onUpdate, rerenderWith } = renderLayer([box('a', longCyrillic)]);
    fireEvent.doubleClick(document.querySelector('[data-text-box-id="a"]')!);
    const input = editInput() as HTMLInputElement;
    fireEvent.change(input, { target: { value: longCyrillic + ' ' + longCyrillic } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onUpdate).toHaveBeenCalledTimes(1);
    const updated = onUpdate.mock.calls[0][0];
    expect(updated.text).toBe(longCyrillic + ' ' + longCyrillic);
    // Anchor unchanged.
    expect(updated.points?.[0]).toEqual({ x: 16, y: 16 });

    // Re-enter edit: width still stable, no squeeze.
    rerenderWith([box('a', updated.text)]);
    fireEvent.doubleClick(document.querySelector('[data-text-box-id="a"]')!);
    const input2 = editInput() as HTMLInputElement;
    expect(input2.value).toBe(longCyrillic + ' ' + longCyrillic);
    expect(input2.style.width).toBe('100%');
  });

  it('view mode maxWidth reaches right page boundary (pageBounds/CropBox)', () => {
    const { rerenderWith } = renderLayer([box('a', longCyrillic)]);
    const boxEl = document.querySelector('[data-text-box-id="a"]') as HTMLElement;
    // Page viewport width is 500px; box at x=16pt * 0.625 scale = 10px,
    // so maxWidth should be 500 - 10 - 4 = 486px (right up to page edge).
    const maxWidth = window.getComputedStyle(boxEl).maxWidth;
    expect(maxWidth).toBe('486px');
  });

  it('framed box edits inside the exact frame; white text gets dark contrast background', () => {
    const framed: PdfAnnotation = {
      ...box('a', 'Текст'),
      color: '#FFFFFF',
      rects: [{ x: 16, y: 16, width: 160, height: 80 }],
    };
    renderLayer([framed]);
    const boxEl = document.querySelector('[data-text-box-id="a"]') as HTMLElement;
    fireEvent.doubleClick(boxEl);
    const input = editInput() as HTMLTextAreaElement;
    expect(input.style.width).toBe('100%');
    expect(input.style.height).toBe('100%');
    expect(input.style.boxSizing).toBe('border-box');
    expect(input.style.resize).toBe('none');
    expect(input.style.whiteSpace).toBe('pre-wrap');
    expect(input.style.overflowWrap).toBe('break-word');
    expect(input.style.wordBreak).toBe('break-word');
    expect(input.style.background).toContain('0, 0, 0');
    expect(input.style.background).not.toContain('255, 255, 255');
  });

  it('framed multiline box: Enter adds a line, Ctrl+Enter commits; Backspace stays in textarea', () => {
    const framed: PdfAnnotation = {
      ...box('a', 'Две строки'),
      rects: [{ x: 16, y: 16, width: 160, height: 80 }],
    };
    const { onUpdate, onDelete } = renderLayer([framed]);
    fireEvent.doubleClick(document.querySelector('[data-text-box-id="a"]')!);
    const input = editInput() as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: 'Первая\nВторая' } });
    fireEvent.keyDown(input, { key: 'Backspace' });
    expect(onDelete).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onUpdate).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: 'Enter', metaKey: true });
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onUpdate.mock.calls[0][0]).toMatchObject({ id: 'a', text: 'Первая\nВторая' });
  });
});
