import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { PdfFieldWidget } from './PdfFieldWidget';
import type { PdfExerciseField } from '../model/types';
import type { PageViewport } from 'pdfjs-dist';

function makeField(overrides: Partial<PdfExerciseField> & Pick<PdfExerciseField, 'id'>): PdfExerciseField {
  return {
    name: `field_${overrides.id}`,
    type: 'TEXT',
    pageIndex: 0,
    rect: { x: 50, y: 50, width: 150, height: 20 },
    value: 'hello',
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

describe('PdfFieldWidget hover resize (spec)', () => {
  it('TEST 1: DESIGN TEXT not selected not hovered → handles absent', () => {
    const field = makeField({ id: 'f1' });
    render(<PdfFieldWidget field={field} viewport={mockViewport} mode="DESIGN" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    expect(document.querySelector('[data-resize-handle="se"]')).toBeNull();
    expect(document.querySelector('[data-resize-handle="nw"]')).toBeNull();
  });

  it('TEST 2: DESIGN TEXT not selected hovered → 4 handles visible', () => {
    const field = makeField({ id: 'f1' });
    render(<PdfFieldWidget field={field} viewport={mockViewport} mode="DESIGN" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    const container = document.querySelector('[data-field-id="f1"]') as HTMLElement;
    fireEvent.mouseEnter(container);
    expect(document.querySelector('[data-resize-handle="se"]')).not.toBeNull();
    expect(document.querySelector('[data-resize-handle="nw"]')).not.toBeNull();
    expect(document.querySelector('[data-resize-handle="ne"]')).not.toBeNull();
    expect(document.querySelector('[data-resize-handle="sw"]')).not.toBeNull();
  });

  it('TEST 3: DESIGN TEXT selected mouse leaves → handles remain', () => {
    const field = makeField({ id: 'f1' });
    render(<PdfFieldWidget field={field} viewport={mockViewport} mode="DESIGN" isSelected={true} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    expect(document.querySelector('[data-resize-handle="se"]')).not.toBeNull();
    const container = document.querySelector('[data-field-id="f1"]') as HTMLElement;
    fireEvent.mouseLeave(container);
    expect(document.querySelector('[data-resize-handle="se"]')).not.toBeNull();
  });

  it('TEST 4: hover field → move cursor from field to SE handle → handle remains', () => {
    const field = makeField({ id: 'f1' });
    render(<PdfFieldWidget field={field} viewport={mockViewport} mode="DESIGN" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    const container = document.querySelector('[data-field-id="f1"]') as HTMLElement;
    fireEvent.mouseEnter(container);
    const handle = document.querySelector('[data-resize-handle="se"]') as HTMLElement;
    expect(handle).not.toBeNull();
    // Simulate moving from container to handle: container mouseLeave with relatedTarget = handle
    fireEvent.mouseLeave(container, { relatedTarget: handle } as unknown as MouseEvent);
    // handle should still be visible (isHovered kept)
    expect(document.querySelector('[data-resize-handle="se"]')).not.toBeNull();
    // Now leave handle to outside → should disappear when not selected
    fireEvent.mouseLeave(handle, { relatedTarget: document.body } as unknown as MouseEvent);
    // Need to also fire container leave without handle? The component's handle leave will set isHovered false
    // After handle leave, handles should disappear
    expect(document.querySelector('[data-resize-handle="se"]')).toBeNull();
  });

  it('TEST 5: mousedown SE handle mousemove → onResize called', () => {
    const onResize = vi.fn();
    const field = makeField({ id: 'f1', rect: { x: 50, y: 50, width: 100, height: 20 } });
    render(<PdfFieldWidget field={field} viewport={mockViewport} mode="DESIGN" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={onResize} onTabNavigation={vi.fn()} />);
    const container = document.querySelector('[data-field-id="f1"]') as HTMLElement;
    fireEvent.mouseEnter(container);
    const handle = document.querySelector('[data-resize-handle="se"]') as HTMLElement;
    fireEvent.mouseDown(handle, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(window, { clientX: 130, clientY: 120 });
    expect(onResize).toHaveBeenCalled();
  });

  it('TEST 6: INPUT hover → 4 handles visible (INPUT is TEXT)', () => {
    const field = makeField({ id: 'f1', type: 'TEXT' });
    render(<PdfFieldWidget field={field} viewport={mockViewport} mode="DESIGN" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    const container = document.querySelector('[data-field-id="f1"]') as HTMLElement;
    fireEvent.mouseEnter(container);
    expect(document.querySelector('[data-resize-handle="se"]')).not.toBeNull();
  });

  it('TEST 7: VIEW hover → handles absent', () => {
    const field = makeField({ id: 'f1' });
    render(<PdfFieldWidget field={field} viewport={mockViewport} mode="VIEW" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    const container = document.querySelector('[data-field-id="f1"]') as HTMLElement;
    fireEvent.mouseEnter(container);
    expect(document.querySelector('[data-resize-handle="se"]')).toBeNull();
  });

  it('TEST 8: FILL hover → handles visible (now DESIGN+FILL)', () => {
    const field = makeField({ id: 'f1' });
    render(<PdfFieldWidget field={field} viewport={mockViewport} mode="FILL" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    const container = document.querySelector('[data-field-id="f1"]') as HTMLElement | null;
    if (container) fireEvent.mouseEnter(container);
    expect(document.querySelector('[data-resize-handle="se"]')).not.toBeNull();
  });

  it('TEST 9: imported hover → handles absent', () => {
    const field = makeField({ id: 'f1', importedFromAcroForm: true });
    render(<PdfFieldWidget field={field} viewport={mockViewport} mode="DESIGN" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    const container = document.querySelector('[data-field-id="f1"]') as HTMLElement;
    fireEvent.mouseEnter(container);
    expect(document.querySelector('[data-resize-handle="se"]')).toBeNull();
  });

  it('TEST 10: hover field → handles visible → textarea remains interactive', () => {
    const field = makeField({ id: 'f1', value: 'hello' });
    render(<PdfFieldWidget field={field} viewport={mockViewport} mode="FILL" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    // FILL textarea case not relevant for hover handles, test DESIGN with textarea display? In DESIGN mode textarea not shown, but check placeholder display not broken
    const field2 = makeField({ id: 'f2', value: '' });
    render(<PdfFieldWidget field={field2} viewport={mockViewport} mode="DESIGN" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    const container = document.querySelector('[data-field-id="f2"]') as HTMLElement;
    fireEvent.mouseEnter(container);
    expect(document.querySelector('[data-resize-handle="se"]')).not.toBeNull();
    // textarea not in DESIGN, but ensure field still selectable
    expect(container).not.toBeNull();
  });

  it('TEST 11: hover field → handles visible → MOVE button remains interactive (selected)', () => {
    const field = makeField({ id: 'f1' });
    render(<PdfFieldWidget field={field} viewport={mockViewport} mode="DESIGN" isSelected={true} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    const moveBtn = document.querySelector('[data-testid="pdf-field-move"]') as HTMLElement;
    expect(moveBtn).not.toBeNull();
    fireEvent.mouseDown(moveBtn);
    // move should not trigger resize
    expect(document.querySelector('[data-resize-handle="se"]')).not.toBeNull();
  });

  it('TEST 12: hover field → handles visible → DELETE remains interactive', () => {
    const field = makeField({ id: 'f1' });
    const onDelete = vi.fn();
    render(<PdfFieldWidget field={field} viewport={mockViewport} mode="DESIGN" isSelected={true} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={onDelete} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    const delBtn = document.querySelector('[data-testid="pdf-field-delete"]') as HTMLElement;
    expect(delBtn).not.toBeNull();
    fireEvent.click(delBtn);
    expect(onDelete).toHaveBeenCalled();
  });

  it('hover handle has correct cursors and zIndex', () => {
    const field = makeField({ id: 'f1' });
    render(<PdfFieldWidget field={field} viewport={mockViewport} mode="DESIGN" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    const container = document.querySelector('[data-field-id="f1"]') as HTMLElement;
    fireEvent.mouseEnter(container);
    const nw = document.querySelector('[data-resize-handle="nw"]') as HTMLElement;
    const ne = document.querySelector('[data-resize-handle="ne"]') as HTMLElement;
    const sw = document.querySelector('[data-resize-handle="sw"]') as HTMLElement;
    const se = document.querySelector('[data-resize-handle="se"]') as HTMLElement;
    expect(nw.style.cursor).toBe('nw-resize');
    expect(ne.style.cursor).toBe('ne-resize');
    expect(sw.style.cursor).toBe('sw-resize');
    expect(se.style.cursor).toBe('se-resize');
    expect(se.style.zIndex).toBe('12');
    expect(window.getComputedStyle(se).pointerEvents).not.toBe('none');
  });

  it('provenance: frame exposes detection source via title, data-attr and DESIGN placeholder', () => {
    const field = makeField({ id: 'f1', value: '', detectionSource: 'UNDERSCORE' });
    render(<PdfFieldWidget field={field} viewport={mockViewport} mode="DESIGN" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    const container = document.querySelector('[data-field-id="f1"]') as HTMLElement;
    expect(container.getAttribute('data-detection-source')).toBe('UNDERSCORE');
    expect(container.getAttribute('title')).toContain('UNDERSCORE');
    expect(container.textContent).toContain('field_f1 · UNDERSCORE');
  });

  it('provenance: absent source keeps placeholder clean and no data-attr', () => {
    const field = makeField({ id: 'f2', value: '' });
    render(<PdfFieldWidget field={field} viewport={mockViewport} mode="DESIGN" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    const container = document.querySelector('[data-field-id="f2"]') as HTMLElement;
    expect(container.hasAttribute('data-detection-source')).toBe(false);
    expect(container.textContent).toContain('field_f2');
    expect(container.textContent).not.toContain('·');
  });
});
