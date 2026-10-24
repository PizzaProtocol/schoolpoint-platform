import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DrawingBlockContent, DrawingStroke } from './drawing';
import {
  DEFAULT_STROKE_COLOR,
  DEFAULT_STROKE_WIDTH,
  drawingBounds,
  drawingHeight,
  drawingWidth,
  MIN_POINT_DISTANCE,
  sampleStrokePoint,
  sanitizeDrawingBlock,
  splitStrokeByEraser,
  splitStrokesByEraser,
  strokeBounds,
  strokePathD,
} from './drawing';
import { clearDrawings, drawingsStorageKey, loadDrawings } from './drawingPersistence';

function stroke(points: Array<{ x: number; y: number }>): DrawingStroke {
  return { id: 's1', points, color: '#123456', width: 3 };
}

describe('drawing model — bounds', () => {
  it('computes the bounding box of a single stroke', () => {
    const s = stroke([
      { x: 10, y: 20 },
      { x: 40, y: 5 },
      { x: 30, y: 60 },
    ]);
    expect(strokeBounds(s)).toEqual({ minX: 10, minY: 5, maxX: 40, maxY: 60 });
  });

  it('derives node size from the union of all strokes', () => {
    const drawing: DrawingBlockContent = {
      id: 'd1',
      strokes: [
        stroke([
          { x: 100, y: 100 },
          { x: 120, y: 110 },
        ]),
        stroke([
          { x: 200, y: 300 },
          { x: 210, y: 320 },
        ]),
      ],
    };
    const bounds = drawingBounds(drawing.strokes);
    expect(bounds).toEqual({ minX: 100, minY: 100, maxX: 210, maxY: 320 });
    expect(drawingWidth(bounds)).toBe(110);
    expect(drawingHeight(bounds)).toBe(220);
  });

  it('bounds are derived data — points stay the source of truth', () => {
    const drawing: DrawingBlockContent = { id: 'd1', strokes: [stroke([{ x: 5, y: 5 }])] };
    const bounds = drawingBounds(drawing.strokes);
    bounds.minX = 9999; // mutating derived data must not affect the model
    expect(drawing.strokes[0].points[0]).toEqual({ x: 5, y: 5 });
  });
});

describe('drawing model — point sampling', () => {
  it('drops points closer than the minimum distance', () => {
    const a = { x: 0, y: 0 };
    const near = { x: 0.5, y: 0.5 };
    const far = { x: 5, y: 0 };
    let points: DrawingStroke['points'] = [];
    points = sampleStrokePoint(points, a);
    expect(points).toHaveLength(1);
    points = sampleStrokePoint(points, near);
    expect(points).toHaveLength(1); // same object kept (no churn)
    points = sampleStrokePoint(points, far);
    expect(points).toHaveLength(2);
    expect(points[1]).toEqual(far);
  });

  it('keeps the first point regardless of distance', () => {
    const points = sampleStrokePoint([], { x: 42, y: -7 });
    expect(points).toEqual([{ x: 42, y: -7 }]);
  });
});

describe('drawing model — path', () => {
  it('builds an SVG polyline path in flow coordinates', () => {
    expect(
      strokePathD([
        { x: 1, y: 2 },
        { x: 3, y: 4 },
      ]),
    ).toBe('M 1 2 L 3 4');
    expect(strokePathD([])).toBe('');
  });
});

