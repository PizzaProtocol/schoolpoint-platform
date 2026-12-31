import { afterEach, describe, it, expect, vi } from 'vitest';
import {
  mapDetectedFieldsToExerciseFields,
  clampImageRect,
  sanitizeImageDetectedFields,
  validateImageDetectedRect,
  resolveDetectorUrls,
  detectFieldsFromPdfBytes,
  detectFieldsWithMetaFromPdfBytes,
  detectFieldsFromDocumentBytes,
} from './detectorClient';
import type { PdfExerciseField } from '../model/types';
import { detectFallbackFieldsFromRgba } from './fallbackImageLineDetector';

/**
 * Runtime-trace regression (Case B/C guard): a backend response with
 * 6 CHECKBOX + 5 TEXT must survive frontend mapping untouched —
 * same count per type, unique IDs, rects intact (0.1 rounding only).
 * Mirrors the real 6-checkbox worksheet scenario.
 */
function rawCheckbox(x: number, y: number, size = 40) {
  return { page: 0, rect: { x, y, width: size, height: size }, confidence: 0.9, type: 'CHECKBOX' as const };
}

function rawText(x: number, y: number, w = 800) {
  return { page: 0, rect: { x, y, width: w, height: 27 }, confidence: 0.75, type: 'TEXT' as const };
}

describe('detectorClient IMAGE mapping (6 CHECKBOX runtime trace)', () => {
  it('preserves all 6 CHECKBOX + 5 TEXT through mapping', () => {
    const raw = [
      ...[112, 282, 452, 622, 792, 962].map((y) => rawCheckbox(800, y)),
      ...[400, 500, 600, 700, 800].map((y) => rawText(100, y)),
    ];
    const fields = mapDetectedFieldsToExerciseFields(raw, { yOrigin: 'top' });
    expect(fields).toHaveLength(11);
    expect(fields.filter((f) => f.type === 'CHECKBOX')).toHaveLength(6);
    expect(fields.filter((f) => f.type === 'TEXT')).toHaveLength(5);
  });

  it('assigns unique IDs to all applied fields', () => {
    const raw = [...[112, 282, 452, 622, 792, 962].map((y) => rawCheckbox(800, y))];
    const fields = mapDetectedFieldsToExerciseFields(raw, { yOrigin: 'top' });
    expect(new Set(fields.map((f) => f.id)).size).toBe(6);
  });

  it('keeps IMAGE top-left coordinates intact', () => {
    const fields = mapDetectedFieldsToExerciseFields([rawCheckbox(799, 159, 38)], { yOrigin: 'top' });
    expect(fields[0].rect).toEqual({ x: 799, y: 159, width: 38, height: 38 });
    expect(fields[0].pageIndex).toBe(0);
  });

  it('drops only invalid rects, never valid checkboxes', () => {
    const raw = [
      rawCheckbox(800, 112),
      { page: 0, rect: { x: 1, y: 1, width: 0, height: 10 }, confidence: 0.5, type: 'CHECKBOX' as const },
      { page: -1, rect: { x: 1, y: 1, width: 10, height: 10 }, confidence: 0.5, type: 'TEXT' as const },
    ];
    const fields = mapDetectedFieldsToExerciseFields(raw, { yOrigin: 'top' });
    expect(fields).toHaveLength(1);
    expect(fields[0].type).toBe('CHECKBOX');
  });

  it('clampImageRect keeps in-bounds checkbox rects unchanged', () => {
    const rect = { x: 799, y: 159, width: 38, height: 38 };
    expect(clampImageRect(rect, 1000, 1200)).toEqual(rect);
  });

  it('passes detector provenance through for diagnostics', () => {
    const raw = [
      { page: 0, rect: { x: 10, y: 20, width: 60, height: 15 }, confidence: 0.9, type: 'TEXT', source: 'UNDERSCORE', candidateType: 'INLINE_BLANK' },
      { page: 0, rect: { x: 100, y: 20, width: 80, height: 15 }, confidence: 0.8, type: 'TEXT', source: 'OPENCV', candidateType: 'HORIZONTAL_LINE' },
      { page: 0, rect: { x: 200, y: 20, width: 40, height: 15 }, confidence: 0.7, type: 'TEXT', candidateType: 'VECTOR_LINE' },
    ];
    const fields = mapDetectedFieldsToExerciseFields(raw);
    expect(fields).toHaveLength(3);
    // source wins over geometry kind
    expect(fields[0].detectionSource).toBe('UNDERSCORE');
    expect(fields[0].detectionConfidence).toBe(0.9);
    expect(fields[1].detectionSource).toBe('OPENCV');
    // fallback to candidateType when source is absent
    expect(fields[2].detectionSource).toBe('VECTOR_LINE');
  });
});

