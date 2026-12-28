import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { usePdfFormFill } from './usePdfFormFill';
import type { PdfExerciseField } from '../model/types';

function field(id: string, value = ''): PdfExerciseField {
  return {
    id,
    name: id,
    type: 'TEXT',
    pageIndex: 0,
    rect: { x: 0, y: 0, width: 100, height: 20 },
    value,
    required: false,
    readOnly: false,
    fontSize: 12,
    textColor: '#000000',
  };
}

describe('usePdfFormFill.reconcileFieldIds', () => {
  it('remaps values and activeFieldId without resetting on fields id change', () => {
    const f1 = field('local-1');
    const { result, rerender } = renderHook(
      ({ fields }) => usePdfFormFill({ fields }),
      { initialProps: { fields: [f1] } },
    );

    act(() => {
      result.current.setFieldValue('local-1', 'Иван');
      result.current.setActiveFieldId('local-1');
    });
    expect(result.current.values['local-1']).toBe('Иван');
    expect(result.current.activeFieldId).toBe('local-1');

    act(() => {
      result.current.reconcileFieldIds({ 'local-1': 'server-1' });
    });
    expect(result.current.values['server-1']).toBe('Иван');
    expect(result.current.values['local-1']).toBeUndefined();
    expect(result.current.activeFieldId).toBe('server-1');

    // Now parent re-renders with reconciled fields — values/focus must survive.
    rerender({ fields: [field('server-1')] });
    expect(result.current.values['server-1']).toBe('Иван');
    expect(result.current.activeFieldId).toBe('server-1');
  });

  it('keeps dirty state and values after reconciliation for FRESH field value', () => {
    const f1 = field('local-2', 'Initial');
    const { result, rerender } = renderHook(
      ({ fields }) => usePdfFormFill({ fields }),
      { initialProps: { fields: [f1] } },
    );
    act(() => result.current.setFieldValue('local-2', 'Edited'));
    act(() => result.current.reconcileFieldIds({ 'local-2': 'server-2' }));
    rerender({ fields: [field('server-2', 'Initial')] });
    expect(result.current.values['server-2']).toBe('Edited');
    expect(result.current.isDirty).toBe(true);
  });
});
