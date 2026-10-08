import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import { PdfFieldWidget } from './PdfFieldWidget';
import type { PdfExerciseField } from '../model/types';
import type { PageViewport } from 'pdfjs-dist';
import { editorReducer } from '../model/editorReducer';
import { INITIAL_STATE, type EditorState } from '../model/types';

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

describe('PdfFieldWidget typography (vertical centering)', () => {
  it('TEST 1: height 40 → wrapper flex center', () => {
    const f = makeField({ id: 't1', rect: { x: 10, y: 10, width: 100, height: 40 } });
    render(<PdfFieldWidget field={f} viewport={mockViewport()} mode="FILL" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    const w = document.querySelector('[data-field-text-wrapper]') as HTMLElement;
    expect(w.style.display).toBe('flex');
    expect(w.style.alignItems).toBe('center');
  });
  it('TEST 2: height 80 → vertical centered', () => {
    const f = makeField({ id: 't2', rect: { x: 10, y: 10, width: 100, height: 80 } });
    render(<PdfFieldWidget field={f} viewport={mockViewport()} mode="FILL" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    const w = document.querySelector('[data-field-text-wrapper]') as HTMLElement;
    expect(w.style.alignItems).toBe('center');
    const ta = document.querySelector('textarea') as HTMLTextAreaElement;
    expect(ta.style.maxHeight).toBe('100%');
  });
  it('TEST 3: height 120 → vertical centered', () => {
    const f = makeField({ id: 't3', rect: { x: 10, y: 10, width: 100, height: 120 } });
    render(<PdfFieldWidget field={f} viewport={mockViewport()} mode="FILL" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    expect((document.querySelector('[data-field-text-wrapper]') as HTMLElement).style.alignItems).toBe('center');
  });
  it('TEST 4: fontSize 18 remains after resize (reducer)', () => {
    const f = makeField({ id: 'fs', fontSize: 18, rect: { x: 10, y: 10, width: 50, height: 40 } });
    let s = { ...INITIAL_STATE, mode: 'FILL', fields: [f], pageDimensions: { 0: { width: 612, height: 792 } } } as unknown as EditorState;
    s = editorReducer(s, { type: 'RESIZE_FIELD', fieldId: 'fs', rect: { x: 10, y: 10, width: 80, height: 100 } });
    expect(s.fields[0].fontSize).toBe(18);
    // UI also shows 18px
    render(<PdfFieldWidget field={s.fields[0]} viewport={mockViewport()} mode="FILL" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    expect((document.querySelector('textarea') as HTMLTextAreaElement).style.fontSize).toBe('18px');
  });
  it('TEST 5: textColor unchanged after resize', () => {
    const f = makeField({ id: 'tc', textColor: '#ff0000', rect: { x: 10, y: 10, width: 50, height: 20 } });
    let s = { ...INITIAL_STATE, mode: 'FILL', fields: [f], pageDimensions: { 0: { width: 612, height: 792 } } } as unknown as EditorState;
    s = editorReducer(s, { type: 'RESIZE_FIELD', fieldId: 'tc', rect: { x: 10, y: 10, width: 100, height: 60 } });
    expect(s.fields[0].textColor).toBe('#ff0000');
  });
  it('TEST 6: value unchanged after resize', () => {
    const f = makeField({ id: 'val', value: 'Hello', rect: { x: 10, y: 10, width: 50, height: 20 } });
    let s = { ...INITIAL_STATE, mode: 'FILL', fields: [f], pageDimensions: { 0: { width: 612, height: 792 } } } as unknown as EditorState;
    s = editorReducer(s, { type: 'RESIZE_FIELD', fieldId: 'val', rect: { x: 10, y: 10, width: 100, height: 60 } });
    expect(s.fields[0].value).toBe('Hello');
  });
  it('TEST 7: empty field placeholder', () => {
    const f = makeField({ id: 'ph', value: '' });
    render(<PdfFieldWidget field={f} viewport={mockViewport()} mode="FILL" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    const ta = document.querySelector('textarea') as HTMLTextAreaElement;
    expect(ta.placeholder).toBe('Введите текст');
    expect(ta.style.fontSize).toBe('12px');
  });
  it('TEST 8: focus empty field placeholder disappears (not overlay)', () => {
    const f = makeField({ id: 'ph2', value: '' });
    render(<PdfFieldWidget field={f} viewport={mockViewport()} mode="FILL" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    const ta = document.querySelector('textarea') as HTMLTextAreaElement;
    ta.focus();
    expect(document.activeElement).toBe(ta);
    // placeholder attribute remains but browser hides it when focused/typed; ensure no separate span overlay
    expect(document.querySelector('[data-field-value-display]')).toBeNull();
    expect(ta.placeholder).toBe('Введите текст');
  });
  it('TEST 9: multiline text usable', () => {
    const f = makeField({ id: 'ml', value: 'Первая строка\nВторая строка\nТретья строка', rect: { x: 10, y: 10, width: 100, height: 80 } });
    render(<PdfFieldWidget field={f} viewport={mockViewport()} mode="FILL" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    const ta = document.querySelector('textarea') as HTMLTextAreaElement;
    expect(ta.value).toContain('Вторая строка');
    expect(ta.style.overflow).toBe('auto');
    // wrapper still centered
    expect((document.querySelector('[data-field-text-wrapper]') as HTMLElement).style.alignItems).toBe('center');
    // textarea should be selectable and not disabled
    ta.focus();
    expect(document.activeElement).toBe(ta);
    ta.setSelectionRange(0, 7);
    expect(ta.selectionStart).toBe(0);
  });
  it('TEST 10: INPUT (TEXT) vertically centered (same wrapper)', () => {
    const f = makeField({ id: 'inp', type: 'TEXT', value: '12345', rect: { x: 10, y: 10, width: 100, height: 60 } });
    render(<PdfFieldWidget field={f} viewport={mockViewport()} mode="FILL" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    const w = document.querySelector('[data-field-text-wrapper]') as HTMLElement;
    expect(w.style.alignItems).toBe('center');
  });
  it('non-FILL display also centered', () => {
    const f = makeField({ id: 'disp', value: 'Привет', rect: { x: 10, y: 10, width: 100, height: 60 } });
    render(<PdfFieldWidget field={f} viewport={mockViewport()} mode="DESIGN" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    const disp = document.querySelector('[data-field-value-display]') as HTMLElement;
    expect(disp.style.alignItems).toBe('center');
  });
  it('zoom 50% 100% 150% 200% wrapper remains flex', () => {
    for (const scale of [0.5, 1, 1.5, 2]) {
      const f = makeField({ id: `z${scale}`, rect: { x: 10, y: 10, width: 100, height: 60 } });
      const { unmount } = render(<PdfFieldWidget field={f} viewport={mockViewport(scale)} mode="FILL" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
      expect((document.querySelector('[data-field-text-wrapper]') as HTMLElement).style.alignItems).toBe('center');
      unmount();
      document.body.innerHTML = '';
    }
  });
});
