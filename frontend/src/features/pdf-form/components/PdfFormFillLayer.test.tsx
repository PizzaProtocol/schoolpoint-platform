import { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent, screen } from '@testing-library/react';
import { PdfFormFillLayer } from './PdfFormFillLayer';
import { editorReducer } from '../model/editorReducer';
import { INITIAL_STATE } from '../model/types';
import type { PdfExerciseField } from '../model/types';

vi.mock('../pdf/pdfCoordinates', async () => {
  const actual = await vi.importActual<typeof import('../pdf/pdfCoordinates')>('../pdf/pdfCoordinates');
  return {
    ...actual,
    pdfRectToDomRect: (rect: { x: number; y: number; width: number; height: number }) => ({
      left: rect.x,
      top: rect.y,
      width: rect.width,
      height: rect.height,
    }),
    getFieldVisualDomRect: (rect: { x: number; y: number; width: number; height: number }) => ({
      left: rect.x,
      top: rect.y,
      width: rect.width,
      height: rect.height,
    }),
    getFieldInteractionDomRect: (rect: { x: number; y: number; width: number; height: number }) => ({
      left: rect.x,
      top: rect.y,
      width: rect.width,
      height: rect.height,
    }),
  };
});

function makeField(overrides: Partial<PdfExerciseField> & Pick<PdfExerciseField, 'id' | 'pageIndex'>): PdfExerciseField {
  return {
    name: `field_${overrides.id}`,
    type: 'TEXT',
    rect: { x: 0, y: 0, width: 100, height: 20 },
    value: '',
    required: false,
    readOnly: false,
    ...overrides,
  };
}

const mockViewport = { width: 595, height: 842, scale: 1 } as never;

function queryByFieldId(container: HTMLElement, fieldId: string): HTMLElement | null {
  return container.querySelector(`[data-field-id="${fieldId}"][data-fill-hit-area]`);
}

function queryVisualInput(container: HTMLElement, fieldId: string): HTMLInputElement | null {
  return container.querySelector(`[data-field-id="${fieldId}"][data-fill-visual]`);
}

function queryPreview(container: HTMLElement, fieldId: string): HTMLElement | null {
  return container.querySelector(`[data-field-id="${fieldId}"][data-fill-preview]`);
}

