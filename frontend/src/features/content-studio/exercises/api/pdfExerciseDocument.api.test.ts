import { describe, it, expect, vi, beforeEach } from 'vitest';
import { pdfExerciseDocumentApi } from './pdfExerciseDocument.api';
import { apiClient } from '../../../../shared/api/client/ApiClient';

vi.mock('../../../../shared/api/client/ApiClient', () => ({
  apiClient: {
    upload: vi.fn(),
    uploadPut: vi.fn(),
    get: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
  },
}));

const uploadMock = apiClient.upload as unknown as ReturnType<typeof vi.fn>;
const uploadPutMock = apiClient.uploadPut as unknown as ReturnType<typeof vi.fn>;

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
});
