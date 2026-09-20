import { describe, it, expect } from 'vitest';
import { sortFieldsForTabNavigation } from './tabNavigation';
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

describe('sortFieldsForTabNavigation', () => {
  it('sorts by page first, then top-to-bottom (descending y), then left-to-right', () => {
    const fields = [
      makeField({ id: 'a', pageIndex: 1, rect: { x: 50, y: 50, width: 100, height: 20 } }),
      makeField({ id: 'b', pageIndex: 0, rect: { x: 10, y: 100, width: 100, height: 20 } }),
      makeField({ id: 'c', pageIndex: 0, rect: { x: 20, y: 100, width: 100, height: 20 } }),
      makeField({ id: 'd', pageIndex: 0, rect: { x: 0, y: 0, width: 100, height: 20 } }),
      makeField({ id: 'e', pageIndex: 1, rect: { x: 0, y: 200, width: 100, height: 20 } }),
    ];

    const sorted = sortFieldsForTabNavigation(fields);
    expect(sorted.map((f) => f.id)).toEqual(['b', 'c', 'd', 'e', 'a']);
  });

  it('does not mutate the original array', () => {
    const fields = [
      makeField({ id: 'x', pageIndex: 0, rect: { x: 0, y: 0, width: 100, height: 20 } }),
      makeField({ id: 'y', pageIndex: 0, rect: { x: 0, y: 100, width: 100, height: 20 } }),
    ];
    const original = [...fields];

    sortFieldsForTabNavigation(fields);

    expect(fields).toEqual(original);
  });
});
