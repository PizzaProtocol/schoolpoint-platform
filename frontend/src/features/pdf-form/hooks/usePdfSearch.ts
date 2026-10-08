import { useMemo, useCallback, useState } from 'react';
import type { TextLayerResponse } from '../api/textLayerClient';

export interface SearchResult {
  pageIndex: number;
  lineIndex: number;
  lineText: string;
  matchedText: string;
  lineBbox: { x: number; y: number; width: number; height: number };
}

interface UsePdfSearchReturn {
  query: string;
  setQuery: (query: string) => void;
  results: SearchResult[];
  currentIndex: number;
  setCurrentIndex: (index: number) => void;
  activeResult: SearchResult | null;
  resultCount: number;
  open: boolean;
  setOpen: (open: boolean) => void;
  nextResult: () => void;
  previousResult: () => void;
  clearSearch: () => void;
}

export function usePdfSearch(textLayer: TextLayerResponse | null): UsePdfSearchReturn {
  const [query, setQuery] = useState('');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [open, setOpen] = useState(false);

  const results = useMemo<SearchResult[]>(() => {
    if (!textLayer || !query.trim()) return [];

    const lowerQuery = query.toLowerCase().trim();
    const matches: SearchResult[] = [];

    for (const page of textLayer.pages) {
      for (let lineIdx = 0; lineIdx < page.lines.length; lineIdx++) {
        const line = page.lines[lineIdx];
        const lowerLine = line.text.toLowerCase();
        let pos = 0;
        while (true) {
          const idx = lowerLine.indexOf(lowerQuery, pos);
          if (idx === -1) break;
          const matchedText = line.text.slice(idx, idx + lowerQuery.length);
          matches.push({
            pageIndex: page.pageIndex,
            lineIndex: lineIdx,
            lineText: line.text,
            matchedText,
            lineBbox: line.bbox,
          });
          pos = idx + lowerQuery.length;
          if (pos >= line.text.length) break;
        }
      }
    }

    return matches;
  }, [textLayer, query]);

  const resultCount = results.length;

  const activeResult = results.length > 0 ? results[Math.max(0, Math.min(currentIndex, results.length - 1))] ?? null : null;

  const nextResult = useCallback(() => {
    setCurrentIndex((prev) => (prev + 1) % Math.max(results.length, 1));
  }, [results.length]);

  const previousResult = useCallback(() => {
    setCurrentIndex((prev) => (prev - 1 + results.length) % Math.max(results.length, 1));
  }, [results.length]);

  const clearSearch = useCallback(() => {
    setQuery('');
    setCurrentIndex(0);
    setOpen(false);
  }, []);

  return {
    query,
    setQuery,
    results,
    currentIndex,
    setCurrentIndex,
    activeResult,
    resultCount,
    open,
    setOpen,
    nextResult,
    previousResult,
    clearSearch,
  };
}
