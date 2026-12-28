import { describe, it, expect } from 'vitest';
import { getMostVisiblePageIndex } from './visiblePage';

function rect(left: number, top: number, width: number, height: number): DOMRect {
  return {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
    toJSON: () => ({}),
  } as DOMRect;
}

function makePage(host: HTMLElement, index: number, bounds: DOMRect): HTMLElement {
  const el = document.createElement('div');
  el.dataset.pdfPageIndex = String(index);
  el.getBoundingClientRect = () => bounds;
  host.appendChild(el);
  return el;
}

describe('getMostVisiblePageIndex', () => {
  it('returns the page with the largest visible area in the scroll container', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const scroll = document.createElement('div');
    scroll.style.overflowY = 'auto';
    Object.defineProperty(scroll, 'clientHeight', { configurable: true, value: 400 });
    scroll.getBoundingClientRect = () => rect(0, 0, 600, 400);
    host.appendChild(scroll);

    makePage(scroll, 0, rect(0, -500, 600, 450)); // small overlap at top
    makePage(scroll, 1, rect(0, -20, 600, 450)); // mostly visible
    makePage(scroll, 2, rect(0, 420, 600, 450)); // below viewport, no overlap

    expect(getMostVisiblePageIndex(host)).toBe(1);
    host.remove();
  });

  it('returns null when there are no measurable pages', () => {
    const host = document.createElement('div');
    expect(getMostVisiblePageIndex(host)).toBeNull();
    expect(getMostVisiblePageIndex(null)).toBeNull();
  });
});