describe('IMAGE rect validation, filtering and clamping', () => {
  const rawField = (
    id: string,
    rect: { x: number; y: number; width: number; height: number },
    type: 'TEXT' | 'CHECKBOX' = 'TEXT',
  ): DetectedFieldResponse => ({
    page: 0, rect, confidence: 0.8, type,
  }) as DetectedFieldResponse;

  type DetectedFieldResponse = import('./detectorClient').DetectedFieldResponse;

  it('drops page-wide header/instruction frames and keeps normal input lines', () => {
    const fields = mapDetectedFieldsToExerciseFields([
      rawField('header', { x: 0, y: 0, width: 950, height: 80 }),
      rawField('instruction', { x: 20, y: 120, width: 600, height: 40 }),
      rawField('answer', { x: 40, y: 300, width: 160, height: 28 }),
    ], { yOrigin: 'top', imageWidth: 1000, imageHeight: 1200 });
    expect(fields.map((f) => f.rect)).toEqual([{ x: 40, y: 300, width: 160, height: 28 }]);
  });

  it('rejects extreme aspect ratios and tiny noise, clamps out-of-bounds rects', () => {
    const bounds = { width: 1000, height: 800 };
    expect(validateImageDetectedRect({ x: 10, y: 10, width: 900, height: 10 }, 'TEXT', bounds)).toBeNull();
    expect(validateImageDetectedRect({ x: 10, y: 10, width: 6, height: 6 }, 'TEXT', bounds)).toBeNull();
    expect(validateImageDetectedRect({ x: -20, y: 100, width: 180, height: 30 }, 'TEXT', bounds))
      .toEqual({ x: 0, y: 100, width: 160, height: 30 });
    expect(validateImageDetectedRect({ x: 960, y: 100, width: 100, height: 30 }, 'TEXT', bounds))
      .toEqual({ x: 960, y: 100, width: 40, height: 30 });
  });

  it('validates checkbox size/squareness and rejects huge or stretched boxes', () => {
    const bounds = { width: 800, height: 600 };
    expect(validateImageDetectedRect({ x: 100, y: 100, width: 28, height: 28 }, 'CHECKBOX', bounds))
      .toEqual({ x: 100, y: 100, width: 28, height: 28 });
    expect(validateImageDetectedRect({ x: 0, y: 0, width: 400, height: 300 }, 'CHECKBOX', bounds)).toBeNull();
    expect(validateImageDetectedRect({ x: 20, y: 20, width: 120, height: 20 }, 'CHECKBOX', bounds)).toBeNull();
  });

  it('drops a large container frame when a smaller valid field sits inside it', () => {
    const fields: PdfExerciseField[] = [
      {
        id: 'line', name: 'line', type: 'TEXT', pageIndex: 0,
        rect: { x: 40, y: 200, width: 500, height: 80 },
        value: '', required: false, readOnly: false,
      },
      {
        id: 'inner', name: 'inner', type: 'TEXT', pageIndex: 0,
        rect: { x: 80, y: 220, width: 120, height: 24 },
        value: '', required: false, readOnly: false,
      },
    ];
    const kept = sanitizeImageDetectedFields(fields, 1000, 1200);
    expect(kept.map((f) => f.id)).toEqual(['inner']);
  });

  it('drops a thinly nested container even when it passes geometry validation alone', () => {
    const fields: PdfExerciseField[] = [
      {
        id: 'thin-container', name: 'thin-container', type: 'TEXT', pageIndex: 0,
        rect: { x: 40, y: 300, width: 500, height: 20 },
        value: '', required: false, readOnly: false,
      },
      {
        id: 'inner', name: 'inner', type: 'TEXT', pageIndex: 0,
        rect: { x: 120, y: 302, width: 120, height: 16 },
        value: '', required: false, readOnly: false,
      },
    ];
    const kept = sanitizeImageDetectedFields(fields, 1000, 1200);
    expect(kept.map((f) => f.id)).toEqual(['inner']);
  });

  it('rejects noisy instruction rows, whole text lines and wide tall frames', () => {
    const bounds = { width: 800, height: 1200 };
    // Typical IMAGE detector text line height (~15pt ≈ 31px) spanning most
    // of the row: must not survive as field_2..field_5.
    expect(validateImageDetectedRect({ x: 60, y: 180, width: 560, height: 32 }, 'TEXT', bounds)).toBeNull();
    expect(validateImageDetectedRect({ x: 40, y: 300, width: 500, height: 30 }, 'TEXT', bounds)).toBeNull();
    expect(validateImageDetectedRect({ x: 100, y: 420, width: 320, height: 60 }, 'TEXT', bounds)).toBeNull();
    // Very tall source image must not raise the header-row height gate.
    expect(validateImageDetectedRect(
      { x: 30, y: 600, width: 500, height: 60 },
      'TEXT',
      { width: 800, height: 2400 },
    )).toBeNull();
    // Normal answer blank and checkbox still pass.
    expect(validateImageDetectedRect({ x: 40, y: 700, width: 180, height: 26 }, 'TEXT', bounds))
      .toEqual({ x: 40, y: 700, width: 180, height: 26 });
    expect(validateImageDetectedRect({ x: 40, y: 760, width: 28, height: 28 }, 'CHECKBOX', bounds))
      .toEqual({ x: 40, y: 760, width: 28, height: 28 });
  });

  it('rejects mostly off-canvas shifted candidates instead of clamping them into fields', () => {
    const bounds = { width: 800, height: 600 };
    // Only 1/3 of the box is inside the image (< 35% visibility rule).
    expect(validateImageDetectedRect({ x: 700, y: 100, width: 300, height: 30 }, 'TEXT', bounds)).toBeNull();
    expect(validateImageDetectedRect({ x: -120, y: 100, width: 150, height: 30 }, 'TEXT', bounds)).toBeNull();
  });

  it('local fallback finds isolated answer underlines and ignores colored decorative rules', () => {
    const width = 800;
    const height = 600;
    const rgba = new Uint8ClampedArray(width * height * 4).fill(255);
    const paintRect = (x0: number, y0: number, w: number, h: number, r: number, g: number, b: number) => {
      for (let y = y0; y < y0 + h; y += 1) {
        for (let x = x0; x < x0 + w; x += 1) {
          const p = (y * width + x) * 4;
          rgba[p] = r;
          rgba[p + 1] = g;
          rgba[p + 2] = b;
          rgba[p + 3] = 255;
        }
      }
    };
    // Two real gray fill-in underlines.
    paintRect(160, 200, 160, 2, 120, 120, 120);
    paintRect(420, 350, 200, 2, 110, 110, 110);
    // Orange decorative rule (high chroma) must be ignored.
    paintRect(80, 100, 420, 2, 240, 150, 20);

    const fields = detectFallbackFieldsFromRgba(rgba, width, height);
    expect(fields).toHaveLength(2);
    expect(fields[0]).toMatchObject({
      type: 'TEXT',
      rect: { x: 160, y: 187, width: 160, height: 18 },
      detectionSource: 'LOCAL_LINE',
    });
    expect(fields[1]).toMatchObject({
      type: 'TEXT',
      rect: { x: 420, y: 337, width: 200, height: 18 },
      detectionSource: 'LOCAL_LINE',
    });
    // The underline (y=200, thickness 2) sits at the bottom edge of the field.
    expect(fields[0].rect.y + fields[0].rect.height).toBe(205);
    expect(fields[1].rect.y + fields[1].rect.height).toBe(355);
  });

  it('uses detector dimensions before mapping and falls back to known client dimensions', async () => {
    vi.stubEnv('VITE_PDF_DETECTOR_URL', '');
    vi.resetModules();
    const payload = {
      fields: [
        { page: 0, rect: { x: 0, y: 0, width: 950, height: 90 }, confidence: 0.8, type: 'TEXT' },
        { page: 0, rect: { x: 50, y: 200, width: 140, height: 26 }, confidence: 0.8, type: 'TEXT' },
        { page: 0, rect: { x: 300, y: 200, width: 24, height: 24 }, confidence: 0.9, type: 'CHECKBOX' },
      ],
      diagnostics: {
        total_candidates: 3,
        processing_time_ms: 1,
        sourceType: 'IMAGE',
        pages: [{ pageIndex: 0, width: 800, height: 600 }],
        image_dimensions: { width: 800, height: 600 },
      },
    };
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    );
    vi.stubGlobal('fetch', fetchMock);
    try {
      const { detectFieldsFromImageBytes: detect } = await import('./detectorClient');
      const res = await detect(new Uint8Array([1, 2, 3]), 'image.png');
      expect(res.imageWidth).toBe(800);
      expect(res.imageHeight).toBe(600);
      expect(res.fields).toHaveLength(2);
      expect(res.fields.map((f) => f.rect)).toEqual([
        { x: 50, y: 200, width: 140, height: 26 },
        { x: 300, y: 200, width: 24, height: 24 },
      ]);
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }

    // No server dimensions: known client dimensions are used for filtering.
    vi.resetModules();
    const payloadNoDims = {
      fields: [
        { page: 0, rect: { x: 0, y: 0, width: 780, height: 100 }, confidence: 0.8, type: 'TEXT' },
        { page: 0, rect: { x: 40, y: 100, width: 120, height: 24 }, confidence: 0.8, type: 'TEXT' },
      ],
      diagnostics: { total_candidates: 2, processing_time_ms: 1, sourceType: 'IMAGE' },
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify(payloadNoDims), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    ));
    try {
      const { detectFieldsFromImageBytes: detect } = await import('./detectorClient');
      const res = await detect(new Uint8Array([1, 2, 3]), 'image.png', undefined, { width: 800, height: 600 });
      expect(res.imageWidth).toBe(800);
      expect(res.imageHeight).toBe(600);
      expect(res.fields.map((f) => f.rect)).toEqual([{ x: 40, y: 100, width: 120, height: 24 }]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('E4.1 detector response contract (candidateType / baseline / lines)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('parses candidateType, baseline and lines[] while preserving fields ordering', async () => {
    vi.stubEnv('VITE_PDF_DETECTOR_URL', '');
    vi.resetModules();
    const payload = {
      fields: [
        {
          page: 0,
          rect: { x: 70, y: 700, width: 250, height: 15 },
          confidence: 0.91,
          type: 'TEXT',
          source: 'VECTOR',
          candidateType: 'LONG_LINE',
          baseline: { x0: 70, x1: 320, y: 700 },
        },
      ],
      diagnostics: { total_candidates: 1, processing_time_ms: 2.5 },
      lines: [
        {
          page: 0,
          x0: 70,
          x1: 320,
          y: 700,
          thickness: 0.75,
          source: 'VECTOR',
          classifiedAsField: true,
        },
        {
          page: 0,
          x0: 40,
          x1: 560,
          y: 500,
          source: 'OPENCV',
          classifiedAsField: false,
        },
      ],
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    ));

    const result = await detectFieldsWithMetaFromPdfBytes(new Uint8Array([1, 2, 3]));
    expect(result.fields).toHaveLength(1);
    expect(result.fields[0].detectionSource).toBe('VECTOR');
    expect(result.fields[0].detectionCandidateType).toBe('LONG_LINE');
    expect(result.fields[0].detectionBaseline).toEqual({ x0: 70, x1: 320, y: 700 });
    expect(result.lines).toEqual([
      { page: 0, x0: 70, x1: 320, y: 700, thickness: 0.75, source: 'VECTOR', classifiedAsField: true },
      { page: 0, x0: 40, x1: 560, y: 500, source: 'OPENCV', classifiedAsField: false },
    ]);
  });

  it('stays backward compatible with legacy responses without candidateType/baseline/lines', async () => {
    vi.stubEnv('VITE_PDF_DETECTOR_URL', '');
    vi.resetModules();
    const payload = {
      fields: [
        {
          page: 0,
          rect: { x: 10, y: 20, width: 60, height: 15 },
          confidence: 0.8,
          type: 'TEXT',
          source: 'UNDERSCORE',
        },
      ],
      diagnostics: { total_candidates: 1, processing_time_ms: 1 },
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    ));

    const result = await detectFieldsWithMetaFromPdfBytes(new Uint8Array([1, 2, 3]));
    expect(result.lines).toEqual([]);
    expect(result.fields).toHaveLength(1);
    expect(result.fields[0].detectionCandidateType).toBeUndefined();
    expect(result.fields[0].detectionBaseline).toBeUndefined();
  });

  it('keeps detectFieldsFromPdfBytes returning fields array and exposes lines metadata', async () => {
    vi.stubEnv('VITE_PDF_DETECTOR_URL', '');
    vi.resetModules();
    const payload = {
      fields: [],
      diagnostics: { total_candidates: 0, processing_time_ms: 1 },
      lines: [{ page: 0, x0: 0, x1: 100, y: 50, source: 'VECTOR', classifiedAsField: false }],
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    ));

    const fields = await detectFieldsFromPdfBytes(new Uint8Array([1, 2, 3]));
    expect(Array.isArray(fields)).toBe(true);
    expect(fields).toEqual([]);
    expect(fields.lines).toEqual([
      { page: 0, x0: 0, x1: 100, y: 50, source: 'VECTOR', classifiedAsField: false },
    ]);
  });

  it('document detection returns lines alongside fields for PDFs', async () => {
    vi.stubEnv('VITE_PDF_DETECTOR_URL', '');
    vi.resetModules();
    const payload = {
      fields: [],
      diagnostics: { total_candidates: 0, processing_time_ms: 1 },
      lines: [{ page: 0, x0: 5, x1: 55, y: 25, thickness: 1, source: 'OPENCV', classifiedAsField: true }],
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    ));

    const result = await detectFieldsFromDocumentBytes(new Uint8Array([1, 2, 3]), 'doc.pdf');
    expect(result.sourceType).toBe('PDF');
    expect(result.fields).toEqual([]);
    expect(result.lines).toHaveLength(1);
    expect(result.lines[0].source).toBe('OPENCV');
  });
});

