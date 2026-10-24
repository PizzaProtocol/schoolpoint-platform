import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FileBlockEditor } from './FileBlock';
import { createFileBlock } from '../../model/adapters';
import { useEditorStore } from '../../model/editorStore';
import type { FileBlock } from '../../model/types';
import { LessonEditorContext } from '../../components/LessonEditorContext';
import type { LessonEditorContextValue } from '../../components/LessonEditorContext';
import { ApiError } from '../../../../shared/api/errors/ApiError';
import { lessonDocumentApi } from '../../api/lessonDocumentApi';
import type { MediaAssetDto } from '../../api/lessonDocumentDto';

const ASSET_UUID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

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

// The REAL `useLessonAssetUpload` hook is used here on purpose: the error-reset
// contract belongs to react-query's mutation lifecycle, not to the component.
vi.mock('../../api/lessonDocumentApi', () => ({
  lessonDocumentApi: {
    uploadAsset: vi.fn(),
    downloadAsset: vi.fn(async () => new Blob()),
  },
}));

function renderEditor(block: FileBlock): void {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <LessonEditorContext.Provider value={CONTEXT_VALUE}>
        <FileBlockEditor block={block} />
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

function pick(name = 'lecture.pdf'): void {
  fireEvent.change(fileInput(), {
    target: { files: [new File(['%PDF-1.7'], name, { type: 'application/pdf' })] },
  });
}

beforeEach(() => {
  vi.mocked(lessonDocumentApi.uploadAsset).mockReset();
  useEditorStore.getState().reset();
});

describe('FILE block — upload error lifecycle (real useMutation)', () => {
  it('shows the server reason and clears it on a successful retry', async () => {
    const shell = createFileBlock();
    useEditorStore.getState().reset();
    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [shell] });

    vi.mocked(lessonDocumentApi.uploadAsset)
      .mockRejectedValueOnce(
        ApiError.fromHttpError(400, "File extension 'docx' does not match its content ('application/zip')"),
      )
      .mockResolvedValueOnce({ assetUuid: ASSET_UUID } as MediaAssetDto);

    renderEditor(shell);

    // 1st attempt — fails: the server reason is surfaced, nothing is committed.
    pick('notes.docx');
    await waitFor(() =>
      expect(screen.getByText(/does not match its content/i)).toBeInTheDocument(),
    );
    expect(storeFile(shell.id).data.assetId).toBe('');

    // 2nd attempt — succeeds: the stale error must be gone, the asset committed.
    pick('lecture.pdf');
    await waitFor(() => expect(storeFile(shell.id).data.assetId).toBe(ASSET_UUID));
    expect(screen.queryByText(/does not match its content/i)).toBeNull();
  });

  it('keeps the previous asset when a replacement fails', async () => {
    const shell = createFileBlock();
    const committed: FileBlock = {
      ...shell,
      data: { ...shell.data, assetId: ASSET_UUID, title: 'lecture.pdf' },
    };
    useEditorStore.getState().reset();
    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [committed] });

    vi.mocked(lessonDocumentApi.uploadAsset).mockRejectedValue(
      ApiError.fromHttpError(413, 'File size exceeds the limit for FILE'),
    );

    renderEditor(committed);

    pick('other.pdf');
    await waitFor(() => expect(screen.getByText(/exceeds the limit/i)).toBeInTheDocument());
    expect(storeFile(committed.id).data.assetId).toBe(ASSET_UUID);
    expect(storeFile(committed.id).data.title).toBe('lecture.pdf');
  });

  it('a client-side rejection replaces the stale server error', async () => {
    const shell = createFileBlock();
    useEditorStore.getState().reset();
    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [shell] });

    vi.mocked(lessonDocumentApi.uploadAsset).mockRejectedValue(
      ApiError.fromHttpError(400, "File extension 'docx' does not match its content ('application/zip')"),
    );

    renderEditor(shell);

    // 1st attempt — fails on the server.
    pick('notes.docx');
    await waitFor(() => expect(screen.getByText(/does not match its content/i)).toBeInTheDocument());

    // 2nd attempt — rejected client-side (oversize). The stale server error
    // must not stay on screen next to the new one.
    const huge = new File([new ArrayBuffer(8)], 'huge.pdf', { type: 'application/pdf' });
    Object.defineProperty(huge, 'size', { value: 60 * 1024 * 1024 });
    fireEvent.change(fileInput(), { target: { files: [huge] } });

    expect(screen.queryByText(/does not match its content/i)).toBeNull();
    expect(screen.getByText(/не должен превышать 50/i)).toBeInTheDocument();
  });
});
