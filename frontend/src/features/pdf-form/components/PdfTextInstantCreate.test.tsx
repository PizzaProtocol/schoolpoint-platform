/**
 * TEXT_BOX immediate create + resize — toolbar action flow without canvas click.
 *
 * Production path under test:
 *   Toolbar "Тт" onClick → placementRequest (anchor + fresh nonce per click)
 *     → PdfTextAnnotationLayer drafts → pending inputs (autofocus newest)
 *     → Enter commits via normal onCommit (createTextBoxAnnotation)
 *   Resize: committed box → 8 handles → drag → onUpdate(withTextBoxRect)
 *
 * Explicitly proves: NO pointerDown on the placement layer happens between
 * toolbar clicks (a capture counter asserts zero). Canvas click is not part
 * of the creation flow.
 */
import { StrictMode, useRef, useState } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import type { PageViewport } from 'pdfjs-dist';
import { PdfTextAnnotationLayer } from './PdfTextAnnotationLayer';
import type { TextBoxPlacementRequest } from './PdfTextAnnotationLayer';
import { textBoxCascadeAnchor } from '../model/textBoxLogic';
import { toImageAnnotations, annotationToDto } from '../../lesson-editor/blocks/question-reference/InteractiveImageCard';
import type { PdfAnnotation } from '../model/annotationTypes';

const PAGE_W = 612;
const PAGE_H = 792;

function mockViewport(): PageViewport {
  return {
    width: PAGE_W,
    height: PAGE_H,
    scale: 1,
    convertToViewportPoint: (x: number, y: number): [number, number] => [x, PAGE_H - y],
    convertToPdfPoint: (x: number, y: number): [number, number] => [x, PAGE_H - y],
  } as unknown as PageViewport;
}

/**
 * Minimal production-like toolbar harness: button "Текстовый блок" creates a
 * fresh placementRequest per click (new nonce identity, cascade anchor),
 * exactly like InteractivePdfCard.handleTextBoxInstantCreate /
 * PdfFormEditor.handleAnnotationToolChange(TEXT_BOX). Counts every pointerDown
 * that reaches the canvas placement layer.
 */
