import { describe, it, expect } from 'vitest';
import { sortDetectedFieldsInReadingOrder } from './fieldOrdering';

function detected(id: string, x: number, y: number) {
  return { page: 0, rect: { x, y, width: 40, height: 20 }, id };
}

describe('sortDetectedFieldsInReadingOrder — origin-aware reading order (D4)', () => {
  it('defaults to PDF bottom-origin ordering (higher y first)', () => {
    const fields = [detected('low', 10, 100), detected('high', 10, 500)];
    const sorted = sortDetectedFieldsInReadingOrder(fields);
    expect(sorted.map((f) => f.id)).toEqual(['high', 'low']);
  });

  it('explicit bottom origin reproduces the legacy ordering exactly', () => {
    const fields = [
      detected('a', 200, 500),
      detected('b', 10, 500),
      detected('c', 10, 100),
    ];
    const sorted = sortDetectedFieldsInReadingOrder(fields, 10, 'bottom');
    // Top row (y=500) left→right, then the lower row.
    expect(sorted.map((f) => f.id)).toEqual(['b', 'a', 'c']);
  });

  it('top origin orders top→bottom for IMAGE top-left coordinates', () => {
    const fields = [detected('bottom', 10, 500), detected('top', 10, 100)];
    const sorted = sortDetectedFieldsInReadingOrder(fields, 10, 'top');
    expect(sorted.map((f) => f.id)).toEqual(['top', 'bottom']);
  });

  it('top origin keeps left→right within a row and clusters by tolerance', () => {
    const fields = [
      detected('r1-right', 200, 100),
      detected('r1-left', 10, 104),
      detected('r2', 10, 300),
    ];
    const sorted = sortDetectedFieldsInReadingOrder(fields, 10, 'top');
    expect(sorted.map((f) => f.id)).toEqual(['r1-left', 'r1-right', 'r2']);
  });
});
