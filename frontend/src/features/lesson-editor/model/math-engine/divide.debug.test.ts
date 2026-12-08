import { describe, it, expect } from 'vitest';
import { divide } from './rational';

describe('debug divide', () => {
  it('should divide 1/2 by 3/4 correctly', () => {
    const result = divide({ n: 1n, d: 2n }, { n: 3n, d: 4n });
    console.log('Direct divide:', result);
    expect(result).toEqual({ n: 4n, d: 6n });
  });
});
