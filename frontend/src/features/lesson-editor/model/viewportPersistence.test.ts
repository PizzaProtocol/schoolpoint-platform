import { describe, expect, it } from 'vitest';
import { DIVIDER_BLOCK_HEIGHT } from './constants';
import {
  CONTENT_VIEW_PADDING,
  IDENTITY_VIEWPORT,
  MAX_VIEW_OFFSET,
  MAX_ZOOM,
  MIN_ZOOM,
  PAN_GRID_STEP,
  clampPanOffset,
  clampPanToContent,
  clampViewport,
  clampViewportToContent,
  clampZoom,
  contentBottomPanReserve,
  getContentBounds,
  isViewportWithinBounds,
  snapPanOffset,
} from './viewportPersistence';

describe('viewport constraints (transient viewport, no persistence)', () => {
  it('starts from the identity viewport', () => {
    expect(IDENTITY_VIEWPORT).toEqual({ x: 0, y: 0, zoom: 1 });
  });

  it('clamps pan offsets to ±MAX_VIEW_OFFSET', () => {
    expect(clampPanOffset(500)).toBe(MAX_VIEW_OFFSET);
    expect(clampPanOffset(-500)).toBe(-MAX_VIEW_OFFSET);
    expect(clampPanOffset(120)).toBe(120);
    expect(clampPanOffset(Number.NaN)).toBe(0);
  });

  it('clamps zoom to the allowed range', () => {
    expect(clampZoom(10)).toBe(MAX_ZOOM);
    expect(clampZoom(0.01)).toBe(MIN_ZOOM);
    expect(clampZoom(1.5)).toBe(1.5);
    expect(clampZoom(Number.NaN)).toBe(1);
  });

  it('snaps pan offsets to the grid step', () => {
    expect(snapPanOffset(123)).toBe(120);
    expect(snapPanOffset(-124)).toBe(-120);
    expect(snapPanOffset(PAN_GRID_STEP * 3)).toBe(30);
  });

  it('clamps a full viewport and optionally snaps the pan to the grid', () => {
    expect(clampViewport({ x: 800, y: -900, zoom: 5 })).toEqual({
      x: MAX_VIEW_OFFSET,
      y: -MAX_VIEW_OFFSET,
      zoom: MAX_ZOOM,
    });
    expect(clampViewport({ x: 123, y: -124, zoom: 1 }, { snapToGrid: true })).toEqual({
      x: 120,
      y: -120,
      zoom: 1,
    });
  });

  it('reports whether a viewport is already within bounds', () => {
    expect(isViewportWithinBounds(IDENTITY_VIEWPORT)).toBe(true);
    expect(isViewportWithinBounds({ x: MAX_VIEW_OFFSET + 1, y: 0, zoom: 1 })).toBe(false);
    expect(isViewportWithinBounds({ x: 0, y: 0, zoom: MAX_ZOOM + 0.1 })).toBe(false);
  });

  it('does not write the viewport to localStorage', () => {
    localStorage.clear();
    // Importing / clamping must never persist viewport state.
    clampViewport({ x: 100, y: -50, zoom: 1.25 });
    expect(localStorage.length).toBe(0);
  });
});

