import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent, screen } from '@testing-library/react';
import { PdfFormFillLayer } from './PdfFormFillLayer';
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
