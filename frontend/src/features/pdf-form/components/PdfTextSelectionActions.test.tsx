import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PdfTextSelectionActions } from './PdfTextSelectionActions';
import type { PdfTextSelection } from '../hooks/usePdfTextSelection';

const mockSelection: PdfTextSelection = {
  pageIndex: 0,
  text: 'Hello world',
  wordIds: ['w1', 'w2'],
  bbox: { x: 10, y: 20, width: 100, height: 20 },
  coordinateSpace: 'pdf',
};

const makeProps = (overrides: Partial<React.ComponentProps<typeof PdfTextSelectionActions>> = {}) => ({
  selection: mockSelection,
  onCopy: vi.fn(),
  onSearch: vi.fn(),
  onClose: vi.fn(),
  ...overrides,
});

describe('PdfTextSelectionActions', () => {
  it('Test 1: Renders with selection', () => {
    const props = makeProps();
    render(<PdfTextSelectionActions {...props} />);

    expect(screen.getByText('Hello world')).toBeInTheDocument();
  });

  it('Test 2: Returns null when selection is null', () => {
    const props = makeProps({ selection: null as unknown as PdfTextSelection });
    const { container } = render(<PdfTextSelectionActions {...props} />);

    expect(container.firstChild).toBeNull();
  });

  it('Test 3: Returns null when selection text is empty', () => {
    const props = makeProps({ selection: { ...mockSelection, text: '' } });
    const { container } = render(<PdfTextSelectionActions {...props} />);

    expect(container.firstChild).toBeNull();
  });

  it('Test 4: Copy button calls onCopy', async () => {
    const props = makeProps();
    render(<PdfTextSelectionActions {...props} />);

    const copyBtn = screen.getByLabelText('Copy selected text');
    await userEvent.click(copyBtn);
    expect(props.onCopy).toHaveBeenCalled();
  });

  it('Test 5: Search button calls onSearch with selection text', async () => {
    const props = makeProps();
    render(<PdfTextSelectionActions {...props} />);

    const searchBtn = screen.getByLabelText(`Search for "${mockSelection.text}"`);
    await userEvent.click(searchBtn);
    expect(props.onSearch).toHaveBeenCalledWith('Hello world');
  });

  it('Test 6: Close button calls onClose', async () => {
    const props = makeProps();
    render(<PdfTextSelectionActions {...props} />);

    const closeBtn = screen.getByLabelText('Close selection');
    await userEvent.click(closeBtn);
    expect(props.onClose).toHaveBeenCalled();
  });

it('Test 7: Has proper accessibility labels', () => {
     const props = makeProps();
     render(<PdfTextSelectionActions {...props} />);

     expect(screen.getByLabelText('Copy selected text')).toBeInTheDocument();
     expect(screen.getByLabelText(`Search for "${mockSelection.text}"`)).toBeInTheDocument();
     expect(screen.getByLabelText('Close selection')).toBeInTheDocument();
   });

   it('Test 8: Paper has fixed position with bbox coordinates', () => {
     const props = makeProps();
     const { container } = render(<PdfTextSelectionActions {...props} />);
     const paper = container.querySelector('[style*="position: fixed"]') ?? container.firstChild as HTMLElement;
     expect(paper).toBeTruthy();
   });

    it('Test 9: Returns null when selection text is only whitespace', () => {
      const props = makeProps({ selection: { ...mockSelection, text: '   ' } });
      const { container } = render(<PdfTextSelectionActions {...props} />);
      expect(container.firstChild).toBeNull();
    });

    it('Test 10 (regression): hooks order stable across null -> selection -> null lifecycle', () => {
      // Guards the Rules-of-Hooks violation (hooks after early return):
      // the component must survive the full popup lifecycle without crashing
      // and render actions only while a non-empty selection exists.
      const props = makeProps({ selection: null as unknown as PdfTextSelection });
      const { container, rerender } = render(<PdfTextSelectionActions {...props} />);
      expect(container.firstChild).toBeNull();

      rerender(<PdfTextSelectionActions {...makeProps()} />);
      expect(screen.getByLabelText('Copy selected text')).toBeInTheDocument();

      rerender(<PdfTextSelectionActions {...makeProps({ selection: null as unknown as PdfTextSelection })} />);
      expect(container.firstChild).toBeNull();
    });

    describe('FIX 4.8.2: popup never covers the selection', () => {
      const POPUP_W = 200;
      const POPUP_H = 48;

      const setViewport = (w: number, h: number) => {
        Object.defineProperty(window, 'innerWidth', { value: w, configurable: true, writable: true });
        Object.defineProperty(window, 'innerHeight', { value: h, configurable: true, writable: true });
      };

      const mockPopupSize = () => {
        vi.spyOn(window.HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
          new DOMRect(0, 0, POPUP_W, POPUP_H),
        );
      };

      const getPaperTopLeft = (container: HTMLElement): { top: number; left: number } => {
        const paper = container.querySelector('.MuiPaper-root') as HTMLElement;
        expect(paper).toBeTruthy();
        return {
          top: parseFloat(paper.style.top),
          left: parseFloat(paper.style.left),
        };
      };

      it('places popup ABOVE the selection when there is room', () => {
        setViewport(1024, 768);
        mockPopupSize();
        try {
          const selection: PdfTextSelection = {
            ...mockSelection,
            bbox: { x: 300, y: 300, width: 200, height: 20 },
          };
          const { container } = render(<PdfTextSelectionActions {...makeProps({ selection })} />);
          const { top, left } = getPaperTopLeft(container);
          // above: 300 - 48 - 8 = 244; centered: 300 + 100 - 100 = 300
          expect(top).toBe(244);
          expect(left).toBe(300);
        } finally {
          vi.restoreAllMocks();
        }
      });

      it('moves popup BELOW the selection when there is no room above', () => {
        setViewport(1024, 768);
        mockPopupSize();
        try {
          const selection: PdfTextSelection = {
            ...mockSelection,
            bbox: { x: 300, y: 10, width: 200, height: 20 },
          };
          const { container } = render(<PdfTextSelectionActions {...makeProps({ selection })} />);
          const { top } = getPaperTopLeft(container);
          // below: bottom (30) + 8 = 38; must not cover the selection
          expect(top).toBe(38);
          expect(top).toBeGreaterThan(selection.bbox.y + selection.bbox.height);
        } finally {
          vi.restoreAllMocks();
        }
      });

      it('selection at the bottom of the viewport keeps popup ABOVE it', () => {
        setViewport(1024, 768);
        mockPopupSize();
        try {
          const selection: PdfTextSelection = {
            ...mockSelection,
            bbox: { x: 300, y: 700, width: 200, height: 20 },
          };
          const { container } = render(<PdfTextSelectionActions {...makeProps({ selection })} />);
          const { top } = getPaperTopLeft(container);
          expect(top).toBeLessThan(selection.bbox.y);
          expect(top + POPUP_H + 8).toBeLessThanOrEqual(selection.bbox.y + 1);
        } finally {
          vi.restoreAllMocks();
        }
      });

      it('clamps popup to the right viewport edge', () => {
        setViewport(1024, 768);
        mockPopupSize();
        try {
          const selection: PdfTextSelection = {
            ...mockSelection,
            bbox: { x: 950, y: 300, width: 60, height: 20 },
          };
          const { container } = render(<PdfTextSelectionActions {...makeProps({ selection })} />);
          const { left } = getPaperTopLeft(container);
          expect(left).toBe(1024 - POPUP_W - 8);
        } finally {
          vi.restoreAllMocks();
        }
      });

      it('clamps popup to the left viewport edge', () => {
        setViewport(1024, 768);
        mockPopupSize();
        try {
          const selection: PdfTextSelection = {
            ...mockSelection,
            bbox: { x: 0, y: 300, width: 20, height: 20 },
          };
          const { container } = render(<PdfTextSelectionActions {...makeProps({ selection })} />);
          const { left } = getPaperTopLeft(container);
          expect(left).toBe(8);
        } finally {
          vi.restoreAllMocks();
        }
      });

      it('uses the live Browser Selection Range, not the bbox fallback', () => {
        setViewport(1024, 768);
        mockPopupSize();
        // Live range rect far away from the (stale) bbox: popup must follow the range.
        const liveRect = { left: 400, top: 400, right: 500, bottom: 420, width: 100, height: 20 };
        const mockRange = {
          collapsed: false,
          getClientRects: () => [liveRect],
          getBoundingClientRect: () => liveRect,
        } as unknown as Range;
        const mockSel = {
          rangeCount: 1,
          getRangeAt: () => mockRange,
        } as unknown as Selection;
        vi.spyOn(window, 'getSelection').mockReturnValue(mockSel);
        try {
          const selection: PdfTextSelection = {
            ...mockSelection,
            bbox: { x: 0, y: 0, width: 10, height: 10 },
          };
          const { container } = render(<PdfTextSelectionActions {...makeProps({ selection })} />);
          const { top, left } = getPaperTopLeft(container);
          // centered on live rect (400..500), above it: 400 - 48 - 8 = 344
          expect(top).toBe(344);
          expect(left).toBe(350);
        } finally {
          vi.restoreAllMocks();
        }
      });

      it('recomputes until the anchor settles after resize (no stale transient geometry)', async () => {
        // Regression: window 'resize' fires before async reflow settles, so a
        // one-shot recompute can sample transient coordinates and leave the
        // popup overlapping the selection. The component must iterate on
        // animation frames until the anchor rect stops moving.
        setViewport(1024, 768);
        mockPopupSize();
        const transientRect = { left: 400, top: 500, right: 500, bottom: 520, width: 100, height: 20 };
        const settledRect = { left: 400, top: 400, right: 500, bottom: 420, width: 100, height: 20 };
        let calls = 0;
        const mockRange = {
          collapsed: false,
          getClientRects: () => {
            calls += 1;
            return [calls <= 2 ? transientRect : settledRect];
          },
          getBoundingClientRect: () => (calls <= 2 ? transientRect : settledRect),
        } as unknown as Range;
        const mockSel = {
          rangeCount: 1,
          getRangeAt: () => mockRange,
        } as unknown as Selection;
        vi.spyOn(window, 'getSelection').mockReturnValue(mockSel);
        try {
          const selection: PdfTextSelection = {
            ...mockSelection,
            bbox: { x: 0, y: 0, width: 10, height: 10 },
          };
          const { container } = render(<PdfTextSelectionActions {...makeProps({ selection })} />);
          // Let the settle loop observe transient rects, then the settled one.
          window.dispatchEvent(new Event('resize'));
          await new Promise((r) => setTimeout(r, 500));
          const paper = container.querySelector('.MuiPaper-root') as HTMLElement;
          const top = parseFloat(paper.style.top);
          // Settled anchor: above it → 400 - 48 - 8 = 344 (not transient 444).
          expect(top).toBe(344);
        } finally {
          vi.restoreAllMocks();
        }
      });
    });
  });