describe('content bounds and dynamic pan clamp', () => {
  it('computes the bounding box across all block rects, including negative coordinates', () => {
    expect(getContentBounds([])).toBeNull();
    expect(
      getContentBounds([
        { x: 100, y: 50, width: 200, height: 100 },
        { x: -50, y: 300, width: 100, height: 80 },
      ]),
    ).toEqual({ left: -50, top: 50, right: 300, bottom: 380 });
  });

  it('pins content smaller than the viewport to the top/left (no free slack)', () => {
    const content = { left: 100, top: 100, right: 500, bottom: 400 };
    const viewport = { width: 1000, height: 800 };

    for (const pan of [
      { x: 0, y: 0 },
      { x: 500, y: 500 },
      { x: -400, y: -400 },
    ]) {
      expect(clampPanToContent(pan, 1, viewport, content)).toEqual({
        x: CONTENT_VIEW_PADDING - 100,
        y: CONTENT_VIEW_PADDING - 100,
      });
    }
  });

  it('allows panning inside taller-than-viewport content and reserves space below it', () => {
    const content = { left: 0, top: 0, right: 500, bottom: 2000 };
    const viewport = { width: 1000, height: 800 };
    const bottomReserve = contentBottomPanReserve(viewport.height);
    expect(bottomReserve).toBeGreaterThanOrEqual(200);
    expect(bottomReserve).toBeLessThanOrEqual(300);

    // X fits -> pinned to the left padding; Y is taller -> bounded range.
    expect(clampPanToContent({ x: 0, y: 0 }, 1, viewport, content)).toEqual({
      x: CONTENT_VIEW_PADDING,
      y: 0,
    });
    // Dragging content down past the top padding is blocked (top clamp kept).
    expect(clampPanToContent({ x: 0, y: 100 }, 1, viewport, content)).toEqual({
      x: CONTENT_VIEW_PADDING,
      y: CONTENT_VIEW_PADDING,
    });
    // Dragging content up past the bottom keeps the reserve below content.
    expect(clampPanToContent({ x: 0, y: -5000 }, 1, viewport, content)).toEqual({
      x: CONTENT_VIEW_PADDING,
      y: 800 - CONTENT_VIEW_PADDING - 2000 - bottomReserve,
    });
    // The content bottom can move above the viewport bottom by the reserve,
    // so the blank area below remains reachable for selection/new blocks.
    const panned = clampPanToContent({ x: 0, y: -5000 }, 1, viewport, content);
    expect(content.bottom + panned.y).toBe(viewport.height - CONTENT_VIEW_PADDING - bottomReserve);
    // A valid pan in between is preserved.
    expect(clampPanToContent({ x: 0, y: -500 }, 1, viewport, content)).toEqual({
      x: CONTENT_VIEW_PADDING,
      y: -500,
    });
  });

  it('allows horizontal panning for content wider than the viewport', () => {
    const content = { left: 0, top: 0, right: 1000, bottom: 100 };
    const viewport = { width: 800, height: 600 };

    expect(clampPanToContent({ x: 500, y: 0 }, 1, viewport, content)).toEqual({
      x: CONTENT_VIEW_PADDING,
      y: CONTENT_VIEW_PADDING,
    });
    expect(clampPanToContent({ x: -500, y: 0 }, 1, viewport, content)).toEqual({
      x: 800 - CONTENT_VIEW_PADDING - 1000,
      y: CONTENT_VIEW_PADDING,
    });
    expect(clampPanToContent({ x: -100, y: 0 }, 1, viewport, content)).toEqual({
      x: -100,
      y: CONTENT_VIEW_PADDING,
    });
  });

  it('recomputes bounds with zoom !== 1', () => {
    const content = { left: 0, top: 0, right: 300, bottom: 400 };
    const viewport = { width: 800, height: 600 };

    // At zoom 2: height 800 > 552 (pannable), width 600 <= 752 (pinned).
    expect(clampPanToContent({ x: 0, y: 100 }, 2, viewport, content)).toEqual({
      x: CONTENT_VIEW_PADDING,
      y: CONTENT_VIEW_PADDING,
    });
    expect(clampPanToContent({ x: 0, y: -1000 }, 2, viewport, content)).toEqual({
      x: CONTENT_VIEW_PADDING,
      y: 600 - CONTENT_VIEW_PADDING - 400 * 2 - contentBottomPanReserve(600),
    });
    // At zoom 0.5 the content fits both axes -> pinned top/left.
    expect(clampPanToContent({ x: 0, y: -1000 }, 0.5, viewport, content)).toEqual({
      x: CONTENT_VIEW_PADDING,
      y: CONTENT_VIEW_PADDING,
    });
  });

  it('still allows the bottom reserve when content fits the available range', () => {
    const content = { left: 0, top: 0, right: 400, bottom: 752 };
    const viewport = { width: 800, height: 800 };
    const reserve = contentBottomPanReserve(viewport.height);
    // Content fits vertically, but the blank area below it can now be panned
    // into view instead of snapping the viewport to the content bottom.
    expect(clampPanToContent({ x: 0, y: -200 }, 1, viewport, content, 24)).toEqual({
      x: 24,
      y: -200,
    });
    expect(clampPanToContent({ x: 0, y: -5000 }, 1, viewport, content, 24)).toEqual({
      x: 24,
      y: 800 - 24 - 752 - reserve,
    });
  });

  it('supports custom padding and returns pan unchanged for unusable viewport sizes', () => {
    const content = { left: 0, top: 0, right: 100, bottom: 100 };
    expect(clampPanToContent({ x: 0, y: 0 }, 1, { width: 500, height: 500 }, content, 0)).toEqual({
      x: 0,
      y: 0,
    });
    expect(clampPanToContent({ x: 10, y: 20 }, 1, { width: 0, height: 500 }, content)).toEqual({
      x: 10,
      y: 20,
    });
  });

  it('clamps a full viewport against content bounds', () => {
    const content = { left: 0, top: 0, right: 500, bottom: 2000 };
    expect(
      clampViewportToContent(
        { x: 0, y: -5000, zoom: 1 },
        { width: 1000, height: 800 },
        content,
      ),
    ).toEqual({
      x: CONTENT_VIEW_PADDING,
      y: 800 - CONTENT_VIEW_PADDING - 2000 - contentBottomPanReserve(800),
      zoom: 1,
    });
  });

  it('includes a divider footprint in getContentBounds and the bottom pan clamp', () => {
    const dividerTop = 900;
    const content = getContentBounds([
      { x: 40, y: 0, width: 600, height: 100 },
      { x: 40, y: dividerTop, width: 600, height: DIVIDER_BLOCK_HEIGHT },
    ]);
    expect(content).toEqual({
      left: 40,
      top: 0,
      right: 640,
      bottom: dividerTop + DIVIDER_BLOCK_HEIGHT,
    });

    const viewport = { width: 1000, height: 800 };
    const pan = clampPanToContent({ x: 0, y: -9999 }, 1, viewport, content!);
    expect(pan.y).toBe(
      viewport.height -
        CONTENT_VIEW_PADDING -
        (dividerTop + DIVIDER_BLOCK_HEIGHT) -
        contentBottomPanReserve(viewport.height),
    );
  });

  it('keeps the bottom reserve after content shrinks instead of snapping to its edge', () => {
    const viewport = { width: 1000, height: 800 };
    const reserve = contentBottomPanReserve(viewport.height);
    const before = { left: 0, top: 0, right: 500, bottom: 2000 };
    const panAtBottom = clampPanToContent({ x: 0, y: -9999 }, 1, viewport, before);
    expect(panAtBottom.y).toBe(800 - CONTENT_VIEW_PADDING - 2000 - reserve);

    // Bottom block removed / moved up (e.g. IMAGE «↑»): content ends 500px
    // higher. The old pan is outside the new lower bound, but the clamp pulls
    // back only until the reserve remains below the content — never all the
    // way to the content edge.
    const after = { left: 0, top: 0, right: 500, bottom: 1500 };
    const pannedAfter = clampPanToContent(panAtBottom, 1, viewport, after);
    expect(pannedAfter.y).toBe(800 - CONTENT_VIEW_PADDING - 1500 - reserve);
    expect(after.bottom + pannedAfter.y).toBe(
      viewport.height - CONTENT_VIEW_PADDING - reserve,
    );
    // Still strictly more blank space below the content than the edge clamp.
    expect(pannedAfter.y).toBeLessThan(800 - CONTENT_VIEW_PADDING - 1500);
  });

  it('lets a short content block pan down far enough to select/add below it', () => {
    const viewport = { width: 1000, height: 800 };
    const reserve = contentBottomPanReserve(viewport.height);
    const content = { left: 0, top: 0, right: 500, bottom: 600 };
    const pan = clampPanToContent({ x: 0, y: -9999 }, 1, viewport, content);
    expect(pan.y).toBe(800 - CONTENT_VIEW_PADDING - 600 - reserve);
    // The blank region below the content is at least the configured reserve.
    expect(viewport.height - (content.bottom + pan.y)).toBeGreaterThanOrEqual(reserve);
  });
});
