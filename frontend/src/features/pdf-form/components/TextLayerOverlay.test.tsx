import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import { TextLayerOverlay } from './TextLayerOverlay';
import type { TextPage } from '../api/textLayerClient';
import type { PageViewport } from 'pdfjs-dist';

const makeViewport = (): PageViewport => ({
  width: 100,
  height: 100,
  scale: 1,
  transform: [1, 0, 0, 1, 0, 0],
  offsetX: 0,
  offsetY: 0,
  rotate: 0,
  convertToViewportPoint: vi.fn((x: number, y: number) => [x, y]),
} as unknown as PageViewport);

const makeTextPage = (lines: TextPage['lines']): TextPage => ({
  pageIndex: 0,
  width: 100,
  height: 100,
  coordinateSpace: 'pdf',
  source: 'test.pdf',
  lines,
  wordCount: lines.flatMap((l) => l.words).length,
  lineCount: lines.length,
});

describe('TextLayerOverlay', () => {
  it('Test 1: Renders word spans with data-word-id', () => {
    const textPage = makeTextPage([
      {
        id: 'l1',
        text: 'Hello world',
        bbox: { x: 0, y: 0, width: 100, height: 20 },
        words: [
          { id: 'w1', text: 'Hello', bbox: { x: 0, y: 0, width: 50, height: 20 }, confidence: null, language: null },
          { id: 'w2', text: 'world', bbox: { x: 50, y: 0, width: 50, height: 20 }, confidence: null, language: null },
        ],
      },
    ]);

    render(<TextLayerOverlay page={textPage} viewport={makeViewport()} />);

    const wordSpans = document.querySelectorAll('[data-word-id]');
    expect(wordSpans.length).toBe(2);
    expect(wordSpans[0]?.getAttribute('data-word-id')).toBe('w1');
    expect(wordSpans[1]?.getAttribute('data-word-id')).toBe('w2');
  });

  it('Test 2: Container has pdf-text-layer class', () => {
    const textPage = makeTextPage([]);
    render(<TextLayerOverlay page={textPage} viewport={makeViewport()} />);

    const container = document.querySelector('.pdf-text-layer');
    expect(container).toBeInTheDocument();
  });

  it('Test 3: Container has pointer-events auto', () => {
    const textPage = makeTextPage([]);
    render(<TextLayerOverlay page={textPage} viewport={makeViewport()} />);

    const container = document.querySelector('.pdf-text-layer') as HTMLElement;
    expect(container.style.pointerEvents).toBe('auto');
  });

  it('Test 4: Spans have transparent color', () => {
    const textPage = makeTextPage([
      {
        id: 'l1',
        text: 'Hello',
        bbox: { x: 0, y: 0, width: 50, height: 20 },
        words: [
          { id: 'w1', text: 'Hello', bbox: { x: 0, y: 0, width: 50, height: 20 }, confidence: null, language: null },
        ],
      },
    ]);

    render(<TextLayerOverlay page={textPage} viewport={makeViewport()} />);

    const span = document.querySelector('[data-word-id]') as HTMLElement;
    expect(span?.style.color).toBe('transparent');
  });

  it('Test 5: Spans have user-select text', () => {
    const textPage = makeTextPage([
      {
        id: 'l1',
        text: 'Hello',
        bbox: { x: 0, y: 0, width: 50, height: 20 },
        words: [
          { id: 'w1', text: 'Hello', bbox: { x: 0, y: 0, width: 50, height: 20 }, confidence: null, language: null },
        ],
      },
    ]);

    render(<TextLayerOverlay page={textPage} viewport={makeViewport()} />);

    const span = document.querySelector('[data-word-id]') as HTMLElement;
    expect(span?.style.userSelect).toBe('text');
  });
});