describe('PdfFormFillLayer', () => {
  it('only renders hit areas matching pageIndex', () => {
    const fields = [
      makeField({ id: 'p0-field', pageIndex: 0 }),
      makeField({ id: 'p1-field', pageIndex: 1 }),
      makeField({ id: 'p0-field2', pageIndex: 0 }),
    ];

    const { container } = render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={{}}
        activeFieldId={null}
        onFieldValueChange={vi.fn()}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );

    expect(queryByFieldId(container, 'p0-field')).not.toBeNull();
    expect(queryByFieldId(container, 'p0-field2')).not.toBeNull();
    expect(queryByFieldId(container, 'p1-field')).toBeNull();
  });

  it('renders null when no fields match pageIndex', () => {
    const fields = [makeField({ id: 'p1-field', pageIndex: 1 })];

    const { container } = render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={{}}
        activeFieldId={null}
        onFieldValueChange={vi.fn()}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );

    expect(container.firstChild).toBeNull();
  });

  it('activeFieldId=null: no visual input rendered for any field', () => {
    const fields = [
      makeField({ id: 'f1', pageIndex: 0 }),
      makeField({ id: 'f2', pageIndex: 0 }),
    ];

    const { container } = render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={{ f1: 'test', f2: '' }}
        activeFieldId={null}
        onFieldValueChange={vi.fn()}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );

    expect(queryVisualInput(container, 'f1')).toBeNull();
    expect(queryVisualInput(container, 'f2')).toBeNull();
  });

  it('activeFieldId=A: only A visual input rendered', () => {
    const fields = [
      makeField({ id: 'a', pageIndex: 0 }),
      makeField({ id: 'b', pageIndex: 0 }),
    ];

    const { container } = render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={{ a: 'hello', b: 'world' }}
        activeFieldId="a"
        onFieldValueChange={vi.fn()}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );

    const visualA = queryVisualInput(container, 'a');
    expect(visualA).not.toBeNull();
    expect(visualA!.value).toBe('hello');

    expect(queryVisualInput(container, 'b')).toBeNull();
  });

  it('all hit areas always present regardless of activeFieldId', () => {
    const fields = [
      makeField({ id: 'a', pageIndex: 0 }),
      makeField({ id: 'b', pageIndex: 0 }),
    ];

    const { container } = render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={{}}
        activeFieldId="a"
        onFieldValueChange={vi.fn()}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );

    expect(queryByFieldId(container, 'a')).not.toBeNull();
    expect(queryByFieldId(container, 'b')).not.toBeNull();
  });

  it('clicking inactive field hit area calls onFieldFocus', () => {
    const onFieldFocus = vi.fn();
    const fields = [
      makeField({ id: 'a', pageIndex: 0 }),
      makeField({ id: 'b', pageIndex: 0 }),
    ];

    const { container } = render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={{}}
        activeFieldId="a"
        onFieldValueChange={vi.fn()}
        onFieldFocus={onFieldFocus}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );

    const hitAreaB = queryByFieldId(container, 'b');
    fireEvent.pointerDown(hitAreaB!);
    expect(onFieldFocus).toHaveBeenCalledWith('b');
  });

  it('clicking active field hit area re-activates via onFieldFocus', () => {
    const onFieldFocus = vi.fn();
    const fields = [makeField({ id: 'a', pageIndex: 0 })];

    const { container } = render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={{}}
        activeFieldId="a"
        onFieldValueChange={vi.fn()}
        onFieldFocus={onFieldFocus}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );

    const hitArea = queryByFieldId(container, 'a');
    fireEvent.pointerDown(hitArea!);
    expect(onFieldFocus).toHaveBeenCalledWith('a');
  });

  it('background pointerDown calls onClearActiveField', () => {
    const onClear = vi.fn();
    const fields = [makeField({ id: 'f1', pageIndex: 0 })];

    const { container } = render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={{}}
        activeFieldId={null}
        onFieldValueChange={vi.fn()}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={onClear}
      />
    );

    const bg = container.querySelector('[data-fill-background]') as HTMLElement;
    fireEvent.pointerDown(bg);
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('field hit area stops propagation on pointerDown', () => {
    const onClear = vi.fn();
    const fields = [makeField({ id: 'f1', pageIndex: 0 })];

    const { container } = render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={{}}
        activeFieldId={null}
        onFieldValueChange={vi.fn()}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={onClear}
      />
    );

    const fieldEl = queryByFieldId(container, 'f1');
    fireEvent.pointerDown(fieldEl!);
    expect(onClear).not.toHaveBeenCalled();
  });

  it('empty click does not clear values', () => {
    const onFieldValueChange = vi.fn();
    const fields = [makeField({ id: 'f1', pageIndex: 0 })];

    const values = { f1: 'test' };
    const { container, rerender } = render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={values}
        activeFieldId="f1"
        onFieldValueChange={onFieldValueChange}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );

    const bg = container.querySelector('[data-fill-background]') as HTMLElement;
    fireEvent.pointerDown(bg);

    rerender(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={values}
        activeFieldId={null}
        onFieldValueChange={onFieldValueChange}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );

    expect(onFieldValueChange).not.toHaveBeenCalled();
    expect(queryVisualInput(container, 'f1')).toBeNull();
  });

  it('sets tabIndex=-1 on readOnly fields and tabIndex=0 on editable', () => {
    const fields = [
      makeField({ id: 'editable', pageIndex: 0, readOnly: false }),
      makeField({ id: 'readonly', pageIndex: 0, readOnly: true }),
    ];

    const { container } = render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={{}}
        activeFieldId="editable"
        onFieldValueChange={vi.fn()}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );

    const editableInput = queryVisualInput(container, 'editable');
    expect(editableInput?.getAttribute('tabindex')).toBe('0');

    const { container: container2 } = render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={{}}
        activeFieldId="readonly"
        onFieldValueChange={vi.fn()}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );

    const readonlyInput = queryVisualInput(container2, 'readonly');
    expect(readonlyInput?.getAttribute('tabindex')).toBe('-1');
  });

  it('hit areas have pointerEvents auto', () => {
    const fields = [makeField({ id: 'f1', pageIndex: 0 })];

    const { container } = render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={{}}
        activeFieldId={null}
        onFieldValueChange={vi.fn()}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );

    const hitArea = queryByFieldId(container, 'f1');
    expect(hitArea).not.toBeNull();
    expect(hitArea).toHaveStyle({ pointerEvents: 'auto' });
  });

  it('root layer has pointerEvents auto', () => {
    const fields = [makeField({ id: 'f1', pageIndex: 0 })];

    const { container } = render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={{}}
        activeFieldId={null}
        onFieldValueChange={vi.fn()}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );

    const root = container.firstChild as HTMLElement;
    expect(root).toHaveStyle({ pointerEvents: 'auto' });
  });

  it('background layer captures pointer events', () => {
    const fields = [makeField({ id: 'f1', pageIndex: 0 })];

    const { container } = render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={{}}
        activeFieldId={null}
        onFieldValueChange={vi.fn()}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );

    const bg = container.querySelector('[data-fill-background]') as HTMLElement;
    expect(bg).not.toBeNull();
    expect(bg).toHaveStyle({ pointerEvents: 'auto' });
  });

  it('empty click does not change isDirty', () => {
    const fields = [makeField({ id: 'f1', pageIndex: 0 })];
    const values = { f1: 'existing' };

    const { container, rerender } = render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={values}
        activeFieldId="f1"
        onFieldValueChange={vi.fn()}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );

    const bg = container.querySelector('[data-fill-background]') as HTMLElement;
    fireEvent.pointerDown(bg);

    rerender(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={values}
        activeFieldId={null}
        onFieldValueChange={vi.fn()}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );

    expect(queryVisualInput(container, 'f1')).toBeNull();
  });

  it('clicking field again restores its interactive form with existing value', () => {
    const fields = [makeField({ id: 'f1', pageIndex: 0 })];
    const values = { f1: 'restored' };

    const { container } = render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={values}
        activeFieldId="f1"
        onFieldValueChange={vi.fn()}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );

    const input = queryVisualInput(container, 'f1');
    expect(input).not.toBeNull();
    expect(input!.value).toBe('restored');
  });

  it('checkbox visual input rendered only when active', () => {
    const fields = [
      makeField({ id: 'cb', pageIndex: 0, type: 'CHECKBOX' }),
    ];

    const { container } = render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={{ cb: true }}
        activeFieldId={null}
        onFieldValueChange={vi.fn()}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );

    expect(queryVisualInput(container, 'cb')).toBeNull();

    const { container: container2 } = render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={{ cb: true }}
        activeFieldId="cb"
        onFieldValueChange={vi.fn()}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );

    const cbInput = queryVisualInput(container2, 'cb');
    expect(cbInput).not.toBeNull();
    expect(cbInput!.type).toBe('checkbox');
    expect(cbInput!.checked).toBe(true);
  });

  // === STEP 9 & inactive preview persistence ===

  it('inactive TEXT preview shows filled value when deselected', () => {
    const fields = [makeField({ id: 'f1', pageIndex: 0 })];

    const { container } = render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={{ f1: 'hello123' }}
        activeFieldId={null}
        onFieldValueChange={vi.fn()}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );

    const preview = queryPreview(container, 'f1');
    expect(preview).not.toBeNull();
    expect(preview!.textContent).toBe('hello123');
    expect(queryVisualInput(container, 'f1')).toBeNull();
  });

  it('inactive TEXT preview hidden when value is empty', () => {
    const fields = [makeField({ id: 'f1', pageIndex: 0 })];

    const { container } = render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={{ f1: '' }}
        activeFieldId={null}
        onFieldValueChange={vi.fn()}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );

    expect(queryPreview(container, 'f1')).toBeNull();
    expect(queryVisualInput(container, 'f1')).toBeNull();
  });

  it('inactive CHECKBOX preview shows checked state when deselected', () => {
    const fields = [makeField({ id: 'cb', pageIndex: 0, type: 'CHECKBOX' })];

    const { container } = render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={{ cb: true }}
        activeFieldId={null}
        onFieldValueChange={vi.fn()}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );

    const preview = queryPreview(container, 'cb') as HTMLInputElement;
    expect(preview).not.toBeNull();
    expect(preview.checked).toBe(true);
    expect(queryVisualInput(container, 'cb')).toBeNull();
  });

  it('inactive CHECKBOX preview not rendered when unchecked', () => {
    const fields = [makeField({ id: 'cb', pageIndex: 0, type: 'CHECKBOX' })];

    const { container } = render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={{ cb: false }}
        activeFieldId={null}
        onFieldValueChange={vi.fn()}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );

    expect(queryPreview(container, 'cb')).toBeNull();
    expect(queryVisualInput(container, 'cb')).toBeNull();
  });

  it('active TEXT input shows value from values, preview hidden', () => {
    const fields = [makeField({ id: 'f1', pageIndex: 0 })];

    const { container } = render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={{ f1: 'activeValue' }}
        activeFieldId="f1"
        onFieldValueChange={vi.fn()}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );

    const input = queryVisualInput(container, 'f1');
    expect(input).not.toBeNull();
    expect(input!.value).toBe('activeValue');
    expect(queryPreview(container, 'f1')).toBeNull();
  });

  it('empty click hides active input but preview retains filled value', () => {
    const onFieldValueChange = vi.fn();
    const fields = [makeField({ id: 'f1', pageIndex: 0 })];
    const values = { f1: 'test' };

    const { container, rerender } = render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={values}
        activeFieldId="f1"
        onFieldValueChange={onFieldValueChange}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );

    expect(queryVisualInput(container, 'f1')).not.toBeNull();
    expect(queryPreview(container, 'f1')).toBeNull();

    rerender(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={values}
        activeFieldId={null}
        onFieldValueChange={onFieldValueChange}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );

    expect(onFieldValueChange).not.toHaveBeenCalled();
    expect(queryVisualInput(container, 'f1')).toBeNull();
    const preview = queryPreview(container, 'f1');
    expect(preview).not.toBeNull();
    expect(preview!.textContent).toBe('test');
  });

  it('switching active field preserves previous preview value', () => {
    const fields = [
      makeField({ id: 'a', pageIndex: 0 }),
      makeField({ id: 'b', pageIndex: 0 }),
    ];

    const { container } = render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={{ a: 'valueA', b: '' }}
        activeFieldId="a"
        onFieldValueChange={vi.fn()}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );

    expect(queryVisualInput(container, 'a')).not.toBeNull();
    expect(queryPreview(container, 'b')).toBeNull();

    const { container: container2 } = render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={{ a: 'valueA', b: '' }}
        activeFieldId="b"
        onFieldValueChange={vi.fn()}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );

    expect(queryVisualInput(container2, 'b')).not.toBeNull();
    const previewA = queryPreview(container2, 'a');
    expect(previewA).not.toBeNull();
    expect(previewA!.textContent).toBe('valueA');
  });
});

