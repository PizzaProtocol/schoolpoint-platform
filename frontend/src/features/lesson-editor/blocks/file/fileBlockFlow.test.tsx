import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FileBlockEditor } from './FileBlock';
import { createFileBlock } from '../../model/adapters';
import { useEditorStore } from '../../model/editorStore';
import type { FileBlock } from '../../model/types';
import { LessonEditorContext } from '../../components/LessonEditorContext';
import type { LessonEditorContextValue } from '../../components/LessonEditorContext';
import type { MediaAssetDto } from '../../api/lessonDocumentDto';
import { downloadAssetUsingAuth } from '../../hooks/useLessonAsset';

const ASSET_UUID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const NEW_ASSET_UUID = '11111111-2222-4ccc-8ddd-eeeeeeeeeeee';

const CONTEXT_VALUE: LessonEditorContextValue = {
  topicId: 1,
  lessonId: 7,
  lessonTitle: 'Test lesson',
  readOnly: false,
  disabled: false,
  canEdit: true,
  canPublish: true,
  canArchive: true,
  canRestore: true,
  canUnpublish: true,
};

const mutateMock = vi.fn();
const resetMock = vi.fn();
let uploadError = false;

vi.mock('../../hooks/useLessonAsset', () => ({
  useLessonAssetUpload: () => ({
    mutate: mutateMock,
    mutateAsync: vi.fn(),
    reset: resetMock,
    isPending: false,
    // Read at render time so a test can flip the failed-upload state before
    // rendering the editor (mirrors useMutation's isError after onError).
    get isError() {
      return uploadError;
    },
  }),
  downloadAssetUsingAuth: vi.fn(async () => undefined),
}));

function assetDto(assetUuid: string): MediaAssetDto {
  return { assetUuid } as MediaAssetDto;
}

function committedBlock(): FileBlock {
  const shell = createFileBlock();
  return { ...shell, data: { ...shell.data, assetId: ASSET_UUID, title: 'lecture.pdf' } };
}

function setDocument(block: FileBlock): void {
  useEditorStore.getState().reset();
  useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [block] });
}

function renderEditor(block: FileBlock, readOnly = false): void {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <LessonEditorContext.Provider value={{ ...CONTEXT_VALUE, readOnly }}>
        <FileBlockEditor block={block} readOnly={readOnly} />
      </LessonEditorContext.Provider>
    </QueryClientProvider>,
  );
}

function fileInput(): HTMLInputElement {
  const input = document.querySelector('input[type="file"]');
  if (input == null) throw new Error('file input not rendered');
  return input as HTMLInputElement;
}

function storeFile(id: string): FileBlock {
  const block = useEditorStore.getState().document.blocks.find((b) => b.id === id);
  if (block?.type !== 'FILE') throw new Error('expected FILE block in store');
  return block;
}

beforeEach(() => {
  mutateMock.mockReset();
  mutateMock.mockImplementation(() => undefined);
  resetMock.mockReset();
  vi.mocked(downloadAssetUsingAuth).mockClear();
  uploadError = false;
  useEditorStore.getState().reset();
});

