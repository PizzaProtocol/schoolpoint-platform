import { describe, it, expect, vi, beforeEach } from 'vitest';
import { parseVersionFromEtag, pdfExerciseDocumentApi } from './pdfExerciseDocument.api';
import { apiClient } from '../../../../shared/api/client/ApiClient';

vi.mock('../../../../shared/api/client/ApiClient', () => ({
  apiClient: {
    upload: vi.fn(),
    uploadPut: vi.fn(),
    get: vi.fn(),
    put: vi.fn(),
    putWithMeta: vi.fn(),
    patch: vi.fn(),
  },
}));

const uploadMock = apiClient.upload as unknown as ReturnType<typeof vi.fn>;
const uploadPutMock = apiClient.uploadPut as unknown as ReturnType<typeof vi.fn>;
const putWithMetaMock = apiClient.putWithMeta as unknown as ReturnType<typeof vi.fn>;

describe('pdfExerciseDocumentApi — Phase 9 M2 sourceType contract', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('createDocument sends sourceType=IMAGE only for image documents', async () => {
    uploadMock.mockResolvedValue({ id: 'doc-1' });
    const file = new File(['bytes'], 'photo.png', { type: 'image/png' });

    await pdfExerciseDocumentApi.createDocument(7, file, 1, null, 'q-1', 'IMAGE');
    const formData = uploadMock.mock.calls[0][1] as FormData;
    expect(formData.get('sourceType')).toBe('IMAGE');
    expect(formData.get('pageCount')).toBe('1');
    expect(formData.get('questionId')).toBe('q-1');
    expect(uploadMock.mock.calls[0][0] as string).toContain('/api/v1/exercises/7/pdf-documents');

    uploadMock.mockClear();
    const pdf = new File(['bytes'], 'doc.pdf', { type: 'application/pdf' });
    await pdfExerciseDocumentApi.createDocument(7, pdf, 3, [0, 2], null);
    const pdfForm = uploadMock.mock.calls[0][1] as FormData;
    // Backward compatible: no sourceType field for PDF (backend defaults to PDF).
    expect(pdfForm.get('sourceType')).toBeNull();
    expect(pdfForm.get('pageCount')).toBe('3');
    expect(pdfForm.get('sourcePageIndices')).toBe('0,2');
  });

  it('updateDocumentFile forwards sourceType=IMAGE for image replacement', async () => {
    uploadPutMock.mockResolvedValue({ id: 'doc-1' });
    const file = new File(['bytes'], 'photo.png', { type: 'image/png' });

    await pdfExerciseDocumentApi.updateDocumentFile(7, 'doc-1', file, 1, null, 'IMAGE');
    const formData = uploadPutMock.mock.calls[0][1] as FormData;
    expect(formData.get('sourceType')).toBe('IMAGE');
    expect(uploadPutMock.mock.calls[0][0] as string).toContain('/doc-1/file');
  });

  it('E1.2: createDocument/updateDocumentFile append pageGeometry JSON; updatePageGeometry PUTs array', async () => {
    const putMock = apiClient.put as unknown as ReturnType<typeof vi.fn>;
    uploadMock.mockResolvedValue({ id: 'doc-2', version: 0 });
    uploadPutMock.mockResolvedValue({ id: 'doc-2', version: 2 });
    putMock.mockResolvedValue({ id: 'doc-2', version: 1, pageGeometry: [] });
    const geometry = [{
      pageIndex: 0, widthPt: 500, heightPt: 700, rotation: 90,
      cropBoxX: 50, cropBoxY: 50, cropBoxWidth: 500, cropBoxHeight: 700,
    }];
    const pdf = new File(['bytes'], 'doc.pdf', { type: 'application/pdf' });

    await pdfExerciseDocumentApi.createDocument(7, pdf, 1, [0], null, undefined, geometry);
    const createForm = uploadMock.mock.calls[0][1] as FormData;
    expect(JSON.parse(createForm.get('pageGeometry') as string)).toEqual(geometry);

    await pdfExerciseDocumentApi.updateDocumentFile(7, 'doc-2', pdf, 1, [0], undefined, geometry);
    const uploadForm = uploadPutMock.mock.calls[0][1] as FormData;
    expect(JSON.parse(uploadForm.get('pageGeometry') as string)).toEqual(geometry);

    const result = await pdfExerciseDocumentApi.updatePageGeometry(7, 'doc-2', geometry);
    expect(putMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/exercises/7/pdf-documents/doc-2/page-geometry'),
      geometry,
    );
    expect(result.version).toBe(1);
  });


describe('E1.3 — ETag version parsing and replace* response contract', () => {
  it.each([
    ['"1"', 1],
    ['W/"2"', 2],
    ['3', 3],
    [4, 4],
    [{ ETag: '"5"' }, 5],
    [{ etag: 'W/"6"' }, 6],
    [{ get: (name: string) => (name === 'etag' ? '"7"' : undefined) }, 7],
  ])('parseVersionFromEtag(%j) === %i', (raw, expected) => {
    expect(parseVersionFromEtag(raw)).toBe(expected);
  });

  it.each([undefined, null, '', 'W/"abc"', 'abc', '"1.5"', -1])(
    'parseVersionFromEtag(%j) is undefined',
    (raw) => {
      expect(parseVersionFromEtag(raw)).toBeUndefined();
    },
  );

  it('replaceFields uses putWithMeta, sends expectedVersion and returns fields + ETag version', async () => {
    const savedFields = [{ id: 'server-f1', clientKey: 'local-f1' }];
    putWithMetaMock.mockResolvedValue({ data: savedFields, headers: { etag: 'W/"8"' } });
    const fields = [{ id: null, clientKey: 'local-f1' }] as never;

    const result = await pdfExerciseDocumentApi.replaceFields(7, 'doc-1', fields, 7);

    expect(putWithMetaMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/exercises/7/pdf-documents/doc-1/fields'),
      fields,
      { params: { expectedVersion: 7 } },
    );
    expect(result).toEqual({ fields: savedFields, version: 8 });
  });

  it('replaceAnnotations uses putWithMeta, sends expectedVersion and returns annotations + ETag version', async () => {
    const savedAnnotations = [{ id: 'server-a1', clientKey: 'local-a1' }];
    putWithMetaMock.mockResolvedValue({ data: savedAnnotations, headers: { ETag: '"9"' } });
    const annotations = [{ id: null, clientKey: 'local-a1' }] as never;

    const result = await pdfExerciseDocumentApi.replaceAnnotations(7, 'doc-1', annotations, 8);

    expect(putWithMetaMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/exercises/7/pdf-documents/doc-1/annotations'),
      annotations,
      { params: { expectedVersion: 8 } },
    );
    expect(result).toEqual({ annotations: savedAnnotations, version: 9 });
  });

  it('replace* returns undefined version when ETag header is missing', async () => {
    putWithMetaMock.mockResolvedValue({ data: [], headers: {} });
    const result = await pdfExerciseDocumentApi.replaceFields(7, 'doc-1', [], null);
    expect(result).toEqual({ fields: [], version: undefined });
  });
});
});