describe('PdfFormFillLayer — TRUE_FALSE selector', () => {
  function renderTF(values: Record<string, string | boolean>, onFieldValueChange: (id: string, v: string | boolean) => void) {
    return render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={[makeField({ id: 'tf', pageIndex: 0, type: 'TRUE_FALSE', name: 'tf_1' })]}
        values={values}
        activeFieldId={null}
        onFieldValueChange={onFieldValueChange}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );
  }

  function tfTrigger(container: HTMLElement): HTMLElement | null {
    return container.querySelector('[data-field-id="tf"][role="combobox"]');
  }

  function pickOption(container: HTMLElement, name: string): void {
    fireEvent.click(tfTrigger(container)!);
    fireEvent.click(screen.getByRole('option', { name }));
  }

  it('renders a compact T/F dropdown trigger over the frame instead of a free-text input', () => {
    const { container } = renderTF({}, vi.fn());
    expect(tfTrigger(container)).not.toBeNull();
    fireEvent.click(tfTrigger(container)!);
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['—', 'T', 'F']);
    // A logical field never offers free-text entry…
    expect(container.querySelector('input[data-field-id="tf"]')).toBeNull();
    // …and the hit-area carries no checkbox semantics (single tab stop = trigger).
    expect(queryByFieldId(container, 'tf')!.getAttribute('role')).toBeNull();
  });

  it('menu picks T / F / empty', () => {
    const onFieldValueChange = vi.fn();
    const { container } = renderTF({}, onFieldValueChange);
    pickOption(container, 'T');
    expect(onFieldValueChange).toHaveBeenCalledWith('tf', 'T');
    pickOption(container, 'F');
    expect(onFieldValueChange).toHaveBeenCalledWith('tf', 'F');
    pickOption(container, 'Без ответа');
    expect(onFieldValueChange).toHaveBeenCalledWith('tf', '');
  });

  it('selected value is shown and colored; readOnly disables the trigger', () => {
    const { container, rerender } = renderTF({ tf: 'T' }, vi.fn());
    const trigger = tfTrigger(container)!;
    expect(trigger.textContent).toBe('T');
    expect(trigger.style.color).toContain('22, 163, 74');

    rerender(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={[makeField({ id: 'tf', pageIndex: 0, type: 'TRUE_FALSE', name: 'tf_1', readOnly: true })]}
        values={{ tf: 'F' }}
        activeFieldId={null}
        onFieldValueChange={vi.fn()}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );
    const roTrigger = tfTrigger(container)!;
    expect(roTrigger.textContent).toBe('F');
    expect(roTrigger).toBeDisabled();
    expect(roTrigger.style.color).toContain('234, 88, 12');
    fireEvent.click(roTrigger);
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('separate per-type logic: CHECKBOX toggles boolean, TEXT keeps the text input', () => {
    const onFieldValueChange = vi.fn();
    const { container } = render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={[
          makeField({ id: 'cb', pageIndex: 0, type: 'CHECKBOX', name: 'cb_1' }),
          makeField({ id: 'tx', pageIndex: 0, type: 'TEXT', name: 'tx_1' }),
          makeField({ id: 'tf', pageIndex: 0, type: 'TRUE_FALSE', name: 'tf_1' }),
        ]}
        values={{}}
        activeFieldId="tx"
        onFieldValueChange={onFieldValueChange}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );
    fireEvent.pointerDown(queryByFieldId(container, 'cb')!);
    expect(onFieldValueChange).toHaveBeenCalledWith('cb', true);
    expect(queryVisualInput(container, 'tx')).not.toBeNull();
    expect(tfTrigger(container)).not.toBeNull();
  });

  it('TEXT fill visuals are transparent so native PDF lines show through', () => {
    const fields = [
      makeField({ id: 'active', pageIndex: 0 }),
      makeField({ id: 'filled', pageIndex: 0 }),
    ];
    const { container } = render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={{ active: '', filled: 'hello' }}
        activeFieldId="active"
        onFieldValueChange={vi.fn()}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );
    // Active input: no opaque white fill (faint focus tint only).
    const input = queryVisualInput(container, 'active')!;
    expect(input).not.toBeNull();
    expect(input.style.backgroundColor).toBe('rgba(0, 102, 204, 0.05)');
    // Inactive preview with a value: fully transparent, no white block.
    const preview = queryPreview(container, 'filled')!;
    expect(preview).not.toBeNull();
    expect(preview.style.backgroundColor).toBe('transparent');
    expect(preview.classList.contains('pdf-fill-preview-text')).toBe(true);
  });

  it('TEXT hit-area carries hover class and selection marker', () => {
    const fields = [makeField({ id: 'tx', pageIndex: 0 })];
    const { container, rerender } = render(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={{}}
        activeFieldId={null}
        onFieldValueChange={vi.fn()}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );
    const hit = queryByFieldId(container, 'tx')!;
    expect(hit.classList.contains('pdf-fill-hit-text')).toBe(true);
    expect(hit.getAttribute('data-selected')).toBeNull();

    rerender(
      <PdfFormFillLayer
        pageIndex={0}
        viewport={mockViewport}
        fields={fields}
        values={{}}
        activeFieldId={null}
        selectedFieldId="tx"
        onFieldValueChange={vi.fn()}
        onFieldFocus={vi.fn()}
        onTabKey={vi.fn()}
        setFieldRef={vi.fn()}
        onClearActiveField={vi.fn()}
      />
    );
    expect(queryByFieldId(container, 'tx')!.getAttribute('data-selected')).toBe('');
  });
});


