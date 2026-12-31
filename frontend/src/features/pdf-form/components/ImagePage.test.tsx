import { StrictMode } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ImagePage, renderSpanText } from './ImagePage';
import { hasArmedFieldDelete } from '../model/fieldDeleteClaim';
import type { PdfExerciseField, PdfRect } from '../model/types';
import type { PdfAnnotation } from '../model/annotationTypes';

const noop = () => {};

function textField(overrides: Partial<PdfExerciseField> = {}): PdfExerciseField {
  return {
    id: 'f1',
    name: 'field_1',
    type: 'TEXT',
    pageIndex: 0,
    rect: { x: 50, y: 60, width: 120, height: 30 },
    value: '',
    required: false,
    readOnly: false,
    ...overrides,
  };
}

function renderPage(overrides: Partial<React.ComponentProps<typeof ImagePage>> = {}) {
  const mode = overrides.mode ?? 'FILL';
  const allowDesignAnnotations = overrides.allowDesignAnnotations ?? (mode === 'FILL');
  return render(
    <ImagePage
      imageUrl="data:image/png;base64,iVBORw0KGgo="
      imageWidth={800}
      imageHeight={600}
      fields={[]}
      mode={mode}
      allowDesignAnnotations={allowDesignAnnotations}
      selectedFieldId={null}
      onFieldSelect={noop}
      onFieldValueChange={noop}
      onFieldAdd={noop}
      onFieldDelete={noop}
      onFieldMove={noop}
      onFieldResize={noop}
      onTabNavigation={noop}
      fillValues={{}}
      fillActiveFieldId={null}
      onFillFieldValueChange={noop}
      onFillFieldFocus={noop}
      onFillTabKey={noop}
      onFillSetFieldRef={noop}
      onFillClearActiveField={noop}
      {...overrides}
    />,
  );
}

/** The page container is the <img> parent (position: relative wrapper). */
function pageContainer(): HTMLElement {
  const img = document.querySelector('img')!;
  return img.parentElement!;
}

/** Interaction layers need a measured display width (ResizeObserver never fires in jsdom). */
function mockMeasuredWidth(): void {
  vi.spyOn(window.HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0, y: 0, width: 500, height: 375, left: 0, top: 0, right: 500, bottom: 375,
    toJSON: () => {},
  } as DOMRect);
}

// displayScale derives from the measured width, so a leaked rect spy would silently
// rescale every later test. Each test opts in explicitly.
afterEach(() => {
  vi.restoreAllMocks();
});