describe('drawing model — sanitizer (untrusted localStorage)', () => {
  it('accepts a well-formed drawing', () => {
    const drawing = {
      id: 'd1',
      strokes: [
        {
          id: 's1',
          points: [
            { x: 1, y: 2 },
            { x: 3, y: 4 },
          ],
          color: '#ff0000',
          width: 2.5,
        },
      ],
    };
    expect(sanitizeDrawingBlock(drawing)).toEqual(drawing);
  });

  it('rejects non-objects, missing ids and empty strokes', () => {
    expect(sanitizeDrawingBlock(null)).toBeNull();
    expect(sanitizeDrawingBlock([])).toBeNull();
    expect(sanitizeDrawingBlock({ strokes: [] })).toBeNull();
    expect(sanitizeDrawingBlock({ id: 'd1', strokes: [{ id: 's1', points: [] }] })).toBeNull();
  });

  it('drops malformed points but keeps valid strokes', () => {
    const drawing = {
      id: 'd1',
      strokes: [
        {
          id: 's1',
          points: [
            { x: 'bad', y: 2 },
            { x: 3, y: 4 },
            { x: Infinity, y: 0 },
          ],
          color: 42,
          width: 'wide',
        },
      ],
    };
    expect(sanitizeDrawingBlock(drawing)).toEqual({
      id: 'd1',
      strokes: [{ id: 's1', points: [{ x: 3, y: 4 }], color: DEFAULT_STROKE_COLOR, width: DEFAULT_STROKE_WIDTH }],
    });
  });

  it('caps strokes per drawing and points per stroke', () => {
    const manyStrokes = Array.from({ length: 600 }, (_, i) => ({
      id: `s${i}`,
      points: [{ x: i, y: i }],
      color: '#000000',
      width: 1,
    }));
    const manyPoints = Array.from({ length: 12_000 }, (_, i) => ({ x: i, y: i }));
    const drawing = { id: 'd1', strokes: [...manyStrokes, { id: 'big', points: manyPoints, color: '#000000', width: 1 }] };
    const sanitized = sanitizeDrawingBlock(drawing);
    expect(sanitized).not.toBeNull();
    expect(sanitized!.strokes.length).toBeLessThanOrEqual(512);
    expect(sanitized!.strokes[0].points.length).toBeLessThanOrEqual(10_000);
  });
});

describe('drawingPersistence (localStorage overlay)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('returns an empty list when nothing was stored', () => {
    expect(loadDrawings(42)).toEqual([]);
  });

  it('round-trips committed drawings', () => {
    const drawings: DrawingBlockContent[] = [
      {
        id: 'd1',
        strokes: [
          {
            id: 's1',
            points: [
              { x: 10.5, y: -20 },
              { x: 30, y: 5 },
            ],
            color: '#5c6bc0',
            width: 3,
          },
        ],
      },
    ];
    localStorage.setItem(drawingsStorageKey(42), JSON.stringify(drawings));
    expect(loadDrawings(42)).toEqual(drawings);
    // The raw payload is an array keyed per lesson.
    expect(localStorage.getItem(drawingsStorageKey(42))).toContain('"id":"d1"');
  });

  it('isolates drawings per lesson', () => {
    localStorage.setItem(drawingsStorageKey(1), JSON.stringify([{ id: 'd1', strokes: [{ id: 's1', points: [{ x: 0, y: 0 }], color: '#000000', width: 1 }] }]));
    expect(loadDrawings(2)).toEqual([]);
    expect(loadDrawings(1)).toHaveLength(1);
  });

  it('yields an empty list for malformed storage', () => {
    localStorage.setItem(drawingsStorageKey(9), 'not-json');
    expect(loadDrawings(9)).toEqual([]);
    localStorage.setItem(drawingsStorageKey(9), JSON.stringify({ not: 'an array' }));
    expect(loadDrawings(9)).toEqual([]);
  });

  it('keeps valid drawings when the stored payload contains garbage entries', () => {
    const drawing: DrawingBlockContent = {
      id: 'd1',
      strokes: [{ id: 's1', points: [{ x: 1, y: 1 }], color: '#000000', width: 1 }],
    };
    localStorage.setItem(drawingsStorageKey(9), JSON.stringify([drawing, null, { nope: true }]));
    expect(loadDrawings(9)).toEqual([drawing]);
  });

  it('clearDrawings removes the lesson key', () => {
    localStorage.setItem(drawingsStorageKey(42), JSON.stringify([{ id: 'd1', strokes: [{ id: 's1', points: [{ x: 0, y: 0 }], color: '#000000', width: 1 }] }]));
    clearDrawings(42);
    expect(loadDrawings(42)).toEqual([]);
    expect(localStorage.getItem(drawingsStorageKey(42))).toBeNull();
  });

  it('MIN_POINT_DISTANCE is a positive flow-unit threshold', () => {
    expect(MIN_POINT_DISTANCE).toBeGreaterThan(0);
  });
});