function ToolbarHarness({
  pageIndex = 0,
  onCanvasPointerDown,
}: {
  pageIndex?: number;
  onCanvasPointerDown?: () => void;
}) {
  const [annotations, setAnnotations] = useState<PdfAnnotation[]>([]);
  const [request, setRequest] = useState<TextBoxPlacementRequest | null>(null);
  const nonceRef = useRef(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewport = mockViewport();
  const nextSort = annotations.length;

  const handleToolbarClick = () => {
    const committedOnPage = annotations.filter((a) => a.type === 'TEXT_BOX').length;
    nonceRef.current += 1;
    setRequest({
      anchor: textBoxCascadeAnchor(PAGE_W, PAGE_H, committedOnPage, nonceRef.current - 1),
      nonce: nonceRef.current,
      pageIndex,
    });
  };

  return (
    <div>
      <button type="button" aria-label="Текстовый блок" onClick={handleToolbarClick}>
        Тт
      </button>
      <div
        ref={containerRef}
        style={{ position: 'relative', width: 612, height: 792 }}
        onPointerDownCapture={(e) => {
          if ((e.target as HTMLElement).closest?.('[data-text-placement-layer]')) onCanvasPointerDown?.();
        }}
      >
        <PdfTextAnnotationLayer
          viewport={viewport}
          pageIndex={pageIndex}
          containerRef={containerRef}
          annotations={annotations}
          enabled
          style={{ color: '#000000', fontSize: 16 }}
          sortOrderBase={nextSort}
          onCommit={(ann) => {
            setAnnotations((prev) => [...prev, ann]);
            setRequest(null);
          }}
          onUpdate={(updated) =>
            setAnnotations((prev) => prev.map((a) => (a.id === updated.id ? updated : a)))
          }
          onDelete={(id) => setAnnotations((prev) => prev.filter((a) => a.id !== id))}
          placementRequest={request}
          onPlacementCancel={() => setRequest(null)}
        />
      </div>
    </div>
  );
}

function draftInputs(): HTMLElement[] {
  return screen.queryAllByRole('textbox', { name: 'Новый текстовый блок' });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('TEXT_BOX immediate create (toolbar, no canvas click)', () => {
  it('Case 1 — first toolbar click opens one input with autofocus, zero canvas clicks', async () => {
    const onCanvasPointerDown = vi.fn();
    render(
      <StrictMode>
        <ToolbarHarness onCanvasPointerDown={onCanvasPointerDown} />
      </StrictMode>,
    );
    expect(draftInputs()).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'Текстовый блок' }));

    const inputs = await screen.findAllByRole('textbox', { name: 'Новый текстовый блок' });
    expect(inputs).toHaveLength(1);
    await waitFor(() => expect(document.activeElement).toBe(inputs[0]));
    expect(onCanvasPointerDown).not.toHaveBeenCalled();
  });

  it('Case 2 — second toolbar click appends a second draft (first is NOT replaced)', async () => {
    const onCanvasPointerDown = vi.fn();
    render(
      <StrictMode>
        <ToolbarHarness onCanvasPointerDown={onCanvasPointerDown} />
      </StrictMode>,
    );
    const toolbar = screen.getByRole('button', { name: 'Текстовый блок' });

    fireEvent.click(toolbar);
    await screen.findAllByRole('textbox', { name: 'Новый текстовый блок' });
    fireEvent.click(toolbar);

    await waitFor(() => expect(draftInputs()).toHaveLength(2));
    expect(onCanvasPointerDown).not.toHaveBeenCalled();
  });

  it('Case 3 — three clicks, typed texts, three independent annotations with distinct ids', async () => {
    const onCanvasPointerDown = vi.fn();
    render(
      <StrictMode>
        <ToolbarHarness onCanvasPointerDown={onCanvasPointerDown} />
      </StrictMode>,
    );
    const toolbar = screen.getByRole('button', { name: 'Текстовый блок' });

    fireEvent.click(toolbar);
    fireEvent.click(toolbar);
    fireEvent.click(toolbar);
    await waitFor(() => expect(draftInputs()).toHaveLength(3));

    const texts = ['First', 'Second', 'Third'];
    for (let i = 0; i < 3; i++) {
      fireEvent.change(draftInputs()[i], { target: { value: texts[i] } });
    }
    for (let i = 0; i < 3; i++) {
      fireEvent.keyDown(draftInputs()[0], { key: 'Enter' });
      await waitFor(() => expect(draftInputs()).toHaveLength(2 - i));
    }

    const boxes = document.querySelectorAll('[data-text-box-id]');
    expect(boxes).toHaveLength(3);
    expect(boxes[0].textContent).toContain('First');
    expect(boxes[1].textContent).toContain('Second');
    expect(boxes[2].textContent).toContain('Third');
    // Case 4 — independent identities.
    const ids = Array.from(boxes).map((b) => b.getAttribute('data-text-box-id'));
    expect(new Set(ids).size).toBe(3);
    // Case 5 — no canvas click anywhere in the whole flow.
    expect(onCanvasPointerDown).not.toHaveBeenCalled();
  });

  it('Enter on empty draft keeps it; Escape removes only that draft', async () => {
    const onCancel = vi.fn();
    function Single() {
      const containerRef = useRef<HTMLDivElement | null>(null);
      return (
        <div ref={containerRef} style={{ position: 'relative', width: 612, height: 792 }}>
          <PdfTextAnnotationLayer
            viewport={mockViewport()}
            pageIndex={0}
            containerRef={containerRef}
            annotations={[]}
            enabled
            style={{ color: '#000000', fontSize: 16 }}
            sortOrderBase={0}
            onCommit={() => {}}
            onUpdate={() => {}}
            onDelete={() => {}}
            placementRequest={{ anchor: { x: 100, y: 100 }, nonce: 1, pageIndex: 0 }}
            onPlacementCancel={onCancel}
          />
        </div>
      );
    }
    render(
      <StrictMode>
        <Single />
      </StrictMode>,
    );
    const input = await screen.findByRole('textbox', { name: 'Новый текстовый блок' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.queryByRole('textbox', { name: 'Новый текстовый блок' })).toBeInTheDocument();
    fireEvent.keyDown(input, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Новый текстовый блок' })).not.toBeInTheDocument());
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('Escape with sibling drafts removes one and keeps the tool armed (no cancel yet)', async () => {
    const onCancel = vi.fn();
    function Two() {
      const containerRef = useRef<HTMLDivElement | null>(null);
      const [nonce, setNonce] = useState(0);
      return (
        <>
          <button type="button" aria-label="add" onClick={() => setNonce((n) => n + 1)} />
          <div ref={containerRef} style={{ position: 'relative', width: 612, height: 792 }}>
            <PdfTextAnnotationLayer
              viewport={mockViewport()}
              pageIndex={0}
              containerRef={containerRef}
              annotations={[]}
              enabled
              style={{ color: '#000000', fontSize: 16 }}
              sortOrderBase={0}
              onCommit={() => {}}
              onUpdate={() => {}}
              onDelete={() => {}}
              placementRequest={nonce === 0 ? null : { anchor: { x: 50 + nonce * 24, y: 50 + nonce * 24 }, nonce, pageIndex: 0 }}
              onPlacementCancel={onCancel}
            />
          </div>
        </>
      );
    }
    render(<Two />);
    const add = screen.getByRole('button', { name: 'add' });
    fireEvent.click(add);
    fireEvent.click(add);
    await waitFor(() => expect(draftInputs()).toHaveLength(2));
    fireEvent.keyDown(draftInputs()[0], { key: 'Escape' });
    await waitFor(() => expect(draftInputs()).toHaveLength(1));
    expect(onCancel).not.toHaveBeenCalled();
    fireEvent.keyDown(draftInputs()[0], { key: 'Escape' });
    await waitFor(() => expect(draftInputs()).toHaveLength(0));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('blur with typed text commits; blur of an empty draft keeps it', async () => {
    const onCommit = vi.fn();
    function Single() {
      const containerRef = useRef<HTMLDivElement | null>(null);
      return (
        <div ref={containerRef} style={{ position: 'relative', width: 612, height: 792 }}>
          <PdfTextAnnotationLayer
            viewport={mockViewport()}
            pageIndex={0}
            containerRef={containerRef}
            annotations={[]}
            enabled
            style={{ color: '#000000', fontSize: 16 }}
            sortOrderBase={0}
            onCommit={onCommit}
            onUpdate={() => {}}
            onDelete={() => {}}
            placementRequest={{ anchor: { x: 100, y: 100 }, nonce: 11, pageIndex: 0 }}
          />
        </div>
      );
    }
    render(
      <StrictMode>
        <Single />
      </StrictMode>,
    );
    const input = await screen.findByRole('textbox', { name: 'Новый текстовый блок' });
    fireEvent.blur(input);
    expect(draftInputs()).toHaveLength(1);
    expect(onCommit).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: 'Typed' } });
    fireEvent.blur(input);
    await waitFor(() => expect(draftInputs()).toHaveLength(0));
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect((onCommit.mock.calls[0][0] as PdfAnnotation).text).toBe('Typed');
  });

  it('placementRequest for another page is ignored (multi-page isolation)', () => {
    const containerRef = { current: null } as unknown as React.RefObject<HTMLDivElement | null>;
    render(
      <PdfTextAnnotationLayer
        viewport={mockViewport()}
        pageIndex={0}
        containerRef={containerRef}
        annotations={[]}
        enabled
        style={{ color: '#000000', fontSize: 16 }}
        sortOrderBase={0}
        onCommit={() => {}}
        onUpdate={() => {}}
        onDelete={() => {}}
        placementRequest={{ anchor: { x: 100, y: 100 }, nonce: 7, pageIndex: 1 }}
      />,
    );
    expect(screen.queryByRole('textbox', { name: 'Новый текстовый блок' })).not.toBeInTheDocument();
  });

  it('existing block stays editable via click (no drag) after instant-create flow', async () => {
    const committed: PdfAnnotation = {
      id: 'box-1',
      pageIndex: 0,
      type: 'TEXT_BOX',
      color: '#000000',
      opacity: 1,
      fontSize: 16,
      text: 'Original',
      points: [{ x: 306, y: 396 }],
      sortOrder: 0,
      createdAt: 1,
    };
    const onUpdate = vi.fn();
    function WithBox() {
      const containerRef = useRef<HTMLDivElement | null>(null);
      return (
        <div ref={containerRef} style={{ position: 'relative', width: 612, height: 792 }}>
          <PdfTextAnnotationLayer
            viewport={mockViewport()}
            pageIndex={0}
            containerRef={containerRef}
            annotations={[committed]}
            enabled
            style={{ color: '#000000', fontSize: 16 }}
            sortOrderBase={1}
            onCommit={() => {}}
            onUpdate={onUpdate}
            onDelete={() => {}}
          />
        </div>
      );
    }
    render(
      <StrictMode>
        <WithBox />
      </StrictMode>,
    );
    const boxEl = document.querySelector('[data-text-box-id="box-1"]') as HTMLElement;
    fireEvent.pointerDown(boxEl, { pointerId: 7, clientX: 300, clientY: 200, button: 0 });
    fireEvent.pointerUp(window, { pointerId: 7, clientX: 300, clientY: 200 });
    const edit = screen.getByRole('textbox', { name: 'Редактирование текста' });
    fireEvent.change(edit, { target: { value: 'Edited' } });
    fireEvent.keyDown(edit, { key: 'Enter' });
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect((onUpdate.mock.calls[0][0] as PdfAnnotation).text).toBe('Edited');
  });
});

describe('TEXT_BOX move (drag with displacement commits anchor shift)', () => {
  it('pointer drag moves the box and keeps it editable afterwards', async () => {
    const committed: PdfAnnotation = {
      id: 'box-1',
      pageIndex: 0,
      type: 'TEXT_BOX',
      color: '#000000',
      opacity: 1,
      fontSize: 16,
      text: 'Movable',
      points: [{ x: 306, y: 396 }],
      sortOrder: 0,
      createdAt: 1,
    };
    const onUpdate = vi.fn();
    function WithBox() {
      const containerRef = useRef<HTMLDivElement | null>(null);
      return (
        <div ref={containerRef} style={{ position: 'relative', width: 612, height: 792 }}>
          <PdfTextAnnotationLayer
            viewport={mockViewport()}
            pageIndex={0}
            containerRef={containerRef}
            annotations={[committed]}
            enabled
            style={{ color: '#000000', fontSize: 16 }}
            sortOrderBase={1}
            onCommit={() => {}}
            onUpdate={onUpdate}
            onDelete={() => {}}
          />
        </div>
      );
    }
    render(
      <StrictMode>
        <WithBox />
      </StrictMode>,
    );
    const boxEl = document.querySelector('[data-text-box-id="box-1"]') as HTMLElement;
    fireEvent.pointerDown(boxEl, { pointerId: 9, clientX: 300, clientY: 200, button: 0 });
    fireEvent.pointerMove(window, { pointerId: 9, clientX: 340, clientY: 230 });
    fireEvent.pointerUp(window, { pointerId: 9, clientX: 340, clientY: 230 });
    expect(onUpdate).toHaveBeenCalledTimes(1);
    const updated = onUpdate.mock.calls[0][0] as PdfAnnotation;
    // 40px right / 30px down in viewport px = same delta in PDF points (scale 1).
    expect(updated.points?.[0]).toEqual({ x: 346, y: 366 });
    expect(updated.text).toBe('Movable');
  });
});

describe('TEXT_BOX resize (8 handles, PDF units, reload-safe)', () => {
  const committed: PdfAnnotation = {
    id: 'box-1',
    pageIndex: 0,
    type: 'TEXT_BOX',
    color: '#000000',
    opacity: 1,
    fontSize: 16,
    text: 'Hello',
    points: [{ x: 306, y: 396 }],
    sortOrder: 0,
    createdAt: 1,
  };

  function renderLayer(annotations: PdfAnnotation[], onUpdate: (a: PdfAnnotation) => void) {
    function Harness() {
      const containerRef = useRef<HTMLDivElement | null>(null);
      return (
        <div ref={containerRef} style={{ position: 'relative', width: 612, height: 792 }}>
          <PdfTextAnnotationLayer
            viewport={mockViewport()}
            pageIndex={0}
            containerRef={containerRef}
            annotations={annotations}
            enabled
            style={{ color: '#000000', fontSize: 16 }}
            sortOrderBase={annotations.length}
            onCommit={() => {}}
            onUpdate={onUpdate}
            onDelete={() => {}}
          />
        </div>
      );
    }
    render(<Harness />);
  }

  it('renders all 8 resize handles without starting a move/edit', () => {
    renderLayer([committed], () => {});
    for (const h of ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']) {
      expect(document.querySelector(`[data-textbox-resize="${h}"]`)).not.toBeNull();
    }
  });

  it('east handle grows width only', () => {
    const onUpdate = vi.fn();
    renderLayer([committed], onUpdate);
    const handle = document.querySelector('[data-textbox-resize="e"]') as HTMLElement;
    fireEvent.pointerDown(handle, { pointerId: 1, clientX: 350, clientY: 396 });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 410, clientY: 396 });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 410, clientY: 396 });
    expect(onUpdate).toHaveBeenCalledTimes(1);
    const updated = onUpdate.mock.calls[0][0] as PdfAnnotation;
    // Estimate width for 'Hello'@16pt is 44px; +60px drag → 104pt wide.
    expect(updated.rects?.[0]?.width).toBe(104);
    expect(updated.rects?.[0]?.height).toBe(20);
    expect(updated.points?.[0]).toEqual({ x: 306, y: 396 });
  });

  it('south handle grows height only', () => {
    const onUpdate = vi.fn();
    renderLayer([committed], onUpdate);
    const handle = document.querySelector('[data-textbox-resize="s"]') as HTMLElement;
    fireEvent.pointerDown(handle, { pointerId: 2, clientX: 320, clientY: 410 });
    fireEvent.pointerMove(window, { pointerId: 2, clientX: 320, clientY: 450 });
    fireEvent.pointerUp(window, { pointerId: 2, clientX: 320, clientY: 450 });
    expect(onUpdate).toHaveBeenCalledTimes(1);
    const updated = onUpdate.mock.calls[0][0] as PdfAnnotation;
    expect(updated.rects?.[0]?.width).toBe(44);
    expect(updated.rects?.[0]?.height).toBe(60);
  });

  it('corner handle grows width and height together', () => {
    const onUpdate = vi.fn();
    renderLayer([committed], onUpdate);
    const handle = document.querySelector('[data-textbox-resize="se"]') as HTMLElement;
    fireEvent.pointerDown(handle, { pointerId: 3, clientX: 350, clientY: 416 });
    fireEvent.pointerMove(window, { pointerId: 3, clientX: 400, clientY: 456 });
    fireEvent.pointerUp(window, { pointerId: 3, clientX: 400, clientY: 456 });
    expect(onUpdate).toHaveBeenCalledTimes(1);
    const updated = onUpdate.mock.calls[0][0] as PdfAnnotation;
    expect(updated.rects?.[0]?.width).toBe(94);
    expect(updated.rects?.[0]?.height).toBe(60);
  });

  it('resize works after reload: framed box keeps frame and resizes again', () => {
    const reloaded: PdfAnnotation = {
      ...committed,
      rects: [{ x: 306, y: 396, width: 104, height: 20 }],
    };
    const onUpdate = vi.fn();
    renderLayer([reloaded], onUpdate);
    expect(document.querySelector('[data-textbox-resize="e"]')).not.toBeNull();
    const handle = document.querySelector('[data-textbox-resize="e"]') as HTMLElement;
    fireEvent.pointerDown(handle, { pointerId: 4, clientX: 410, clientY: 396 });
    fireEvent.pointerMove(window, { pointerId: 4, clientX: 430, clientY: 396 });
    fireEvent.pointerUp(window, { pointerId: 4, clientX: 430, clientY: 396 });
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect((onUpdate.mock.calls[0][0] as PdfAnnotation).rects?.[0]?.width).toBe(124);
  });

  it('frame round-trips through the persistence DTO (save/reload contract)', () => {
    const framed: PdfAnnotation = {
      ...committed,
      id: 'a9',
      rects: [{ x: 306, y: 396, width: 104, height: 20 }],
      sortOrder: 3,
    };
    const dto = annotationToDto(framed, 3);
    expect(dto.rects).toContain('104');
    const back = toImageAnnotations([dto]);
    expect(back).toHaveLength(1);
    expect(back[0].rects?.[0]).toEqual({ x: 306, y: 396, width: 104, height: 20 });
    expect(back[0].text).toBe('Hello');
  });
});
