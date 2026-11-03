import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('CanvasViewport — layout mechanism', () => {
  it('contains deriveStableNodes in source', () => {
    const source = readFileSync(
      resolve(__dirname, './CanvasViewport.tsx'),
      'utf8',
    );

    expect(source).toContain('deriveStableNodes');
  });
});
