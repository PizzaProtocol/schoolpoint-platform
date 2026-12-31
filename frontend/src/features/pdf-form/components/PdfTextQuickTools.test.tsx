import React, { useRef, useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import type { PageViewport } from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { PdfEditorCore } from './PdfEditorCore';
import { PdfTextAnnotationLayer } from './PdfTextAnnotationLayer';
import { detectFieldsWithMetaFromPdfBytes } from '../api/detectorClient';
import type { PdfAnnotation } from '../model/annotationTypes';
import type { PdfExerciseField } from '../model/types';
import { makeTestField } from '../model/testUtils';
import { buildFieldSaveDtos } from '../model/pdfFieldMapper';
import { createTextBoxAnnotation, TEXT_BOX_DEFAULT_TEXT } from '../model/textBoxLogic';
import { editorReducer } from '../model/editorReducer';
import { INITIAL_STATE } from '../model/types';
import type { EditorState } from '../model/types';

const captured = vi.hoisted(() => ({
  viewer: null as Record<string, unknown> | null,
}));

vi.mock('./PdfViewer', () => ({
  PdfViewer: (props: Record<string, unknown>) => {
    captured.viewer = props;
    const onFieldPlaceAtPoint = props.onFieldPlaceAtPoint as
      | ((pageIndex: number, point: { x: number; y: number }) => void)
      | undefined;
    const onPageDimensionsChange = props.onPageDimensionsChange as
      | ((pageIndex: number, w: number, h: number, bounds?: { x: number; y: number; width: number; height: number }) => void)
      | undefined;
    const onSuggestionFieldAccept = props.onSuggestionFieldAccept as ((id: string) => void) | undefined;
    const onTextBoxSelectionChange = props.onTextBoxSelectionChange as ((id: string | null) => void) | undefined;
    const onFillSetFieldRef = props.onFillSetFieldRef as ((id: string, el: HTMLElement | null) => void) | undefined;
    const suggestedFields = (props.suggestedFields as PdfExerciseField[] | undefined) ?? [];
    const fillActiveFieldId = props.fillActiveFieldId as string | null;
    return (
      <div>
        <button
          type="button"
          data-testid="set-cropbox"
          onClick={() => onPageDimensionsChange?.(0, 200, 150, { x: 20, y: 30, width: 200, height: 150 })}
        >
          dims
        </button>
        <button
          type="button"
          data-testid="place-field-at"
          onClick={() => onFieldPlaceAtPoint?.(0, { x: 260, y: 210 })}
        >
          place
        </button>
        <button
          type="button"
          data-testid="select-textbox"
          onClick={() => onTextBoxSelectionChange?.('tb1')}
        >
          selectbox
        </button>
        {suggestedFields.map((f) => (
          <button
            key={f.id}
            type="button"
            data-testid={`suggest-${f.id}`}
            onClick={() => onSuggestionFieldAccept?.(f.id)}
          >
            suggest-{f.id}
          </button>
        ))}
        {fillActiveFieldId && (
          <input
            data-field-id={fillActiveFieldId}
            ref={(el) => onFillSetFieldRef?.(fillActiveFieldId, el)}
          />
        )}
      </div>
    );
  },
}));

vi.mock('../api/detectorClient', () => ({
  detectFieldsWithMetaFromPdfBytes: vi.fn(),
}));

const mockDetect = vi.mocked(detectFieldsWithMetaFromPdfBytes);
const pdfStub = {
  numPages: 1,
  getData: vi.fn().mockResolvedValue(new Uint8Array([1, 2, 3])),
} as unknown as PDFDocumentProxy;

const viewport = {
  width: 500,
  height: 375,
  scale: 0.625,
  convertToViewportPoint: (x: number, y: number): [number, number] => [x * 0.625, (600 - y) * 0.625],
  convertToPdfPoint: (x: number, y: number): [number, number] => [x / 0.625, 600 - y / 0.625],
} as unknown as PageViewport;

function LayerHarness({
  initial = [],
  onDisarm = vi.fn(),
  color = '#ef4444',
  initialArmed = false,
}: {
  initial?: PdfAnnotation[];
  onDisarm?: () => void;
  color?: string;
  initialArmed?: boolean;
}) {
  const [annotations, setAnnotations] = useState<PdfAnnotation[]>(initial);
  const [armed, setArmed] = useState(initialArmed);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const handleDisarm = () => {
    setArmed(false);
    onDisarm();
  };
  return (
    <div>
      <button
        type="button"
        data-testid="arm-text-tool"
        aria-pressed={armed}
        onClick={() => setArmed((prev) => !prev)}
      >
        Т
      </button>
      <div ref={containerRef} style={{ position: 'relative', width: 500, height: 375 }}>
        <PdfTextAnnotationLayer
          viewport={viewport}
          pageIndex={0}
          containerRef={containerRef}
          annotations={annotations}
          enabled
          clickToCreate={armed}
          style={{ color, fontSize: 16 }}
          sortOrderBase={annotations.length}
          onCommit={(ann) => setAnnotations((prev) => [...prev, ann])}
          onUpdate={(ann) => setAnnotations((prev) => prev.map((a) => (a.id === ann.id ? ann : a)))}
          onDelete={(id) => setAnnotations((prev) => prev.filter((a) => a.id !== id))}
          onRequestDisarm={handleDisarm}
        />
      </div>
      <div data-testid="annotation-dump">{JSON.stringify(annotations)}</div>
    </div>
  );
}

function dumpAnnotations(): PdfAnnotation[] {
  return JSON.parse(screen.getByTestId('annotation-dump').textContent ?? '[]') as PdfAnnotation[];
}

function renderCore(props: Record<string, unknown> = {}) {
  return render(
    <PdfEditorCore
      pdf={pdfStub}
      initialFields={[]}
      numPages={1}
      initialMode="VIEW"
      enableExerciseActions
      {...props}
    />,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  captured.viewer = null;
});

describe('1-click TEXT_BOX creation (PdfTextAnnotationLayer)', () => {
  it('T → click page creates one selected TEXT_BOX (not editing), disarms T; next empty click never creates a second box', () => {
    const onDisarm = vi.fn();
    render(<LayerHarness onDisarm={onDisarm} />);
    expect(document.querySelector('[data-text-placement-layer]')).toBeNull();
    const arm = screen.getByTestId('arm-text-tool');
    fireEvent.click(arm);
    expect(arm).toHaveAttribute('aria-pressed', 'true');
    const layer = document.querySelector('[data-text-placement-layer]') as HTMLElement;
    expect(layer).toBeTruthy();

    fireEvent.pointerDown(layer, { button: 0, clientX: 150, clientY: 120 });

    expect(onDisarm).toHaveBeenCalledTimes(1);
    expect(arm).toHaveAttribute('aria-pressed', 'false');
    expect(document.querySelector('[data-text-placement-layer]')).toBeNull();
    const dump = dumpAnnotations();
    expect(dump).toHaveLength(1);
    expect(dump[0].type).toBe('TEXT_BOX');
    expect(dump[0].text).toBe(TEXT_BOX_DEFAULT_TEXT);
    expect(dump[0].color).toBe('#ef4444');
    const frame = dump[0].rects?.[0];
    expect(frame).toBeTruthy();
    expect(frame!.width).toBe(160);
    expect(frame!.height).toBe(18);
    expect(frame!.x).toBeGreaterThanOrEqual(0);
    expect(frame!.y).toBeGreaterThanOrEqual(0);
    expect(frame!.x + frame!.width).toBeLessThanOrEqual(800);
    expect(frame!.y - frame!.height).toBeGreaterThanOrEqual(0);

    const box = document.querySelector('[data-text-box-id]') as HTMLElement;
    expect(box).toHaveAttribute('data-text-box-selected', 'true');
    expect(screen.queryByLabelText('Редактирование текста')).toBeNull();
    expect(document.querySelector('[data-textbox-resize]')).not.toBeNull();

    // Disarmed: an empty click only deselects, never spawns a second block.
    fireEvent.pointerDown(document.querySelector('[data-text-deselect-layer]')!, { button: 0, clientX: 220, clientY: 160 });
    expect(dumpAnnotations()).toHaveLength(1);
    expect(box).not.toHaveAttribute('data-text-box-selected');
  });

  it('click near page edge clamps the whole frame into pageBounds/CropBox', () => {
    render(<LayerHarness />);
    fireEvent.click(screen.getByTestId('arm-text-tool'));
    const layer = document.querySelector('[data-text-placement-layer]') as HTMLElement;
    fireEvent.pointerDown(layer, { button: 0, clientX: 480, clientY: 370 });
    const dump = dumpAnnotations();
    expect(dump).toHaveLength(1);
    const frame = dump[0].rects?.[0];
    if (!frame) throw new Error('expected text frame');
    expect(frame.x).toBeGreaterThanOrEqual(0);
    expect(frame.y - frame.height).toBeGreaterThanOrEqual(0);
    expect(frame.x + frame.width).toBeLessThanOrEqual(800);
    expect(frame.y).toBeLessThanOrEqual(600);
    // Render honors the stored PDF frame through viewport.scale.
    const box = document.querySelector('[data-text-box-id]') as HTMLElement;
    expect(window.getComputedStyle(box).width).toBe('100px');
    expect(window.getComputedStyle(box).height).toBe('11.25px');
  });

  it('Esc and repeat T click disarm one-shot mode without creating a block', () => {
    const onDisarm = vi.fn();
    render(<LayerHarness onDisarm={onDisarm} />);
    const arm = screen.getByTestId('arm-text-tool');

    fireEvent.click(arm);
    expect(document.querySelector('[data-text-placement-layer]')).toBeTruthy();
    fireEvent.click(arm);
    expect(arm).toHaveAttribute('aria-pressed', 'false');
    expect(document.querySelector('[data-text-placement-layer]')).toBeNull();
    expect(dumpAnnotations()).toHaveLength(0);

    fireEvent.click(arm);
    expect(document.querySelector('[data-text-placement-layer]')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onDisarm).toHaveBeenCalledTimes(1);
    expect(arm).toHaveAttribute('aria-pressed', 'false');
    expect(document.querySelector('[data-text-placement-layer]')).toBeNull();
    expect(dumpAnnotations()).toHaveLength(0);
  });

  it('selected box exposes 8 resize handles + × at opacity 1; drag/resize update explicit frame', () => {
    render(<LayerHarness />);
    fireEvent.click(screen.getByTestId('arm-text-tool'));
    fireEvent.pointerDown(document.querySelector('[data-text-placement-layer]')!, { button: 0, clientX: 150, clientY: 120 });

    const box = document.querySelector('[data-text-box-id]') as HTMLElement;
    const handles = Array.from(document.querySelectorAll('[data-textbox-resize]')) as HTMLElement[];
    expect(handles).toHaveLength(8);
    for (const h of handles) expect(h.style.opacity).toBe('1');
    const deleteBtn = document.querySelector('.text-box-delete') as HTMLElement;
    expect(deleteBtn).toBeTruthy();
    expect(window.getComputedStyle(deleteBtn).opacity).toBe('1');
    expect(deleteBtn.style.zIndex === '' || Number(deleteBtn.style.zIndex) >= 9 || window.getComputedStyle(deleteBtn).zIndex === '9').toBe(true);

    const before = dumpAnnotations()[0];
    const beforeFrame = before.rects![0];
    // Drag moves both the anchor and the explicit frame.
    fireEvent.pointerDown(box, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 140, clientY: 130 });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 140, clientY: 130 });
    const afterDrag = dumpAnnotations()[0];
    expect(afterDrag.points?.[0]).not.toEqual(before.points?.[0]);
    expect(afterDrag.rects?.[0].x).toBeCloseTo(beforeFrame.x + 40 / 0.625);
    expect(afterDrag.rects?.[0].y).toBeCloseTo(beforeFrame.y - 30 / 0.625);
    expect(document.querySelector('[data-text-box-id]')).toHaveAttribute('data-text-box-selected', 'true');

    // Resize wider.
    const east = document.querySelector('[data-textbox-resize="e"]') as HTMLElement;
    fireEvent.pointerDown(east, { button: 0, pointerId: 2, clientX: 300, clientY: 300 });
    fireEvent.pointerMove(window, { pointerId: 2, clientX: 350, clientY: 300 });
    fireEvent.pointerUp(window, { pointerId: 2, clientX: 350, clientY: 300 });
    const afterWide = dumpAnnotations()[0];
    expect(afterWide.rects?.[0].width).toBeCloseTo(afterDrag.rects![0].width + 50 / 0.625);
    expect(afterWide.rects?.[0].height).toBeCloseTo(afterDrag.rects![0].height);

    // Resize taller (under several lines).
    const south = document.querySelector('[data-textbox-resize="s"]') as HTMLElement;
    fireEvent.pointerDown(south, { button: 0, pointerId: 3, clientX: 300, clientY: 300 });
    fireEvent.pointerMove(window, { pointerId: 3, clientX: 300, clientY: 350 });
    fireEvent.pointerUp(window, { pointerId: 3, clientX: 300, clientY: 350 });
    const afterTall = dumpAnnotations()[0];
    expect(afterTall.rects?.[0].width).toBeCloseTo(afterWide.rects![0].width);
    expect(afterTall.rects?.[0].height).toBeCloseTo(afterWide.rects![0].height + 50 / 0.625);
    expect(afterTall.rects?.[0].height).toBeGreaterThan(48);
  });

  it('× button and Delete/Backspace remove selected box; Backspace inside textarea never deletes it', async () => {
    const { hasArmedTextBoxDelete } = await import('../model/textBoxDeleteClaim');
    render(<LayerHarness />);
    const arm = screen.getByTestId('arm-text-tool');

    // × deletes the selected box.
    fireEvent.click(arm);
    fireEvent.pointerDown(document.querySelector('[data-text-placement-layer]')!, { button: 0, clientX: 150, clientY: 120 });
    expect(hasArmedTextBoxDelete()).toBe(true);
    fireEvent.click(document.querySelector('.text-box-delete')!);
    expect(dumpAnnotations()).toHaveLength(0);
    expect(hasArmedTextBoxDelete()).toBe(false);

    // Delete key deletes the selected box.
    fireEvent.click(arm);
    fireEvent.pointerDown(document.querySelector('[data-text-placement-layer]')!, { button: 0, clientX: 150, clientY: 120 });
    expect(hasArmedTextBoxDelete()).toBe(true);
    fireEvent.keyDown(document.body, { key: 'Delete' });
    expect(dumpAnnotations()).toHaveLength(0);
    expect(hasArmedTextBoxDelete()).toBe(false);

    // Backspace inside the textarea is text editing, never box deletion.
    fireEvent.click(arm);
    fireEvent.pointerDown(document.querySelector('[data-text-placement-layer]')!, { button: 0, clientX: 150, clientY: 120 });
    const box = document.querySelector('[data-text-box-id]') as HTMLElement;
    fireEvent.doubleClick(box);
    const input = screen.getByLabelText('Редактирование текста');
    expect(hasArmedTextBoxDelete()).toBe(false);
    fireEvent.keyDown(input, { key: 'Backspace' });
    expect(dumpAnnotations()).toHaveLength(1);
    expect(screen.getByLabelText('Редактирование текста')).toBeInTheDocument();

    // Backspace deletes once the editor is closed and the box is selected.
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByLabelText('Редактирование текста')).toBeNull();
    fireEvent.keyDown(document.body, { key: 'Backspace' });
    expect(dumpAnnotations()).toHaveLength(0);
  });

  it('double-click opens a framed textarea with stable width/typography, Cyrillic edit commits, white contrast background', () => {
    render(<LayerHarness color="#FFFFFF" />);
    fireEvent.click(screen.getByTestId('arm-text-tool'));
    fireEvent.pointerDown(document.querySelector('[data-text-placement-layer]')!, { button: 0, clientX: 150, clientY: 120 });
    const box = document.querySelector('[data-text-box-id]') as HTMLElement;
    const widthBefore = window.getComputedStyle(box).width;
    const heightBefore = window.getComputedStyle(box).height;

    fireEvent.doubleClick(box);
    const input = screen.getByLabelText('Редактирование текста') as HTMLTextAreaElement;
    expect(input.tagName).toBe('TEXTAREA');
    expect(input.value).toBe('');
    expect(document.activeElement).toBe(input);
    expect(input.style.width).toBe('100%');
    expect(input.style.maxWidth).toBe('100%');
    expect(input.style.height).toBe('100%');
    expect(input.style.boxSizing).toBe('border-box');
    expect(input.style.resize).toBe('none');
    expect(input.style.whiteSpace).toBe('pre-wrap');
    expect(input.style.overflowWrap).toBe('break-word');
    expect(input.style.wordBreak).toBe('break-word');
    expect(input.style.fontFamily).toBe('inherit');
    expect(input.style.lineHeight).toBe('1.25');
    expect(window.getComputedStyle(box).width).toBe(widthBefore);
    expect(window.getComputedStyle(box).height).toBe(heightBefore);
    // White text gets a dark translucent backing, never a blind white fill.
    expect(input.style.background).toContain('0, 0, 0');
    expect(input.style.background).not.toContain('255, 255, 255');
    expect(input.style.caretColor).toBe('rgb(255, 255, 255)');

    fireEvent.change(input, { target: { value: 'Привет, кириллица' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(dumpAnnotations()[0].text).toBe('Привет, кириллица');
    expect(screen.queryByLabelText('Редактирование текста')).toBeNull();
  });

  it('multiline box: Enter inserts a newline, Ctrl/Cmd+Enter commits; multiline text persists', () => {
    const multiline: PdfAnnotation = {
      id: 'multi-1',
      pageIndex: 0,
      type: 'TEXT_BOX',
      color: '#000000',
      opacity: 1,
      fontSize: 16,
      text: 'Две строки',
      points: [{ x: 16, y: 16 }],
      rects: [{ x: 16, y: 16, width: 200, height: 80 }],
      sortOrder: 0,
      createdAt: 1,
    };
    render(<LayerHarness initial={[multiline]} />);
    const box = document.querySelector('[data-text-box-id="multi-1"]') as HTMLElement;
    fireEvent.doubleClick(box);
    const input = screen.getByLabelText('Редактирование текста') as HTMLTextAreaElement;
    expect(input.value).toBe('Две строки');
    fireEvent.change(input, { target: { value: 'Первая\nВторая' } });

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(dumpAnnotations()[0].text).toBe('Две строки');
    expect(screen.getByLabelText('Редактирование текста')).toBeInTheDocument();

    fireEvent.keyDown(input, { key: 'Enter', ctrlKey: true });
    expect(dumpAnnotations()[0].text).toBe('Первая\nВторая');
    expect(screen.queryByLabelText('Редактирование текста')).toBeNull();
  });

  it('outside click while editing commits and closes the editor without creating a draft', () => {
    render(<LayerHarness initialArmed />);
    const layer = document.querySelector('[data-text-placement-layer]') as HTMLElement;
    fireEvent.pointerDown(layer, { button: 0, clientX: 150, clientY: 120 });
    const box = document.querySelector('[data-text-box-id]') as HTMLElement;
    fireEvent.doubleClick(box);
    const input = screen.getByLabelText('Редактирование текста');
    fireEvent.change(input, { target: { value: 'Готово' } });
    fireEvent.pointerDown(document.querySelector('[data-text-deselect-layer]')!, { button: 0, clientX: 260, clientY: 200 });
    expect(dumpAnnotations()).toHaveLength(1);
    expect(dumpAnnotations()[0].text).toBe('Готово');
    expect(screen.queryByLabelText('Редактирование текста')).toBeNull();
  });
});

describe('TEXT_BOX actions are single Undo/Redo steps', () => {
  it('create, drag, resize and delete each push one step; Undo/Redo restore frame', () => {
    const ann = createTextBoxAnnotation(0, { x: 100, y: 500 }, 0, {
      text: TEXT_BOX_DEFAULT_TEXT,
      color: '#ef4444',
      fontSize: 16,
    })!;
    let state = {
      ...INITIAL_STATE,
      mode: 'FILL',
      annotationTool: 'TEXT_BOX',
    } as EditorState;
    state = editorReducer(state, { type: 'ADD_ANNOTATION', annotation: ann });
    expect(state.undoStack).toHaveLength(1);
    const moved = { ...ann, points: [{ x: 120, y: 480 }] };
    state = editorReducer(state, { type: 'UPDATE_ANNOTATION', annotation: moved });
    expect(state.undoStack).toHaveLength(2);
    const resized = { ...moved, rects: [{ x: 120, y: 480, width: 240, height: 80 }] };
    state = editorReducer(state, { type: 'UPDATE_ANNOTATION', annotation: resized });
    expect(state.undoStack).toHaveLength(3);
    state = editorReducer(state, { type: 'DELETE_ANNOTATION', annotationId: ann.id });
    expect(state.undoStack).toHaveLength(4);
    expect(state.annotations).toHaveLength(0);

    state = editorReducer(state, { type: 'UNDO' });
    expect(state.annotations).toHaveLength(1);
    expect(state.annotations[0].rects?.[0]).toEqual(resized.rects![0]);
    state = editorReducer(state, { type: 'UNDO' });
    expect(state.annotations[0].points?.[0]).toEqual(moved.points![0]);
    state = editorReducer(state, { type: 'UNDO' });
    expect(state.annotations[0].points?.[0]).toEqual(ann.points![0]);
    state = editorReducer(state, { type: 'REDO' });
    expect(state.annotations[0].points?.[0]).toEqual(moved.points![0]);
    state = editorReducer(state, { type: 'REDO' });
    expect(state.annotations[0].rects?.[0]).toEqual(resized.rects![0]);
  });
});

describe('PdfEditorCore — text tool, + Поле and TEXT_BOX → TEXT', () => {
  it('DESIGN and VIEW hide every authoring action (T, Найти поля, + Поле, convert)', () => {
    for (const initialMode of ['VIEW', 'DESIGN'] as const) {
      const { unmount } = renderCore({ initialMode });
      expect(captured.viewer!.authorInteractiveFields).toBe(false);
      expect(screen.queryByTestId('pdf-text-tool-button')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Найти поля' })).not.toBeInTheDocument();
      expect(screen.queryByTestId('pdf-add-field-tool')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Сделать полем ответа' })).not.toBeInTheDocument();
      expect(screen.queryByTestId('pdf-detect-cta')).not.toBeInTheDocument();
      expect(screen.queryByTestId('pdf-view-mode-hint')).not.toBeInTheDocument();
      unmount();
    }
  });

  it('FILL exposes authoring actions and authorInteractiveFields', () => {
    renderCore({ initialMode: 'FILL' });
    expect(captured.viewer!.authorInteractiveFields).toBe(true);
    expect(screen.getByTestId('pdf-text-tool-button')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Найти поля' })).toBeInTheDocument();
    expect(screen.getByTestId('pdf-add-field-tool')).toBeInTheDocument();
    expect(screen.queryByTestId('pdf-view-mode-hint')).not.toBeInTheDocument();
  });

  it('«Т» toolbar button is visible in FILL and toggles the tool without losing fields', () => {
    const manual = makeTestField({ id: 'manual-1' });
    renderCore({ initialMode: 'FILL', initialFields: [manual] });
    const btn = screen.getByRole('button', { name: 'Текст' });
    expect(btn).toBeInTheDocument();
    expect(btn).toHaveTextContent('Т');
    fireEvent.click(btn);
    expect(captured.viewer!.annotationTool).toBe('TEXT_BOX');
    expect(btn).toHaveAttribute('aria-pressed', 'true');
    expect(captured.viewer!.mode).toBe('FILL');
    expect(captured.viewer!.fields).toEqual([manual]);
    fireEvent.click(btn);
    expect(captured.viewer!.annotationTool).toBe('SELECT');
    expect(btn).toHaveAttribute('aria-pressed', 'false');
  });

  it('layer disarm callback resets T highlight (one-shot add mode)', () => {
    renderCore({ initialMode: 'FILL' });
    const btn = screen.getByTestId('pdf-text-tool-button');
    fireEvent.click(btn);
    expect(btn).toHaveAttribute('aria-pressed', 'true');
    expect(captured.viewer!.annotationTool).toBe('TEXT_BOX');
    act(() => {
      (captured.viewer!.onTextToolDisarm as (() => void) | undefined)?.();
    });
    expect(captured.viewer!.annotationTool).toBe('SELECT');
    expect(btn).toHaveAttribute('aria-pressed', 'false');
  });

  it('Core: TEXT_BOX committed in FILL reaches onAnnotationsChange with Cyrillic', async () => {
    const onAnnotationsChange = vi.fn();
    renderCore({ initialMode: 'FILL', onAnnotationsChange });
    fireEvent.click(screen.getByRole('button', { name: 'Текст' }));
    const ann = createTextBoxAnnotation(0, { x: 60, y: 520 }, 0, {
      text: 'Привет, кириллица',
      color: '#ef4444',
      fontSize: 16,
    })!;
    act(() => {
      (captured.viewer!.onAnnotationAdd as (a: PdfAnnotation) => void)(ann);
    });
    await waitFor(() => {
      const anns = onAnnotationsChange.mock.calls.at(-1)?.[0] as PdfAnnotation[];
      expect(anns).toHaveLength(1);
      expect(anns[0].text).toBe('Привет, кириллица');
      expect(anns[0].color).toBe('#ef4444');
    });
  });

  it('«+ Поле» creates a TEXT field in one click in FILL and clamps to CropBox bounds', async () => {
    const onFieldsChange = vi.fn();
    renderCore({ initialMode: 'FILL', onFieldsChange });
    const addBtn = screen.getByTestId('pdf-add-field-tool');
    fireEvent.click(addBtn);
    expect(captured.viewer!.fieldPlacementActive).toBe(true);
    fireEvent.click(screen.getByTestId('set-cropbox'));
    fireEvent.click(screen.getByTestId('place-field-at'));

    await waitFor(() => {
      const fields = onFieldsChange.mock.calls.at(-1)?.[0] as PdfExerciseField[];
      expect(fields).toHaveLength(1);
    });
    // One-shot: + Поле disarms after placing the single field.
    expect(captured.viewer!.fieldPlacementActive).toBe(false);
    expect(screen.getByTestId('pdf-add-field-tool')).toHaveAttribute('aria-pressed', 'false');
    expect(captured.viewer!.authorInteractiveFields).toBe(true);
    const callsAfterFirst = onFieldsChange.mock.calls.length;
    fireEvent.click(screen.getByTestId('place-field-at'));
    await waitFor(() => expect(onFieldsChange.mock.calls.length).toBe(callsAfterFirst));
    expect((onFieldsChange.mock.calls.at(-1)?.[0] as PdfExerciseField[])).toHaveLength(1);

    const field = (onFieldsChange.mock.calls.at(-1)?.[0] as PdfExerciseField[])[0];
    expect(field.type).toBe('TEXT');
    expect(field.rect.x).toBeGreaterThanOrEqual(20);
    expect(field.rect.y).toBeGreaterThanOrEqual(30);
    expect(field.rect.x + field.rect.width).toBeLessThanOrEqual(220);
    expect(field.rect.y + field.rect.height).toBeLessThanOrEqual(180);
    // E1.1 payload contract for a newly created local field.
    const [dto] = buildFieldSaveDtos([field], new Set());
    expect(dto.id).toBeNull();
    expect(dto.clientKey).toBe(field.id);
  });

  it('«+ Поле» disarms on repeat click and Esc without creating fields', async () => {
    const onFieldsChange = vi.fn();
    renderCore({ initialMode: 'FILL', onFieldsChange });
    const addBtn = screen.getByTestId('pdf-add-field-tool');
    fireEvent.click(addBtn);
    expect(captured.viewer!.fieldPlacementActive).toBe(true);
    fireEvent.click(addBtn);
    expect(captured.viewer!.fieldPlacementActive).toBe(false);
    fireEvent.click(addBtn);
    expect(captured.viewer!.fieldPlacementActive).toBe(true);
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(captured.viewer!.fieldPlacementActive).toBe(false));
    const fields = (onFieldsChange.mock.calls.at(-1)?.[0] as PdfExerciseField[] | undefined) ?? [];
    expect(fields).toHaveLength(0);
  });

  it('TEXT_BOX → TEXT field conversion is one Undo/Redo step and respects pageBounds', async () => {
    const textBox: PdfAnnotation = {
      id: 'tb1',
      pageIndex: 0,
      type: 'TEXT_BOX',
      color: '#ef4444',
      opacity: 1,
      fontSize: 16,
      text: 'Пометка',
      points: [{ x: 50, y: 160 }],
      sortOrder: 0,
      createdAt: 1,
    };
    const onFieldsChange = vi.fn();
    const onAnnotationsChange = vi.fn();
    renderCore({
      initialMode: 'FILL',
      initialAnnotations: [textBox],
      onFieldsChange,
      onAnnotationsChange,
    });
    fireEvent.click(screen.getByTestId('set-cropbox'));
    fireEvent.click(screen.getByTestId('select-textbox'));
    const convert = await screen.findByRole('button', { name: 'Сделать полем ответа' });
    fireEvent.click(convert);

    await waitFor(() => {
      const fields = onFieldsChange.mock.calls.at(-1)?.[0] as PdfExerciseField[];
      expect(fields).toHaveLength(1);
    });
    const field = (onFieldsChange.mock.calls.at(-1)?.[0] as PdfExerciseField[])[0];
    expect(field.type).toBe('TEXT');
    expect(field.textColor).toBe('#ef4444');
    expect(field.fontSize).toBe(16);
    expect(field.rect.x).toBeGreaterThanOrEqual(20);
    expect(field.rect.y).toBeGreaterThanOrEqual(30);
    expect(field.rect.x + field.rect.width).toBeLessThanOrEqual(220);
    expect(field.rect.y + field.rect.height).toBeLessThanOrEqual(180);
    expect((onAnnotationsChange.mock.calls.at(-1)?.[0] as PdfAnnotation[])).toHaveLength(0);

    // One Undo restores the text box and removes the field; Redo re-applies.
    fireEvent.click(screen.getByRole('button', { name: 'Отменить' }));
    await waitFor(() => {
      expect((onFieldsChange.mock.calls.at(-1)?.[0] as PdfExerciseField[])).toHaveLength(0);
      expect((onAnnotationsChange.mock.calls.at(-1)?.[0] as PdfAnnotation[])).toHaveLength(1);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Повторить' }));
    await waitFor(() => {
      expect((onFieldsChange.mock.calls.at(-1)?.[0] as PdfExerciseField[])).toHaveLength(1);
      expect((onAnnotationsChange.mock.calls.at(-1)?.[0] as PdfAnnotation[])).toHaveLength(0);
    });
  });

  it('author FILL: onFieldResize dispatches UPDATE_FIELD_RECT and is one Undo step', async () => {
    const field = makeTestField({ id: 'f1', rect: { x: 50, y: 50, width: 100, height: 20 } });
    const onFieldsChange = vi.fn();
    renderCore({ initialMode: 'FILL', initialFields: [field], onFieldsChange });
    fireEvent.click(screen.getByTestId('set-cropbox')); // bounds x20,y30 200x150
    act(() => {
      (captured.viewer!.onFieldResize as (id: string, rect: { x: number; y: number; width: number; height: number }) => void)(
        'f1',
        { x: 50, y: 50, width: 100, height: 50 },
      );
    });
    await waitFor(() => {
      const fields = onFieldsChange.mock.calls.at(-1)?.[0] as PdfExerciseField[];
      expect(fields[0].rect).toEqual({ x: 50, y: 50, width: 100, height: 50 });
    });
    // Undo is exposed in FILL; switching modes keeps history.
    fireEvent.click(screen.getByRole('button', { name: 'Отменить' }));
    await waitFor(() => {
      const fields = onFieldsChange.mock.calls.at(-1)?.[0] as PdfExerciseField[];
      expect(fields[0].rect).toEqual({ x: 50, y: 50, width: 100, height: 20 });
    });
  });

  it('FILL: accepting a suggestion is one Undo step; DESIGN shows no detect action', async () => {
    const detected = makeTestField({
      id: 'det-1',
      rect: { x: 100, y: 500, width: 120, height: 18 },
      detectionCandidateType: 'LONG_LINE',
      detectionSource: 'OPENCV',
    });
    mockDetect.mockResolvedValue({
      fields: [detected],
      lines: [],
      diagnostics: { total_candidates: 1, processing_time_ms: 1 },
    } as never);
    const onFieldsChange = vi.fn();
    renderCore({ initialMode: 'FILL', onFieldsChange });

    fireEvent.click(screen.getByRole('button', { name: 'Найти поля' }));
    const suggest = await screen.findByTestId('suggest-det-1');
    fireEvent.click(suggest);

    await waitFor(() => {
      const fields = onFieldsChange.mock.calls.at(-1)?.[0] as PdfExerciseField[];
      expect(fields.map((f) => f.id)).toEqual(['det-1']);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Отменить' }));
    await waitFor(() => {
      const fields = onFieldsChange.mock.calls.at(-1)?.[0] as PdfExerciseField[];
      expect(fields).toHaveLength(0);
    });

    // DESIGN is non-authoring: detect/add/create actions are absent.
    fireEvent.click(screen.getByRole('button', { name: 'Дизайн' }));
    expect(screen.queryByRole('button', { name: 'Найти поля' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('pdf-text-tool-button')).not.toBeInTheDocument();
    expect(screen.queryByTestId('pdf-add-field-tool')).not.toBeInTheDocument();
  });
});
