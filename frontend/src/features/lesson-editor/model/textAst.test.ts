import { describe, expect, it } from 'vitest';
import { makeText, isEmptyInlineText, inlineNodesToPlainText, inlineNodesHaveContent } from './textAst';

describe('text node helpers', () => {
  it('makeText drops empty marks arrays', () => {
    expect(makeText('x').marks).toBeUndefined();
    expect(makeText('x', [])?.marks).toBeUndefined();
  });

  it('makeText normalizes marks through the canonical layer', () => {
    expect(makeText('x', ['inlineCode', 'bold']).marks).toEqual(['bold', 'inlineCode']);
    expect(makeText('x', ['bold', { type: 'textColor', color: '#ff5733' }]).marks).toEqual([
      'bold',
      { type: 'textColor', color: '#ff5733' },
    ]);
  });

  it('isEmptyInlineText checks length', () => {
    expect(isEmptyInlineText(makeText(''))).toBe(true);
    expect(isEmptyInlineText(makeText('a'))).toBe(false);
  });
});

describe('plain text extraction', () => {
  it('joins text and link children', () => {
    const nodes = [
      makeText('Привет '),
      { type: 'link' as const, url: 'https://x.ru', children: [makeText('мир')] },
    ];
    expect(inlineNodesToPlainText(nodes)).toBe('Привет мир');
    expect(inlineNodesHaveContent(nodes)).toBe(true);
  });

  it('treats whitespace-only content as empty', () => {
    expect(inlineNodesHaveContent([makeText('   ')])).toBe(false);
    expect(inlineNodesHaveContent([])).toBe(false);
  });
});