import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PdfFieldWidget } from './PdfFieldWidget';
import type { PdfExerciseField } from '../model/types';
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

describe('PdfFieldWidget TEXT editing - Backspace/Delete UX', () => {
  it('1. Backspace after "c" in "abcdef" -> "abdef"', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const field = makeField({ id: 'f1', value: 'abcdef' });
    render(
      <PdfFieldWidget
        field={field}
        viewport={mockViewport}
        mode="FILL"
        isSelected={true}
        onSelect={vi.fn()}
        onValueChange={onValueChange}
        onDelete={vi.fn()}
        onMove={vi.fn()}
        onResize={vi.fn()}
        onTabNavigation={vi.fn()}
      />
    );
    const textarea = screen.getByPlaceholderText('Введите текст') as HTMLTextAreaElement;
    expect(textarea.value).toBe('abcdef');
    textarea.focus();
    textarea.setSelectionRange(3, 3); // after 'c' (0:a 1:b 2:c)
    await user.keyboard('{Backspace}');
    // textarea's native Backspace should have produced "abdef" and onChange should fire with that
    // Since component is controlled via field.value (still "abcdef"), onValueChange is the signal
    // In real browser, value would be "abdef"; userEvent simulates that and triggers onChange
    expect(onValueChange).toHaveBeenCalled();
    const lastCall = onValueChange.mock.calls[onValueChange.mock.calls.length - 1][0];
    expect(lastCall).toBe('abdef');
  });

  it('2. Select "cd" in "abcdef" + Backspace -> "abef"', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const field = makeField({ id: 'f1', value: 'abcdef' });
    render(
      <PdfFieldWidget
        field={field}
        viewport={mockViewport}
        mode="FILL"
        isSelected={true}
        onSelect={vi.fn()}
        onValueChange={onValueChange}
        onDelete={vi.fn()}
        onMove={vi.fn()}
        onResize={vi.fn()}
        onTabNavigation={vi.fn()}
      />
    );
    const textarea = screen.getByPlaceholderText('Введите текст') as HTMLTextAreaElement;
    textarea.focus();
    textarea.setSelectionRange(2, 4); // "cd"
    await user.keyboard('{Backspace}');
    expect(onValueChange).toHaveBeenCalled();
    const lastCall = onValueChange.mock.calls[onValueChange.mock.calls.length - 1][0];
    expect(lastCall).toBe('abef');
  });

  it('3. Select all "abc" + Backspace -> ""', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const field = makeField({ id: 'f1', value: 'abc' });
    render(
      <PdfFieldWidget
        field={field}
        viewport={mockViewport}
        mode="FILL"
        isSelected={true}
        onSelect={vi.fn()}
        onValueChange={onValueChange}
        onDelete={vi.fn()}
        onMove={vi.fn()}
        onResize={vi.fn()}
        onTabNavigation={vi.fn()}
      />
    );
    const textarea = screen.getByPlaceholderText('Введите текст') as HTMLTextAreaElement;
    textarea.focus();
    // Ctrl+A selects all
    await user.keyboard('{Control>}a{/Control}');
    // Now Backspace deletes selection
    await user.keyboard('{Backspace}');
    expect(onValueChange).toHaveBeenCalled();
    const lastCall = onValueChange.mock.calls[onValueChange.mock.calls.length - 1][0];
    expect(lastCall).toBe('');
  });

  it('4. Empty field + Backspace -> value "" and field not deleted', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const onDelete = vi.fn();
    const field = makeField({ id: 'f1', value: '' });
    render(
      <PdfFieldWidget
        field={field}
        viewport={mockViewport}
        mode="FILL"
        isSelected={true}
        onSelect={vi.fn()}
        onValueChange={onValueChange}
        onDelete={onDelete}
        onMove={vi.fn()}
        onResize={vi.fn()}
        onTabNavigation={vi.fn()}
      />
    );
    const textarea = screen.getByPlaceholderText('Введите текст') as HTMLTextAreaElement;
    textarea.focus();
    expect(textarea.value).toBe('');
    await user.keyboard('{Backspace}');
    // onValueChange may be called with "" (no change) or not at all; but onDelete must NOT be called
    expect(onDelete).not.toHaveBeenCalled();
    // If onValueChange was called, it should be ""
    if (onValueChange.mock.calls.length > 0) {
      const last = onValueChange.mock.calls[onValueChange.mock.calls.length - 1][0];
      expect(last).toBe('');
    }
    // Simulate empty Backspace multiple times - still not deleted
    await user.keyboard('{Backspace}{Backspace}{Delete}');
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('5. Selected field but textarea NOT focused -> Delete does NOT delete PDF field in FILL', async () => {
    const onDelete = vi.fn();
    const field = makeField({ id: 'f1', value: 'abc' });
    render(
      <PdfFieldWidget
        field={field}
        viewport={mockViewport}
        mode="FILL"
        isSelected={true}
        onSelect={vi.fn()}
        onValueChange={vi.fn()}
        onDelete={onDelete}
        onMove={vi.fn()}
        onResize={vi.fn()}
        onTabNavigation={vi.fn()}
      />
    );
    // Ensure textarea not focused (focus body)
    (document.activeElement as HTMLElement | null)?.blur();
    document.body.focus();
    // Dispatch window Delete when target is body (not editable).
    // FILL owns no structural ops (DESIGN-only contract): the field survives.
    fireEvent.keyDown(window, { key: 'Delete', code: 'Delete' });
    expect(onDelete).not.toHaveBeenCalled();

    // Backspace likewise never deletes in FILL when not in editable.
    fireEvent.keyDown(window, { key: 'Backspace', code: 'Backspace' });
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('6. DESIGN mode selected field not in textarea -> Delete deletes field', async () => {
    const onDelete = vi.fn();
    const field = makeField({ id: 'f1', value: 'abc' });
    render(
      <PdfFieldWidget
        field={field}
        viewport={mockViewport}
        mode="DESIGN"
        isSelected={true}
        onSelect={vi.fn()}
        onValueChange={vi.fn()}
        onDelete={onDelete}
        onMove={vi.fn()}
        onResize={vi.fn()}
        onTabNavigation={vi.fn()}
      />
    );
    document.body.focus();
    fireEvent.keyDown(window, { key: 'Delete', code: 'Delete' });
    expect(onDelete).toHaveBeenCalled();
  });

  it('7. Tab handler does not block Backspace in textarea', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const onTabNavigation = vi.fn();
    const field = makeField({ id: 'f1', value: 'abcdef' });
    render(
      <PdfFieldWidget
        field={field}
        viewport={mockViewport}
        mode="FILL"
        isSelected={true}
        onSelect={vi.fn()}
        onValueChange={onValueChange}
        onDelete={vi.fn()}
        onMove={vi.fn()}
        onResize={vi.fn()}
        onTabNavigation={onTabNavigation}
      />
    );
    const textarea = screen.getByPlaceholderText('Введите текст') as HTMLTextAreaElement;
    textarea.focus();
    textarea.setSelectionRange(3, 3);
    await user.keyboard('{Backspace}');
    expect(onValueChange).toHaveBeenCalledWith('abdef');
    expect(onTabNavigation).not.toHaveBeenCalled();
    // Tab should still trigger navigation
    await user.keyboard('{Tab}');
    expect(onTabNavigation).toHaveBeenCalled();
  });

  it('8. Deleting last char via reducer results in "" not undefined/null', async () => {
    // Directly test the data flow: textarea -> onValueChange -> UPDATE_FIELD_VALUE -> value ""
    const { editorReducer } = await import('../model/editorReducer');
    const { INITIAL_STATE } = await import('../model/types');
    const field = makeField({ id: 'f1', value: 'a' });
    let state = { ...INITIAL_STATE, mode: 'FILL' as const, fields: [field] } as typeof INITIAL_STATE;
    state = editorReducer(state, { type: 'UPDATE_FIELD_VALUE', fieldId: 'f1', value: '' } as any);
    expect(state.fields[0].value).toBe('');
    expect(state.fields[0].value).not.toBeUndefined();
    expect(state.fields[0].value).not.toBeNull();
    // Payload mapping should be null -> reload -> ""
    const dtoValue = state.fields[0].value == null || state.fields[0].value === '' ? null : String(state.fields[0].value);
    expect(dtoValue).toBeNull();
    const reloaded = dtoValue == null ? '' : dtoValue;
    expect(reloaded).toBe('');
  });
});