describe('E4.5 new candidateType mapping', () => {
  it('maps TABLE_CELL / BRACKET_BLANK / INSERTION_POINT to editable TEXT fields preserving metadata', () => {
    const raw = [
      {
        page: 0,
        rect: { x: 204, y: 667, width: 122, height: 34 },
        confidence: 0.75,
        type: 'TEXT',
        source: 'TABLE_CELL',
        candidateType: 'TABLE_CELL',
        baseline: { x0: 204, x1: 326, y: 667 },
      },
      {
        page: 0,
        rect: { x: 121.18, y: 738.41, width: 25.69, height: 16.49 },
        confidence: 0.78,
        type: 'TEXT',
        source: 'BRACKET_BLANK',
        candidateType: 'BRACKET_BLANK',
        baseline: { x0: 121.18, x1: 146.87, y: 738.41 },
      },
      {
        page: 0,
        rect: { x: 145.04, y: 728.41, width: 56.96, height: 16.49 },
        confidence: 0.72,
        type: 'TEXT',
        source: 'INSERTION_POINT',
        candidateType: 'INSERTION_POINT',
        baseline: { x0: 145.04, x1: 202, y: 728.41 },
      },
    ];
    const fields = mapDetectedFieldsToExerciseFields(raw);
    expect(fields).toHaveLength(3);
    expect(fields.every((f) => f.type === 'TEXT')).toBe(true);
    const byType = new Map(fields.map((f) => [f.detectionCandidateType, f]));
    expect(byType.get('TABLE_CELL')?.detectionBaseline).toEqual({ x0: 204, x1: 326, y: 667 });
    expect(byType.get('BRACKET_BLANK')?.detectionSource).toBe('BRACKET_BLANK');
    expect(byType.get('BRACKET_BLANK')?.detectionBaseline).toEqual({ x0: 121.18, x1: 146.87, y: 738.41 });
    expect(byType.get('INSERTION_POINT')?.detectionBaseline).toEqual({ x0: 145.04, x1: 202, y: 728.41 });
    expect(fields.every((f) => typeof f.id === 'string' && f.value === '')).toBe(true);
  });
});