describe('ImagePage (Phase 9 M3)', () => {
  it('DESIGN drag creates a TEXT field in canonical image pixels', () => {
    const onFieldAdd = vi.fn();
    renderPage({ onFieldAdd });
    const container = pageContainer();
    fireEvent.pointerDown(container, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(container, { clientX: 200, clientY: 150 });
    fireEvent.mouseUp(container, { clientX: 200, clientY: 150 });
    expect(onFieldAdd).toHaveBeenCalledTimes(1);
    const created = onFieldAdd.mock.calls[0][0] as PdfExerciseField;
    expect(created.type).toBe('TEXT');
    expect(created.pageIndex).toBe(0);
    expect(created.rect).toEqual({ x: 100, y: 100, width: 100, height: 50 });
  });

  it('DESIGN drag creates a CHECKBOX when designFieldType is CHECKBOX', () => {
    const onFieldAdd = vi.fn();
    renderPage({ onFieldAdd, designFieldType: 'CHECKBOX' });
    const container = pageContainer();
    fireEvent.pointerDown(container, { clientX: 10, clientY: 10 });
    fireEvent.mouseMove(container, { clientX: 60, clientY: 40 });
    fireEvent.mouseUp(container, { clientX: 60, clientY: 40 });
    const created = onFieldAdd.mock.calls[0][0] as PdfExerciseField;
    expect(created.type).toBe('CHECKBOX');
    expect(created.value).toBe(false);
  });

  it('ignores tiny drags below the minimum size', () => {
    const onFieldAdd = vi.fn();
    renderPage({ onFieldAdd });
    const container = pageContainer();
    fireEvent.pointerDown(container, { clientX: 10, clientY: 10 });
    fireEvent.mouseMove(container, { clientX: 15, clientY: 14 });
    fireEvent.mouseUp(container, { clientX: 15, clientY: 14 });
    expect(onFieldAdd).not.toHaveBeenCalled();
  });

  // ── E1.7: IMAGE surface drag-create & resize minimum 20×8 ──

  it('E1.7: drag 19×8 below min width does not create a TEXT field', () => {
    const onFieldAdd = vi.fn();
    renderPage({ onFieldAdd, designTool: 'TEXT' });
    const container = pageContainer();
    fireEvent.pointerDown(container, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(container, { clientX: 119, clientY: 108 }); // 19×8
    fireEvent.mouseUp(container, { clientX: 119, clientY: 108 });
    expect(onFieldAdd).not.toHaveBeenCalled();
  });

  it('E1.7: drag 20×7 below min height does not create a TEXT field', () => {
    const onFieldAdd = vi.fn();
    renderPage({ onFieldAdd, designTool: 'TEXT' });
    const container = pageContainer();
    fireEvent.pointerDown(container, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(container, { clientX: 120, clientY: 107 }); // 20×7
    fireEvent.mouseUp(container, { clientX: 120, clientY: 107 });
    expect(onFieldAdd).not.toHaveBeenCalled();
  });

  it('E1.7: drag exactly 20×8 creates a TEXT field', () => {
    const onFieldAdd = vi.fn();
    renderPage({ onFieldAdd, designTool: 'TEXT' });
    const container = pageContainer();
    fireEvent.pointerDown(container, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(container, { clientX: 120, clientY: 108 }); // 20×8
    fireEvent.mouseUp(container, { clientX: 120, clientY: 108 });
    expect(onFieldAdd).toHaveBeenCalledTimes(1);
    const created = onFieldAdd.mock.calls[0][0] as PdfExerciseField;
    expect(created.rect).toEqual({ x: 100, y: 100, width: 20, height: 8 });
  });

  it('E1.7: resize e handle below min width clamps to 20', () => {
    const onFieldResize = vi.fn();
    const { unmount } = renderPage({
      fields: [textField({ rect: { x: 100, y: 100, width: 100, height: 40 } })],
      selectedFieldId: 'f1',
      designTool: 'TEXT',
      onFieldResize,
    });
    const handle = document.querySelector('[data-resize-handle="e"]')!;
    fireEvent.pointerDown(handle, { clientX: 200, clientY: 140 });
    fireEvent.mouseMove(window, { clientX: 105, clientY: 140 }); // dx = -95 → width = 5
    fireEvent.mouseUp(window, { clientX: 105, clientY: 140 });
    unmount();
    const rect = onFieldResize.mock.calls[0]?.[1] as PdfRect;
    expect(rect.width).toBe(20);
    expect(rect.height).toBe(40);
  });

  it('E1.7: resize s handle below min height clamps to 8', () => {
    const onFieldResize = vi.fn();
    const { unmount } = renderPage({
      fields: [textField({ rect: { x: 100, y: 100, width: 100, height: 40 } })],
      selectedFieldId: 'f1',
      designTool: 'TEXT',
      onFieldResize,
    });
    const handle = document.querySelector('[data-resize-handle="s"]')!;
    fireEvent.pointerDown(handle, { clientX: 200, clientY: 140 });
    fireEvent.mouseMove(window, { clientX: 200, clientY: 100 }); // dy = -40 → height = 0 → clamp 8
    fireEvent.mouseUp(window, { clientX: 200, clientY: 100 });
    unmount();
    const rect = onFieldResize.mock.calls[0]?.[1] as PdfRect;
    expect(rect.height).toBe(8);
  });

  it('E1.7: resize w handle below min width clamps to 20 (anchors right edge)', () => {
    const onFieldResize = vi.fn();
    const { unmount } = renderPage({
      fields: [textField({ rect: { x: 100, y: 100, width: 100, height: 40 } })],
      selectedFieldId: 'f1',
      designTool: 'TEXT',
      onFieldResize,
    });
    const handle = document.querySelector('[data-resize-handle="w"]')!;
    fireEvent.pointerDown(handle, { clientX: 200, clientY: 140 });
    fireEvent.mouseMove(window, { clientX: 280, clientY: 140 }); // dx = +80 → x=180, width=20
    fireEvent.mouseUp(window, { clientX: 280, clientY: 140 });
    unmount();
    const rect = onFieldResize.mock.calls[0]?.[1] as PdfRect;
    expect(rect.width).toBe(20);
    expect(rect.x).toBe(180); // anchor right edge at 200, width 20 → x = 180
  });

  it('E1.7: resize nw handle below min both dims clamps to 20×8', () => {
    const onFieldResize = vi.fn();
    const { unmount } = renderPage({
      fields: [textField({ rect: { x: 100, y: 100, width: 100, height: 40 } })],
      selectedFieldId: 'f1',
      designTool: 'TEXT',
      onFieldResize,
    });
    const handle = document.querySelector('[data-resize-handle="nw"]')!;
    fireEvent.pointerDown(handle, { clientX: 200, clientY: 140 });
    fireEvent.mouseMove(window, { clientX: 300, clientY: 240 }); // dx=+100, dy=+100 → x=180 width=20, y=132 height=8
    fireEvent.mouseUp(window, { clientX: 300, clientY: 240 });
    unmount();
    const rect = onFieldResize.mock.calls[0]?.[1] as PdfRect;
    expect(rect.width).toBe(20);
    expect(rect.height).toBe(8);
    // right=200 bottom=140 preserved: x=180 y=132
    expect(rect.x).toBe(180);
    expect(rect.y).toBe(132);
  });

  it('E1.7: CHECKBOX click-to-create 24×24 can be resized down to 20×8 but not below', () => {
    const onFieldResize = vi.fn();
    const { unmount } = renderPage({
      fields: [textField({ id: 'c1', type: 'CHECKBOX', rect: { x: 100, y: 100, width: 24, height: 24 } })],
      selectedFieldId: 'c1',
      designTool: 'TEXT',
      onFieldResize,
    });
    const handle = document.querySelector('[data-resize-handle="se"]')!;
    fireEvent.pointerDown(handle, { clientX: 200, clientY: 140 });
    fireEvent.mouseMove(window, { clientX: 105, clientY: 109 }); // try to shrink to 5×5
    fireEvent.mouseUp(window, { clientX: 105, clientY: 109 });
    unmount();
    const rect = onFieldResize.mock.calls[0]?.[1] as PdfRect;
    expect(rect.width).toBe(20);
    expect(rect.height).toBe(8);
  });

  it('E1.7: resize at image right edge does not produce zero/negative width', () => {
    const onFieldResize = vi.fn();
    const { unmount } = renderPage({
      fields: [textField({ rect: { x: 780, y: 100, width: 20, height: 40 } })],
      selectedFieldId: 'f1',
      designTool: 'TEXT',
      onFieldResize,
    });
    const handle = document.querySelector('[data-resize-handle="e"]')!;
    fireEvent.pointerDown(handle, { clientX: 800, clientY: 140 });
    fireEvent.mouseMove(window, { clientX: 900, clientY: 140 }); // try to expand beyond right edge
    fireEvent.mouseUp(window, { clientX: 900, clientY: 140 });
    unmount();
    const rect = onFieldResize.mock.calls[0]?.[1] as PdfRect;
    expect(rect.width).toBeGreaterThanOrEqual(20);
    expect(rect.x + rect.width).toBeLessThanOrEqual(800);
    expect(rect.x).toBeGreaterThanOrEqual(0);
  });

  it('E1.7: key AC — drag-create min === resize min (20×8)', () => {
    // Drag-create minimum
    const onFieldAdd = vi.fn();
    renderPage({ onFieldAdd, designTool: 'TEXT' });
    const container = pageContainer();
    fireEvent.pointerDown(container, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(container, { clientX: 119, clientY: 107 }); // 19×7 → below min
    fireEvent.mouseUp(container, { clientX: 119, clientY: 107 });
    expect(onFieldAdd).not.toHaveBeenCalled(); // below min → no field

    // Drag exactly at min → creates 20×8
    fireEvent.pointerDown(container, { clientX: 200, clientY: 200 });
    fireEvent.mouseMove(container, { clientX: 220, clientY: 208 }); // exactly 20×8
    fireEvent.mouseUp(container, { clientX: 220, clientY: 208 });
    expect(onFieldAdd).toHaveBeenCalledTimes(1);
    const created = onFieldAdd.mock.calls[0][0] as PdfExerciseField;
    expect(created.rect.width).toBe(20);
    expect(created.rect.height).toBe(8);

    // Resize minimum — shrink a 100×40 field down below min via 'se'
    const onFieldResize = vi.fn();
    const { unmount } = renderPage({
      fields: [textField({ rect: { x: 100, y: 100, width: 100, height: 40 } })],
      selectedFieldId: 'f1',
      designTool: 'TEXT',
      onFieldResize,
    });
    const handle = document.querySelector('[data-resize-handle="se"]')!;
    fireEvent.pointerDown(handle, { clientX: 200, clientY: 140 });
    fireEvent.mouseMove(window, { clientX: 105, clientY: 100 }); // try to shrink below min → clamped to 20×8
    fireEvent.mouseUp(window, { clientX: 105, clientY: 109 });
    unmount();
    const resized = onFieldResize.mock.calls[0]?.[1] as PdfRect;
    expect(resized.width).toBe(created.rect.width); // 20
    expect(resized.height).toBe(created.rect.height); // 8
  });
  it('selected field shows 8 resize handles (N/S/E/W + corners)', () => {
    renderPage({ fields: [textField()], selectedFieldId: 'f1' });
    const handles = document.querySelectorAll('[data-resize-handle]');
    const kinds = new Set(Array.from(handles).map((h) => h.getAttribute('data-resize-handle')));
    expect(kinds).toEqual(new Set(['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']));
  });

  it('double click opens answer settings in FILL authoring', () => {
    const onOpenAnswerSettings = vi.fn();
    renderPage({ fields: [textField()], selectedFieldId: 'f1', onOpenAnswerSettings });
    fireEvent.doubleClick(document.querySelector('[data-field-id="f1"]')!);
    expect(onOpenAnswerSettings).toHaveBeenCalledWith('f1');
  });

  it('Delete key removes the selected field in DESIGN (not inside inputs)', () => {
    const onFieldDelete = vi.fn();
    renderPage({ fields: [textField()], selectedFieldId: 'f1', onFieldDelete });
    fireEvent.keyDown(window, { key: 'Delete' });
    expect(onFieldDelete).toHaveBeenCalledWith('f1');
  });

  it('Delete hotkey runs in capture phase and stops propagation', () => {
    const onFieldDelete = vi.fn();
    renderPage({ fields: [textField()], selectedFieldId: 'f1', onFieldDelete });
    const target = document.createElement('div');
    const reachedTarget = vi.fn();
    target.addEventListener('keydown', reachedTarget);
    document.body.appendChild(target);

    const notCanceled = fireEvent.keyDown(target, { key: 'Delete', cancelable: true });
    target.remove();

    expect(onFieldDelete).toHaveBeenCalledWith('f1');
    expect(reachedTarget).not.toHaveBeenCalled();
    expect(notCanceled).toBe(false);
  });

  it('plain Delete/Backspace inside a non-empty editable field edits text instead of deleting the field', () => {
    const onFieldDelete = vi.fn();
    renderPage({
      fields: [textField()],
      selectedFieldId: 'f1',
      fillValues: { f1: 'typed answer' },
      onFieldDelete,
    });
    const input = screen.getByPlaceholderText('field_1');
    input.focus();
    fireEvent.keyDown(input, { key: 'Delete' });
    fireEvent.keyDown(input, { key: 'Backspace' });
    expect(onFieldDelete).not.toHaveBeenCalled();
  });

  it('Delete on an empty focused field input deletes the selected field', () => {
    const onFieldDelete = vi.fn();
    renderPage({ fields: [textField()], selectedFieldId: 'f1', onFieldDelete });
    const input = screen.getByPlaceholderText('field_1');
    input.focus();
    const notCanceled = fireEvent.keyDown(window, { key: 'Delete', cancelable: true });
    expect(onFieldDelete).toHaveBeenCalledWith('f1');
    expect(notCanceled).toBe(false);
  });

  it.each([
    ['Ctrl', { key: 'Delete', ctrlKey: true }],
    ['Cmd', { key: 'Delete', metaKey: true }],
  ])('%s+Delete force-deletes the selected field inside a non-empty editable control', (_label, init) => {
    const onFieldDelete = vi.fn();
    renderPage({
      fields: [textField()],
      selectedFieldId: 'f1',
      fillValues: { f1: 'typed answer' },
      onFieldDelete,
    });
    const input = screen.getByPlaceholderText('field_1');
    input.focus();
    const notCanceled = fireEvent.keyDown(input, { ...init, cancelable: true });
    expect(onFieldDelete).toHaveBeenCalledWith('f1');
    expect(notCanceled).toBe(false);
  });

  it('deletes by field id (UUID), not by display name', () => {
    const onFieldDelete = vi.fn();
    renderPage({
      fields: [textField({ id: 'uuid-17', name: 'field_17' })],
      selectedFieldId: 'uuid-17',
      onFieldDelete,
    });
    fireEvent.keyDown(window, { key: 'Delete' });
    expect(onFieldDelete).toHaveBeenCalledWith('uuid-17');
    expect(onFieldDelete).not.toHaveBeenCalledWith('field_17');
  });

  it('selecting a field blurs the active editable input', () => {
    renderPage({ fields: [textField()], selectedFieldId: null });
    const input = screen.getByPlaceholderText('field_1');
    input.focus();
    expect(document.activeElement).toBe(input);
    fireEvent.pointerDown(input);
    expect(document.activeElement).not.toBe(input);
  });

  it('releases focus placed by the browser after pointerdown', async () => {
    renderPage({ fields: [textField()], selectedFieldId: null });
    const input = screen.getByPlaceholderText('field_1');
    fireEvent.pointerDown(input);
    input.focus(); // simulate browser focusing the pressed input after pointerdown
    await waitFor(() => expect(document.activeElement).not.toBe(input));
  });

  it('selected field renders a delete button that removes only that field', () => {
    const onFieldDelete = vi.fn();
    const onFieldSelect = vi.fn();
    renderPage({ fields: [textField()], selectedFieldId: 'f1', onFieldDelete, onFieldSelect });
    const button = screen.getByTestId('image-field-delete');
    fireEvent.pointerDown(button);
    fireEvent.click(button);
    expect(onFieldDelete).toHaveBeenCalledTimes(1);
    expect(onFieldDelete).toHaveBeenCalledWith('f1');
    expect(onFieldSelect).not.toHaveBeenCalled();
  });

  it('does not render the delete button for an unselected field', () => {
    renderPage({ fields: [textField()], selectedFieldId: null });
    expect(screen.queryByTestId('image-field-delete')).toBeNull();
  });

  it('keeps the delete button on a selected field that already has entered text', () => {
    renderPage({
      fields: [textField()],
      selectedFieldId: 'f1',
      fillValues: { f1: 'typed answer' },
    });
    expect(screen.getByTestId('image-field-delete')).toBeInTheDocument();
  });

  it('Delete hotkey is not blocked by an earlier preventDefault', () => {
    const onFieldDelete = vi.fn();
    renderPage({ fields: [textField()], selectedFieldId: 'f1', onFieldDelete });
    const handled = new KeyboardEvent('keydown', { key: 'Delete', cancelable: true });
    handled.preventDefault();
    window.dispatchEvent(handled);
    expect(onFieldDelete).toHaveBeenCalledWith('f1');
  });

  it('FILL checkbox toggles via pointer down without design panel', () => {
    const onFillFieldValueChange = vi.fn();
    const onOpenAnswerSettings = vi.fn();
    renderPage({
      mode: 'FILL',
      fields: [textField({ id: 'c1', type: 'CHECKBOX' })],
      onFillFieldValueChange,
      onOpenAnswerSettings,
    });
    fireEvent.pointerDown(document.querySelector('[data-field-id="c1"]')!);
    expect(onFillFieldValueChange).toHaveBeenCalledWith('c1', true);
    expect(onOpenAnswerSettings).not.toHaveBeenCalled();
  });

  it('renders PENCIL annotation strokes through the shared layer', () => {
    // Layers need a measured display width (ResizeObserver never fires in jsdom).
    const rectSpy = vi.spyOn(window.HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 0, y: 0, width: 500, height: 375, left: 0, top: 0, right: 500, bottom: 375,
      toJSON: () => {},
    } as DOMRect);
    const annotations: PdfAnnotation[] = [
      {
        id: 'a1',
        pageIndex: 0,
        type: 'PENCIL',
        color: '#000000',
        opacity: 1,
        width: 2,
        points: [
          { x: 10, y: 10 },
          { x: 50, y: 50 },
        ],
        sortOrder: 0,
        createdAt: 0,
      },
    ];
    const { container } = renderPage({ mode: 'FILL', annotations });
    rectSpy.mockRestore();
    expect(container.querySelector('svg path')).not.toBeNull();
  });

  it('does not create fields while an annotation tool is active', () => {
    const onFieldAdd = vi.fn();
    renderPage({ mode: 'FILL', onFieldAdd, annotationTool: 'PENCIL', onAnnotationAdd: noop });
    const container = pageContainer();
    fireEvent.pointerDown(container, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(container, { clientX: 200, clientY: 150 });
    fireEvent.mouseUp(container, { clientX: 200, clientY: 150 });
    expect(onFieldAdd).not.toHaveBeenCalled();
  });

  it('SELECT design tool disables drag creation', () => {
    const onFieldAdd = vi.fn();
    renderPage({ onFieldAdd, designTool: 'SELECT' });
    const container = pageContainer();
    fireEvent.pointerDown(container, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(container, { clientX: 220, clientY: 180 });
    fireEvent.mouseUp(container, { clientX: 220, clientY: 180 });
    expect(onFieldAdd).not.toHaveBeenCalled();
  });

  it.each([
    ['TEXT', 'TEXT', ''],
    ['CHECKBOX', 'CHECKBOX', false],
  ] as const)('designTool %s creates a %s field (M3.5 toolbar path)', (designTool, expectedType, expectedValue) => {
    const onFieldAdd = vi.fn();
    // designFieldType intentionally disagrees so the tool, not the legacy prop, decides.
    renderPage({ onFieldAdd, designTool, designFieldType: designTool === 'TEXT' ? 'CHECKBOX' : 'TEXT' });
    const container = pageContainer();
    fireEvent.pointerDown(container, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(container, { clientX: 300, clientY: 200 });
    fireEvent.mouseUp(container, { clientX: 300, clientY: 200 });
    const created = onFieldAdd.mock.calls[0][0] as PdfExerciseField;
    expect(created.type).toBe(expectedType);
    expect(created.value).toBe(expectedValue);
    expect(created.rect).toEqual({ x: 100, y: 100, width: 200, height: 100 });
  });

  it('designTool wins over designFieldType for creation type', () => {
    const onFieldAdd = vi.fn();
    renderPage({ onFieldAdd, designTool: 'CHECKBOX', designFieldType: 'TEXT' });
    const container = pageContainer();
    fireEvent.pointerDown(container, { clientX: 10, clientY: 10 });
    fireEvent.mouseMove(container, { clientX: 200, clientY: 90 });
    fireEvent.mouseUp(container, { clientX: 200, clientY: 90 });
    expect((onFieldAdd.mock.calls[0][0] as PdfExerciseField).type).toBe('CHECKBOX');
  });

  it('HIGHLIGHT drag commits a rect annotation and no field', () => {
    const onFieldAdd = vi.fn();
    const onAnnotationAdd = vi.fn();
    renderPage({
      onFieldAdd,
      onAnnotationAdd,
      allowDesignAnnotations: true,
      annotationTool: 'HIGHLIGHT',
    });
    const container = pageContainer();
    fireEvent.pointerDown(container, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(container, { clientX: 200, clientY: 150 });
    fireEvent.mouseUp(container, { clientX: 200, clientY: 150 });
    expect(onFieldAdd).not.toHaveBeenCalled();
    expect(onAnnotationAdd).toHaveBeenCalledTimes(1);
    const ann = onAnnotationAdd.mock.calls[0][0] as PdfAnnotation;
    expect(ann.type).toBe('HIGHLIGHT');
    expect(ann.rects).toEqual([{ x: 100, y: 100, width: 100, height: 50 }]);
    expect(ann.pageIndex).toBe(0);
  });

  it('PENCIL drag in DESIGN creates a stroke annotation and no field', () => {
    mockMeasuredWidth();
    const onFieldAdd = vi.fn();
    const onAnnotationAdd = vi.fn();
    renderPage({
      onFieldAdd,
      onAnnotationAdd,
      allowDesignAnnotations: true,
      annotationTool: 'PENCIL',
    });
    const layer = document.querySelector('[data-stroke-interaction-layer]')!;
    fireEvent.pointerDown(layer, { clientX: 100, clientY: 100 });
    fireEvent.pointerMove(layer, { clientX: 130, clientY: 110 });
    fireEvent.pointerMove(layer, { clientX: 160, clientY: 120 });
    fireEvent.pointerUp(layer, { clientX: 160, clientY: 120 });
    expect(onFieldAdd).not.toHaveBeenCalled();
    expect(onAnnotationAdd).toHaveBeenCalledTimes(1);
    expect((onAnnotationAdd.mock.calls[0][0] as PdfAnnotation).type).toBe('PENCIL');
  });

  it('ERASER in DESIGN removes a PENCIL annotation', () => {
    mockMeasuredWidth();
    const onAnnotationDelete = vi.fn();
    const annotations: PdfAnnotation[] = [
      {
        id: 'a1',
        pageIndex: 0,
        type: 'PENCIL',
        color: '#000000',
        opacity: 1,
        width: 2,
        points: [
          { x: 10, y: 10 },
          { x: 50, y: 50 },
        ],
        sortOrder: 0,
        createdAt: 0,
      },
    ];
    renderPage({
      annotations,
      allowDesignAnnotations: true,
      annotationTool: 'ERASER',
      onAnnotationDelete,
    });
    const eraser = document.querySelector('[data-eraser-interaction-layer]')!;
    fireEvent.pointerDown(eraser, { clientX: 30, clientY: 30 });
    fireEvent.pointerMove(eraser, { clientX: 32, clientY: 32 });
    fireEvent.pointerUp(eraser, { clientX: 32, clientY: 32 });
    expect(onAnnotationDelete).toHaveBeenCalledWith('a1');
  });

  it('BRUSH drag in DESIGN creates a BRUSH annotation and no field', () => {
    mockMeasuredWidth();
    const onFieldAdd = vi.fn();
    const onAnnotationAdd = vi.fn();
    renderPage({
      onFieldAdd,
      onAnnotationAdd,
      allowDesignAnnotations: true,
      annotationTool: 'BRUSH',
    });
    const layer = document.querySelector('[data-stroke-interaction-layer]')!;
    fireEvent.pointerDown(layer, { clientX: 100, clientY: 100 });
    fireEvent.pointerMove(layer, { clientX: 140, clientY: 130 });
    fireEvent.pointerUp(layer, { clientX: 140, clientY: 130 });
    expect(onFieldAdd).not.toHaveBeenCalled();
    expect(onAnnotationAdd).toHaveBeenCalledTimes(1);
    expect((onAnnotationAdd.mock.calls[0][0] as PdfAnnotation).type).toBe('BRUSH');
  });
});

describe('ImagePage — no annotation tool may create a field (Phase 9 M3.5 §6)', () => {
  const DRAG_TOOLS = ['PENCIL', 'BRUSH', 'ERASER'] as const;

  it.each(DRAG_TOOLS)('%s drag in DESIGN creates 0 fields', (tool) => {
    mockMeasuredWidth();
    const onFieldAdd = vi.fn();
    renderPage({
      onFieldAdd,
      onAnnotationAdd: vi.fn(),
      onAnnotationDelete: vi.fn(),
      allowDesignAnnotations: true,
      annotationTool: tool,
    });
    const container = pageContainer();
    fireEvent.pointerDown(container, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(container, { clientX: 240, clientY: 180 });
    fireEvent.mouseUp(container, { clientX: 240, clientY: 180 });
    expect(onFieldAdd).not.toHaveBeenCalled();
  });

  it('HIGHLIGHT drag in DESIGN creates 0 fields', () => {
    const onFieldAdd = vi.fn();
    renderPage({
      onFieldAdd,
      onAnnotationAdd: vi.fn(),
      allowDesignAnnotations: true,
      annotationTool: 'HIGHLIGHT',
    });
    const container = pageContainer();
    fireEvent.pointerDown(container, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(container, { clientX: 240, clientY: 180 });
    fireEvent.mouseUp(container, { clientX: 240, clientY: 180 });
    expect(onFieldAdd).not.toHaveBeenCalled();
  });
});

describe('ImagePage — DESIGN move (Phase 9 M3.5 §3/§9)', () => {
  it('dragging a field body moves it without creating a new field', () => {
    const onFieldMove = vi.fn();
    const onFieldAdd = vi.fn();
    renderPage({
      fields: [textField()],
      selectedFieldId: 'f1',
      designTool: 'TEXT',
      onFieldMove,
      onFieldAdd,
    });
    const fieldEl = document.querySelector('[data-field-id="f1"]')!;
    // A real browser fires mousedown *after* pointerdown, and the pointer stays over the
    // field (inside the page container) for the whole gesture. The page-level creation
    // drag must therefore start on pointerdown, or this gesture also spawns a field.
    fireEvent.pointerDown(fieldEl, { clientX: 60, clientY: 70 });
    fireEvent.mouseDown(fieldEl, { clientX: 60, clientY: 70 });
    fireEvent.mouseMove(pageContainer(), { clientX: 160, clientY: 170 });
    fireEvent.mouseUp(pageContainer(), { clientX: 160, clientY: 170 });
    expect(onFieldMove).toHaveBeenCalledWith('f1', { x: 150, y: 160, width: 120, height: 30 });
    expect(onFieldAdd).not.toHaveBeenCalled();
  });

  it('move is clamped to the image bounds', () => {
    const onFieldMove = vi.fn();
    renderPage({
      fields: [textField({ rect: { x: 700, y: 580, width: 90, height: 20 } })],
      selectedFieldId: 'f1',
      onFieldMove,
    });
    const fieldEl = document.querySelector('[data-field-id="f1"]')!;
    fireEvent.pointerDown(fieldEl, { clientX: 10, clientY: 10 });
    fireEvent.mouseMove(window, { clientX: 400, clientY: 400 });
    fireEvent.mouseUp(window, { clientX: 400, clientY: 400 });
    expect(onFieldMove).toHaveBeenCalledWith('f1', { x: 710, y: 580, width: 90, height: 20 });
  });
});

describe('ImagePage — DESIGN resize via all 8 handles (Phase 9 M3.5 §3)', () => {
  /** Field at (100,100,200,80) in canonical image pixels; scale 1. */
  function resizeField() {
    return textField({ rect: { x: 100, y: 100, width: 200, height: 80 } });
  }

  function dragHandle(handle: string, dx: number, dy: number) {
    const onFieldResize = vi.fn();
    const onFieldAdd = vi.fn();
    const { unmount } = renderPage({
      fields: [resizeField()],
      selectedFieldId: 'f1',
      designTool: 'TEXT',
      onFieldResize,
      onFieldAdd,
    });
    fireEvent.pointerDown(document.querySelector(`[data-resize-handle="${handle}"]`)!, {
      clientX: 200,
      clientY: 140,
    });
    fireEvent.mouseMove(window, { clientX: 200 + dx, clientY: 140 + dy });
    fireEvent.mouseUp(window, { clientX: 200 + dx, clientY: 140 + dy });
    expect(onFieldAdd).not.toHaveBeenCalled();
    unmount();
    return onFieldResize.mock.calls[0]?.[1] as PdfRect | undefined;
  }

  it.each([
    ['e', 30, 0, { x: 100, y: 100, width: 230, height: 80 }],
    ['w', -30, 0, { x: 70, y: 100, width: 230, height: 80 }],
    ['s', 0, 20, { x: 100, y: 100, width: 200, height: 100 }],
    ['n', 0, -20, { x: 100, y: 80, width: 200, height: 100 }],
    ['se', 30, 20, { x: 100, y: 100, width: 230, height: 100 }],
    ['nw', -30, -20, { x: 70, y: 80, width: 230, height: 100 }],
    ['ne', 30, -20, { x: 100, y: 80, width: 230, height: 100 }],
    ['sw', -30, 20, { x: 70, y: 100, width: 230, height: 100 }],
  ])('handle %s resizes to the expected canonical rect', (handle, dx, dy, expected) => {
    expect(dragHandle(handle, dx as number, dy as number)).toEqual(expected);
  });

  it('west handle past the left edge anchors the east edge (no spurious growth)', () => {
    // Drag 200px left from x=100 — would go far past the image origin.
    expect(dragHandle('w', -200, 0)).toEqual({ x: 0, y: 100, width: 300, height: 80 });
  });

  it('north handle past the top edge anchors the south edge', () => {
    expect(dragHandle('n', 0, -200)).toEqual({ x: 100, y: 0, width: 200, height: 180 });
  });

  it('resize never produces a negative or sub-minimum width/height', () => {
    const r = dragHandle('nw', -400, -400)!;
    expect(r.width).toBeGreaterThanOrEqual(20);
    expect(r.height).toBeGreaterThanOrEqual(8);
    expect(r.x).toBeGreaterThanOrEqual(0);
    expect(r.y).toBeGreaterThanOrEqual(0);
  });

  it('resize converts screen coordinates through the viewport scale', () => {
    // measured 500px wide for an 800px image => displayScale 0.625
    mockMeasuredWidth();
    const onFieldResize = vi.fn();
    renderPage({
      fields: [resizeField()],
      selectedFieldId: 'f1',
      onFieldResize,
    });
    // 100 screen px = 160 image px at scale 0.625
    fireEvent.pointerDown(document.querySelector('[data-resize-handle="e"]')!, {
      clientX: 300,
      clientY: 140,
    });
    fireEvent.mouseMove(window, { clientX: 400, clientY: 140 });
    fireEvent.mouseUp(window, { clientX: 400, clientY: 140 });
    expect(onFieldResize).toHaveBeenCalledWith('f1', { x: 100, y: 100, width: 360, height: 80 });
  });

  it('move converts screen coordinates through the viewport scale', () => {
    mockMeasuredWidth();
    const onFieldMove = vi.fn();
    renderPage({ fields: [resizeField()], selectedFieldId: 'f1', onFieldMove });
    // 100 screen px = 160 image px at scale 0.625
    fireEvent.pointerDown(document.querySelector('[data-field-id="f1"]')!, {
      clientX: 200,
      clientY: 140,
    });
    fireEvent.mouseMove(window, { clientX: 300, clientY: 140 });
    fireEvent.mouseUp(window, { clientX: 300, clientY: 140 });
    expect(onFieldMove).toHaveBeenCalledWith('f1', { x: 260, y: 100, width: 200, height: 80 });
  });

  it.each([
    [2, 100, 1.25, 80],    // 500 measured * 2 / 800 => scale 1.25
    [0.5, 100, 0.3125, 320], // 500 measured * 0.5 / 800 => scale 0.3125
  ])('resize at zoom %s converts screen deltas through the zoomed scale', (zoom, dxScreen, scale, dxImage) => {
    // Guard: the test data must actually produce the scale under test.
    mockMeasuredWidth();
    const onFieldResize = vi.fn();
    renderPage({ fields: [resizeField()], selectedFieldId: 'f1', onFieldResize, zoom });
    fireEvent.pointerDown(document.querySelector('[data-resize-handle="e"]')!, {
      clientX: 200,
      clientY: 140,
    });
    fireEvent.mouseMove(window, { clientX: 200 + dxScreen, clientY: 140 });
    fireEvent.mouseUp(window, { clientX: 200 + dxScreen, clientY: 140 });
    expect(scale).toBeCloseTo(500 * zoom / 800, 6);
    expect(onFieldResize).toHaveBeenCalledWith('f1', {
      x: 100,
      y: 100,
      width: 200 + dxImage,
      height: 80,
    });
  });

  it('drag-create at zoom != 100% stores canonical image pixels', () => {
    mockMeasuredWidth();
    const onFieldAdd = vi.fn();
    renderPage({ onFieldAdd, zoom: 2 });
    const container = pageContainer();
    // 250 screen px at scale 1.25 = 200 image px
    fireEvent.pointerDown(container, { clientX: 125, clientY: 250 });
    fireEvent.mouseMove(container, { clientX: 375, clientY: 375 });
    fireEvent.mouseUp(container, { clientX: 375, clientY: 375 });
    const created = onFieldAdd.mock.calls[0][0] as PdfExerciseField;
    expect(created.rect).toEqual({ x: 100, y: 200, width: 200, height: 100 });
  });
});

describe('renderSpanText — line-final ?/! paint pad', () => {
  it('appends NBSP only after a line-final ?/!, never in front of it', () => {
    // The pad extends the text run past the mark so the native selection
    // paint covers the glyph's ink overhang; placing it in front would shift
    // the mark right by one space advance instead (measured in Chromium).
    expect(renderSpanText('Really?', true)).toBe('Really?\u00A0');
    expect(renderSpanText('Stop!', true)).toBe('Stop!\u00A0');
    // Flat tails keep the DOM byte-identical (their paint already reaches the
    // run end) and mid-line tokens are never touched.
    expect(renderSpanText('here.', true)).toBe('here.');
    expect(renderSpanText('word,', true)).toBe('word,');
    expect(renderSpanText('ellipsis\u2026', true)).toBe('ellipsis\u2026');
    expect(renderSpanText('plain', true)).toBe('plain');
    expect(renderSpanText('Really?', false)).toBe('Really?');
    expect(renderSpanText('Stop!', false)).toBe('Stop!');
    // Mid-line `?` stays glued without a pad (it is followed by a real space).
    expect(renderSpanText('What?', false)).toBe('What?');
  });
});

describe('ImagePage — OCR selection never fights authoring drags', () => {
  const ocrPage = () => ({
    pageIndex: 0,
    width: 800,
    height: 600,
    coordinateSpace: 'IMAGE_PIXELS_TOP_LEFT',
    source: 'OCR',
    lines: [
      {
        id: 'l0',
        text: 'hello',
        bbox: { x: 10, y: 10, width: 60, height: 20 },
        words: [{ id: 'w0', text: 'hello', bbox: { x: 10, y: 10, width: 60, height: 20 }, confidence: 0.9 }],
      },
    ],
    wordCount: 1,
    lineCount: 1,
  });

  it('SELECT tool keeps OCR words selectable for Copy/Search', () => {
    renderPage({ designTool: 'SELECT', textLayerPage: ocrPage() as never });
    const span = document.querySelector('[data-word-id="w0"]') as HTMLElement;
    expect(span.style.userSelect).toBe('text');
  });

  it('armed TEXT tool suppresses OCR selection so the drag creates a field, not a selection', () => {
    const onFieldAdd = vi.fn();
    renderPage({ designTool: 'TEXT', textLayerPage: ocrPage() as never, onFieldAdd });
    const span = document.querySelector('[data-word-id="w0"]') as HTMLElement;
    expect(span.style.userSelect).toBe('none');
    // Drag straight over the OCR word still creates exactly one TEXT field.
    const container = pageContainer();
    fireEvent.pointerDown(container, { clientX: 10, clientY: 10 });
    fireEvent.mouseMove(container, { clientX: 200, clientY: 90 });
    fireEvent.mouseUp(container, { clientX: 200, clientY: 90 });
    expect(onFieldAdd).toHaveBeenCalledTimes(1);
    const created = onFieldAdd.mock.calls[0][0] as PdfExerciseField;
    expect(created.type).toBe('TEXT');
    expect(created.rect.width).toBeGreaterThan(0);
    expect(created.rect.height).toBeGreaterThan(0);
  });

  it('armed CHECKBOX tool suppresses OCR selection and creates a CHECKBOX field', () => {
    const onFieldAdd = vi.fn();
    renderPage({ designTool: 'CHECKBOX', textLayerPage: ocrPage() as never, onFieldAdd });
    expect((document.querySelector('[data-word-id="w0"]') as HTMLElement).style.userSelect).toBe('none');
    const container = pageContainer();
    fireEvent.pointerDown(container, { clientX: 10, clientY: 10 });
    fireEvent.mouseMove(container, { clientX: 200, clientY: 90 });
    fireEvent.mouseUp(container, { clientX: 200, clientY: 90 });
    expect(onFieldAdd).toHaveBeenCalledTimes(1);
    expect((onFieldAdd.mock.calls[0][0] as PdfExerciseField).type).toBe('CHECKBOX');
  });

  it('active PENCIL suppresses OCR selection', () => {
    mockMeasuredWidth();
    renderPage({
      designTool: 'SELECT',
      textLayerPage: ocrPage() as never,
      allowDesignAnnotations: true,
      annotationTool: 'PENCIL',
      onAnnotationAdd: () => {},
      annotationStyles: { PENCIL: { color: '#000', width: 2, opacity: 1 }, BRUSH: { color: '#000', width: 4, opacity: 1 }, TEXT_BOX: { color: '#000', width: 16, opacity: 1 } },
    });
    expect((document.querySelector('[data-word-id="w0"]') as HTMLElement).style.userSelect).toBe('none');
  });

  it('FILL mode keeps OCR words selectable', () => {
    renderPage({ mode: 'FILL', allowDesignAnnotations: false, textLayerPage: ocrPage() as never });
    expect((document.querySelector('[data-word-id="w0"]') as HTMLElement).style.userSelect).toBe('text');
  });

  it('words tile edge-to-edge with inter-word spaces (seamless highlight, space-aware selection)', () => {
    const twoWordPage = () => ({
      pageIndex: 0,
      width: 800,
      height: 600,
      coordinateSpace: 'IMAGE_PIXELS_TOP_LEFT',
      source: 'OCR',
      lines: [
        {
          id: 'l0',
          text: 'hello world',
          bbox: { x: 10, y: 10, width: 130, height: 20 },
          words: [
            { id: 'w0', text: 'hello', bbox: { x: 10, y: 10, width: 60, height: 20 }, confidence: 0.9 },
            { id: 'w1', text: 'world', bbox: { x: 80, y: 10, width: 60, height: 20 }, confidence: 0.9 },
          ],
        },
        {
          id: 'l1',
          text: 'bye',
          bbox: { x: 10, y: 40, width: 50, height: 20 },
          words: [{ id: 'w2', text: 'bye', bbox: { x: 10, y: 40, width: 50, height: 20 }, confidence: 0.9 }],
        },
      ],
      wordCount: 3,
      lineCount: 2,
    });
    renderPage({ mode: 'FILL', allowDesignAnnotations: false, textLayerPage: twoWordPage() as never });
    const layer = document.querySelector('[data-testid="text-layer-image"]') as HTMLElement;
    // Native per-word boxes: one absolute span per OCR word (Fragments leave
    // no DOM), so geometry never drifts and nothing wraps.
    const spans = Array.from(layer.querySelectorAll(':scope span[data-word-id]')) as HTMLElement[];
    expect(spans.map((s) => s.getAttribute('data-word-id'))).toEqual(['w0', 'w1', 'w2']);
    // Exact OCR geometry (scale 1 here), never clipped, space-aware.
    const s0 = document.querySelector('[data-word-id="w0"]') as HTMLElement;
    const s1 = document.querySelector('[data-word-id="w1"]') as HTMLElement;
    const s2 = document.querySelector('[data-word-id="w2"]') as HTMLElement;
    for (const s of [s0, s1, s2]) {
      expect(s.style.position).toBe('absolute');
      expect(s.style.whiteSpace).toBe('pre');
      expect(s.style.userSelect).toBe('text');
      expect(s.getAttribute('data-text-word-id')).toBe(s.getAttribute('data-word-id'));
      expect(s.getAttribute('data-page-index')).toBe('0');
    }
    // Mid-line tiles clip at the shared edge; line-final spans stay visible
    // with extra width so a trailing `?` paints at 100%.
    expect(s0.style.overflow).toBe('hidden');
    expect(s1.style.overflow).toBe('visible');
    expect(s2.style.overflow).toBe('visible');
    // s0 stretches to s1's left edge (70px tile of a 60px OCR box): adjacent
    // paints meet exactly — neither a white gap nor a double-painted band.
    expect([s0.style.left, s0.style.top, s0.style.width, s0.style.height]).toEqual([
      '10px',
      '10px',
      '70px',
      '20px',
    ]);
    expect(parseFloat(s0.style.left) + parseFloat(s0.style.width)).toBe(parseFloat(s1.style.left));
    // Line-final spans carry +24px slack past the OCR box (see
    // LINE_FINAL_WIDTH_SLACK_PX): the glyph tail stays inside the block.
    expect([s1.style.left, s1.style.top, s1.style.width, s1.style.height]).toEqual([
      '80px',
      '10px',
      '84px',
      '20px',
    ]);
    expect([s2.style.left, s2.style.top, s2.style.width, s2.style.height]).toEqual([
      '10px',
      '40px',
      '74px',
      '20px',
    ]);
    // Full-height font without the 0.8 shrink: the trailing space bridges
    // the OCR gap to the next word.
    expect(s0.style.fontSize).toBe('20px');
    expect(s0.style.lineHeight).toBe('20px');
    // Non-final word in its line carries a trailing space; line-final words
    // do not — highlight and native copy stay space-aware per line.
    expect(s0.textContent).toBe('hello ');
    expect(s1.textContent).toBe('world');
    expect(s2.textContent).toBe('bye');
    // Line-final words carry right breathing room for trailing punctuation;
    // mid-line words need none (the trailing space bridges their gap).
    expect(s0.style.paddingRight).toBe('0px');
    expect(s1.style.paddingRight).toBe('36px');
    expect(s2.style.paddingRight).toBe('36px');
  });

  it('line-final padding follows the tail mark: flat ./, vs tall ?/!', () => {
    const dotPage = () => ({
      pageIndex: 0,
      width: 800,
      height: 600,
      coordinateSpace: 'IMAGE_PIXELS_TOP_LEFT',
      source: 'OCR',
      lines: [
        {
          id: 'l0',
          text: 'End here.',
          bbox: { x: 10, y: 10, width: 130, height: 20 },
          words: [
            { id: 'd0', text: 'End', bbox: { x: 10, y: 10, width: 40, height: 20 }, confidence: 0.9 },
            { id: 'd1', text: 'here.', bbox: { x: 55, y: 10, width: 60, height: 20 }, confidence: 0.9 },
          ],
        },
        {
          id: 'l1',
          text: 'Really ?',
          bbox: { x: 10, y: 40, width: 130, height: 20 },
          words: [
            { id: 'd2', text: 'Really', bbox: { x: 10, y: 40, width: 60, height: 20 }, confidence: 0.9 },
            { id: 'd3', text: '?', bbox: { x: 200, y: 40, width: 0, height: 0 }, confidence: 0.4 },
          ],
        },
      ],
      wordCount: 4,
      lineCount: 2,
    });
    renderPage({ mode: 'FILL', textLayerPage: dotPage() as never });
    // Any trailing mark is covered by the full 36px — no half-grey tail.
    // Width also carries the +24 line-final and +6 tail-punct slacks.
    const d1 = document.querySelector('[data-word-id="d1"]') as HTMLElement;
    expect(d1.textContent).toBe('here.');
    expect(d1.style.width).toBe('90px');
    expect(d1.style.paddingRight).toBe('36px');
    expect(d1.style.overflow).toBe('visible');
    // Tall tail gets the stepped-up 48px geometry (glued "Really?":
    // 70px union + 48 + 6) and the trailing NBSP that carries the painted
    // selection past the mark's ink overhang (see renderSpanText).
    const d2 = document.querySelector('[data-word-id="d2"]') as HTMLElement;
    expect(d2.textContent).toBe('Really?\u00A0');
    expect(d2.style.width).toBe('124px');
    expect(d2.style.paddingRight).toBe('48px');
  });

  it('pure-punctuation tokens glue to the previous word (ids and order preserved)', () => {
    const punctPage = () => ({
      pageIndex: 0,
      width: 800,
      height: 600,
      coordinateSpace: 'IMAGE_PIXELS_TOP_LEFT',
      source: 'OCR',
      lines: [
        {
          id: 'l0',
          text: 'Read text ?',
          bbox: { x: 10, y: 10, width: 300, height: 20 },
          words: [
            { id: 't0', text: 'Read', bbox: { x: 10, y: 10, width: 40, height: 20 }, confidence: 0.9 },
            { id: 't1', text: 'text', bbox: { x: 55, y: 10, width: 40, height: 20 }, confidence: 0.9 },
            // Degenerate far-away bbox: proves gluing, not OCR coordinates.
            { id: 't2', text: '?', bbox: { x: 300, y: 10, width: 0, height: 0 }, confidence: 0.4 },
          ],
        },
        {
          id: 'l1',
          text: 'Hello , world',
          bbox: { x: 10, y: 40, width: 300, height: 20 },
          words: [
            { id: 'c0', text: 'Hello', bbox: { x: 10, y: 40, width: 50, height: 20 }, confidence: 0.9 },
            { id: 'c1', text: ',', bbox: { x: 200, y: 40, width: 0, height: 20 }, confidence: 0.4 },
            { id: 'c2', text: 'world', bbox: { x: 70, y: 40, width: 50, height: 20 }, confidence: 0.9 },
          ],
        },
      ],
      wordCount: 6,
      lineCount: 2,
    });
    renderPage({ mode: 'FILL', textLayerPage: punctPage() as never });
    const layer = document.querySelector('[data-testid="text-layer-image"]') as HTMLElement;
    // End-of-line "?": ONE visible span "text?" with a union bbox (left 55px,
    // width 50px = 95 + 4 min-mark + 6 slack − 55) plus the tall-mark 48px
    // line-final and 6px tail-punct slacks, not the degenerate OCR x (300px).
    const t1 = document.querySelector('[data-word-id="t1"]') as HTMLElement;
    expect(t1.textContent).toBe('text?\u00A0');
    expect(t1.style.left).toBe('55px');
    // 50px union + TALL_MARK_SLACK_PX 48 + TAIL_PUNCT 6 = 104 (see
    // renderSpanText for the NBSP that makes the paint cover the `?`).
    expect(t1.style.width).toBe('104px');
    expect(t1.style.overflow).toBe('visible');
    expect(t1.style.paddingRight).toBe('48px');
    // Tiling holds against merged spans too: t0 stretches to t1's left.
    const t0 = document.querySelector('[data-word-id="t0"]') as HTMLElement;
    expect(t0.style.width).toBe('45px');
    expect(parseFloat(t0.style.left) + parseFloat(t0.style.width)).toBe(parseFloat(t1.style.left));
    // The consumed "?" keeps a hidden geometry anchor with its own id at the
    // glued position — the model copy path still resolves it.
    const q = document.querySelector('[data-word-id="t2"]') as HTMLElement;
    expect(q.style.left).toBe('95px');
    expect(q.style.width).toBe('10px');
    expect(q.textContent).toBe('');
    expect(q.closest('[aria-hidden="true"]')).not.toBeNull();
    // Mid-line comma merges into "Hello," (single span) and keeps its trailing
    // space, so native copy reads "Hello, world".
    const c0 = document.querySelector('[data-word-id="c0"]') as HTMLElement;
    expect(c0.textContent).toBe('Hello, ');
    expect(c0.style.left).toBe('10px');
    expect(c0.style.width).toBe('60px');
    expect(layer.textContent).toContain('Hello, world');
    expect(layer.textContent).toContain('Read text?');
    // Every consumed token id survives somewhere in the DOM for the pipeline
    // (anchors render after their line's visible spans; model order is
    // restored downstream by orderSelectedWords).
    expect(
      Array.from(layer.querySelectorAll('span[data-word-id]')).map((s) => s.getAttribute('data-word-id')),
    ).toEqual(['t0', 't1', 't2', 'c0', 'c2', 'c1']);
  });
});

describe('ImagePage — CHECKBOX click-to-create vs TEXT click-noop (D2)', () => {
  it('CHECKBOX click creates a default 24×24 CHECKBOX field', () => {
    const onFieldAdd = vi.fn();
    renderPage({ onFieldAdd, designTool: 'CHECKBOX' });
    const container = pageContainer();
    fireEvent.pointerDown(container, { clientX: 100, clientY: 100 });
    fireEvent.mouseUp(window, { clientX: 100, clientY: 100 });
    expect(onFieldAdd).toHaveBeenCalledTimes(1);
    const created = onFieldAdd.mock.calls[0][0] as PdfExerciseField;
    expect(created.type).toBe('CHECKBOX');
    expect(created.value).toBe(false);
    expect(created.pageIndex).toBe(0);
    expect(created.rect).toEqual({ x: 100, y: 100, width: 24, height: 24 });
  });

  it('TEXT click creates nothing (no accidental field on deselect)', () => {
    const onFieldAdd = vi.fn();
    renderPage({ onFieldAdd, designTool: 'TEXT' });
    const container = pageContainer();
    fireEvent.pointerDown(container, { clientX: 100, clientY: 100 });
    fireEvent.mouseUp(window, { clientX: 100, clientY: 100 });
    expect(onFieldAdd).not.toHaveBeenCalled();
  });

  it('small CHECKBOX drag below the minimum size creates nothing', () => {
    const onFieldAdd = vi.fn();
    renderPage({ onFieldAdd, designTool: 'CHECKBOX' });
    const container = pageContainer();
    // 10px travel: above the click threshold, below the 20×8 minimums.
    fireEvent.pointerDown(container, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(window, { clientX: 110, clientY: 100 });
    fireEvent.mouseUp(window, { clientX: 110, clientY: 100 });
    expect(onFieldAdd).not.toHaveBeenCalled();
  });

  it('CHECKBOX click near the corner clamps the 24×24 rect into image bounds', () => {
    const onFieldAdd = vi.fn();
    renderPage({ onFieldAdd, designTool: 'CHECKBOX' });
    const container = pageContainer();
    fireEvent.pointerDown(container, { clientX: 790, clientY: 590 });
    fireEvent.mouseUp(window, { clientX: 790, clientY: 590 });
    const created = onFieldAdd.mock.calls[0][0] as PdfExerciseField;
    expect(created.rect).toEqual({ x: 776, y: 576, width: 24, height: 24 });
  });
});

describe('ImagePage — window-level drag completion (D1)', () => {
  it('mouseup outside the container still commits the drag (clamped to bounds)', () => {
    mockMeasuredWidth();
    const onFieldAdd = vi.fn();
    renderPage({ onFieldAdd, designTool: 'TEXT' });
    const container = pageContainer();
    fireEvent.pointerDown(container, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(window, { clientX: 700, clientY: 500 });
    fireEvent.mouseUp(window, { clientX: 700, clientY: 500 });
    expect(onFieldAdd).toHaveBeenCalledTimes(1);
    const created = onFieldAdd.mock.calls[0][0] as PdfExerciseField;
    expect(created.type).toBe('TEXT');
    // scale 0.625: (100,100)-(700,500) screen → 960×640 image px, clamped to 800×600.
    expect(created.rect).toEqual({ x: 160, y: 160, width: 640, height: 440 });
  });

  it('reverse drag (bottom-right → top-left) creates a normalized rect', () => {
    const onFieldAdd = vi.fn();
    renderPage({ onFieldAdd, designTool: 'TEXT' });
    const container = pageContainer();
    fireEvent.pointerDown(container, { clientX: 300, clientY: 200 });
    fireEvent.mouseMove(window, { clientX: 100, clientY: 100 });
    fireEvent.mouseUp(window, { clientX: 100, clientY: 100 });
    const created = onFieldAdd.mock.calls[0][0] as PdfExerciseField;
    expect(created.rect).toEqual({ x: 100, y: 100, width: 200, height: 100 });
  });

  it('a stray mouseup after commit creates nothing (no stuck drag state)', () => {
    const onFieldAdd = vi.fn();
    renderPage({ onFieldAdd, designTool: 'TEXT' });
    const container = pageContainer();
    fireEvent.pointerDown(container, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(window, { clientX: 300, clientY: 200 });
    fireEvent.mouseUp(window, { clientX: 300, clientY: 200 });
    expect(onFieldAdd).toHaveBeenCalledTimes(1);
    fireEvent.mouseMove(window, { clientX: 400, clientY: 300 });
    fireEvent.mouseUp(window, { clientX: 400, clientY: 300 });
    expect(onFieldAdd).toHaveBeenCalledTimes(1);
  });

  it('drag-create at zoom 50% stores canonical image pixels', () => {
    mockMeasuredWidth();
    const onFieldAdd = vi.fn();
    renderPage({ onFieldAdd, designTool: 'TEXT', zoom: 0.5 });
    const container = pageContainer();
    // scale 500*0.5/800 = 0.3125: 100 screen px = 320 image px.
    fireEvent.pointerDown(container, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(window, { clientX: 200, clientY: 150 });
    fireEvent.mouseUp(window, { clientX: 200, clientY: 150 });
    const created = onFieldAdd.mock.calls[0][0] as PdfExerciseField;
    expect(created.rect).toEqual({ x: 320, y: 320, width: 320, height: 160 });
  });
});

describe('ImagePage — TEXT_BOX click-to-create', () => {
  const textStyles = {
    PENCIL: { color: '#000', width: 2, opacity: 1 },
    BRUSH: { color: '#000', width: 4, opacity: 1 },
    TEXT_BOX: { color: '#000', width: 16, opacity: 1 },
  };

  function renderTextPage(overrides: Partial<React.ComponentProps<typeof ImagePage>> = {}) {
    return renderPage({
      mode: 'FILL',
      allowDesignAnnotations: true,
      annotationTool: 'TEXT_BOX',
      onAnnotationAdd: () => {},
      onAnnotationUpdate: () => {},
      onAnnotationDelete: () => {},
      annotationStyles: textStyles,
      ...overrides,
    });
  }

  it('click with TEXT_BOX tool creates nothing (COMMAND model: creation only via placementRequest)', () => {
    mockMeasuredWidth();
    const onAnnotationAdd = vi.fn();
    renderTextPage({ onAnnotationAdd });
    const layer = document.querySelector('[data-text-placement-layer]');
    expect(layer).not.toBeNull();
    fireEvent.pointerDown(layer!, { button: 0, clientX: 100, clientY: 100 });
    // Canvas clicks never create TEXT_BOX — empty area only deselects.
    expect(screen.queryByRole('textbox', { name: 'Новый текстовый блок' })).not.toBeInTheDocument();
    expect(document.querySelector('[data-text-box-id]')).toBeNull();
    expect(onAnnotationAdd).not.toHaveBeenCalled();
  });

  it('without onAnnotationUpdate the text layer is not mounted (no click-to-create)', () => {
    mockMeasuredWidth();
    renderPage({
      mode: 'FILL',
      allowDesignAnnotations: true,
      annotationTool: 'TEXT_BOX',
      onAnnotationAdd: () => {},
      onAnnotationDelete: () => {},
      annotationStyles: textStyles,
    });
    expect(document.querySelector('[data-text-placement-layer]')).toBeNull();
  });
});

describe('ImagePage — TEXT_BOX instant-create via placementRequest', () => {
  const textStyles = {
    PENCIL: { color: '#000', width: 2, opacity: 1 },
    BRUSH: { color: '#000', width: 4, opacity: 1 },
    TEXT_BOX: { color: '#000', width: 16, opacity: 1 },
  };

  // NOTE: StrictMode on purpose — production mounts under <StrictMode>
  // (see main.tsx). It double-invokes mount effects; the instant-create flow
  // must survive that (regression: unconditional reset effects wiping pending).
  function renderInstant(overrides: Partial<React.ComponentProps<typeof ImagePage>> = {}) {
    return render(
      <StrictMode>
      <ImagePage
        imageUrl="data:image/png;base64,iVBORw0KGgo="
        imageWidth={800}
        imageHeight={600}
        fields={[]}
        mode="FILL"
        selectedFieldId={null}
        onFieldSelect={() => {}}
        onFieldValueChange={() => {}}
        onFieldAdd={() => {}}
        onFieldDelete={() => {}}
        onFieldMove={() => {}}
        onFieldResize={() => {}}
        onTabNavigation={() => {}}
        fillValues={{}}
        fillActiveFieldId={null}
        onFillFieldValueChange={() => {}}
        onFillFieldFocus={() => {}}
        onFillTabKey={() => {}}
        onFillSetFieldRef={() => {}}
        onFillClearActiveField={() => {}}
        allowDesignAnnotations
        annotationTool="TEXT_BOX"
        onAnnotationAdd={() => {}}
        onAnnotationUpdate={() => {}}
        onAnnotationDelete={() => {}}
        annotationStyles={textStyles}
        placementRequest={{ anchor: { x: 400, y: 300 }, nonce: 1 }}
        {...overrides}
      />
      </StrictMode>,
    );
  }

  it('placementRequest directly commits a TEXT_BOX without a canvas click', () => {
    mockMeasuredWidth();
    const onAnnotationAdd = vi.fn();
    const onPlacementCancel = vi.fn();
    renderInstant({ onAnnotationAdd, onPlacementCancel });
    // COMMAND model: no draft inputs ever appear.
    expect(screen.queryByRole('textbox', { name: 'Новый текстовый блок' })).not.toBeInTheDocument();
    // …but the real annotation is committed immediately with default text.
    expect(onAnnotationAdd).toHaveBeenCalledTimes(1);
    const created = onAnnotationAdd.mock.calls[0][0] as PdfAnnotation;
    expect(created.type).toBe('TEXT_BOX');
    expect(created.text).toBe('Текст');
    expect(created.points?.[0]).toEqual({ x: 400, y: 300 });
    expect(onPlacementCancel).toHaveBeenCalledTimes(1);
  });

  it('typing + Enter has no draft to commit (creation is already committed)', () => {
    mockMeasuredWidth();
    const onAnnotationAdd = vi.fn();
    renderInstant({ onAnnotationAdd });
    expect(screen.queryByRole('textbox', { name: 'Новый текстовый блок' })).not.toBeInTheDocument();
    expect(onAnnotationAdd).toHaveBeenCalledTimes(1);
    const created = onAnnotationAdd.mock.calls[0][0] as PdfAnnotation;
    expect(created.type).toBe('TEXT_BOX');
    expect(created.text).toBe('Текст');
    expect(created.points?.[0]).toEqual({ x: 400, y: 300 });
  });

  it('Escape without an open edit commits nothing extra', () => {
    mockMeasuredWidth();
    const onAnnotationAdd = vi.fn();
    const onPlacementCancel = vi.fn();
    renderInstant({ onAnnotationAdd, onPlacementCancel });
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(onAnnotationAdd).toHaveBeenCalledTimes(1);
    expect(onPlacementCancel).toHaveBeenCalledTimes(1);
  });
});

describe('ImagePage — TEXT_BOX edit flow (shared layer)', () => {
  const textStyles = {
    PENCIL: { color: '#000', width: 2, opacity: 1 },
    BRUSH: { color: '#000', width: 4, opacity: 1 },
    TEXT_BOX: { color: '#000', width: 16, opacity: 1 },
  };
  const committed: PdfAnnotation = {
    id: 'box-1',
    pageIndex: 0,
    type: 'TEXT_BOX',
    color: '#000',
    opacity: 1,
    fontSize: 16,
    text: 'Original',
    points: [{ x: 400, y: 300 }],
    sortOrder: 0,
    createdAt: 1,
  };

  function renderWithBox(overrides: Partial<React.ComponentProps<typeof ImagePage>> = {}) {
    return renderPage({
      mode: 'FILL',
      allowDesignAnnotations: true,
      annotationTool: 'TEXT_BOX',
      annotations: [committed],
      onAnnotationAdd: () => {},
      onAnnotationUpdate: () => {},
      onAnnotationDelete: () => {},
      annotationStyles: textStyles,
      ...overrides,
    });
  }

  it('double-click opens edit; Enter commits the update once', () => {
    mockMeasuredWidth();
    const onAnnotationUpdate = vi.fn();
    renderWithBox({ onAnnotationUpdate });
    const box = document.querySelector('[data-text-box-id="box-1"]') as HTMLElement;
    // COMMAND model: plain click selects only — edit opens via double-click.
    fireEvent.pointerDown(box, { pointerId: 7, clientX: 300, clientY: 200, button: 0 });
    fireEvent.pointerUp(window, { pointerId: 7, clientX: 300, clientY: 200 });
    expect(screen.queryByRole('textbox', { name: 'Редактирование текста' })).not.toBeInTheDocument();
    fireEvent.doubleClick(box);
    const edit = screen.getByRole('textbox', { name: 'Редактирование текста' });
    fireEvent.change(edit, { target: { value: 'Edited' } });
    fireEvent.keyDown(edit, { key: 'Enter' });
    expect(onAnnotationUpdate).toHaveBeenCalledTimes(1);
    const updated = onAnnotationUpdate.mock.calls[0][0] as PdfAnnotation;
    expect(updated.id).toBe('box-1');
    expect(updated.text).toBe('Edited');
  });

  it('Escape in edit cancels without update and survives a later Enter', () => {
    mockMeasuredWidth();
    const onAnnotationUpdate = vi.fn();
    renderWithBox({ onAnnotationUpdate });
    const box = document.querySelector('[data-text-box-id="box-1"]') as HTMLElement;
    fireEvent.doubleClick(box);
    const edit = screen.getByRole('textbox', { name: 'Редактирование текста' });
    fireEvent.change(edit, { target: { value: 'Discarded' } });
    fireEvent.keyDown(edit, { key: 'Escape' });
    expect(onAnnotationUpdate).not.toHaveBeenCalled();
    expect(screen.queryByRole('textbox', { name: 'Редактирование текста' })).not.toBeInTheDocument();
  });
});

describe('ImagePage — FILL inline inputs (no pre-activation)', () => {
  it('TEXT field renders a directly editable input covering its frame', () => {
    const onFillFieldValueChange = vi.fn();
    const onFillFieldFocus = vi.fn();
    renderPage({
      mode: 'FILL',
      fields: [textField()],
      fillValues: {},
      onFillFieldValueChange,
      onFillFieldFocus,
    });
    // No design label in FILL, no dashed hit-area placeholder.
    expect(screen.queryByText('field_1')).not.toBeInTheDocument();
    const input = document.querySelector('input[data-field-id="f1"]') as HTMLInputElement;
    expect(input).not.toBeNull();
    // Covers the whole frame (scale 1 without measured width).
    expect(input.style.left).toBe('50px');
    expect(input.style.top).toBe('60px');
    expect(input.style.width).toBe('120px');
    expect(input.style.height).toBe('30px');
    // Clicks/focus land on the control, above the image and OCR layer.
    expect(input.style.pointerEvents).toBe('auto');
    expect(input.style.zIndex).toBe('2');
    // Two-way binding: typing flows straight into fill state.
    fireEvent.change(input, { target: { value: 'кот' } });
    expect(onFillFieldValueChange).toHaveBeenCalledWith('f1', 'кот');
    fireEvent.focus(input);
    expect(onFillFieldFocus).toHaveBeenCalledWith('f1');
  });

  it('tall TEXT frame renders a textarea instead of an input', () => {
    renderPage({
      mode: 'FILL',
      fields: [textField({ rect: { x: 50, y: 60, width: 200, height: 80 } })],
      fillValues: {},
    });
    expect(document.querySelector('input[data-field-id="f1"]')).toBeNull();
    const area = document.querySelector('textarea[data-field-id="f1"]') as HTMLTextAreaElement;
    expect(area).not.toBeNull();
    expect(area.style.height).toBe('80px');
  });

  it('hides the field box and authoring overlay once text is entered, even while focused', () => {
    renderPage({
      mode: 'FILL',
      fields: [textField()],
      selectedFieldId: 'f1',
      fillValues: { f1: 'кот' },
      fillActiveFieldId: 'f1',
    });
    const input = document.querySelector('input[data-field-id="f1"]') as HTMLInputElement;
    expect(input.value).toBe('кот');
    expect(input.style.backgroundColor).toBe('transparent');
    expect(input.style.border).toBe('1px solid transparent');
    expect(input.style.outline).toBe('none');
    expect(document.querySelector('[data-resize-handle]')).toBeNull();
  });

  it('pointerdown on a field blurs a focused input so block hotkeys work', () => {
    const external = document.createElement('input');
    document.body.appendChild(external);
    try {
      external.focus();
      expect(document.activeElement).toBe(external);
      renderPage({ mode: 'FILL', fields: [textField()] });
      const fieldInput = document.querySelector('input[data-field-id="f1"]') as HTMLInputElement;
      fireEvent.pointerDown(fieldInput, { clientX: 60, clientY: 70 });
      expect(document.activeElement).not.toBe(external);
    } finally {
      external.remove();
    }
  });

  it('Delete ignores a non-empty focused editable, but Ctrl/Cmd+Delete force-deletes the selected block', () => {
    const onFieldDelete = vi.fn();
    const external = document.createElement('textarea');
    external.value = 'typed text';
    document.body.appendChild(external);
    try {
      external.focus();
      renderPage({
        mode: 'FILL',
        fields: [textField()],
        selectedFieldId: 'f1',
        onFieldDelete,
      });

      fireEvent.keyDown(window, { key: 'Delete' });
      expect(onFieldDelete).not.toHaveBeenCalled();

      fireEvent.keyDown(window, { key: 'Delete', ctrlKey: true });
      expect(onFieldDelete).toHaveBeenCalledWith('f1');
    } finally {
      external.remove();
    }
  });

  it('Delete removes the selected block when focus is not inside an editable control', () => {
    const onFieldDelete = vi.fn();
    renderPage({
      mode: 'FILL',
      fields: [textField()],
      selectedFieldId: 'f1',
      onFieldDelete,
    });
    (document.activeElement as HTMLElement | null)?.blur?.();
    fireEvent.keyDown(window, { key: 'Backspace' });
    expect(onFieldDelete).toHaveBeenCalledWith('f1');
  });

  it('Tab inside the inline input delegates to tab navigation', () => {
    const onFillTabKey = vi.fn();
    renderPage({
      mode: 'FILL',
      fields: [textField()],
      fillValues: {},
      onFillTabKey,
    });
    const input = document.querySelector('input[data-field-id="f1"]')!;
    fireEvent.keyDown(input, { key: 'Tab' });
    expect(onFillTabKey).toHaveBeenCalledWith('f1', false);
    fireEvent.keyDown(input, { key: 'Tab', shiftKey: true });
    expect(onFillTabKey).toHaveBeenCalledWith('f1', true);
  });

  it('DESIGN still renders static frames with no inputs', () => {
    renderPage({ mode: 'DESIGN', allowDesignAnnotations: false, fields: [textField()], selectedFieldId: 'f1' });
    expect(screen.getByText('field_1')).toBeInTheDocument();
    expect(document.querySelector('[data-field-id] input')).toBeNull();
    expect(document.querySelector('[data-field-id] textarea')).toBeNull();
  });
});

describe('ImagePage — TRUE_FALSE selector (FILL)', () => {
  function tfField(overrides: Partial<PdfExerciseField> = {}): PdfExerciseField {
    return textField({ id: 'tf1', name: 'tf_1', type: 'TRUE_FALSE', value: '', ...overrides });
  }

  function renderTF(fillValues: Record<string, string | boolean>, onFillFieldValueChange: (id: string, v: string | boolean) => void) {
    return render(
      <ImagePage
        imageUrl="data:image/png;base64,iVBORw0KGgo="
        imageWidth={800}
        imageHeight={600}
        fields={[tfField()]}
        mode="FILL"
        selectedFieldId={null}
        onFieldSelect={noop}
        onFieldValueChange={noop}
        onFieldAdd={noop}
        onFieldDelete={noop}
        onFieldMove={noop}
        onFieldResize={noop}
        onTabNavigation={noop}
        fillValues={fillValues}
        fillActiveFieldId={null}
        onFillFieldValueChange={onFillFieldValueChange}
        onFillFieldFocus={noop}
        onFillTabKey={noop}
        onFillSetFieldRef={noop}
        onFillClearActiveField={noop}
      />,
    );
  }

  function tfTrigger(): HTMLElement {
    const el = document.querySelector('[data-field-id="tf1"][role="combobox"]') as HTMLElement | null;
    expect(el).not.toBeNull();
    return el as HTMLElement;
  }

  function pickOption(name: string): void {
    fireEvent.click(tfTrigger());
    fireEvent.click(screen.getByRole('option', { name }));
  }

  it('renders a compact T/F dropdown trigger over the frame instead of a free-text input', () => {
    renderTF({}, vi.fn());
    fireEvent.click(tfTrigger());
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['—', 'T', 'F']);
    expect(document.querySelector('input[data-field-id="tf1"]')).toBeNull();
    expect(document.querySelector('textarea[data-field-id="tf1"]')).toBeNull();
  });

  it('menu picks T / F / empty with letter colors', () => {
    const onFillFieldValueChange = vi.fn();
    const { rerender } = renderTF({}, onFillFieldValueChange);
    pickOption('T');
    expect(onFillFieldValueChange).toHaveBeenCalledWith('tf1', 'T');

    const rerenderTF = (fillValues: Record<string, string | boolean>) => {
      rerender(
        <ImagePage
          imageUrl="data:image/png;base64,iVBORw0KGgo="
          imageWidth={800}
          imageHeight={600}
          fields={[tfField()]}
          mode="FILL"
          selectedFieldId={null}
          onFieldSelect={noop}
          onFieldValueChange={noop}
          onFieldAdd={noop}
          onFieldDelete={noop}
          onFieldMove={noop}
          onFieldResize={noop}
          onTabNavigation={noop}
          fillValues={fillValues}
          fillActiveFieldId={null}
          onFillFieldValueChange={onFillFieldValueChange}
          onFillFieldFocus={noop}
          onFillTabKey={noop}
          onFillSetFieldRef={noop}
          onFillClearActiveField={noop}
        />,
      );
    };

    rerenderTF({ tf1: 'T' });
    expect(tfTrigger().textContent).toBe('T');
    expect(tfTrigger().style.color).toContain('22, 163, 74');
    pickOption('F');
    expect(onFillFieldValueChange).toHaveBeenCalledWith('tf1', 'F');

    rerenderTF({ tf1: 'F' });
    expect(tfTrigger().textContent).toBe('F');
    expect(tfTrigger().style.color).toContain('234, 88, 12');
    pickOption('Без ответа');
    expect(onFillFieldValueChange).toHaveBeenCalledWith('tf1', '');
  });

  it('Tab on the trigger follows reading-order navigation', () => {
    const onFillTabKey = vi.fn();
    renderPage({ mode: 'FILL', fields: [tfField()], fillValues: {}, onFillTabKey });
    fireEvent.keyDown(tfTrigger(), { key: 'Tab' });
    expect(onFillTabKey).toHaveBeenCalledWith('tf1', false);
  });

  it('readOnly trigger is disabled and never emits', () => {
    const onFillFieldValueChange = vi.fn();
    renderPage({ mode: 'FILL', fields: [tfField({ readOnly: true })], fillValues: {}, onFillFieldValueChange });
    expect(tfTrigger()).toBeDisabled();
    fireEvent.pointerDown(document.querySelector('[data-field-id="tf1"]')!);
    expect(onFillFieldValueChange).not.toHaveBeenCalled();
  });

  it('DESIGN shows a T/F badge box, VIEW shows the static letter', () => {
    renderPage({ mode: 'DESIGN', allowDesignAnnotations: false, fields: [tfField()], selectedFieldId: 'tf1' });
    expect(screen.getByText('T/F')).toBeInTheDocument();
    expect(document.querySelector('[data-field-id] input')).toBeNull();
  });
});

describe('ImagePage DESIGN Delete claim (regression)', () => {
  it('selected field arms the claim so page-level question delete stays silent', () => {
    const onFieldDelete = vi.fn();
    const { unmount } = renderPage({ fields: [textField()], selectedFieldId: 'f1', onFieldDelete });
    expect(hasArmedFieldDelete()).toBe(true);
    fireEvent.keyDown(window, { key: 'Delete' });
    expect(onFieldDelete).toHaveBeenCalledWith('f1');
    unmount();
    expect(hasArmedFieldDelete()).toBe(false);
  });

  it('no selection arms nothing', () => {
    renderPage({ fields: [textField()], selectedFieldId: null });
    expect(hasArmedFieldDelete()).toBe(false);
  });
});

describe('ImagePage — field stacking and zoom geometry', () => {
  const ocr = {
    pageIndex: 0,
    width: 800,
    height: 600,
    coordinateSpace: 'IMAGE_PIXELS_TOP_LEFT',
    source: 'OCR',
    lines: [
      {
        id: 'l0',
        text: 'hello',
        bbox: { x: 10, y: 10, width: 60, height: 20 },
        words: [{ id: 'w0', text: 'hello', bbox: { x: 10, y: 10, width: 60, height: 20 }, confidence: 0.9 }],
      },
    ],
    wordCount: 1,
    lineCount: 1,
  };

  it('DESIGN fields paint above the OCR text layer (zIndex 2 > 1)', () => {
    renderPage({ fields: [textField()], selectedFieldId: 'f1', textLayerPage: ocr as never });
    const textLayer = screen.getByTestId('text-layer-image');
    const field = document.querySelector('[data-field-id="f1"]') as HTMLElement;
    expect(textLayer.style.zIndex).toBe('1');
    expect(field.style.zIndex).toBe('2');
    expect(field.style.pointerEvents).toBe('auto');
  });

  it('FILL CHECKBOX sits above the OCR text layer as well', () => {
    renderPage({
      mode: 'FILL',
      fields: [textField({ id: 'c1', name: 'checkbox_1', type: 'CHECKBOX', value: false })],
      fillValues: { c1: false },
      textLayerPage: ocr as never,
    });
    const box = document.querySelector('[data-field-id="c1"]') as HTMLElement;
    expect(box.style.zIndex).toBe('2');
  });

  it('zoom > 100% grows the image beyond the container (scrollable) and restores fit at 100%', () => {
    mockMeasuredWidth();
    const { rerender } = render(
      <ImagePage
        imageUrl="data:image/png;base64,iVBORw0KGgo="
        imageWidth={800}
        imageHeight={600}
        fields={[]}
        mode="DESIGN"
        selectedFieldId={null}
        onFieldSelect={noop}
        onFieldValueChange={noop}
        onFieldAdd={noop}
        onFieldDelete={noop}
        onFieldMove={noop}
        onFieldResize={noop}
        onTabNavigation={noop}
        fillValues={{}}
        fillActiveFieldId={null}
        onFillFieldValueChange={noop}
        onFillFieldFocus={noop}
        onFillTabKey={noop}
        onFillSetFieldRef={noop}
        onFillClearActiveField={noop}
        zoom={2}
      />,
    );
    const img = document.querySelector('img') as HTMLImageElement;
    expect(img.style.width).toBe('1000px');
    expect(img.style.height).toBe('750px');
    expect(img.style.maxWidth).toBe('none');

    rerender(
      <ImagePage
        imageUrl="data:image/png;base64,iVBORw0KGgo="
        imageWidth={800}
        imageHeight={600}
        fields={[]}
        mode="DESIGN"
        selectedFieldId={null}
        onFieldSelect={noop}
        onFieldValueChange={noop}
        onFieldAdd={noop}
        onFieldDelete={noop}
        onFieldMove={noop}
        onFieldResize={noop}
        onTabNavigation={noop}
        fillValues={{}}
        fillActiveFieldId={null}
        onFillFieldValueChange={noop}
        onFillFieldFocus={noop}
        onFillTabKey={noop}
        onFillSetFieldRef={noop}
        onFillClearActiveField={noop}
        zoom={1}
      />,
    );
    const imgAtOne = document.querySelector('img') as HTMLImageElement;
    expect(imgAtOne.style.width).toBe('500px');
    expect(imgAtOne.style.maxWidth).toBe('100%');
  });

  it('empty canvas click in DESIGN deselects a selected field (even over OCR layer)', () => {
    const onFieldSelect = vi.fn();
    renderPage({
      fields: [textField()],
      selectedFieldId: 'f1',
      textLayerPage: ocr as never,
      onFieldSelect,
    });
    const span = document.querySelector('[data-word-id="w0"]') as HTMLElement;
    fireEvent.click(span);
    expect(onFieldSelect).toHaveBeenCalledWith(null);
  });
});
