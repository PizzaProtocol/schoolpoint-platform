import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import {
  usePdfTextSelection,
  extractWordIdsFromRange,
  geometryWordIdsForRange,
  inferPageIndexFromGeometry,
} from './usePdfTextSelection';
import type { TextLayerResponse, TextPage } from '../api/textLayerClient';

function makeTextLayerResponse(overrides: Partial<TextLayerResponse> = {}): TextLayerResponse {
  return {
    document: { pageCount: 2, source: 'test.pdf', language: 'en' },
    pages: [
      {
        pageIndex: 0,
        width: 612,
        height: 792,
        coordinateSpace: 'pdf',
        source: 'test.pdf',
        wordCount: 10,
        lineCount: 3,
        lines: [
          {
            id: 'line-0-0',
            text: 'The quick brown fox',
            bbox: { x: 50, y: 700, width: 200, height: 20 },
            words: [
              { id: 'w1', text: 'The', bbox: { x: 50, y: 700, width: 30, height: 20 }, confidence: 0.95 },
              { id: 'w2', text: 'quick', bbox: { x: 85, y: 700, width: 50, height: 20 }, confidence: 0.95 },
              { id: 'w3', text: 'brown', bbox: { x: 140, y: 700, width: 50, height: 20 }, confidence: 0.95 },
              { id: 'w4', text: 'fox', bbox: { x: 195, y: 700, width: 30, height: 20 }, confidence: 0.95 },
            ],
          },
          {
            id: 'line-0-1',
            text: 'Hello world',
            bbox: { x: 50, y: 650, width: 120, height: 20 },
            words: [
              { id: 'w5', text: 'Hello', bbox: { x: 50, y: 650, width: 50, height: 20 }, confidence: 0.95 },
              { id: 'w6', text: 'world', bbox: { x: 105, y: 650, width: 50, height: 20 }, confidence: 0.95 },
            ],
          },
        ],
      },
      {
        pageIndex: 1,
        width: 612,
        height: 792,
        coordinateSpace: 'pdf',
        source: 'test.pdf',
        wordCount: 4,
        lineCount: 1,
        lines: [
          {
            id: 'line-1-0',
            text: 'page two text',
            bbox: { x: 50, y: 700, width: 120, height: 20 },
            words: [
              { id: 'w7', text: 'page', bbox: { x: 50, y: 700, width: 40, height: 20 }, confidence: 0.95 },
              { id: 'w8', text: 'two', bbox: { x: 100, y: 700, width: 30, height: 20 }, confidence: 0.95 },
              { id: 'w9', text: 'text', bbox: { x: 140, y: 700, width: 35, height: 20 }, confidence: 0.95 },
            ],
          },
        ],
      },
    ],
    diagnostics: {},
    ...overrides,
  };
}

function createMockRange(pageIndex: number, text: string, wordIds: string[]): Range {
  const container = document.createElement('div');
  container.setAttribute('data-page-index', String(pageIndex));

  wordIds.forEach((id) => {
    const span = document.createElement('span');
    span.setAttribute('data-word-id', id);
    span.textContent = id;
    container.appendChild(span);
  });

  const mockRange = {
    commonAncestorContainer: container,
    toString: () => text,
    getClientRects: () => [new DOMRect(10, 20, 100, 20)],
    cloneContents: () => {
      const clone = document.createElement('div');
      wordIds.forEach((id) => {
        const span = document.createElement('span');
        span.setAttribute('data-word-id', id);
        span.textContent = id;
        clone.appendChild(span);
      });
      return clone;
    },
    getRangeAt: () => mockRange as unknown as Range,
    isCollapsed: false,
    rangeCount: 1,
  } as unknown as Range;

  return mockRange;
}

function setWindowSelection(range: Range): void {
  window.getSelection();
  const mockSel = {
    rangeCount: 1,
    isCollapsed: false,
    getRangeAt: () => range,
    collapse: () => {},
    removeAllRanges: () => {},
    addRange: () => {},
  } as unknown as Selection;
  Object.defineProperty(window, 'getSelection', {
    value: () => mockSel,
    configurable: true,
    writable: true,
  });
}