describe('detector URL resolution', () => {
  it('uses VITE_PDF_DETECTOR_URL for unified, legacy and text endpoints', () => {
    expect(
      resolveDetectorUrls({
        url: 'https://detector.example.com/api/detect-fields',
        isDev: false,
      }),
    ).toEqual({
      detectFieldsUrl: 'https://detector.example.com/api/detect-fields',
      legacyPdfUrl: 'https://detector.example.com/api/pdf/detect-fields',
      detectTextUrl: 'https://detector.example.com/api/detect-text',
    });
  });

  it('accepts an origin or /api prefix and keeps the origin for legacy fallback', () => {
    expect(resolveDetectorUrls({ url: 'https://detector.example.com', isDev: false })).toEqual({
      detectFieldsUrl: 'https://detector.example.com/api/detect-fields',
      legacyPdfUrl: 'https://detector.example.com/api/pdf/detect-fields',
      detectTextUrl: 'https://detector.example.com/api/detect-text',
    });
    expect(resolveDetectorUrls({ url: 'https://example.com/detector/api/', isDev: false })).toEqual({
      detectFieldsUrl: 'https://example.com/detector/api/detect-fields',
      legacyPdfUrl: 'https://example.com/detector/api/pdf/detect-fields',
      detectTextUrl: 'https://example.com/detector/api/detect-text',
    });
  });

  it('uses same-origin reverse-proxy paths in prod when env is unset', () => {
    expect(resolveDetectorUrls({ url: '', isDev: false })).toEqual({
      detectFieldsUrl: '/api/detect-fields',
      legacyPdfUrl: '/api/pdf/detect-fields',
      detectTextUrl: '/api/detect-text',
    });
  });

  it('never falls back to direct localhost:8000 in dev when env is unset (same-origin proxy)', () => {
    expect(resolveDetectorUrls({ url: '', isDev: true })).toEqual({
      detectFieldsUrl: '/api/detect-fields',
      legacyPdfUrl: '/api/pdf/detect-fields',
      detectTextUrl: '/api/detect-text',
    });
  });

  it('still honors an explicit VITE_PDF_DETECTOR_URL override in dev', () => {
    expect(resolveDetectorUrls({ url: 'https://detector.example.com', isDev: true })).toEqual({
      detectFieldsUrl: 'https://detector.example.com/api/detect-fields',
      legacyPdfUrl: 'https://detector.example.com/api/pdf/detect-fields',
      detectTextUrl: 'https://detector.example.com/api/detect-text',
    });
  });
});

