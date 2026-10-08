import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { usePdfSearch } from './usePdfSearch';
import type { TextLayerResponse } from '../api/textLayerClient';

function makeTextLayerResponse(overrides: Partial<TextLayerResponse> = {}): TextLayerResponse {
  return {
    document: { pageCount: 2, source: 'test.pdf', language: 'en' },
    pages: [
      {
        pageIndex: 0,
        width: 612,
        height: 792,
        coordinateSpace: 'pdf',
        source: 'test.pdf',
        wordCount: 10,
        lineCount: 3,
        lines: [
          {
            id: 'line-0-0',
            text: 'The quick brown fox jumps',
            bbox: { x: 50, y: 700, width: 200, height: 20 },
            words: [
              { id: 'w1', text: 'The', bbox: { x: 50, y: 700, width: 30, height: 20 }, confidence: 0.95 },
              { id: 'w2', text: 'quick', bbox: { x: 85, y: 700, width: 50, height: 20 }, confidence: 0.95 },
              { id: 'w3', text: 'brown', bbox: { x: 140, y: 700, width: 50, height: 20 }, confidence: 0.95 },
              { id: 'w4', text: 'fox', bbox: { x: 195, y: 700, width: 30, height: 20 }, confidence: 0.95 },
              { id: 'w5', text: 'jumps', bbox: { x: 230, y: 700, width: 50, height: 20 }, confidence: 0.95 },
            ],
          },
          {
            id: 'line-0-1',
            text: 'The lazy dog sleeps',
            bbox: { x: 50, y: 650, width: 180, height: 20 },
            words: [
              { id: 'w6', text: 'The', bbox: { x: 50, y: 650, width: 30, height: 20 }, confidence: 0.95 },
              { id: 'w7', text: 'lazy', bbox: { x: 85, y: 650, width: 40, height: 20 }, confidence: 0.95 },
              { id: 'w8', text: 'dog', bbox: { x: 130, y: 650, width: 30, height: 20 }, confidence: 0.95 },
              { id: 'w9', text: 'sleeps', bbox: { x: 165, y: 650, width: 60, height: 20 }, confidence: 0.95 },
            ],
          },
          {
            id: 'line-0-2',
            text: 'Hello world hello again',
            bbox: { x: 50, y: 600, width: 200, height: 20 },
            words: [
              { id: 'w10', text: 'Hello', bbox: { x: 50, y: 600, width: 50, height: 20 }, confidence: 0.95 },
              { id: 'w11', text: 'world', bbox: { x: 105, y: 600, width: 50, height: 20 }, confidence: 0.95 },
              { id: 'w12', text: 'hello', bbox: { x: 160, y: 600, width: 50, height: 20 }, confidence: 0.95 },
              { id: 'w13', text: 'again', bbox: { x: 215, y: 600, width: 50, height: 20 }, confidence: 0.95 },
            ],
          },
        ],
      },
      {
        pageIndex: 1,
        width: 612,
        height: 792,
        coordinateSpace: 'pdf',
        source: 'test.pdf',
        wordCount: 5,
        lineCount: 2,
        lines: [
          {
            id: 'line-1-0',
            text: 'hello from page two',
            bbox: { x: 50, y: 700, width: 180, height: 20 },
            words: [
              { id: 'w14', text: 'hello', bbox: { x: 50, y: 700, width: 50, height: 20 }, confidence: 0.95 },
              { id: 'w15', text: 'from', bbox: { x: 105, y: 700, width: 40, height: 20 }, confidence: 0.95 },
              { id: 'w16', text: 'page', bbox: { x: 150, y: 700, width: 40, height: 20 }, confidence: 0.95 },
              { id: 'w17', text: 'two', bbox: { x: 195, y: 700, width: 35, height: 20 }, confidence: 0.95 },
            ],
          },
          {
            id: 'line-1-1',
            text: 'No matches here',
            bbox: { x: 50, y: 650, width: 150, height: 20 },
            words: [
              { id: 'w18', text: 'No', bbox: { x: 50, y: 650, width: 25, height: 20 }, confidence: 0.95 },
              { id: 'w19', text: 'matches', bbox: { x: 80, y: 650, width: 60, height: 20 }, confidence: 0.95 },
              { id: 'w20', text: 'here', bbox: { x: 145, y: 650, width: 40, height: 20 }, confidence: 0.95 },
            ],
          },
        ],
      },
    ],
    diagnostics: {},
    ...overrides,
  };
}