describe('FILE block — replace flow (regression: fileInputRef was unreachable)', () => {
  it('renders a file input even when a file is already uploaded', () => {
    const block = committedBlock();
    setDocument(block);
    renderEditor(block);

    // The input used to live only in the "no file yet" branch, so the
    // «Заменить» button had a null ref and opened no dialog at all.
    expect(document.querySelector('input[type="file"]')).not.toBeNull();
  });

  it('«Заменить» opens the native picker', () => {
    const block = committedBlock();
    setDocument(block);
    const clickSpy = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
    try {
      renderEditor(block);
      fireEvent.click(screen.getByRole('button', { name: 'Заменить' }));
      expect(clickSpy).toHaveBeenCalledTimes(1);
    } finally {
      clickSpy.mockRestore();
    }
  });

  it('replacing a file commits the new assetId and title', async () => {
    const block = committedBlock();
    setDocument(block);
    mutateMock.mockImplementation((_file: File, opts?: { onSuccess?: (asset: MediaAssetDto) => void }) => {
      opts?.onSuccess?.(assetDto(NEW_ASSET_UUID));
    });
    renderEditor(block);

    fireEvent.change(fileInput(), {
      target: { files: [new File(['%PDF-1.7'], 'new.pdf', { type: 'application/pdf' })] },
    });

    await waitFor(() => expect(storeFile(block.id).data.assetId).toBe(NEW_ASSET_UUID));
    expect(storeFile(block.id).data.title).toBe('new.pdf');
  });

  it('a failed replace keeps the previous asset reference', () => {
    const block = committedBlock();
    setDocument(block);
    mutateMock.mockImplementation(() => undefined);
    uploadError = true;
    renderEditor(block, false);

    fireEvent.change(fileInput(), {
      target: { files: [new File(['%PDF-1.7'], 'new.pdf', { type: 'application/pdf' })] },
    });

    expect(storeFile(block.id).data.assetId).toBe(ASSET_UUID);
    expect(storeFile(block.id).data.title).toBe('lecture.pdf');
  });

  it('the replace error is visible next to the file card', () => {
    const block = committedBlock();
    setDocument(block);
    uploadError = true;
    renderEditor(block);

    // Errors used to live inside the "no file yet" branch only, so a failed
    // replacement produced no visible feedback at all.
    expect(screen.getByText(/Не удалось загрузить файл/i)).toBeInTheDocument();
  });

  it('an oversize file is rejected client-side and never uploaded', () => {
    const block = committedBlock();
    setDocument(block);
    renderEditor(block);

    const huge = new File([new ArrayBuffer(8)], 'huge.pdf', { type: 'application/pdf' });
    Object.defineProperty(huge, 'size', { value: 60 * 1024 * 1024 });

    fireEvent.change(fileInput(), { target: { files: [huge] } });

    expect(mutateMock).not.toHaveBeenCalled();
    expect(screen.getByText(/не должен превышать 50/i)).toBeInTheDocument();
    expect(storeFile(block.id).data.assetId).toBe(ASSET_UUID);
  });

  it('the picker advertises only the formats the server accepts', () => {
    const block = committedBlock();
    setDocument(block);
    renderEditor(block);

    // The server's magic-byte check passes only PDF/ZIP/EPUB for FILE assets,
    // so the picker must not offer formats that are always rejected.
    const accept = fileInput().getAttribute('accept') ?? '';
    expect(accept).toContain('.pdf');
    expect(accept).not.toContain('.docx');
    expect(accept).not.toContain('.txt');
  });

  it('a new attempt clears the previous upload error', () => {
    const block = committedBlock();
    setDocument(block);
    uploadError = true;
    renderEditor(block);

    fireEvent.change(fileInput(), {
      target: { files: [new File(['%PDF-1.7'], 'new.pdf', { type: 'application/pdf' })] },
    });

    // A stale server error must never sit next to a fresh attempt (or next to
    // a fresh client-side validation error) — the attempt starts clean.
    expect(resetMock).toHaveBeenCalledTimes(1);
  });

  it('an oversize file after a server failure leaves only the size error', () => {
    const block = committedBlock();
    setDocument(block);
    uploadError = true;
    renderEditor(block);

    const huge = new File([new ArrayBuffer(8)], 'huge.pdf', { type: 'application/pdf' });
    Object.defineProperty(huge, 'size', { value: 60 * 1024 * 1024 });

    fireEvent.change(fileInput(), { target: { files: [huge] } });

    expect(resetMock).toHaveBeenCalledTimes(1);
    expect(mutateMock).not.toHaveBeenCalled();
    expect(screen.getByText(/не должен превышать 50/i)).toBeInTheDocument();
  });
});

describe('FILE block — readOnly contract (download is a read operation)', () => {
  it('keeps «Скачать» available in readOnly', () => {
    const block = committedBlock();
    setDocument(block);
    renderEditor(block, true);

    // The backend authorizes download with LESSON_VIEW (read), and the student
    // renderer always offers it — readOnly must gate modification only.
    expect(screen.getByRole('button', { name: 'Скачать' })).toBeInTheDocument();
  });

  it('hides modification actions in readOnly', () => {
    const block = committedBlock();
    setDocument(block);
    renderEditor(block, true);

    expect(screen.queryByRole('button', { name: 'Заменить' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Удалить' })).toBeNull();
  });

  it('renders no file input in readOnly', () => {
    const block = committedBlock();
    setDocument(block);
    renderEditor(block, true);

    expect(document.querySelector('input[type="file"]')).toBeNull();
  });
});

describe('FILE block — download naming', () => {
  it('downloads under the original file name, not the storage UUID', () => {
    const block = committedBlock();
    setDocument(block);
    renderEditor(block);

    fireEvent.click(screen.getByRole('button', { name: 'Скачать' }));

    // The server sets Content-Disposition with the original name, but the
    // bytes are re-exposed as an object URL — the name has to come from the
    // block, otherwise the user gets "<uuid>" with no extension.
    expect(vi.mocked(downloadAssetUsingAuth)).toHaveBeenCalledWith(ASSET_UUID, 'lecture.pdf');
  });
});