describe('detectorClient endpoint selection', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('uses VITE_PDF_DETECTOR_URL and passes it to the legacy fallback on 404', async () => {
    vi.stubEnv('VITE_PDF_DETECTOR_URL', 'https://detector.example.com/api/detect-fields');
    vi.resetModules();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('not found', { status: 404 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            fields: [],
            diagnostics: { total_candidates: 0, processing_time_ms: 1 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    const { detectFieldsFromPdfBytes } = await import('./detectorClient');
    const fields = await detectFieldsFromPdfBytes(new Uint8Array([1, 2, 3]));

    expect(fields).toEqual([]);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      'https://detector.example.com/api/detect-fields',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      'https://detector.example.com/api/pdf/detect-fields',
      expect.objectContaining({ method: 'POST' }),
    );
  });


  it('E3: default call goes to same-origin /api proxy with Authorization header (no localhost:8000)', async () => {
    vi.stubEnv('VITE_PDF_DETECTOR_URL', '');
    localStorage.setItem('sp.auth.access-token.v1', 'jwt-test-token');
    vi.resetModules();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ fields: [], diagnostics: { total_candidates: 0, processing_time_ms: 1 } }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    try {
      const { detectFieldsFromPdfBytes } = await import('./detectorClient');
      await detectFieldsFromPdfBytes(new Uint8Array([1, 2, 3]));
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('/api/detect-fields');
      expect(url).not.toContain('localhost:8000');
      expect(init.headers).toMatchObject({ Authorization: 'Bearer jwt-test-token' });
    } finally {
      localStorage.clear();
    }
  });

  it('E3: timeout aborts the request and yields a clear user-facing error', async () => {
    vi.stubEnv('VITE_PDF_DETECTOR_URL', '');
    vi.resetModules();
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      const signal = init?.signal;
      if (signal?.aborted) {
        reject(new DOMException('Aborted', 'AbortError'));
        return;
      }
      signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
    }));
    vi.stubGlobal('fetch', fetchMock);
    const { detectFieldsFromPdfBytes } = await import('./detectorClient');
    await expect(detectFieldsFromPdfBytes(new Uint8Array([1, 2, 3]), { timeoutMs: 10 }))
      .rejects.toMatchObject({
        name: 'DetectorRequestError',
        code: 'DETECTOR_TIMEOUT',
        message: expect.stringContaining('не ответил вовремя'),
      });
  });

  it('E3: service unavailable 503 maps to a clear manual-mode message', async () => {
    vi.stubEnv('VITE_PDF_DETECTOR_URL', '');
    vi.resetModules();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ code: 'DETECTOR_UNAVAILABLE', message: 'down' }), { status: 503 }),
    ));
    const { detectFieldsFromPdfBytes } = await import('./detectorClient');
    await expect(detectFieldsFromPdfBytes(new Uint8Array([1, 2, 3]))).rejects.toMatchObject({
      status: 503,
      code: 'DETECTOR_UNAVAILABLE',
      message: expect.stringContaining('Поля можно создать вручную'),
    });
  });
});
