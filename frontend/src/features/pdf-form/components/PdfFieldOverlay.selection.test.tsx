import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import type { PageViewport } from 'pdfjs-dist';
import { PdfFieldOverlay } from './PdfFieldOverlay';
import type { PdfExerciseField } from '../model/types';

/**
 * Overlay-level regression for Interactive-PDF /edit DESIGN selection.
 *
 * Root cause it guards: the DESIGN field overlay painted BELOW the native
 * pdf.js text layer (overlay had no zIndex; PdfPage promotes the text layer
 * to zIndex 1 / pointerEvents auto), so real-browser clicks landed on text
 * spans and never reached PdfFieldWidget. Isolated widget tests could not
 * see this — only the overlay stacking contract + click propagation through
 * the overlay DOM can.
 *
 * Stacking contract (PdfPage): canvas (0) < text layers (1) < DESIGN fields
 * (2) < TEXT_BOX deselect (4) < stroke/eraser/text-box interaction (5).
 */
function makeField(overrides: Partial<PdfExerciseField> & Pick<PdfExerciseField, 'id'>): PdfExerciseField {
  return {
    name: `field_${overrides.id}`,
    type: 'TEXT',
    pageIndex: 0,
    rect: { x: 50, y: 50, width: 150, height: 20 },
    value: '',
    required: false,
    readOnly: false,
    fontSize: 12,
    textColor: '#000000',
    ...overrides,
  };
}

const mockViewport = {
  width: 600,
  height: 800,
  scale: 1,
  convertToViewportPoint: (x: number, y: number) => [x, y] as [number, number],
  convertToPdfPoint: (x: number, y: number) => [x, y] as [number, number],
} as unknown as PageViewport;

interface OverlayHarnessProps {
  fields: PdfExerciseField[];
  mode?: 'DESIGN' | 'FILL' | 'VIEW';
  initialSelected?: string | null;
  onSelect?: (fieldId: string | null) => void;
  onDelete?: (fieldId: string) => void;
  onMove?: (fieldId: string, rect: { x: number; y: number; width: number; height: number }) => void;
  onResize?: (fieldId: string, rect: { x: number; y: number; width: number; height: number }) => void;
}

/** Stateful wrapper: click → callback → state → re-render (runtime round-trip). */
function OverlayHarness({
  fields,
  mode = 'DESIGN',
  initialSelected = null,
  onSelect,
  onDelete,
  onMove,
  onResize,
}: OverlayHarnessProps): React.JSX.Element {
  const [selected, setSelected] = useState<string | null>(initialSelected);
  return (
    <>
      <span data-testid="harness-selected">{selected ?? ''}</span>
      <PdfFieldOverlay
        fields={fields}
        viewport={mockViewport}
        mode={mode}
        selectedFieldId={selected}
        onFieldSelect={(id) => {
          setSelected(id);
          onSelect?.(id);
        }}
        onFieldValueChange={vi.fn()}
        onFieldDelete={(id) => onDelete?.(id)}
        onFieldMove={(id, rect) => onMove?.(id, rect)}
        onFieldResize={(id, rect) => onResize?.(id, rect)}
        onTabNavigation={vi.fn()}
      />
    </>
  );
}