// Captured before any test mocks window.getSelection.
const realGetSelection = window.getSelection.bind(window);

describe('usePdfTextSelection', () => {
  it('Test 1: Empty selection when no text layer pages', () => {
    const { result } = renderHook(() => usePdfTextSelection([]));
    expect(result.current.selection).toBeNull();
  });

  it('Test 2: Returns null when selection is collapsed', () => {
    const textLayer = makeTextLayerResponse();
    const { result } = renderHook(() => usePdfTextSelection(textLayer.pages));

    const collSel = { rangeCount: 0, isCollapsed: true } as unknown as Selection;
    vi.spyOn(window, 'getSelection').mockReturnValue(collSel);
    act(() => {
      document.dispatchEvent(new Event('mouseup'));
    });

    expect(result.current.selection).toBeNull();
  });

  it('Test 3: Returns selection with wordIds for single word on page 0', () => {
    const textLayer = makeTextLayerResponse();
    const mockRange = createMockRange(0, 'The', ['w1']);
    setWindowSelection(mockRange);

    const { result } = renderHook(() => usePdfTextSelection(textLayer.pages));

    act(() => {
      document.dispatchEvent(new Event('mouseup'));
    });

    expect(result.current.selection).not.toBeNull();
    expect(result.current.selection?.pageIndex).toBe(0);
    expect(result.current.selection?.text).toBe('The');
    expect(result.current.selection?.wordIds).toContain('w1');
  });

  it('Test 4: Returns correct pageIndex for page 1', () => {
    const textLayer = makeTextLayerResponse();
    const mockRange = createMockRange(1, 'page', ['w7']);
    setWindowSelection(mockRange);

    const { result } = renderHook(() => usePdfTextSelection(textLayer.pages));

    act(() => {
      document.dispatchEvent(new Event('mouseup'));
    });

    expect(result.current.selection?.pageIndex).toBe(1);
  });

  it('Test 5: Clears selection when textLayerPages changes', () => {
    const textLayer = makeTextLayerResponse();
    const { result, rerender } = renderHook(
      ({ pages }) => usePdfTextSelection(pages),
      { initialProps: { pages: textLayer.pages } }
    );

    rerender({ pages: [] });
    expect(result.current.selection).toBeNull();
  });

  it('Test 6: Returns null when wordIds not found', () => {
    const textLayer = makeTextLayerResponse();
    const container = document.createElement('div');
    container.setAttribute('data-page-index', '0');

    const mockRange = {
      commonAncestorContainer: container,
      toString: () => 'some text',
      getClientRects: () => [new DOMRect(10, 20, 50, 20)],
      cloneContents: () => document.createElement('div'),
      getRangeAt: () => mockRange as unknown as Range,
      isCollapsed: false,
      rangeCount: 1,
    } as unknown as Range;

    setWindowSelection(mockRange);

    const { result } = renderHook(() => usePdfTextSelection(textLayer.pages));

    act(() => {
      document.dispatchEvent(new Event('mouseup'));
    });

    expect(result.current.selection).toBeNull();
  });

  it('Test 7: Selection text is trimmed', () => {
    const textLayer = makeTextLayerResponse();
    const container = document.createElement('div');
    container.setAttribute('data-page-index', '0');

    const mockRange = {
      commonAncestorContainer: container,
      toString: () => '  Hello world  ',
      getClientRects: () => [new DOMRect(10, 20, 120, 20)],
      cloneContents: () => {
        const clone = document.createElement('div');
        ['w5', 'w6'].forEach((id) => {
          const span = document.createElement('span');
          span.setAttribute('data-word-id', id);
          span.textContent = id;
          clone.appendChild(span);
        });
        return clone;
      },
      getRangeAt: () => mockRange as unknown as Range,
      isCollapsed: false,
      rangeCount: 1,
    } as unknown as Range;

    setWindowSelection(mockRange);

    const { result } = renderHook(() => usePdfTextSelection(textLayer.pages));

    act(() => {
      document.dispatchEvent(new Event('mouseup'));
    });

    expect(result.current.selection?.text).toBe('Hello world');
  });

  it('Test 8: Returns null when selection returns empty text', () => {
    const textLayer = makeTextLayerResponse();
    const container = document.createElement('div');
    container.setAttribute('data-page-index', '0');

    const mockRange = {
      commonAncestorContainer: container,
      toString: () => '',
      getClientRects: () => [],
      cloneContents: () => document.createElement('div'),
      getRangeAt: () => mockRange as unknown as Range,
      isCollapsed: false,
      rangeCount: 1,
    } as unknown as Range;

    setWindowSelection(mockRange);

    const { result } = renderHook(() => usePdfTextSelection(textLayer.pages));

    act(() => {
      document.dispatchEvent(new Event('mouseup'));
    });

    expect(result.current.selection).toBeNull();
  });

  it('Test 9 (regression): real DOM Range with Text anchorNode creates selection without exception', () => {
    // Reproduces the production crash: anchorNode is a Text node and any
    // getComputedStyle(Text) in the hot path aborted processSelection,
    // leaving selection=null forever. Uses the REAL window.getSelection.
    const textLayer = makeTextLayerResponse();

    const container = document.createElement('div');
    container.setAttribute('data-page-index', '0');
    const span1 = document.createElement('span');
    span1.setAttribute('data-word-id', 'w5');
    span1.textContent = 'Hello';
    const span2 = document.createElement('span');
    span2.setAttribute('data-word-id', 'w6');
    span2.textContent = 'world';
    container.append(span1, document.createTextNode(' '), span2);
    document.body.appendChild(container);

    // Restore the real Selection API (previous tests mock it).
    Object.defineProperty(window, 'getSelection', {
      value: realGetSelection,
      configurable: true,
      writable: true,
    });

    try {
      const { result } = renderHook(() => usePdfTextSelection(textLayer.pages));

      act(() => {
        const range = document.createRange();
        range.setStart(span1.firstChild as Node, 1);
        range.setEnd(span2.firstChild as Node, 3);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
        // Sanity: anchor really is a Text node, like in production.
        expect(sel?.anchorNode?.nodeType).toBe(Node.TEXT_NODE);
        document.dispatchEvent(new Event('mouseup'));
      });

      expect(result.current.selection).not.toBeNull();
      expect(result.current.selection?.pageIndex).toBe(0);
      // Text comes from the TextLayer model (full words), not range.toString().
      expect(result.current.selection?.text).toBe('Hello world');
      expect(result.current.selection?.wordIds).toContain('w5');
    } finally {
      window.getSelection()?.removeAllRanges();
      container.remove();
    }
  });

  describe('FIX 4.8.2: selection.text from TextLayer model (not range.toString)', () => {
    function makeSentencePage(tokens: string[]): { page: TextPage; ids: string[] } {
      const words = tokens.map((text, i) => ({
        id: `s${i}`,
        text,
        bbox: { x: 50 + i * 40, y: 700, width: 35, height: 20 },
        confidence: 0.95 as const,
      }));
      return {
        page: {
          pageIndex: 0,
          width: 612,
          height: 792,
          coordinateSpace: 'pdf',
          source: 'test.pdf',
          wordCount: words.length,
          lineCount: 1,
          lines: [
            {
              id: 'line-s-0',
              text: tokens.join(' '),
              bbox: { x: 50, y: 700, width: 400, height: 20 },
              words,
            },
          ],
        },
        ids: words.map((w) => w.id),
      };
    }

    function selectWords(ids: string[]): void {
      // range.toString() deliberately returns garbage without spaces:
      // the hook must ignore it and build text from the TextLayer model.
      const mockRange = createMockRange(0, 'This___myweeklystatusu...', ids);
      setWindowSelection(mockRange);
    }

    it.each([
      {
        name: 'gap fill',
        tokens: ['This', '___', 'my', 'weekly', 'status', 'update.'],
        expected: 'This ___ my weekly status update.',
      },
      {
        name: 'quoted verb (split quotes)',
        tokens: ['Add', 'the', 'verb', '"', 'to', 'be', '"', 'in', 'the', 'correct', 'form.'],
        expected: 'Add the verb "to be" in the correct form.',
      },
      {
        name: 'comma + exclamation (split)',
        tokens: ['Hello', ',', 'world', '!'],
        expected: 'Hello, world!',
      },
      {
        name: 'comma + gap fill',
        tokens: ['Yesterday', ',', 'the', 'meeting', '___', 'longer', 'than', 'planned.'],
        expected: 'Yesterday, the meeting ___ longer than planned.',
      },
    ])('$name: selection.text === "$expected"', ({ tokens, expected }) => {
      const { page, ids } = makeSentencePage(tokens);
      selectWords(ids);
      // Stable array reference: the hook clears selection when the
      // textLayerPages identity changes, so an inline literal would wipe it.
      const pages = [page];
      const { result } = renderHook(() => usePdfTextSelection(pages));
      act(() => {
        document.dispatchEvent(new Event('mouseup'));
      });
      expect(result.current.selection?.text).toBe(expected);
    });
  });

  describe('FIX copy-truncation: boundary words + geometry fallback', () => {
    function makeWordRow(root: HTMLElement, pageIndex: number, ids: string[]): HTMLElement[] {
      const pageDiv = document.createElement('div');
      pageDiv.setAttribute('data-page-index', String(pageIndex));
      const spans = ids.map((id) => {
        const s = document.createElement('span');
        s.setAttribute('data-word-id', id);
        s.textContent = id;
        pageDiv.appendChild(s);
        return s;
      });
      root.appendChild(pageDiv);
      return spans;
    }

    function mockSpanRect(el: Element, rect: { left: number; top: number; right: number; bottom: number }): void {
      vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({
        ...rect,
        width: rect.right - rect.left,
        height: rect.bottom - rect.top,
        x: rect.left,
        y: rect.top,
        toJSON: () => ({}),
      } as unknown as DOMRect);
    }

    it('extractWordIdsFromRange keeps edge words when the clone omits them', () => {
      const root = document.createElement('div');
      root.setAttribute('data-page-index', '0');
      const [s1, , s3] = makeWordRow(root, 0, ['w1', 'w2', 'w3']);
      document.body.appendChild(root);
      try {
        // Clone carries only the interior span (engine omitted the edges);
        // the Range still starts/ends inside the edge word spans.
        const mockRange = {
          startContainer: s1.firstChild as Node,
          endContainer: s3.firstChild as Node,
          commonAncestorContainer: root,
          getClientRects: () => [],
          cloneContents: () => {
            const frag = document.createElement('div');
            const mid = document.createElement('span');
            mid.setAttribute('data-word-id', 'w2');
            frag.appendChild(mid);
            return frag;
          },
        } as unknown as Range;
        const ids = extractWordIdsFromRange(mockRange);
        expect(ids).toContain('w1');
        expect(ids).toContain('w2');
        expect(ids).toContain('w3');
      } finally {
        root.remove();
      }
    });

    it('geometryWordIdsForRange picks up spans intersecting the selection rects', () => {
      const root = document.createElement('div');
      const [s1, s2] = makeWordRow(root, 0, ['w1', 'w2']);
      document.body.appendChild(root);
      try {
        mockSpanRect(s1, { left: 10, top: 20, right: 40, bottom: 36 });
        mockSpanRect(s2, { left: 100, top: 20, right: 140, bottom: 36 });
        const mockRange = {
          commonAncestorContainer: root,
          getClientRects: () => [{ left: 12, top: 22, right: 38, bottom: 34, width: 26, height: 12 }],
          getBoundingClientRect: () => ({ left: 12, top: 22, right: 38, bottom: 34, width: 26, height: 12 }),
          cloneContents: () => document.createElement('div'),
        } as unknown as Range;
        const ids = geometryWordIdsForRange(mockRange, 0, root);
        expect(ids).toContain('w1');
        expect(ids).not.toContain('w2');
      } finally {
        root.remove();
      }
    });

    it('inferPageIndexFromGeometry prefers the page with intersections, null when none', () => {
      const textLayer = makeTextLayerResponse();
      const root = document.createElement('div');
      const [p0s] = [makeWordRow(root, 0, ['w1'])];
      const [p1s] = [makeWordRow(root, 1, ['w7'])];
      document.body.appendChild(root);
      try {
        mockSpanRect(p0s[0], { left: 10, top: 20, right: 40, bottom: 36 });
        mockSpanRect(p1s[0], { left: 10, top: 200, right: 40, bottom: 216 });
        const nearP1 = {
          commonAncestorContainer: root,
          getClientRects: () => [{ left: 12, top: 202, right: 38, bottom: 214, width: 26, height: 12 }],
          getBoundingClientRect: () => ({ left: 12, top: 202, right: 38, bottom: 214, width: 26, height: 12 }),
          cloneContents: () => document.createElement('div'),
        } as unknown as Range;
        expect(inferPageIndexFromGeometry(nearP1, textLayer.pages, root)).toBe(1);
        const nowhere = {
          commonAncestorContainer: root,
          getClientRects: () => [{ left: 500, top: 500, right: 560, bottom: 520, width: 60, height: 20 }],
          getBoundingClientRect: () => ({ left: 500, top: 500, right: 560, bottom: 520, width: 60, height: 20 }),
          cloneContents: () => document.createElement('div'),
        } as unknown as Range;
        expect(inferPageIndexFromGeometry(nowhere, textLayer.pages, root)).toBeNull();
      } finally {
        root.remove();
      }
    });

    it('hook resolves selection when the Range sits outside any page index (field overlay)', () => {
      // Reproduces a drag touching a field_ widget: commonAncestor is the
      // page container (no data-page-index), but the selection geometry
      // still intersects the OCR word spans.
      Object.defineProperty(window, 'getSelection', {
        value: realGetSelection,
        configurable: true,
        writable: true,
      });
      const textLayer = makeTextLayerResponse();
      const scope = document.createElement('div');
      const pageDiv = document.createElement('div');
      pageDiv.setAttribute('data-page-index', '0');
      const fieldDiv = document.createElement('div');
      fieldDiv.setAttribute('data-field-id', 'field_abc');
      const span1 = document.createElement('span');
      span1.setAttribute('data-word-id', 'w5');
      span1.textContent = 'Hello';
      const span2 = document.createElement('span');
      span2.setAttribute('data-word-id', 'w6');
      span2.textContent = 'world';
      const container = document.createElement('div');
      container.append(pageDiv, fieldDiv);
      pageDiv.append(span1, document.createTextNode(' '), span2);
      scope.appendChild(container);
      document.body.appendChild(scope);
      // Spans are laid out nowhere in jsdom — give them screen geometry.
      mockSpanRect(span1, { left: 10, top: 20, right: 60, bottom: 40 });
      mockSpanRect(span2, { left: 65, top: 20, right: 115, bottom: 40 });
      const mockRange = {
        // No data-page-index above: simulates the field-touching Range.
        commonAncestorContainer: container,
        startContainer: span1.firstChild as Node,
        endContainer: span2.firstChild as Node,
        getClientRects: () => [{ left: 12, top: 22, right: 113, bottom: 38, width: 101, height: 16 }],
        getBoundingClientRect: () => ({ left: 12, top: 22, right: 113, bottom: 38, width: 101, height: 16 }),
        cloneContents: () => {
          const frag = document.createElement('div');
          for (const id of ['w5', 'w6']) {
            const s = document.createElement('span');
            s.setAttribute('data-word-id', id);
            frag.appendChild(s);
          }
          return frag;
        },
      } as unknown as Range;
      const mockSel = {
        rangeCount: 1,
        isCollapsed: false,
        getRangeAt: () => mockRange,
      } as unknown as Selection;
      vi.spyOn(window, 'getSelection').mockReturnValue(mockSel);
      try {
        const ref = { current: scope as HTMLElement | null };
        const { result } = renderHook(() => usePdfTextSelection(textLayer.pages, ref));
        act(() => {
          document.dispatchEvent(new Event('mouseup'));
        });
        expect(result.current.selection).not.toBeNull();
        expect(result.current.selection?.pageIndex).toBe(0);
        expect(result.current.selection?.text).toBe('Hello world');
      } finally {
        Object.defineProperty(window, 'getSelection', {
          value: realGetSelection,
          configurable: true,
          writable: true,
        });
        scope.remove();
      }
    });
  });

describe('line-end snap: trailing words of an aimed-at row are never dropped', () => {
  function makeSnapRow(
    root: HTMLElement,
    pageIndex: number,
    words: Array<{ id: string; left: number; right: number; top?: number; bottom?: number }>,
  ): void {
    const pageDiv = document.createElement('div');
    pageDiv.setAttribute('data-page-index', String(pageIndex));
    for (const w of words) {
      const s = document.createElement('span');
      s.setAttribute('data-word-id', w.id);
      s.textContent = w.id;
      const top = w.top ?? 20;
      const bottom = w.bottom ?? 36;
      vi.spyOn(s, 'getBoundingClientRect').mockReturnValue({
        left: w.left,
        top,
        right: w.right,
        bottom,
        width: w.right - w.left,
        height: bottom - top,
        x: w.left,
        y: top,
        toJSON: () => ({}),
      } as unknown as DOMRect);
      pageDiv.appendChild(s);
    }
    root.appendChild(pageDiv);
  }

  function mockSnapRange(rect: { left: number; top: number; right: number; bottom: number }): Range {
    return {
      commonAncestorContainer: document.createElement('div'),
      getClientRects: () => [{ ...rect, width: rect.right - rect.left, height: rect.bottom - rect.top }],
      getBoundingClientRect: () => ({ ...rect, width: rect.right - rect.left, height: rect.bottom - rect.top }),
      cloneContents: () => document.createElement('div'),
    } as unknown as Range;
  }

  it('epsilon: selection stopping just short of a narrow last word still includes it', () => {
    const root = document.createElement('div');
    // 10px gap before the 6px tail — beyond the 3px tolerance, within the 16px snap.
    makeSnapRow(root, 0, [
      { id: 'w1', left: 10, right: 40 },
      { id: 'w2', left: 45, right: 75 },
      { id: 'w3', left: 80, right: 86 },
    ]);
    document.body.appendChild(root);
    try {
      const ids = geometryWordIdsForRange(mockSnapRange({ left: 12, top: 22, right: 70, bottom: 34 }), 0, root);
      expect(ids).toContain('w1');
      expect(ids).toContain('w2');
      expect(ids).toContain('w3');
    } finally {
      root.remove();
    }
  });

  it('coverage: a drag over most of the row pulls in the untouched last word', () => {
    const root = document.createElement('div');
    makeSnapRow(root, 0, [
      { id: 'w1', left: 10, right: 40 },
      { id: 'w2', left: 45, right: 75 },
      { id: 'w3', left: 80, right: 110 },
      { id: 'w4', left: 115, right: 145 },
    ]);
    document.body.appendChild(root);
    try {
      // Covers ~67% of the row; w4 starts 15px past the selection end.
      const ids = geometryWordIdsForRange(mockSnapRange({ left: 12, top: 22, right: 100, bottom: 34 }), 0, root);
      expect(ids).toEqual(expect.arrayContaining(['w1', 'w2', 'w3', 'w4']));
    } finally {
      root.remove();
    }
  });

  it('coverage 0.5: a drag just past half the row already extends to the end', () => {
    const root = document.createElement('div');
    makeSnapRow(root, 0, [
      { id: 'w1', left: 10, right: 40 },
      { id: 'w2', left: 45, right: 75 },
      { id: 'w3', left: 100, right: 160 },
    ]);
    document.body.appendChild(root);
    try {
      // Covers ~53% of the row; w3 starts 7px past the selection end and the
      // trailing tail (70px) is far beyond the epsilon snap — only the
      // lowered coverage fraction pulls it in.
      const ids = geometryWordIdsForRange(mockSnapRange({ left: 12, top: 22, right: 90, bottom: 34 }), 0, root);
      expect(ids).toEqual(expect.arrayContaining(['w1', 'w2', 'w3']));
    } finally {
      root.remove();
    }
  });

  it('fidelity: a partial selection far from the row end is never extended', () => {
    const root = document.createElement('div');
    makeSnapRow(root, 0, [
      { id: 'w1', left: 10, right: 60 },
      { id: 'w2', left: 65, right: 115 },
    ]);
    document.body.appendChild(root);
    try {
      const ids = geometryWordIdsForRange(mockSnapRange({ left: 12, top: 22, right: 55, bottom: 34 }), 0, root);
      expect(ids).toEqual(['w1']);
    } finally {
      root.remove();
    }
  });

  it('untouched rows are never snapped', () => {
    const root = document.createElement('div');
    makeSnapRow(root, 0, [{ id: 'w1', left: 10, right: 40 }]);
    makeSnapRow(root, 0, [{ id: 'w9', left: 10, right: 40, top: 100, bottom: 116 }]);
    document.body.appendChild(root);
    try {
      const ids = geometryWordIdsForRange(mockSnapRange({ left: 12, top: 22, right: 38, bottom: 34 }), 0, root);
      expect(ids).toEqual(['w1']);
    } finally {
      root.remove();
    }
  });
});

  describe('FIX 4.8.3: scope isolation between viewers of the same document', () => {
    function makeViewerRoot(): HTMLDivElement {
      const root = document.createElement('div');
      const pageDiv = document.createElement('div');
      pageDiv.setAttribute('data-page-index', '0');
      const span1 = document.createElement('span');
      span1.setAttribute('data-word-id', 'w5');
      span1.textContent = 'Hello';
      const span2 = document.createElement('span');
      span2.setAttribute('data-word-id', 'w6');
      span2.textContent = 'world';
      pageDiv.append(span1, document.createTextNode(' '), span2);
      root.appendChild(pageDiv);
      document.body.appendChild(root);
      return root;
    }

    function selectRootText(root: HTMLDivElement): void {
      const spans = root.querySelectorAll('span[data-word-id]');
      const range = document.createRange();
      range.setStart(spans[0].firstChild as Node, 1);
      range.setEnd(spans[1].firstChild as Node, 3);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    }

    it('only the viewer owning the DOM Range claims the selection', () => {
      // Two viewers, identical textLayerPages (same document twice):
      // a selection inside viewer A must not produce a selection in B.
      Object.defineProperty(window, 'getSelection', {
        value: realGetSelection,
        configurable: true,
        writable: true,
      });
      const textLayer = makeTextLayerResponse();
      const pages = textLayer.pages;
      const rootA = makeViewerRoot();
      const rootB = makeViewerRoot();
      const refA = { current: rootA as HTMLElement | null };
      const refB = { current: rootB as HTMLElement | null };
      try {
        const hookA = renderHook(() => usePdfTextSelection(pages, refA));
        const hookB = renderHook(() => usePdfTextSelection(pages, refB));

        act(() => {
          selectRootText(rootA);
          document.dispatchEvent(new Event('mouseup'));
        });
        expect(hookA.result.current.selection?.text).toBe('Hello world');
        expect(hookB.result.current.selection).toBeNull();

        act(() => {
          selectRootText(rootB);
          document.dispatchEvent(new Event('mouseup'));
        });
        expect(hookB.result.current.selection?.text).toBe('Hello world');
        expect(hookA.result.current.selection).toBeNull();
      } finally {
        window.getSelection()?.removeAllRanges();
        rootA.remove();
        rootB.remove();
      }
    });

    it('legacy behavior without scopeRef still accepts the selection', () => {
      Object.defineProperty(window, 'getSelection', {
        value: realGetSelection,
        configurable: true,
        writable: true,
      });
      const textLayer = makeTextLayerResponse();
      const root = makeViewerRoot();
      try {
        const { result } = renderHook(() => usePdfTextSelection(textLayer.pages));
        act(() => {
          selectRootText(root);
          document.dispatchEvent(new Event('mouseup'));
        });
        expect(result.current.selection?.text).toBe('Hello world');
      } finally {
        window.getSelection()?.removeAllRanges();
        root.remove();
      }
    });
  });
});
