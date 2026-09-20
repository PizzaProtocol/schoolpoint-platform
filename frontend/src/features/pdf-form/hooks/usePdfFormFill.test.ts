import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { usePdfFormFill } from './usePdfFormFill';
import type { PdfExerciseField } from '../model/types';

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

describe('usePdfFormFill', () => {
  it('Test 1: input text into TEXT field', () => {
    const fields = [makeField({ id: 'f1', pageIndex: 0 })];

    const { result } = renderHook(() => usePdfFormFill({ fields }));

    expect(result.current.values.f1).toBe('');

    act(() => {
      result.current.setFieldValue('f1', 'Hello');
    });

    expect(result.current.values.f1).toBe('Hello');
    expect(result.current.isDirty).toBe(true);
  });

  it('Test 2: toggle boolean in CHECKBOX', () => {
    const fields = [makeField({ id: 'c1', pageIndex: 0, type: 'CHECKBOX', value: false })];

    const { result } = renderHook(() => usePdfFormFill({ fields }));

    expect(result.current.values.c1).toBe(false);

    act(() => {
      result.current.setFieldValue('c1', true);
    });

    expect(result.current.values.c1).toBe(true);

    act(() => {
      result.current.setFieldValue('c1', false);
    });

    expect(result.current.values.c1).toBe(false);
  });

  it('Test 3: Tab navigation skips readOnly and wraps around', () => {
    const fields = [
      makeField({ id: 'f1', pageIndex: 0, rect: { x: 0, y: 100, width: 100, height: 20 } }),
      makeField({ id: 'f2', pageIndex: 0, rect: { x: 0, y: 50, width: 100, height: 20 }, readOnly: true }),
      makeField({ id: 'f3', pageIndex: 0, rect: { x: 0, y: 0, width: 100, height: 20 } }),
    ];

    const { result } = renderHook(() => usePdfFormFill({ fields }));

    // Ordered fields: f1 (y=100), f3 (y=0) — f2 is readOnly, skipped
    expect(result.current.orderedFieldIds).toEqual(['f1', 'f3']);

    // Forward from f1 should go to f3
    expect(result.current.getNextFieldId('f1', 'forward')).toBe('f3');

    // Forward from f3 should wrap to f1
    expect(result.current.getNextFieldId('f3', 'forward')).toBe('f1');

    // Backward from f1 should wrap to f3
    expect(result.current.getNextFieldId('f1', 'backward')).toBe('f3');

    // Backward from f3 should go to f1
    expect(result.current.getNextFieldId('f3', 'backward')).toBe('f1');
  });

  it('Test 4: reset state when fields composition changes', () => {
    const initialFields = [
      makeField({ id: 'f1', pageIndex: 0 }),
      makeField({ id: 'f2', pageIndex: 0 }),
    ];

    const { result, rerender } = renderHook(
      ({ fields }) => usePdfFormFill({ fields }),
      { initialProps: { fields: initialFields } }
    );

    act(() => {
      result.current.setFieldValue('f1', 'modified');
      result.current.setFieldValue('f2', 'data');
    });

    expect(result.current.values.f1).toBe('modified');
    expect(result.current.values.f2).toBe('data');
    expect(result.current.isDirty).toBe(true);

    // Change composition: remove f2, add f3
    const newFields = [
      makeField({ id: 'f1', pageIndex: 0 }),
      makeField({ id: 'f3', pageIndex: 0 }),
    ];

    rerender({ fields: newFields });

    // State should be reset: f1 back to empty, f2 gone, f3 present
    expect(result.current.values.f1).toBe('');
    expect(result.current.values).not.toHaveProperty('f2');
    expect(result.current.values.f3).toBe('');
    expect(result.current.isDirty).toBe(false);
    expect(result.current.activeFieldId).toBeNull();
  });

  // === STEP 9 regression tests: value persistence across activeFieldId changes ===

  it('Test 5: activeFieldId null does not clear values or isDirty', () => {
    const fields = [makeField({ id: 'fieldA', pageIndex: 0 })];
    const { result } = renderHook(() => usePdfFormFill({ fields }));

    act(() => {
      result.current.setActiveFieldId('fieldA');
    });
    expect(result.current.activeFieldId).toBe('fieldA');

    act(() => {
      result.current.setFieldValue('fieldA', 'test');
    });
    expect(result.current.values.fieldA).toBe('test');
    expect(result.current.isDirty).toBe(true);

    act(() => {
      result.current.setActiveFieldId(null);
    });
    expect(result.current.activeFieldId).toBeNull();
    expect(result.current.values.fieldA).toBe('test');
    expect(result.current.isDirty).toBe(true);
  });

  it('Test 6: reactivating field restores stored value', () => {
    const fields = [makeField({ id: 'fieldA', pageIndex: 0 })];
    const { result } = renderHook(() => usePdfFormFill({ fields }));

    act(() => {
      result.current.setActiveFieldId('fieldA');
      result.current.setFieldValue('fieldA', 'hello123');
    });
    expect(result.current.values.fieldA).toBe('hello123');

    act(() => {
      result.current.setActiveFieldId(null);
    });
    expect(result.current.values.fieldA).toBe('hello123');

    act(() => {
      result.current.setActiveFieldId('fieldA');
    });
    expect(result.current.values.fieldA).toBe('hello123');
  });

  it('Test 7: typing multiple characters stores complete value', () => {
    const fields = [makeField({ id: 'fieldA', pageIndex: 0 })];
    const { result } = renderHook(() => usePdfFormFill({ fields }));

    act(() => {
      result.current.setActiveFieldId('fieldA');
    });

    const typed = 'test';
    let acc = '';
    for (const ch of typed) {
      acc += ch;
      act(() => {
        result.current.setFieldValue('fieldA', acc);
      });
    }
    expect(result.current.values.fieldA).toBe('test');

    act(() => {
      result.current.setActiveFieldId(null);
    });
    expect(result.current.values.fieldA).toBe('test');
  });

  it('Test 8: clicking another field preserves previous field value', () => {
    const fields = [
      makeField({ id: 'a', pageIndex: 0 }),
      makeField({ id: 'b', pageIndex: 0 }),
    ];
    const { result } = renderHook(() => usePdfFormFill({ fields }));

    act(() => {
      result.current.setActiveFieldId('a');
      result.current.setFieldValue('a', 'valueA');
    });
    expect(result.current.values.a).toBe('valueA');

    act(() => {
      result.current.setActiveFieldId('b');
    });
    expect(result.current.activeFieldId).toBe('b');
    expect(result.current.values.a).toBe('valueA');

    act(() => {
      result.current.setFieldValue('b', 'valueB');
    });
    expect(result.current.values.b).toBe('valueB');
    expect(result.current.values.a).toBe('valueA');

    act(() => {
      result.current.setActiveFieldId('a');
    });
    expect(result.current.values.a).toBe('valueA');
    expect(result.current.values.b).toBe('valueB');
  });

  it('Test 9: Tab navigation preserves values', () => {
    const fields = [
      makeField({ id: 'f1', pageIndex: 0, rect: { x: 0, y: 100, width: 100, height: 20 } }),
      makeField({ id: 'f2', pageIndex: 0, rect: { x: 0, y: 0, width: 100, height: 20 } }),
    ];
    const { result } = renderHook(() => usePdfFormFill({ fields }));

    act(() => {
      result.current.setActiveFieldId('f1');
      result.current.setFieldValue('f1', 'first');
    });
    expect(result.current.values.f1).toBe('first');

    // handleTabKey requires DOM refs to focus; test via getNextFieldId + setActiveFieldId
    const nextId = result.current.getNextFieldId('f1', 'forward');
    expect(nextId).toBe('f2');
    act(() => {
      result.current.setActiveFieldId(nextId!);
    });
    expect(result.current.activeFieldId).toBe('f2');
    expect(result.current.values.f1).toBe('first');

    act(() => {
      result.current.setFieldValue('f2', 'second');
    });
    expect(result.current.values.f2).toBe('second');
    expect(result.current.values.f1).toBe('first');
  });

  it('Test 10: Shift+Tab preserves values', () => {
    const fields = [
      makeField({ id: 'f1', pageIndex: 0, rect: { x: 0, y: 100, width: 100, height: 20 } }),
      makeField({ id: 'f2', pageIndex: 0, rect: { x: 0, y: 0, width: 100, height: 20 } }),
    ];
    const { result } = renderHook(() => usePdfFormFill({ fields }));

    act(() => {
      result.current.setActiveFieldId('f2');
      result.current.setFieldValue('f2', 'second');
    });

    const prevId = result.current.getNextFieldId('f2', 'backward');
    expect(prevId).toBe('f1');
    act(() => {
      result.current.setActiveFieldId(prevId!);
    });
    expect(result.current.activeFieldId).toBe('f1');
    expect(result.current.values.f2).toBe('second');

    act(() => {
      result.current.setFieldValue('f1', 'first');
    });
    expect(result.current.values.f1).toBe('first');
    expect(result.current.values.f2).toBe('second');
  });

  it('Test 11: CHECKBOX value persists after deselection', () => {
    const fields = [makeField({ id: 'cb', pageIndex: 0, type: 'CHECKBOX', value: false })];
    const { result } = renderHook(() => usePdfFormFill({ fields }));

    act(() => {
      result.current.setActiveFieldId('cb');
      result.current.setFieldValue('cb', true);
    });
    expect(result.current.values.cb).toBe(true);

    act(() => {
      result.current.setActiveFieldId(null);
    });
    expect(result.current.values.cb).toBe(true);
    expect(result.current.isDirty).toBe(true);

    act(() => {
      result.current.setActiveFieldId('cb');
    });
    expect(result.current.values.cb).toBe(true);
  });

  it('Test 12: isDirty remains true after empty deselection and reactivation', () => {
    const fields = [makeField({ id: 'fieldA', pageIndex: 0 })];
    const { result } = renderHook(() => usePdfFormFill({ fields }));

    act(() => {
      result.current.setFieldValue('fieldA', 'dirtyTest');
    });
    expect(result.current.isDirty).toBe(true);

    act(() => {
      result.current.setActiveFieldId('fieldA');
    });
    act(() => {
      result.current.setActiveFieldId(null);
    });
    expect(result.current.isDirty).toBe(true);

    act(() => {
      result.current.setActiveFieldId('fieldA');
    });
    expect(result.current.isDirty).toBe(true);
    expect(result.current.values.fieldA).toBe('dirtyTest');
  });
});
