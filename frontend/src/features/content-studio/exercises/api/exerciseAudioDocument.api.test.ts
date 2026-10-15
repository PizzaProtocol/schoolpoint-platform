import { describe, it, expect, vi, beforeEach } from 'vitest';
import { exerciseAudioDocumentApi } from './exerciseAudioDocument.api';
import { apiClient } from '../../../../shared/api/client/ApiClient';

vi.mock('../../../../shared/api/client/ApiClient', () => ({
  apiClient: {
    upload: vi.fn(),
    uploadPut: vi.fn(),
    get: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

const uploadMock = apiClient.upload as unknown as ReturnType<typeof vi.fn>;
const uploadPutMock = apiClient.uploadPut as unknown as ReturnType<typeof vi.fn>;
const getMock = apiClient.get as unknown as ReturnType<typeof vi.fn>;
const putMock = apiClient.put as unknown as ReturnType<typeof vi.fn>;
const patchMock = apiClient.patch as unknown as ReturnType<typeof vi.fn>;
const deleteMock = apiClient.delete as unknown as ReturnType<typeof vi.fn>;

describe('exerciseAudioDocumentApi — Phase 6.1 backend contract', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('createDocument posts multipart file + optional title to the collection endpoint', async () => {
    uploadMock.mockResolvedValue({ id: 'audio-1' });
    const file = new File(['bytes'], 'track.mp3', { type: 'audio/mpeg' });

    await exerciseAudioDocumentApi.createDocument(7, file, 'Лекция 1');

    expect(uploadMock.mock.calls[0][0] as string).toBe('/api/v1/exercises/7/audio-documents');
    const formData = uploadMock.mock.calls[0][1] as FormData;
    expect(formData.get('file')).toBe(file);
    expect(formData.get('title')).toBe('Лекция 1');
  });

  it('createDocument omits title when not provided', async () => {
    uploadMock.mockResolvedValue({ id: 'audio-1' });
    const file = new File(['bytes'], 'track.mp3', { type: 'audio/mpeg' });

    await exerciseAudioDocumentApi.createDocument(7, file);

    const formData = uploadMock.mock.calls[0][1] as FormData;
    expect(formData.get('title')).toBeNull();
  });

  it('listDocuments/getDocument address the collection and item endpoints', async () => {
    getMock.mockResolvedValue([]);

    await exerciseAudioDocumentApi.listDocuments(7);
    expect(getMock.mock.calls[0][0] as string).toBe('/api/v1/exercises/7/audio-documents');

    await exerciseAudioDocumentApi.getDocument(7, 'audio-1');
    expect(getMock.mock.calls[1][0] as string).toBe('/api/v1/exercises/7/audio-documents/audio-1');
  });

  it('updateTitle PATCHes {title} to the item endpoint (no /title suffix)', async () => {
    patchMock.mockResolvedValue({ id: 'audio-1' });

    await exerciseAudioDocumentApi.updateTitle(7, 'audio-1', 'Новое название');

    expect(patchMock.mock.calls[0][0] as string).toBe('/api/v1/exercises/7/audio-documents/audio-1');
    expect(patchMock.mock.calls[0][1]).toEqual({ title: 'Новое название' });
  });

  it('replaceFile PUTs multipart file to the /file sub-endpoint', async () => {
    uploadPutMock.mockResolvedValue({ id: 'audio-1' });
    const file = new File(['bytes'], 'take2.mp3', { type: 'audio/mpeg' });

    await exerciseAudioDocumentApi.replaceFile(7, 'audio-1', file);

    expect(uploadPutMock.mock.calls[0][0] as string).toBe('/api/v1/exercises/7/audio-documents/audio-1/file');
    const formData = uploadPutMock.mock.calls[0][1] as FormData;
    expect(formData.get('file')).toBe(file);
  });

  it('reorderDocuments PUTs the ordered UUID array (no per-item sortOrder)', async () => {
    putMock.mockResolvedValue([]);

    await exerciseAudioDocumentApi.reorderDocuments(7, ['id3', 'id1', 'id2']);

    expect(putMock.mock.calls[0][0] as string).toBe('/api/v1/exercises/7/audio-documents/reorder');
    expect(putMock.mock.calls[0][1]).toEqual({ audioIds: ['id3', 'id1', 'id2'] });
  });

  it('deleteDocument DELETEs the item endpoint', async () => {
    deleteMock.mockResolvedValue(undefined);

    await exerciseAudioDocumentApi.deleteDocument(7, 'audio-1');

    expect(deleteMock.mock.calls[0][0] as string).toBe('/api/v1/exercises/7/audio-documents/audio-1');
  });

  it('listAvailableAssets GETs the picker endpoint with encoded search', async () => {
    getMock.mockResolvedValue([]);

    await exerciseAudioDocumentApi.listAvailableAssets(7, 'Лекция №1');
    expect(getMock.mock.calls[0][0] as string).toBe(
      '/api/v1/exercises/7/audio-documents/available-audio-assets?search=%D0%9B%D0%B5%D0%BA%D1%86%D0%B8%D1%8F%20%E2%84%961',
    );
  });

  it('listAvailableAssets omits the query string for blank search', async () => {
    getMock.mockResolvedValue([]);

    await exerciseAudioDocumentApi.listAvailableAssets(7, '   ');
    expect(getMock.mock.calls[0][0] as string).toBe(
      '/api/v1/exercises/7/audio-documents/available-audio-assets',
    );

    await exerciseAudioDocumentApi.listAvailableAssets(7);
    expect(getMock.mock.calls[1][0] as string).toBe(
      '/api/v1/exercises/7/audio-documents/available-audio-assets',
    );
  });
});
