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
    rect: { x: 50, y: 50, width: 100, height: 20 },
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

describe('FILL hover resize regression (critical fix)', () => {
  it('TEST 1: FILL TEXT hover → 4 handles', () => {
    const f = makeField({ id: 't1' });
    render(<PdfFieldWidget field={f} viewport={mockViewport} mode="FILL" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    fireEvent.mouseEnter(document.querySelector('[data-field-id="t1"]') as HTMLElement);
    expect(document.querySelectorAll('[data-resize-handle]').length).toBe(4);
  });
  it('TEST 2: FILL INPUT (TEXT) hover → 4 handles', () => {
    const f = makeField({ id: 'inp', type: 'TEXT' });
    render(<PdfFieldWidget field={f} viewport={mockViewport} mode="FILL" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    fireEvent.mouseEnter(document.querySelector('[data-field-id="inp"]') as HTMLElement);
    expect(document.querySelectorAll('[data-resize-handle]').length).toBe(4);
  });
  it('TEST 3: FILL selected mouseLeave → handles remain', () => {
    const f = makeField({ id: 'sel' });
    render(<PdfFieldWidget field={f} viewport={mockViewport} mode="FILL" isSelected={true} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    expect(document.querySelector('[data-resize-handle="se"]')).not.toBeNull();
    fireEvent.mouseLeave(document.querySelector('[data-field-id="sel"]') as HTMLElement);
    expect(document.querySelector('[data-resize-handle="se"]')).not.toBeNull();
  });
  it('TEST 4: FILL SE handle mousemove → onResize', () => {
    const onResize = vi.fn();
    const f = makeField({ id: 'se' });
    render(<PdfFieldWidget field={f} viewport={mockViewport} mode="FILL" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={onResize} onTabNavigation={vi.fn()} />);
    fireEvent.mouseEnter(document.querySelector('[data-field-id="se"]') as HTMLElement);
    const h = document.querySelector('[data-resize-handle="se"]') as HTMLElement;
    fireEvent.mouseDown(h, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(window, { clientX: 130, clientY: 120 });
    expect(onResize).toHaveBeenCalled();
  });
  it('TEST 10: FILL imported hover → 0 handles', () => {
    const f = makeField({ id: 'imp', importedFromAcroForm: true });
    render(<PdfFieldWidget field={f} viewport={mockViewport} mode="FILL" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    fireEvent.mouseEnter(document.querySelector('[data-field-id="imp"]') as HTMLElement);
    expect(document.querySelector('[data-resize-handle]')).toBeNull();
  });
  it('TEST 11: VIEW hover → 0 handles', () => {
    const f = makeField({ id: 'view' });
    render(<PdfFieldWidget field={f} viewport={mockViewport} mode="VIEW" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    fireEvent.mouseEnter(document.querySelector('[data-field-id="view"]') as HTMLElement);
    expect(document.querySelector('[data-resize-handle]')).toBeNull();
  });
  it('TEST 12: DESIGN hover → 4 handles', () => {
    const f = makeField({ id: 'des' });
    render(<PdfFieldWidget field={f} viewport={mockViewport} mode="DESIGN" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    fireEvent.mouseEnter(document.querySelector('[data-field-id="des"]') as HTMLElement);
    expect(document.querySelectorAll('[data-resize-handle]').length).toBe(4);
  });
  it('TEST 13: FILL field has pointer-events auto', () => {
    const f = makeField({ id: 'fill' });
    render(<PdfFieldWidget field={f} viewport={mockViewport} mode="FILL" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    const field = document.querySelector('[data-field-id="fill"]') as HTMLElement;
    expect(field?.style.pointerEvents).toBe('auto');
  });
  it('TEST 14: VIEW field does not have pointer-events auto', () => {
    const f = makeField({ id: 'view' });
    render(<PdfFieldWidget field={f} viewport={mockViewport} mode="VIEW" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    const field = document.querySelector('[data-field-id="view"]') as HTMLElement;
    expect(field?.style.pointerEvents).toBe('');
  });
});