describe('eraser — splitStrokeByEraser', () => {
  it('returns the original stroke when eraser path is empty', () => {
    const s = stroke([{ x: 0, y: 0 }, { x: 100, y: 0 }]);
    expect(splitStrokeByEraser(s, [], 10)).toEqual([s]);
  });

  it('returns the original stroke when no points are erased', () => {
    const s = stroke([{ x: 0, y: 0 }, { x: 100, y: 0 }]);
    // Eraser far away from the stroke.
    const result = splitStrokeByEraser(s, [{ x: 0, y: 100 }], 5);
    expect(result).toEqual([s]);
  });

  it('erases the middle of a stroke, producing two parts', () => {
    const s = stroke([
      { x: 0, y: 0 },
      { x: 25, y: 0 },
      { x: 50, y: 0 },
      { x: 75, y: 0 },
      { x: 100, y: 0 },
    ]);
    // Eraser at the center (x=50), radius 10 covers ~40-60.
    const result = splitStrokeByEraser(s, [{ x: 50, y: 0 }], 10);
    expect(result.length).toBe(2);
    // First part: points before the eraser.
    expect(result[0].points[0].x).toBe(0);
    expect(result[0].points[result[0].points.length - 1].x).toBeLessThan(50);
    // Second part: points after the eraser.
    expect(result[1].points[0].x).toBeGreaterThan(50);
    expect(result[1].points[result[1].points.length - 1].x).toBe(100);
  });

  it('erases the beginning of a stroke', () => {
    const s = stroke([
      { x: 0, y: 0 },
      { x: 25, y: 0 },
      { x: 50, y: 0 },
      { x: 75, y: 0 },
      { x: 100, y: 0 },
    ]);
    // Eraser at the start.
    const result = splitStrokeByEraser(s, [{ x: 5, y: 0 }], 15);
    expect(result.length).toBe(1);
    expect(result[0].points[0].x).toBeGreaterThan(0);
  });

  it('erases the end of a stroke', () => {
    const s = stroke([
      { x: 0, y: 0 },
      { x: 25, y: 0 },
      { x: 50, y: 0 },
      { x: 75, y: 0 },
      { x: 100, y: 0 },
    ]);
    // Eraser at the end.
    const result = splitStrokeByEraser(s, [{ x: 95, y: 0 }], 15);
    expect(result.length).toBe(1);
    expect(result[0].points[result[0].points.length - 1].x).toBeLessThan(100);
  });

  it('completely erases a stroke', () => {
    const s = stroke([{ x: 0, y: 0 }, { x: 10, y: 0 }]);
    // Eraser covers the entire short stroke.
    const result = splitStrokeByEraser(s, [{ x: 5, y: 0 }], 20);
    expect(result).toEqual([]);
  });

  it('all sub-strokes have unique IDs', () => {
    const s = stroke([
      { x: 0, y: 0 },
      { x: 25, y: 0 },
      { x: 50, y: 0 },
      { x: 75, y: 0 },
      { x: 100, y: 0 },
    ]);
    const result = splitStrokeByEraser(s, [{ x: 50, y: 0 }], 10);
    const ids = result.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('preserves color and width on sub-strokes', () => {
    const s: DrawingStroke = {
      id: 's1',
      points: [
        { x: 0, y: 0 },
        { x: 25, y: 0 },
        { x: 50, y: 0 },
        { x: 75, y: 0 },
        { x: 100, y: 0 },
      ],
      color: '#FF0000',
      width: 5,
    };
    const result = splitStrokeByEraser(s, [{ x: 50, y: 0 }], 10);
    for (const part of result) {
      expect(part.color).toBe('#FF0000');
      expect(part.width).toBe(5);
    }
  });
});

describe('eraser — splitStrokesByEraser (crossing strokes)', () => {
  it('erases only the targeted stroke at an intersection', () => {
    // Horizontal stroke A.
    const strokeA: DrawingStroke = {
      id: 'a',
      points: [
        { x: 0, y: 50 },
        { x: 50, y: 50 },
        { x: 100, y: 50 },
      ],
      color: '#FF0000',
      width: 3,
    };
    // Vertical stroke B, crossing A at (50, 50).
    const strokeB: DrawingStroke = {
      id: 'b',
      points: [
        { x: 50, y: 0 },
        { x: 50, y: 50 },
        { x: 50, y: 100 },
      ],
      color: '#00FF00',
      width: 3,
    };
    // Eraser passes horizontally through stroke A at y=50, away from B's
    // non-intersecting points. Use a small radius to only hit A.
    const eraserPath = [
      { x: 10, y: 50 },
      { x: 30, y: 50 },
    ];
    const result = splitStrokesByEraser([strokeA, strokeB], eraserPath, 8);
    // Stroke B should remain intact (all 3 points, same color).
    const bParts = result.filter((s) => s.color === '#00FF00');
    expect(bParts.length).toBe(1);
    expect(bParts[0].points.length).toBe(3);
    // All result IDs must be unique.
    const ids = result.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('erases only the targeted stroke at a crossing (vertical eraser)', () => {
    const strokeA: DrawingStroke = {
      id: 'a',
      points: [
        { x: 0, y: 50 },
        { x: 50, y: 50 },
        { x: 100, y: 50 },
      ],
      color: '#FF0000',
      width: 3,
    };
    const strokeB: DrawingStroke = {
      id: 'b',
      points: [
        { x: 50, y: 0 },
        { x: 50, y: 50 },
        { x: 50, y: 100 },
      ],
      color: '#00FF00',
      width: 3,
    };
    // Eraser passes vertically through stroke B at x=50, away from A's
    // non-intersecting points.
    const eraserPath = [
      { x: 50, y: 10 },
      { x: 50, y: 30 },
    ];
    const result = splitStrokesByEraser([strokeA, strokeB], eraserPath, 8);
    // Stroke A should remain intact.
    const aParts = result.filter((s) => s.color === '#FF0000');
    expect(aParts.length).toBe(1);
    expect(aParts[0].points.length).toBe(3);
    const ids = result.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('does not mutate original stroke objects', () => {
    const s: DrawingStroke = {
      id: 's1',
      points: [
        { x: 0, y: 0 },
        { x: 25, y: 0 },
        { x: 50, y: 0 },
        { x: 75, y: 0 },
        { x: 100, y: 0 },
      ],
      color: '#123456',
      width: 3,
    };
    const originalPoints = [...s.points];
    splitStrokeByEraser(s, [{ x: 50, y: 0 }], 10);
    expect(s.points).toEqual(originalPoints);
  });

  it('handles fast eraser (sparse path) correctly', () => {
    const s = stroke([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 20, y: 0 },
      { x: 30, y: 0 },
      { x: 40, y: 0 },
      { x: 50, y: 0 },
      { x: 60, y: 0 },
      { x: 70, y: 0 },
      { x: 80, y: 0 },
      { x: 90, y: 0 },
      { x: 100, y: 0 },
    ]);
    // Fast eraser: only two positions far apart.
    const eraserPath = [{ x: 30, y: 0 }, { x: 70, y: 0 }];
    const result = splitStrokeByEraser(s, eraserPath, 10);
    // Should erase points in the 30-70 range.
    expect(result.length).toBeGreaterThanOrEqual(1);
    const ids = result.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});