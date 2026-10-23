import { describe, it, expect } from 'vitest';
import {
  isValidPresentationOrder,
  normalizePresentationOrder,
  orderTokens,
  shuffleTokens,
  tokenizeSentence,
} from './sentenceBuilderUtils';
import type { SentenceToken } from '@/entities/question/model/types';

const tokens: SentenceToken[] = [
  { id: 't1', text: 'I' },
  { id: 't2', text: 'work' },
  { id: 't3', text: 'every' },
  { id: 't4', text: 'day' },
];

describe('isValidPresentationOrder', () => {
  it('accepts an exact permutation, including canonical order', () => {
    expect(isValidPresentationOrder(tokens, ['t3', 't1', 't4', 't2'])).toBe(true);
    expect(isValidPresentationOrder(tokens, ['t1', 't2', 't3', 't4'])).toBe(true);
  });

  it('rejects missing, duplicate, unknown and null ids', () => {
    expect(isValidPresentationOrder(tokens, ['t1', 't2', 't3'])).toBe(false);
    expect(isValidPresentationOrder(tokens, ['t1', 't1', 't3', 't4'])).toBe(false);
    expect(isValidPresentationOrder(tokens, ['t1', 't2', 't3', 'unknown'])).toBe(false);
    expect(isValidPresentationOrder(tokens, ['t1', 't2', 't3', null as unknown as string])).toBe(false);
  });

  it('treats a legacy question (no/empty order) as invalid', () => {
    expect(isValidPresentationOrder(tokens, null)).toBe(false);
    expect(isValidPresentationOrder(tokens, undefined)).toBe(false);
    expect(isValidPresentationOrder(tokens, [])).toBe(false);
  });
});

describe('normalizePresentationOrder', () => {
  it('keeps a valid order untouched', () => {
    expect(normalizePresentationOrder(tokens, ['t3', 't1', 't4', 't2']))
      .toEqual(['t3', 't1', 't4', 't2']);
  });

  it('drops unknown/duplicate ids and appends missing tokens in canonical order', () => {
    expect(normalizePresentationOrder(tokens, ['t3', 'unknown', 't3', 't1']))
      .toEqual(['t3', 't1', 't2', 't4']);
  });

  it('falls back to canonical order for legacy questions', () => {
    expect(normalizePresentationOrder(tokens, null)).toEqual(['t1', 't2', 't3', 't4']);
    expect(normalizePresentationOrder(tokens, [])).toEqual(['t1', 't2', 't3', 't4']);
  });
});

describe('orderTokens', () => {
  it('returns tokens in presentation order without touching canonical data', () => {
    const canonicalCopy = [...tokens];

    expect(orderTokens(tokens, ['t3', 't1', 't4', 't2']).map((t) => t.id))
      .toEqual(['t3', 't1', 't4', 't2']);
    expect(tokens).toEqual(canonicalCopy);
  });

  it('returns canonical order when no order is stored', () => {
    expect(orderTokens(tokens, null).map((t) => t.id)).toEqual(['t1', 't2', 't3', 't4']);
  });
});

describe('shuffleTokens', () => {
  it('returns a different permutation for 2+ tokens and does not mutate the input', () => {
    const source = [...tokens];
    const shuffled = shuffleTokens(tokens);

    expect(shuffled.map((t) => t.id)).not.toEqual(source.map((t) => t.id));
    expect([...shuffled].sort((a, b) => a.id.localeCompare(b.id)))
      .toEqual([...source].sort((a, b) => a.id.localeCompare(b.id)));
    expect(tokens).toEqual(source);
  });

  it('is a no-op for one token and empty input', () => {
    const one = [{ id: 't1', text: 'Hello' }];
    expect(shuffleTokens(one)).toEqual(one);
    expect(shuffleTokens([])).toEqual([]);
  });

  it('keeps the composition and the ids when shuffled repeatedly', () => {
    const first = shuffleTokens(tokens);
    const second = shuffleTokens(first);
    const third = shuffleTokens(second);

    for (const result of [first, second, third]) {
      expect(result.map((t) => t.id).sort()).toEqual(tokens.map((t) => t.id).sort());
      expect(result.map((t) => t.text).sort()).toEqual(tokens.map((t) => t.text).sort());
    }
    // Two tokens can only be swapped — the order must actually change.
    const pair = [{ id: 't1', text: 'a' }, { id: 't2', text: 'b' }];
    expect(shuffleTokens(pair).map((t) => t.id)).not.toEqual(['t1', 't2']);
  });
});

describe('tokenizeSentence', () => {
  it('returns an empty list for an empty or blank sentence', () => {
    expect(tokenizeSentence('')).toEqual([]);
    expect(tokenizeSentence('   ')).toEqual([]);
    expect(tokenizeSentence('\n\t ')).toEqual([]);
  });

  it('keeps punctuation and apostrophes inside the token', () => {
    const result = tokenizeSentence("I get up at seven o'clock.");

    expect(result.map((t) => t.text)).toEqual([
      'I', 'get', 'up', 'at', 'seven', "o'clock.",
    ]);
  });

  it('gives repeated words distinct ids so the answer stays unambiguous', () => {
    const result = tokenizeSentence('the cat and the dog');

    expect(result.map((t) => t.text)).toEqual(['the', 'cat', 'and', 'the', 'dog']);
    expect(new Set(result.map((t) => t.id)).size).toBe(result.length);
  });

  it('collapses extra whitespace between words', () => {
    expect(tokenizeSentence('  I   work ').map((t) => t.text)).toEqual(['I', 'work']);
  });
});