describe('PdfFieldOverlay DESIGN selection (stacking + pointer path)', () => {
  it('overlay sits above text layers but stays pointer-transparent except on fields', () => {
    render(<OverlayHarness fields={[makeField({ id: 'a' })]} />);
    const overlay = document.querySelector('[data-field-overlay]') as HTMLElement;
    // Above the native/backend text layers (zIndex 1), below annotation
    // interaction layers (4/5). Regression: missing zIndex put fields UNDER
    // the text layer and clicks never reached the widgets in a real browser.
    expect(overlay.style.zIndex).toBe('2');
    expect(overlay.style.pointerEvents).toBe('none');
    const widget = document.querySelector('[data-field-id="a"]') as HTMLElement;
    expect(widget.style.pointerEvents).toBe('auto');
  });

  it('click on an unselected field selects it through the overlay DOM', () => {
    const onSelect = vi.fn();
    render(<OverlayHarness fields={[makeField({ id: 'a' }), makeField({ id: 'b' })]} onSelect={onSelect} />);
    fireEvent.click(document.querySelector('[data-field-id="a"]') as HTMLElement);
    expect(onSelect).toHaveBeenCalledWith('a');
    expect(screen.getByTestId('harness-selected').textContent).toBe('a');
  });

  it('selected field renders the existing visual selected state', () => {
    render(
      <OverlayHarness
        fields={[makeField({ id: 'a' }), makeField({ id: 'b' })]}
        initialSelected="a"
      />,
    );
    expect((document.querySelector('[data-field-id="a"]') as HTMLElement).style.border).toContain(
      '2px solid',
    );
    expect((document.querySelector('[data-field-id="b"]') as HTMLElement).style.border).not.toContain(
      '2px solid',
    );
  });

  it('click B after A switches selection A -> B', () => {
    render(<OverlayHarness fields={[makeField({ id: 'a' }), makeField({ id: 'b' })]} />);
    fireEvent.click(document.querySelector('[data-field-id="a"]') as HTMLElement);
    expect(screen.getByTestId('harness-selected').textContent).toBe('a');
    fireEvent.click(document.querySelector('[data-field-id="b"]') as HTMLElement);
    expect(screen.getByTestId('harness-selected').textContent).toBe('b');
  });

  it('selected + Delete / Backspace deletes the selected field', () => {
    const onDelete = vi.fn();
    render(
      <OverlayHarness fields={[makeField({ id: 'a' })]} initialSelected="a" onDelete={onDelete} />,
    );
    document.body.focus();
    fireEvent.keyDown(window, { key: 'Delete' });
    expect(onDelete).toHaveBeenCalledWith('a');
    onDelete.mockClear();
    fireEvent.keyDown(window, { key: 'Backspace' });
    expect(onDelete).toHaveBeenCalledWith('a');
  });

  it('Delete with no selection deletes nothing', () => {
    const onDelete = vi.fn();
    render(<OverlayHarness fields={[makeField({ id: 'a' })]} onDelete={onDelete} />);
    document.body.focus();
    fireEvent.keyDown(window, { key: 'Delete' });
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('first press on an unselected field selects without moving (through overlay)', () => {
    const onMove = vi.fn();
    const onSelect = vi.fn();
    render(
      <OverlayHarness fields={[makeField({ id: 'a' })]} onSelect={onSelect} onMove={onMove} />,
    );
    const widget = document.querySelector('[data-field-id="a"]') as HTMLElement;
    fireEvent.mouseDown(widget, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(window, { clientX: 160, clientY: 140 });
    fireEvent.mouseUp(window);
    expect(onSelect).toHaveBeenCalledWith('a');
    expect(onMove).not.toHaveBeenCalled();
  });

  it('selected field can still drag and resize (through overlay)', () => {
    const onMove = vi.fn();
    const onResize = vi.fn();
    render(
      <OverlayHarness
        fields={[makeField({ id: 'a', rect: { x: 50, y: 50, width: 100, height: 20 } })]}
        initialSelected="a"
        onMove={onMove}
        onResize={onResize}
      />,
    );
    const widget = document.querySelector('[data-field-id="a"]') as HTMLElement;
    fireEvent.mouseDown(widget, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(window, { clientX: 130, clientY: 120 });
    fireEvent.mouseUp(window);
    expect(onMove).toHaveBeenCalled();

    const handle = document.querySelector(
      '[data-field-id="a"] [data-resize-handle="se"]',
    ) as HTMLElement;
    fireEvent.mouseDown(handle, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(window, { clientX: 130, clientY: 120 });
    fireEvent.mouseUp(window);
    expect(onResize).toHaveBeenCalled();
  });

  it('imported AcroForm field exposes no delete/move/resize affordances', () => {
    render(
      <OverlayHarness
        fields={[makeField({ id: 'imp', importedFromAcroForm: true })]}
        initialSelected="imp"
      />,
    );
    const widget = document.querySelector('[data-field-id="imp"]') as HTMLElement;
    expect(widget.querySelector('[data-testid="pdf-field-delete"]')).toBeNull();
    expect(widget.querySelector('[data-testid="pdf-field-move"]')).toBeNull();
    expect(widget.querySelector('[data-resize-handle]')).toBeNull();
  });

  it('VIEW mode: click does not select, no edit affordances', () => {
    const onSelect = vi.fn();
    render(
      <OverlayHarness fields={[makeField({ id: 'a' })]} mode="VIEW" onSelect={onSelect} />,
    );
    fireEvent.click(document.querySelector('[data-field-id="a"]') as HTMLElement);
    fireEvent.mouseDown(document.querySelector('[data-field-id="a"]') as HTMLElement);
    expect(onSelect).not.toHaveBeenCalled();
    expect(screen.queryByTestId('pdf-field-delete')).toBeNull();
    expect(document.querySelector('[data-resize-handle]')).toBeNull();
  });
});
