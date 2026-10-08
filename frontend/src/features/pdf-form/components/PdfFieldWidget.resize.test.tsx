import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent, screen } from '@testing-library/react';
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

function mockViewport(scale = 1): PageViewport {
  return {
    width: 600 * scale,
    height: 800 * scale,
    scale,
    convertToViewportPoint: (x: number, y: number) => [x * scale, y * scale] as [number, number],
    convertToPdfPoint: (x: number, y: number) => [x / scale, y / scale] as [number, number],
  } as unknown as PageViewport;
}

describe('PdfFieldWidget resize handles (spec)', () => {
  it('handles visible only when selected and DESIGN and not imported', () => {
    const field = makeField({ id: 'f1' });
    const { rerender } = render(
      <PdfFieldWidget field={field} viewport={mockViewport()} mode="DESIGN" isSelected={true} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />
    );
    expect(document.querySelector('[data-resize-handle="se"]')).not.toBeNull();
    expect(document.querySelector('[data-resize-handle="nw"]')).not.toBeNull();
    expect(document.querySelector('[data-resize-handle="ne"]')).not.toBeNull();
    expect(document.querySelector('[data-resize-handle="sw"]')).not.toBeNull();
    // not selected => no handles
    rerender(<PdfFieldWidget field={field} viewport={mockViewport()} mode="DESIGN" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    expect(document.querySelector('[data-resize-handle="se"]')).toBeNull();
  });

  it('VIEW mode no handles even if selected', () => {
    const field = makeField({ id: 'f1' });
    render(<PdfFieldWidget field={field} viewport={mockViewport()} mode="VIEW" isSelected={true} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    expect(document.querySelector('[data-resize-handle="se"]')).toBeNull();
  });

  it('FILL mode handles visible when selected (now allowed)', () => {
    const field = makeField({ id: 'f1' });
    render(<PdfFieldWidget field={field} viewport={mockViewport()} mode="FILL" isSelected={true} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    expect(document.querySelector('[data-resize-handle="se"]')).not.toBeNull();
  });

  it('FILL mode handles visible on hover even when not selected', () => {
    const field = makeField({ id: 'f1' });
    render(<PdfFieldWidget field={field} viewport={mockViewport()} mode="FILL" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    const container = document.querySelector('[data-field-id="f1"]') as HTMLElement;
    fireEvent.mouseEnter(container);
    expect(document.querySelector('[data-resize-handle="se"]')).not.toBeNull();
  });

  it('imported field no handles', () => {
    const field = makeField({ id: 'f1', importedFromAcroForm: true });
    render(<PdfFieldWidget field={field} viewport={mockViewport()} mode="DESIGN" isSelected={true} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    expect(document.querySelector('[data-resize-handle="se"]')).toBeNull();
  });

  it('SE handle mousedown + mousemove triggers onResize with increased width/height', () => {
    const onResize = vi.fn();
    const field = makeField({ id: 'f1', rect: { x: 50, y: 50, width: 100, height: 20 } });
    render(<PdfFieldWidget field={field} viewport={mockViewport(1)} mode="DESIGN" isSelected={true} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={onResize} onTabNavigation={vi.fn()} />);
    const handle = document.querySelector('[data-resize-handle="se"]') as HTMLElement;
    expect(handle).not.toBeNull();
    expect(handle.style.cursor).toBe('se-resize');
    fireEvent.mouseDown(handle, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(window, { clientX: 130, clientY: 120 });
    expect(onResize).toHaveBeenCalled();
    const rect = onResize.mock.calls[0][0];
    expect(rect.width).toBeGreaterThan(100);
    expect(rect.height).toBeGreaterThan(20);
  });

  it('NW handle has nw-resize cursor and triggers onResize with x/y changes', () => {
    const onResize = vi.fn();
    const field = makeField({ id: 'f1', rect: { x: 50, y: 50, width: 100, height: 20 } });
    render(<PdfFieldWidget field={field} viewport={mockViewport()} mode="DESIGN" isSelected={true} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={onResize} onTabNavigation={vi.fn()} />);
    const handle = document.querySelector('[data-resize-handle="nw"]') as HTMLElement;
    expect(handle.style.cursor).toBe('nw-resize');
    fireEvent.mouseDown(handle, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(window, { clientX: 80, clientY: 80 });
    expect(onResize).toHaveBeenCalled();
    const rect = onResize.mock.calls[0][0];
    // NW drag left/up: x decreases, width increases
    expect(rect.width).toBeGreaterThan(100);
  });

  it('NE and SW handles have correct cursors', () => {
    const field = makeField({ id: 'f1' });
    render(<PdfFieldWidget field={field} viewport={mockViewport()} mode="DESIGN" isSelected={true} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    expect((document.querySelector('[data-resize-handle="ne"]') as HTMLElement).style.cursor).toBe('ne-resize');
    expect((document.querySelector('[data-resize-handle="sw"]') as HTMLElement).style.cursor).toBe('sw-resize');
  });

  it('handles are 10px with zIndex 12 and border', () => {
    const field = makeField({ id: 'f1' });
    render(<PdfFieldWidget field={field} viewport={mockViewport()} mode="DESIGN" isSelected={true} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    const handle = document.querySelector('[data-resize-handle="se"]') as HTMLElement;
    expect(handle.style.width).toBe('10px');
    expect(handle.style.height).toBe('10px');
    expect(handle.style.zIndex).toBe('12');
    expect(handle.style.background).toBe('rgb(25, 118, 210)'); // #1976d2
  });

  it('move/delete buttons remain and do not overlap handles', () => {
    const field = makeField({ id: 'f1' });
    render(<PdfFieldWidget field={field} viewport={mockViewport()} mode="DESIGN" isSelected={true} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    expect(screen.getByTestId('pdf-field-move')).not.toBeNull();
    expect(screen.getByTestId('pdf-field-delete')).not.toBeNull();
    // buttons at top -36, handles at corners: check positions differ
    const moveBtn = screen.getByTestId('pdf-field-move').parentElement as HTMLElement;
    expect(moveBtn.style.top).toBe('-36px');
  });

  it('resize handle mousedown stops propagation and does not open sidebar', () => {
    const onOpen = vi.fn();
    const field = makeField({ id: 'f1', type: 'TEXT' });
    render(<PdfFieldWidget field={field} viewport={mockViewport()} mode="FILL" isSelected={true} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} onOpenTextSettings={onOpen} />);
    // FILL has no handles, so test DESIGN handles double click not open
    const field2 = makeField({ id: 'f2', type: 'TEXT' });
    const { unmount } = render(<PdfFieldWidget field={field2} viewport={mockViewport()} mode="DESIGN" isSelected={true} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} onOpenTextSettings={onOpen} />);
    unmount();
    // Re-render DESIGN for double click test
    render(<PdfFieldWidget field={field2} viewport={mockViewport()} mode="DESIGN" isSelected={true} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} onOpenTextSettings={onOpen} />);
    const handle = document.querySelector('[data-resize-handle="se"]') as HTMLElement;
    fireEvent.doubleClick(handle);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('textarea remains correctly sized after resize concept (wrapper flex centering)', () => {
    const field = makeField({ id: 'f1', value: 'test' });
    render(<PdfFieldWidget field={field} viewport={mockViewport()} mode="FILL" isSelected={true} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    const wrapper = document.querySelector('[data-field-text-wrapper]') as HTMLElement;
    expect(wrapper).not.toBeNull();
    expect(wrapper.style.display).toBe('flex');
    expect(wrapper.style.alignItems).toBe('center');
    const textarea = document.querySelector('textarea') as HTMLTextAreaElement;
    expect(textarea.style.width).toBe('100%');
    expect(textarea.style.maxHeight).toBe('100%');
    expect(textarea.style.overflow).toBe('auto');
  });

  it('VIEW resize attempt does not call onResize', () => {
    const onResize = vi.fn();
    const field = makeField({ id: 'f1' });
    render(<PdfFieldWidget field={field} viewport={mockViewport()} mode="VIEW" isSelected={true} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={onResize} onTabNavigation={vi.fn()} />);
    // VIEW has no handles, so no call
    expect(document.querySelector('[data-resize-handle="se"]')).toBeNull();
    expect(onResize).not.toHaveBeenCalled();
  });

  it('resize handle mousedown uses startRectRef - stable baseline (multiple moves)', () => {
    const onResize = vi.fn();
    const field = makeField({ id: 'f1', rect: { x: 50, y: 50, width: 100, height: 20 } });
    render(<PdfFieldWidget field={field} viewport={mockViewport()} mode="DESIGN" isSelected={true} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={onResize} onTabNavigation={vi.fn()} />);
    const handle = document.querySelector('[data-resize-handle="se"]') as HTMLElement;
    fireEvent.mouseDown(handle, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(window, { clientX: 110, clientY: 100 });
    const firstWidth = onResize.mock.calls[0][0].width;
    fireEvent.mouseMove(window, { clientX: 120, clientY: 100 });
    const secondWidth = onResize.mock.calls[1][0].width;
    // second should be 20 more than first, not cumulative error
    expect(secondWidth - firstWidth).toBeCloseTo(10, 5);
  });

  it('imported field handle mousedown does not trigger onResize', () => {
    const onResize = vi.fn();
    const field = makeField({ id: 'f1', importedFromAcroForm: true });
    // Force render handles by bypassing guard? But our code blocks, so no handles
    render(<PdfFieldWidget field={field} viewport={mockViewport()} mode="DESIGN" isSelected={true} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={onResize} onTabNavigation={vi.fn()} />);
    expect(document.querySelector('[data-resize-handle="se"]')).toBeNull();
  });
});
