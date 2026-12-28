import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { usePdfDocument } from './usePdfDocument';
import { extractAcroFieldsRobust } from '../pdf/acroFormReader';

const getDocumentMock = vi.fn();

vi.mock('react-pdf', () => ({
  pdfjs: {
    getDocument: (...args: unknown[]) => getDocumentMock(...args),
    GlobalWorkerOptions: {},
  },
}));

vi.mock('../pdf/acroFormReader', () => ({
  extractAcroFieldsRobust: vi.fn(async () => ({ fields: [], diagnostics: null })),
}));

/** Minimal valid PDF header bytes (`%PDF-`). */
function pdfBytes(): Uint8Array {
  return new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a]);
}

function deferred<T>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
} {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

interface StubDoc {
  numPages: number;
  fingerprint: string;
  destroy: ReturnType<typeof vi.fn>;
}

function stubDoc(pages: number, fp: string): StubDoc {
  return { numPages: pages, fingerprint: fp, destroy: vi.fn() };
}

beforeEach(() => {
  getDocumentMock.mockReset();
  vi.mocked(extractAcroFieldsRobust).mockClear();
});

describe('usePdfDocument generation guard (Phase 7, GAP-1)', () => {
  it('normal single load resolves to the loaded document', async () => {
    const doc = stubDoc(3, 'fp-single');
    getDocumentMock.mockReturnValue({ promise: Promise.resolve(doc), destroy: vi.fn() });

    const { result } = renderHook(() => usePdfDocument());
    await act(async () => {
      await result.current.loadDocument(pdfBytes());
    });

    expect(result.current.pdf).toBe(doc);
    expect(result.current.numPages).toBe(3);
    expect(result.current.fingerprint).toBe('fp-single');
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('second load supersedes first: stale success cannot replace the current document', async () => {
    const gateA = deferred<StubDoc>();
    const destroyA = vi.fn(() => Promise.resolve());
    const docA = stubDoc(2, 'fp-A');
    const docB = stubDoc(5, 'fp-B');
    getDocumentMock
      .mockReturnValueOnce({ promise: gateA.promise, destroy: destroyA })
      .mockReturnValueOnce({ promise: Promise.resolve(docB), destroy: vi.fn() });

    const { result } = renderHook(() => usePdfDocument());
    let loadA!: Promise<void>;
    act(() => {
      loadA = result.current.loadDocument(pdfBytes());
    });
    await act(async () => {
      await result.current.loadDocument(pdfBytes());
    });
    // Late completion of A — must be dropped, must not touch B.
    gateA.resolve(docA);
    await act(async () => {
      await loadA;
    });

    expect(result.current.pdf).toBe(docB);
    expect(result.current.numPages).toBe(5);
    expect(result.current.error).toBeNull();
    expect(result.current.isLoading).toBe(false);
    // The stale document is destroyed directly; the current one survives.
    expect(docA.destroy).toHaveBeenCalledTimes(1);
    expect(docB.destroy).not.toHaveBeenCalled();
  });

  it('stale failure does not clear the current document', async () => {
    const gateA = deferred<StubDoc>();
    const docB = stubDoc(4, 'fp-B2');
    getDocumentMock
      .mockReturnValueOnce({ promise: gateA.promise, destroy: vi.fn(() => Promise.resolve()) })
      .mockReturnValueOnce({ promise: Promise.resolve(docB), destroy: vi.fn() });

    const { result } = renderHook(() => usePdfDocument());
    let loadA!: Promise<void>;
    act(() => {
      loadA = result.current.loadDocument(pdfBytes());
    });
    await act(async () => {
      await result.current.loadDocument(pdfBytes());
    });
    gateA.reject(new Error('CORRUPTED_PDF: stale boom'));
    await act(async () => {
      await loadA;
    });

    expect(result.current.pdf).toBe(docB);
    expect(result.current.numPages).toBe(4);
    expect(result.current.error).toBeNull();
    expect(docB.destroy).not.toHaveBeenCalled();
  });

  it('stale finally cannot clear the newer loading task from the ref', async () => {
    const gateA = deferred<StubDoc>();
    const gateB = deferred<StubDoc>();
    const destroyTaskA = vi.fn(() => Promise.resolve());
    const destroyTaskB = vi.fn(() => Promise.resolve());
    const docB = stubDoc(6, 'fp-B3');
    getDocumentMock
      .mockReturnValueOnce({ promise: gateA.promise, destroy: destroyTaskA })
      .mockReturnValueOnce({ promise: gateB.promise, destroy: destroyTaskB });

    const { result } = renderHook(() => usePdfDocument());
    let loadA!: Promise<void>;
    let loadB!: Promise<void>;
    act(() => {
      loadA = result.current.loadDocument(pdfBytes());
    });
    act(() => {
      loadB = result.current.loadDocument(pdfBytes());
    });
    // Starting B destroys the previous (A) task — sanctioned current-gen cleanup.
    expect(destroyTaskA).toHaveBeenCalled();
    // A's stale finally must not clear/destroy B's task.
    gateA.reject(new Error('stale A destroyed by replace'));
    await act(async () => {
      await loadA;
    });
    expect(destroyTaskB).not.toHaveBeenCalled();
    // B still completes normally afterwards.
    gateB.resolve(docB);
    await act(async () => {
      await loadB;
    });
    expect(result.current.pdf).toBe(docB);
    expect(result.current.isLoading).toBe(false);
  });

  it('current lifecycle cleanup still works via resetDocument', async () => {
    const doc = stubDoc(2, 'fp-reset');
    getDocumentMock.mockReturnValue({ promise: Promise.resolve(doc), destroy: vi.fn() });

    const { result } = renderHook(() => usePdfDocument());
    await act(async () => {
      await result.current.loadDocument(pdfBytes());
    });
    expect(result.current.pdf).toBe(doc);

    act(() => {
      result.current.resetDocument();
    });
    expect(result.current.pdf).toBeNull();
    expect(result.current.numPages).toBe(0);
    expect(doc.destroy).toHaveBeenCalledTimes(1);
  });

  it('emits no production TRACE logs', async () => {
    const doc = stubDoc(1, 'fp-quiet');
    getDocumentMock.mockReturnValue({ promise: Promise.resolve(doc), destroy: vi.fn() });
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    try {
      const { result } = renderHook(() => usePdfDocument());
      await act(async () => {
        await result.current.loadDocument(pdfBytes());
      });
      const traceCalls = logSpy.mock.calls.filter((args) =>
        args.some((a) => typeof a === 'string' && a.includes('[PDF DOC TRACE]')),
      );
      expect(traceCalls).toEqual([]);
    } finally {
      logSpy.mockRestore();
    }
  });

  it('does not use Object URLs in the lesson-PDF pipeline', async () => {
    const createSpy = vi.spyOn(URL, 'createObjectURL');
    try {
      const doc = stubDoc(1, 'fp-nourl');
      getDocumentMock.mockReturnValue({ promise: Promise.resolve(doc), destroy: vi.fn() });
      const { result } = renderHook(() => usePdfDocument());
      await act(async () => {
        await result.current.loadDocument(pdfBytes());
      });
      expect(createSpy).not.toHaveBeenCalled();
    } finally {
      createSpy.mockRestore();
    }
  });

  it('E1.2: extracts pageGeometry from loaded pdf.js document proxy', async () => {
    const doc = {
      ...stubDoc(2, 'fp-geom'),
      getPage: vi.fn(async (pageNumber: number) => (
        pageNumber === 1
          ? { view: [50, 50, 550, 750], rotate: 90 }
          : { view: [0, 0, 612, 792], rotate: 270 }
      )),
    };
    getDocumentMock.mockReturnValue({ promise: Promise.resolve(doc), destroy: vi.fn() });
    const { result } = renderHook(() => usePdfDocument());
    await act(async () => {
      await result.current.loadDocument(pdfBytes());
    });
    expect(result.current.pageGeometry).toEqual([
      {
        pageIndex: 0, widthPt: 500, heightPt: 700, rotation: 90,
        cropBoxX: 50, cropBoxY: 50, cropBoxWidth: 500, cropBoxHeight: 700,
      },
      {
        pageIndex: 1, widthPt: 612, heightPt: 792, rotation: 270,
        cropBoxX: 0, cropBoxY: 0, cropBoxWidth: 612, cropBoxHeight: 792,
      },
    ]);
  });


  it('E1.5: exposes extractionError when AcroForm extractor rejects without blocking PDF load', async () => {
    const doc = stubDoc(2, 'fp-extract-err');
    getDocumentMock.mockReturnValue({ promise: Promise.resolve(doc), destroy: vi.fn() });
    vi.mocked(extractAcroFieldsRobust).mockRejectedValueOnce(new Error('Broken AcroForm structure'));

    const { result } = renderHook(() => usePdfDocument());
    await act(async () => {
      await result.current.loadDocument(pdfBytes());
    });

    expect(result.current.pdf).toBe(doc);
    expect(result.current.numPages).toBe(2);
    expect(result.current.fields).toEqual([]);
    expect(result.current.extractionError).toBe('Broken AcroForm structure');
    expect(result.current.extractionDiagnostics).toBeNull();
    expect(result.current.error).toBeNull();
    expect(result.current.isLoading).toBe(false);
  });

  it('E1.5: empty AcroForm is not an extraction error (extractionError null, diagnostics present)', async () => {
    const doc = stubDoc(1, 'fp-empty-form');
    getDocumentMock.mockReturnValue({ promise: Promise.resolve(doc), destroy: vi.fn() });
    vi.mocked(extractAcroFieldsRobust).mockResolvedValueOnce({
      fields: [],
      diagnostics: { unsupportedFields: [] },
    });

    const { result } = renderHook(() => usePdfDocument());
    await act(async () => {
      await result.current.loadDocument(pdfBytes());
    });

    expect(result.current.extractionError).toBeNull();
    expect(result.current.extractionDiagnostics).toEqual({ unsupportedFields: [] });
    expect(result.current.fields).toEqual([]);
  });
});