describe('usePdfSearch', () => {
  it('Test 1: No results when query is empty', () => {
    const textLayer = makeTextLayerResponse();
    const { result } = renderHook(() => usePdfSearch(textLayer));

    expect(result.current.results).toEqual([]);
    expect(result.current.resultCount).toBe(0);
    expect(result.current.activeResult).toBeNull();
  });

  it('Test 2: Case-insensitive search finds matches', () => {
    const textLayer = makeTextLayerResponse();
    const { result } = renderHook(() => usePdfSearch(textLayer));

    act(() => {
      result.current.setQuery('hello');
    });

    expect(result.current.resultCount).toBeGreaterThan(0);
    const results = result.current.results;
    results.forEach((r) => {
      expect(r.matchedText.toLowerCase()).toBe('hello');
    });
  });

  it('Test 3: Multiple results on same page', () => {
    const textLayer = makeTextLayerResponse();
    const { result } = renderHook(() => usePdfSearch(textLayer));

    act(() => {
      result.current.setQuery('hello');
    });

    const helloResults = result.current.results.filter((r) => r.matchedText.toLowerCase() === 'hello');
    expect(helloResults.length).toBeGreaterThanOrEqual(2);
  });

  it('Test 4: Results span multiple pages', () => {
    const textLayer = makeTextLayerResponse();
    const { result } = renderHook(() => usePdfSearch(textLayer));

    act(() => {
      result.current.setQuery('hello');
    });

    const pageIndices = new Set(result.current.results.map((r) => r.pageIndex));
    expect(pageIndices.size).toBeGreaterThan(1);
  });

  it('Test 5: No results for unknown term', () => {
    const textLayer = makeTextLayerResponse();
    const { result } = renderHook(() => usePdfSearch(textLayer));

    act(() => {
      result.current.setQuery('xyzzy');
    });

    expect(result.current.resultCount).toBe(0);
    expect(result.current.activeResult).toBeNull();
  });

  it('Test 6: Next/Previous navigation cycles correctly', () => {
    const textLayer = makeTextLayerResponse();
    const { result } = renderHook(() => usePdfSearch(textLayer));

    act(() => {
      result.current.setQuery('hello');
    });

    const count = result.current.resultCount;
    expect(count).toBeGreaterThan(0);

    const firstIndex = result.current.currentIndex;
    act(() => {
      result.current.nextResult();
    });
    expect(result.current.currentIndex).toBe((firstIndex + 1) % count);

    act(() => {
      result.current.previousResult();
    });
    expect(result.current.currentIndex).toBe(firstIndex);
  });

  it('Test 7: First/last navigation wraps around', () => {
    const textLayer = makeTextLayerResponse();
    const { result } = renderHook(() => usePdfSearch(textLayer));

    act(() => {
      result.current.setQuery('hello');
    });

    const count = result.current.resultCount;

    act(() => {
      result.current.setCurrentIndex(0);
    });
    act(() => {
      result.current.previousResult();
    });
    expect(result.current.currentIndex).toBe(count - 1);

    act(() => {
      result.current.setCurrentIndex(count - 1);
    });
    act(() => {
      result.current.nextResult();
    });
    expect(result.current.currentIndex).toBe(0);
  });

  it('Test 8: Search clear resets state', () => {
    const textLayer = makeTextLayerResponse();
    const { result } = renderHook(() => usePdfSearch(textLayer));

    act(() => {
      result.current.setQuery('hello');
    });
    expect(result.current.resultCount).toBeGreaterThan(0);

    act(() => {
      result.current.clearSearch();
    });
    expect(result.current.query).toBe('');
    expect(result.current.resultCount).toBe(0);
    expect(result.current.currentIndex).toBe(0);
  });

  it('Test 9: Substring matching', () => {
    const textLayer = makeTextLayerResponse();
    const { result } = renderHook(() => usePdfSearch(textLayer));

    act(() => {
      result.current.setQuery('qui');
    });

    const results = result.current.results;
    results.forEach((r) => {
      expect(r.matchedText.toLowerCase()).toContain('qui');
    });
  });

  it('Test 10: Single result', () => {
    const textLayer: TextLayerResponse = {
      ...makeTextLayerResponse(),
      pages: [
        {
          pageIndex: 0,
          width: 612,
          height: 792,
          coordinateSpace: 'pdf',
          source: 'test.pdf',
          wordCount: 1,
          lineCount: 1,
          lines: [
            {
              id: 'only-line',
              text: 'unique text here',
              bbox: { x: 50, y: 700, width: 150, height: 20 },
              words: [
                { id: 'w1', text: 'unique', bbox: { x: 50, y: 700, width: 60, height: 20 }, confidence: 0.95 },
                { id: 'w2', text: 'text', bbox: { x: 115, y: 700, width: 40, height: 20 }, confidence: 0.95 },
                { id: 'w3', text: 'here', bbox: { x: 160, y: 700, width: 40, height: 20 }, confidence: 0.95 },
              ],
            },
          ],
        },
      ],
    };

    const { result } = renderHook(() => usePdfSearch(textLayer));
    act(() => {
      result.current.setQuery('unique');
    });

    expect(result.current.resultCount).toBe(1);
    expect(result.current.activeResult?.matchedText).toBe('unique');
    expect(result.current.activeResult?.pageIndex).toBe(0);
  });
});
