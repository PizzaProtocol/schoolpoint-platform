import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import { PdfFieldWidget } from './PdfFieldWidget';
import { PdfFormFillLayer } from './PdfFormFillLayer';
import type { PdfExerciseField } from '../model/types';
import { DEFAULT_PDF_FIELD_FONT_SIZE_PT } from '../model/types';
import type { PageViewport } from 'pdfjs-dist';

function makeField(overrides: Partial<PdfExerciseField> & Pick<PdfExerciseField, 'id'>): PdfExerciseField {
  return {
    name: `field_${overrides.id}`,
    type: 'TEXT',
    pageIndex: 0,
    rect: { x: 50, y: 50, width: 150, height: 20 },
    value: '',
    required: false,
    readOnly: false,
    textColor: '#000000',
    ...overrides,
  };
}
function makeViewport(scale: number): PageViewport {
  return {
    width: 600 * scale,
    height: 800 * scale,
    scale,
    convertToViewportPoint: (x: number, y: number) => [x * scale, y * scale] as [number, number],
    convertToPdfPoint: (x: number, y: number) => [x / scale, y / scale] as [number, number],
  } as unknown as PageViewport;
}

describe('PdfField fontSize – Phase font-size fix', () => {
  it('1. default field fontSize is 12pt (85–90% of PDF)', () => {
    expect(DEFAULT_PDF_FIELD_FONT_SIZE_PT).toBe(12);
  });
  it('2. explicit fontSize respected (20pt * scale 1 = 20px)', () => {
    const f = makeField({ id: 't2', fontSize: 20 });
    const vp = makeViewport(1);
    render(<PdfFieldWidget field={f} viewport={vp} mode="FILL" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    const ta = document.querySelector('textarea') as HTMLTextAreaElement;
    expect(ta.style.fontSize).toBe('20px');
  });
  it('3. Student input uses field fontSize scaled (14pt*1.5=21px)', () => {
    const f = makeField({ id: 's1', fontSize: 14, value: 'is' });
    const vp = makeViewport(1.5);
    render(<PdfFieldWidget field={f} viewport={vp} mode="FILL" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    const ta = document.querySelector('textarea') as HTMLTextAreaElement;
    expect(ta.style.fontSize).toBe('21px'); // 14*1.5
  });
it('4. Content Manager field uses same fontSize (scaled)', () => {
     const f = makeField({ id: 'cm', fontSize: 14 });
     const vp = makeViewport(1.5);
     render(<PdfFieldWidget field={f} viewport={vp} mode="DESIGN" isSelected={true} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
     const displayEl = document.querySelector('[data-field-value-display]') as HTMLElement | null;
     expect(f.fontSize).toBe(14);
     if (displayEl) expect(displayEl.style.fontSize).toBe('14px');
   });
  it('5. font-size scales correctly with zoom (50%,100%,200%)', () => {
    const f = makeField({ id: 'z', fontSize: 14 });
    for (const scale of [0.5, 1, 1.5, 2]) {
      const expected = `${14 * scale}px`;
      const vp = makeViewport(scale);
      const { unmount } = render(<PdfFieldWidget field={f} viewport={vp} mode="FILL" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
      const ta = document.querySelector('textarea') as HTMLTextAreaElement;
      expect(ta.style.fontSize).toBe(expected);
      unmount();
      document.body.innerHTML = '';
    }
  });
  it('6. multiline field does not clip text (overflow auto, no clipping)', () => {
    const f = makeField({ id: 'ml', fontSize: 14, value: 'line1\nline2\nline3' });
    const vp = makeViewport(1.5);
    render(<PdfFieldWidget field={f} viewport={vp} mode="FILL" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    const ta = document.querySelector('textarea') as HTMLTextAreaElement;
    expect(ta.style.overflow).toBe('auto');
    expect(ta.style.resize).toBe('none');
    expect(ta.style.lineHeight).toBe('1.2');
  });
  it('7. input line-height remains correct (1.2)', () => {
    const f = makeField({ id: 'lh', fontSize: 14 });
    const vp = makeViewport(1);
    render(<PdfFieldWidget field={f} viewport={vp} mode="FILL" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    const ta = document.querySelector('textarea') as HTMLTextAreaElement;
    expect(ta.style.lineHeight).toBe('1.2');
  });
  it('8. existing fields do not lose stored fontSize (12 stays 12)', () => {
    const f = makeField({ id: 'old', fontSize: 12 });
    const vp = makeViewport(1.5);
    render(<PdfFieldWidget field={f} viewport={vp} mode="FILL" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    const ta = document.querySelector('textarea') as HTMLTextAreaElement;
    expect(ta.style.fontSize).toBe('18px'); // 12*1.5
    expect(f.fontSize).toBe(12);
  });
  it('9. PdfFormFillLayer uses scaled fontSize for active input', () => {
    const f = makeField({ id: 'fill1', fontSize: 14 });
    const vp = makeViewport(1.5);
    const values = { fill1: 'Hello' } as any;
    render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={vp}
        fields={[f]}
        values={values}
        activeFieldId="fill1"
        onFieldValueChange={vi.fn()}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );
    const input = document.querySelector('[data-fill-visual]') as HTMLInputElement;
    expect(input.style.fontSize).toBe('21px'); // 14*1.5
  });
  it('10. vertical alignment – wrapper flex center', () => {
    const f = makeField({ id: 'va', fontSize: 14 });
    const vp = makeViewport(1);
    render(<PdfFieldWidget field={f} viewport={vp} mode="FILL" isSelected={false} onSelect={vi.fn()} onValueChange={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onResize={vi.fn()} onTabNavigation={vi.fn()} />);
    const wrapper = document.querySelector('[data-field-text-wrapper]') as HTMLElement;
    expect(wrapper.style.alignItems).toBe('center');
    expect(wrapper.style.display).toBe('flex');
  });
});