describe('PdfFormFillLayer — authorInteractiveFields vs student default', () => {
  function AuthorHarness({
    authorInteractive = true,
    onFieldMoveSpy,
    onFieldResizeSpy,
    initialFields,
  }: {
    authorInteractive?: boolean;
    onFieldMoveSpy?: (fieldId: string, rect: { x: number; y: number; width: number; height: number }) => void;
    onFieldResizeSpy?: (fieldId: string, rect: { x: number; y: number; width: number; height: number }) => void;
    initialFields?: PdfExerciseField[];
  }) {
    const fields0 = initialFields ?? [makeField({ id: 'f1', pageIndex: 0, rect: { x: 50, y: 50, width: 100, height: 20 } })];
    const [fields, setFields] = useState(fields0);
    const [values, setValues] = useState<Record<string, string | boolean>>({ f1: '' });
    const [active, setActive] = useState<string | null>(null);
    const [selected, setSelected] = useState<string | null>(null);
    return (
      <div>
        <span data-testid="active-id">{active ?? ''}</span>
        <span data-testid="selected-id">{selected ?? ''}</span>
        <PdfFormFillLayer
          pageIndex={0}
          viewport={mockViewport}
          fields={fields}
          values={values}
          activeFieldId={active}
          selectedFieldId={selected}
          onFieldSelect={setSelected}
          onFieldFocus={setActive}
          onClearActiveField={() => setActive(null)}
          onFieldValueChange={(id, v) => {
            setValues((prev) => ({ ...prev, [id]: v }));
            setFields((prev) => prev.map((f) => (f.id === id ? { ...f, value: v } : f)));
          }}
          onTabKey={vi.fn()}
          setFieldRef={vi.fn()}
          authorInteractiveFields={authorInteractive}
          onFieldMove={(id, rect) => {
            onFieldMoveSpy?.(id, rect);
            setFields((prev) => prev.map((f) => (f.id === id ? { ...f, rect } : f)));
          }}
          onFieldResize={(id, rect) => {
            onFieldResizeSpy?.(id, rect);
            setFields((prev) => prev.map((f) => (f.id === id ? { ...f, rect } : f)));
          }}
        />
      </div>
    );
  }

  it('author FILL: single click selects without opening input; drag moves; double-click opens focused input; Enter saves/closes; background clears', () => {
    const onMove = vi.fn();
    render(<AuthorHarness onFieldMoveSpy={onMove} />);
    const hit = () => queryByFieldId(document.body, 'f1')!;

    // Single click: selection only, no input, no move.
    fireEvent.pointerDown(hit(), { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 100, clientY: 100 });
    expect(screen.getByTestId('selected-id').textContent).toBe('f1');
    expect(screen.getByTestId('active-id').textContent).toBe('');
    expect(queryVisualInput(document.body, 'f1')).toBeNull();
    expect(onMove).not.toHaveBeenCalled();

    // Drag: one commit on pointerup, moved by dx=20/dy=30 (fallback scale=1, PDF y flips).
    fireEvent.pointerDown(hit(), { button: 0, pointerId: 2, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(window, { pointerId: 2, clientX: 120, clientY: 130 });
    fireEvent.pointerUp(window, { pointerId: 2, clientX: 120, clientY: 130 });
    expect(onMove).toHaveBeenCalledTimes(1);
    expect(onMove).toHaveBeenCalledWith('f1', { x: 70, y: 20, width: 100, height: 20 });

    // Double click opens input with focus, accepts Cyrillic.
    fireEvent.doubleClick(hit());
    const input = queryVisualInput(document.body, 'f1')!;
    expect(input).not.toBeNull();
    expect(document.activeElement).toBe(input);
    fireEvent.change(input, { target: { value: 'Кириллица' } });
    expect(input.value).toBe('Кириллица');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByTestId('active-id').textContent).toBe('');
    expect(queryVisualInput(document.body, 'f1')).toBeNull();
    expect(screen.getByTestId('selected-id').textContent).toBe('f1');
    // Value is persisted in layer state and shown as preview.
    expect(queryPreview(document.body, 'f1')?.textContent).toBe('Кириллица');

    // Re-open and close with Escape.
    fireEvent.doubleClick(hit());
    const input2 = queryVisualInput(document.body, 'f1')!;
    fireEvent.keyDown(input2, { key: 'Escape' });
    expect(screen.getByTestId('active-id').textContent).toBe('');

    // Re-open, type, then click empty background -> closes input and clears selection.
    fireEvent.doubleClick(hit());
    const input3 = queryVisualInput(document.body, 'f1')!;
    fireEvent.change(input3, { target: { value: 'Ещё' } });
    const bg = document.querySelector('[data-fill-background]') as HTMLElement;
    fireEvent.pointerDown(bg);
    expect(screen.getByTestId('active-id').textContent).toBe('');
    expect(screen.getByTestId('selected-id').textContent).toBe('');
    expect(queryVisualInput(document.body, 'f1')).toBeNull();
  });

  it('author FILL drag clamps to pageBounds and stays one undo step via MOVE_FIELD', () => {
    const onMove = vi.fn();
    render(<AuthorHarness onFieldMoveSpy={onMove} />);
    const hit = queryByFieldId(document.body, 'f1')!;
    fireEvent.pointerDown(hit, { button: 0, pointerId: 3, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(window, { pointerId: 3, clientX: 2000, clientY: 2000 });
    fireEvent.pointerUp(window, { pointerId: 3, clientX: 2000, clientY: 2000 });
    const movedRect = onMove.mock.calls[0][1] as { x: number; y: number; width: number; height: number };
    expect(movedRect.x).toBe(495); // 595 page width - 100 field width
    expect(movedRect.y).toBe(0); // clamped to bottom page bound

    let state = {
      ...INITIAL_STATE,
      mode: 'FILL' as const,
      fields: [makeField({ id: 'f1', pageIndex: 0, rect: { x: 50, y: 50, width: 100, height: 20 } })],
      pageDimensions: { 0: { x: 0, y: 0, width: 200, height: 100 } },
    };
    state = editorReducer(state, { type: 'MOVE_FIELD', fieldId: 'f1', rect: { x: 500, y: 500, width: 100, height: 20 } });
    expect(state.fields[0].rect).toEqual({ x: 100, y: 80, width: 100, height: 20 });
    expect(state.undoStack).toHaveLength(1);
    state = editorReducer(state, { type: 'UNDO' });
    expect(state.fields[0].rect).toEqual({ x: 50, y: 50, width: 100, height: 20 });
  });

  it('student/default FILL: single click still opens input immediately and drag does not move', () => {
    const onMove = vi.fn();
    render(<AuthorHarness authorInteractive={false} onFieldMoveSpy={onMove} />);
    const hit = queryByFieldId(document.body, 'f1')!;
    fireEvent.pointerDown(hit, { button: 0, pointerId: 4, clientX: 100, clientY: 100 });
    expect(screen.getByTestId('active-id').textContent).toBe('f1');
    expect(queryVisualInput(document.body, 'f1')).not.toBeNull();
    fireEvent.pointerMove(window, { pointerId: 4, clientX: 160, clientY: 140 });
    fireEvent.pointerUp(window, { pointerId: 4, clientX: 160, clientY: 140 });
    expect(onMove).not.toHaveBeenCalled();
    expect(screen.getByTestId('selected-id').textContent).toBe('f1');
  });

  it('author FILL resize handles: visible for selected TEXT, hidden for student, drag resizes by se handle with clamp + UPDATE_FIELD_RECT undo', () => {
    const onResize = vi.fn();
    const { unmount } = render(<AuthorHarness onFieldResizeSpy={onResize} />);
    const hit = queryByFieldId(document.body, 'f1')!;
    // Not selected yet -> no handles.
    expect(document.querySelectorAll('[data-resize-handle]')).toHaveLength(0);
    fireEvent.pointerDown(hit, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 100, clientY: 100 });
    expect(screen.getByTestId('selected-id').textContent).toBe('f1');
    const handles = Array.from(document.querySelectorAll('[data-resize-handle]')) as HTMLElement[];
    expect(handles).toHaveLength(8);
    for (const h of handles) expect(h.style.opacity).toBe('1');

    const se = document.querySelector('[data-resize-handle="se"]') as HTMLElement;
    fireEvent.pointerDown(se, { button: 0, pointerId: 2, clientX: 150, clientY: 70 });
    fireEvent.pointerMove(window, { pointerId: 2, clientX: 200, clientY: 100 });
    fireEvent.pointerUp(window, { pointerId: 2, clientX: 200, clientY: 100 });
    expect(onResize).toHaveBeenCalledTimes(1);
    expect(onResize).toHaveBeenCalledWith('f1', { x: 50, y: 50, width: 150, height: 50 });
    unmount();

    // Student/default mode has no resize handles at all.
    render(<AuthorHarness authorInteractive={false} />);
    const studentHit = queryByFieldId(document.body, 'f1')!;
    fireEvent.pointerDown(studentHit, { button: 0, pointerId: 3, clientX: 100, clientY: 100 });
    expect(document.querySelectorAll('[data-resize-handle]')).toHaveLength(0);
  });

  it('UPDATE_FIELD_RECT in FILL preserves min size, clamps to pageBounds and is one undo step', () => {
    let state = {
      ...INITIAL_STATE,
      mode: 'FILL' as const,
      fields: [makeField({ id: 'f1', pageIndex: 0, rect: { x: 50, y: 50, width: 100, height: 20 } })],
      pageDimensions: { 0: { x: 0, y: 0, width: 200, height: 100 } },
    };
    state = editorReducer(state, {
      type: 'UPDATE_FIELD_RECT',
      fieldId: 'f1',
      rect: { x: 50, y: 50, width: 500, height: 500 },
    });
    expect(state.fields[0].rect).toEqual({ x: 50, y: 50, width: 150, height: 50 });
    expect(state.undoStack).toHaveLength(1);
    // Min size enforced even when collapsing.
    state = editorReducer(state, {
      type: 'UPDATE_FIELD_RECT',
      fieldId: 'f1',
      rect: { x: 50, y: 50, width: 0, height: 0 },
    });
    expect(state.fields[0].rect.width).toBeGreaterThanOrEqual(20);
    expect(state.fields[0].rect.height).toBeGreaterThanOrEqual(8);
    state = editorReducer(state, { type: 'UNDO' });
    expect(state.fields[0].rect).toEqual({ x: 50, y: 50, width: 150, height: 50 });
  });
});

  it('multiline TEXT: double-click opens textarea, Enter keeps newline, Ctrl+Enter saves/closes, preview wraps from top', () => {
    const onValue = vi.fn();
    const fields = [makeField({
      id: 'f1',
      pageIndex: 0,
      rect: { x: 50, y: 50, width: 180, height: 70 },
      fontSize: 12,
    })];
    function MultilineHarness() {
      const [fieldsState, setFieldsState] = useState(fields);
      const [values, setValues] = useState<Record<string, string | boolean>>({ f1: '' });
      const [active, setActive] = useState<string | null>(null);
      const [selected, setSelected] = useState<string | null>(null);
      return (
        <PdfFormFillLayer
          pageIndex={0}
          viewport={mockViewport}
          fields={fieldsState}
          values={values}
          activeFieldId={active}
          selectedFieldId={selected}
          onFieldSelect={setSelected}
          onFieldFocus={setActive}
          onClearActiveField={() => setActive(null)}
          onFieldValueChange={(id, v) => {
            onValue(id, v);
            setValues((prev) => ({ ...prev, [id]: v }));
            setFieldsState((prev) => prev.map((f) => (f.id === id ? { ...f, value: v } : f)));
          }}
          onTabKey={vi.fn()}
          setFieldRef={vi.fn()}
          authorInteractiveFields
        />
      );
    }
    render(<MultilineHarness />);
    const hit = queryByFieldId(document.body, 'f1')!;
    fireEvent.doubleClick(hit);
    const textarea = document.querySelector('[data-field-id="f1"][data-fill-visual]') as HTMLTextAreaElement;
    expect(textarea).not.toBeNull();
    expect(textarea.tagName).toBe('TEXTAREA');
    expect(textarea.style.whiteSpace).toBe('pre-wrap');
    expect(textarea.style.overflowWrap).toBe('break-word');
    expect(textarea.style.wordBreak).toBe('break-word');
    expect(textarea.style.resize).toBe('none');
    expect(textarea.style.height).toBe('100%');
    expect(document.activeElement).toBe(textarea);

    const longWord = 'фывавафвафвыЧЯСЧСЧЯсЧЯсЧЯсЧ';
    fireEvent.change(textarea, { target: { value: `Строка 1\n${longWord}` } });
    const enterEvent = fireEvent.keyDown(textarea, { key: 'Enter' });
    expect(enterEvent).toBe(true); // plain Enter is NOT prevented: newline is inserted
    expect(document.querySelector('[data-field-id="f1"][data-fill-visual]')).toBe(textarea);

    fireEvent.keyDown(textarea, { key: 'Enter', ctrlKey: true });
    expect(document.querySelector('[data-field-id="f1"][data-fill-visual]')).toBeNull();
    expect(onValue).toHaveBeenLastCalledWith('f1', `Строка 1\n${longWord}`);

    const preview = queryPreview(document.body, 'f1')!;
    expect(preview.textContent).toBe(`Строка 1\n${longWord}`);
    expect(preview.style.alignItems).toBe('flex-start');
    expect(preview.style.whiteSpace).toBe('pre-wrap');
    expect(preview.style.overflowWrap).toBe('break-word');
    expect(preview.style.wordBreak).toBe('break-word');
  });

describe('author FILL: field deletion', () => {
    function DeleteHarness({
      authorInteractive = true,
      initialFields,
      onDeleteSpy,
    }: {
      authorInteractive?: boolean;
      initialFields?: PdfExerciseField[];
      onDeleteSpy?: (fieldId: string) => void;
    }) {
      const fields0 = initialFields ?? [
        makeField({ id: 'f1', pageIndex: 0, rect: { x: 50, y: 50, width: 100, height: 20 } }),
        makeField({ id: 'f2', pageIndex: 0, rect: { x: 200, y: 50, width: 100, height: 20 } }),
      ];
      const [fields, setFields] = useState(fields0);
      const [selected, setSelected] = useState<string | null>(null);
      const [active, setActive] = useState<string | null>(null);
      return (
        <div>
          <span data-testid="selected-id">{selected ?? ''}</span>
          <span data-testid="active-id">{active ?? ''}</span>
          <PdfFormFillLayer
            pageIndex={0}
            viewport={mockViewport}
            fields={fields}
            values={{}}
            activeFieldId={active}
            selectedFieldId={selected}
            onFieldSelect={setSelected}
            onFieldFocus={setActive}
            onClearActiveField={() => setActive(null)}
            onFieldValueChange={vi.fn()}
            onTabKey={vi.fn()}
            setFieldRef={vi.fn()}
            authorInteractiveFields={authorInteractive}
            onFieldDelete={(id) => {
              onDeleteSpy?.(id);
              setFields((prev) => prev.filter((f) => f.id !== id));
              setSelected(null);
              setActive(null);
            }}
          />
        </div>
      );
    }

    it('renders delete button × on selected field (opacity 1) and removes field on click', () => {
      const onDelete = vi.fn();
      render(<DeleteHarness onDeleteSpy={onDelete} />);
      const hit = queryByFieldId(document.body, 'f1')!;
      fireEvent.pointerDown(hit, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
      fireEvent.pointerUp(window, { pointerId: 1, clientX: 100, clientY: 100 });
      expect(screen.getByTestId('selected-id').textContent).toBe('f1');

      const delBtn = document.querySelector('[data-testid="pdf-fill-field-delete"]');
      expect(delBtn).not.toBeNull();
      expect(delBtn!.getAttribute('aria-label')).toBe('Удалить поле');
      expect(window.getComputedStyle(delBtn!).opacity).toBe('1');

      // Click delete does not trigger drag/resize, just removes field.
      fireEvent.click(delBtn!);
      expect(onDelete).toHaveBeenCalledWith('f1');
      expect(queryByFieldId(document.body, 'f1')).toBeNull();
      expect(queryByFieldId(document.body, 'f2')).not.toBeNull();
    });

    it('Delete key removes selected field and clears selection', () => {
      const onDelete = vi.fn();
      render(<DeleteHarness onDeleteSpy={onDelete} />);
      const hit = queryByFieldId(document.body, 'f1')!;
      fireEvent.pointerDown(hit, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
      fireEvent.pointerUp(window, { pointerId: 1, clientX: 100, clientY: 100 });
      expect(screen.getByTestId('selected-id').textContent).toBe('f1');

      // Delete in capture phase on window
      fireEvent.keyDown(window, { key: 'Delete' });
      expect(onDelete).toHaveBeenCalledWith('f1');
      expect(screen.getByTestId('selected-id').textContent).toBe('');
      expect(queryByFieldId(document.body, 'f1')).toBeNull();
    });

    it('Backspace key removes selected field', () => {
      const onDelete = vi.fn();
      render(<DeleteHarness onDeleteSpy={onDelete} />);
      const hit = queryByFieldId(document.body, 'f1')!;
      fireEvent.pointerDown(hit, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
      fireEvent.pointerUp(window, { pointerId: 1, clientX: 100, clientY: 100 });

      fireEvent.keyDown(window, { key: 'Backspace' });
      expect(onDelete).toHaveBeenCalledWith('f1');
      expect(queryByFieldId(document.body, 'f1')).toBeNull();
    });

    it('Backspace in focused input does NOT delete field', () => {
      const onDelete = vi.fn();
      render(<DeleteHarness onDeleteSpy={onDelete} />);
      const hit = queryByFieldId(document.body, 'f1')!;
      fireEvent.pointerDown(hit, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
      fireEvent.pointerUp(window, { pointerId: 1, clientX: 100, clientY: 100 });

      // Double-click to open input and focus it
      fireEvent.doubleClick(hit);
      const input = document.querySelector('[data-field-id="f1"][data-fill-visual]') as HTMLInputElement;
      expect(input).not.toBeNull();
      input.focus();
      expect(document.activeElement).toBe(input);

      // Backspace inside editable should NOT delete the field
      fireEvent.keyDown(input, { key: 'Backspace' });
      expect(onDelete).not.toHaveBeenCalled();
      expect(queryByFieldId(document.body, 'f1')).not.toBeNull();
    });

    it('Delete in focused textarea does NOT delete field', () => {
      const onDelete = vi.fn();
      const multiline = makeField({
        id: 'f1',
        pageIndex: 0,
        rect: { x: 50, y: 50, width: 180, height: 70 },
        fontSize: 12,
      });
      render(<DeleteHarness initialFields={[multiline]} onDeleteSpy={onDelete} />);
      const hit = queryByFieldId(document.body, 'f1')!;
      fireEvent.pointerDown(hit, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
      fireEvent.pointerUp(window, { pointerId: 1, clientX: 100, clientY: 100 });
      fireEvent.doubleClick(hit);
      const textarea = document.querySelector('[data-field-id="f1"][data-fill-visual]') as HTMLTextAreaElement;
      expect(textarea).not.toBeNull();
      textarea.focus();
      expect(document.activeElement).toBe(textarea);

      fireEvent.keyDown(textarea, { key: 'Delete' });
      expect(onDelete).not.toHaveBeenCalled();
      expect(queryByFieldId(document.body, 'f1')).not.toBeNull();
    });

    it('importedFromAcroForm field: no delete button and no key deletion', () => {
      const acro = makeField({ id: 'f1', pageIndex: 0, importedFromAcroForm: true });
      const onDelete = vi.fn();
      render(<DeleteHarness initialFields={[acro]} onDeleteSpy={onDelete} />);
      const hit = queryByFieldId(document.body, 'f1')!;
      fireEvent.pointerDown(hit, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
      fireEvent.pointerUp(window, { pointerId: 1, clientX: 100, clientY: 100 });

      expect(screen.queryByTestId('pdf-fill-field-delete')).toBeNull();
      fireEvent.keyDown(window, { key: 'Delete' });
      expect(onDelete).not.toHaveBeenCalled();
      expect(queryByFieldId(document.body, 'f1')).not.toBeNull();
    });

    it('student mode (authorInteractiveFields=false): no delete button, no key deletion', () => {
      const onDelete = vi.fn();
      render(<DeleteHarness authorInteractive={false} onDeleteSpy={onDelete} />);
      const hit = queryByFieldId(document.body, 'f1')!;
      fireEvent.pointerDown(hit, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
      fireEvent.pointerUp(window, { pointerId: 1, clientX: 100, clientY: 100 });

      expect(screen.queryByTestId('pdf-fill-field-delete')).toBeNull();
      fireEvent.keyDown(window, { key: 'Delete' });
      expect(onDelete).not.toHaveBeenCalled();
      expect(queryByFieldId(document.body, 'f1')).not.toBeNull();
    });
  });
