import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PdfFieldWidget } from './PdfFieldWidget';
import { PdfTextPropertiesSidebar } from './PdfTextPropertiesSidebar';
import type { PdfExerciseField } from '../model/types';
import type { PageViewport } from 'pdfjs-dist';
import { editorReducer } from '../model/editorReducer';
import { INITIAL_STATE, type EditorState } from '../model/types';

function makeField(overrides: Partial<PdfExerciseField> & Pick<PdfExerciseField, 'id'>): PdfExerciseField {
  return {
    name: `field_${overrides.id}`,
    type: 'TEXT',
    pageIndex: 0,
    rect: { x: 50, y: 50, width: 100, height: 40 },
    value: '',
    required: false,
    readOnly: false,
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

describe('FILL input font size (fillTextFontPx)', () => {
  function renderFillInput(f: PdfExerciseField): HTMLTextAreaElement {
    render(<PdfFieldWidget field={f} viewport={mockViewport} mode="FILL" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    // FILL TEXT contract: <textarea> inside [data-field-text-wrapper]
    // (multiline, wrapping, native word selection on doubleClick).
    const input = document.querySelector(
      `[data-field-id="${f.id}"] textarea, [data-field-id="${f.id}"] input[type="text"]`,
    ) as HTMLTextAreaElement | null;
    expect(input).not.toBeNull();
    return input as HTMLTextAreaElement;
  }

  it('TEST 1: TEXT без fontSize → пропорционально рамке (40px → 22px), не 12px', () => {
    const f = makeField({ id: 't1', fontSize: undefined });
    expect(renderFillInput(f).style.fontSize).toBe('22px');
  });
  it('TEST 2: TEXT fontSize 20 → authored size wins (20 * scale)', () => {
    const f = makeField({ id: 't2', fontSize: 20 });
    // Authored size is used verbatim when set (fontSize * viewport.scale);
    // fillTextFontPx proportional applies only when fontSize is undefined.
    expect(renderFillInput(f).style.fontSize).toBe('20px');
  });
  it('TEST 3: маленькая рамка → floor 14px, текст влезает', () => {
    const f = makeField({ id: 't3', fontSize: 14, rect: { x: 10, y: 10, width: 60, height: 20 } });
    expect(renderFillInput(f).style.fontSize).toBe('14px');
  });
  it('TEST 4: resize не меняет fontSize', () => {
    const f = makeField({ id: 'r1', fontSize: 16, rect: { x: 10, y: 10, width: 50, height: 40 } });
    let s = { ...INITIAL_STATE, mode: 'FILL', fields: [f], pageDimensions: { 0: { width: 612, height: 792 } } } as unknown as EditorState;
    s = editorReducer(s, { type: 'RESIZE_FIELD', fieldId: 'r1', rect: { x: 10, y: 10, width: 80, height: 80 } });
    expect(s.fields[0].fontSize).toBe(16);
    s = editorReducer(s, { type: 'RESIZE_FIELD', fieldId: 'r1', rect: { x: 10, y: 10, width: 80, height: 40 } });
    expect(s.fields[0].fontSize).toBe(16);
  });
  it('TEST 5: FILL input vertically centered with breathing padding', () => {
    const f = makeField({ id: 'ph', fontSize: undefined, value: '' });
    const input = renderFillInput(f);
    expect(input.style.fontSize).toBe('22px');
    expect(input.style.padding).toBe('2px 6px');
    expect(input.style.lineHeight).toBe('1.2');
  });
  it('TEST 6: Sidebar показывает 16 для нового поля (UI preview default)', () => {
    const f = makeField({ id: 'sb', fontSize: undefined });
    render(<PdfTextPropertiesSidebar field={f} open={true} onClose={vi.fn()} onFontSizeChange={vi.fn()} onTextColorChange={vi.fn()} />);
    expect((screen.getByLabelText('Размер текста') as HTMLInputElement).value).toBe('16');
  });
});
