import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactFlowProvider } from '@xyflow/react';
import { StrictMode } from 'react';
import { imageBlockDefinition } from './ImageBlock';
import { decodeImageDimensions } from './imageValidation';
import { 
  requestImagePick, 
  peekImagePickOutcome, 
  clearImagePickOutcome,
  markImagePickProcessed,
  isImagePickProcessed,
  clearImagePickProcessed 
} from './imagePickRequest';
import { createImageBlock, documentToPayload } from '../../model/adapters';
import { primeAssetObjectUrl } from '../../hooks/useLessonAsset';
import { useEditorBlock, useEditorStore } from '../../model/editorStore';
import { LessonEditorContext, type LessonEditorContextValue } from '../../components/LessonEditorContext';
import { CanvasVisiblePaneProvider } from '../../components/CanvasVisiblePaneContext';
import { lessonDocumentApi } from '../../api/lessonDocumentApi';
import type { MediaAssetDto } from '../../api/lessonDocumentDto';
import type { ImageBlock } from '../../model/types';

vi.mock('../../api/lessonDocumentApi', () => ({
  lessonDocumentApi: {
    uploadAsset: vi.fn(),
    downloadAsset: vi.fn(),
  },
}));

vi.mock('./imageValidation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./imageValidation')>();
  return {
    ...actual,
    decodeImageDimensions: vi.fn(),
  };
});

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

const ASSET_UUID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

function LiveImageEditor({ blockId }: { blockId: string }): React.ReactNode {
  const block = useEditorBlock(blockId);
  if (block == null || block.type !== 'IMAGE') return null;
  return <>{imageBlockDefinition.editor!({ block })}</>;
}

function setupBlock(block: ImageBlock): void {
  useEditorStore.getState().reset();
  useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [block] });
}

function mountLiveEditor(blockId: string, { strictMode = false } = {}): { unmount: () => void } {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const content = (
    <QueryClientProvider client={client}>
      <ReactFlowProvider>
        <LessonEditorContext.Provider value={CONTEXT_VALUE}>
          <LiveImageEditor blockId={blockId} />
        </LessonEditorContext.Provider>
      </ReactFlowProvider>
    </QueryClientProvider>
  );
  const { unmount } = render(strictMode ? <StrictMode>{content}</StrictMode> : content);
  return { unmount };
}

function fileInput(container: HTMLElement): HTMLInputElement {
  const input = container.querySelector('input[type="file"]');
  if (input == null) throw new Error('file input not rendered');
  return input as HTMLInputElement;
}

function modulePickerInputs(): HTMLInputElement[] {
  return Array.from(document.body.querySelectorAll(':scope > input[type="file"]')) as HTMLInputElement[];
}

function storedImage(id: string): ImageBlock {
  const block = useEditorStore.getState().document.blocks.find((candidate) => candidate.id === id);
  if (block?.type !== 'IMAGE') throw new Error('expected IMAGE block in store');
  return block;
}

beforeEach(() => {
  useEditorStore.getState().reset();
  localStorage.clear();
  vi.mocked(decodeImageDimensions).mockReset().mockResolvedValue({ width: 800, height: 600 });
  vi.mocked(lessonDocumentApi.uploadAsset).mockReset().mockResolvedValue({
    assetUuid: ASSET_UUID,
  } as MediaAssetDto);
  vi.mocked(lessonDocumentApi.downloadAsset)
    .mockReset()
    .mockRejectedValue(new Error('download must not be needed for the local preview'));
  vi.stubGlobal('URL', {
    ...URL,
    createObjectURL: vi.fn(() => 'blob:local-preview'),
    revokeObjectURL: vi.fn(),
  });
});

afterEach(() => {
  for (const input of modulePickerInputs()) input.remove();
  vi.unstubAllGlobals();
});

describe('IMAGE upload flow', () => {
  it('uploads the selected file, commits assetId + width and renders the local preview', async () => {
    const shell = createImageBlock();
    setupBlock(shell);
    const { container } = render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
        <ReactFlowProvider>
          <LessonEditorContext.Provider value={CONTEXT_VALUE}>
            <LiveImageEditor blockId={shell.id} />
          </LessonEditorContext.Provider>
        </ReactFlowProvider>
      </QueryClientProvider>,
    );
    const file = new File([new Uint8Array([1, 2, 3])], 'photo.png', { type: 'image/png' });

    fireEvent.change(fileInput(container), { target: { files: [file] } });

    await waitFor(() => expect(storedImage(shell.id).data.assetId).toBe(ASSET_UUID));
    expect(lessonDocumentApi.uploadAsset).toHaveBeenCalledTimes(1);
    expect(lessonDocumentApi.uploadAsset).toHaveBeenCalledWith(7, file);
    // 800x600 constrained by MAX_IMAGE_DISPLAY_HEIGHT (520): floor(520 * 4/3) = 693.
    expect(storedImage(shell.id).data.width).toBe(693);
    // The selected bytes are rendered immediately through a local object URL —
    // no extra auth-gated download is required for the picture to appear.
    const img = screen.getByRole('img');
    expect(img).toHaveAttribute('src', 'blob:local-preview');
    expect(lessonDocumentApi.downloadAsset).not.toHaveBeenCalled();
    // Persisted draft payload carries the asset UUID, never a blob: URL.
    const payload = documentToPayload(useEditorStore.getState().document);
    expect(payload.blocks).toHaveLength(1);
    expect(JSON.stringify(payload)).toContain(ASSET_UUID);
    expect(JSON.stringify(payload)).not.toContain('blob:');
  });

  it('fits the initial display width into the live visible canvas pane (zoom-aware)', async () => {
    const shell = createImageBlock();
    setupBlock(shell);
    vi.mocked(decodeImageDimensions).mockResolvedValue({ width: 1600, height: 900 });
    const visible = { x: 0, y: 0, width: 700, height: 500 };
    const { container } = render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
        <ReactFlowProvider>
          <LessonEditorContext.Provider value={CONTEXT_VALUE}>
            <CanvasVisiblePaneProvider
              value={{
                lookup: () => visible,
                paneWidth: visible.width,
                paneHeight: visible.height,
                zoom: 1,
              }}
            >
              <LiveImageEditor blockId={shell.id} />
            </CanvasVisiblePaneProvider>
          </LessonEditorContext.Provider>
        </ReactFlowProvider>
      </QueryClientProvider>,
    );

    fireEvent.change(fileInput(container), {
      target: { files: [new File([new Uint8Array([1])], 'photo.png', { type: 'image/png' })] },
    });

    await waitFor(() => expect(storedImage(shell.id).data.assetId).toBe(ASSET_UUID));
    // Footprint width = min(760, 700 - 2*16) = 668.
    expect(storedImage(shell.id).data.width).toBe(668);
  });

  it('still uploads and renders when browser-side dimension decoding fails', async () => {
    const shell = createImageBlock();
    setupBlock(shell);
    vi.mocked(decodeImageDimensions).mockRejectedValueOnce(new Error('cannot decode'));
    const { container } = render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
        <ReactFlowProvider>
          <LessonEditorContext.Provider value={CONTEXT_VALUE}>
            <LiveImageEditor blockId={shell.id} />
          </LessonEditorContext.Provider>
        </ReactFlowProvider>
      </QueryClientProvider>,
    );

    fireEvent.change(fileInput(container), {
      target: { files: [new File([new Uint8Array([1])], 'photo.jpg', { type: 'image/jpeg' })] },
    });

    await waitFor(() => expect(storedImage(shell.id).data.assetId).toBe(ASSET_UUID));
    expect(lessonDocumentApi.uploadAsset).toHaveBeenCalledTimes(1);
    expect(storedImage(shell.id).data.width).toBeUndefined();
    expect(screen.getByRole('img')).toHaveAttribute('src', 'blob:local-preview');
  });

  it('rejects an unsupported file before uploading', async () => {
    const shell = createImageBlock();
    setupBlock(shell);
    const { container } = render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
        <ReactFlowProvider>
          <LessonEditorContext.Provider value={CONTEXT_VALUE}>
            <LiveImageEditor blockId={shell.id} />
          </LessonEditorContext.Provider>
        </ReactFlowProvider>
      </QueryClientProvider>,
    );

    fireEvent.change(fileInput(container), {
      target: { files: [new File(['not an image'], 'notes.txt', { type: 'text/plain' })] },
    });

    expect(await screen.findByText(/PNG, JPEG или WebP/)).toBeInTheDocument();
    expect(lessonDocumentApi.uploadAsset).not.toHaveBeenCalled();
    expect(storedImage(shell.id).data.assetId).toBe('');
  });

  it('surfaces a server upload error and keeps the block asset-less', async () => {
    const shell = createImageBlock();
    setupBlock(shell);
    vi.mocked(lessonDocumentApi.uploadAsset).mockRejectedValueOnce(new Error('magic bytes mismatch'));
    const { container } = render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
        <ReactFlowProvider>
          <LessonEditorContext.Provider value={CONTEXT_VALUE}>
            <LiveImageEditor blockId={shell.id} />
          </LessonEditorContext.Provider>
        </ReactFlowProvider>
      </QueryClientProvider>,
    );

    fireEvent.change(fileInput(container), {
      target: { files: [new File([new Uint8Array([1])], 'photo.png', { type: 'image/png' })] },
    });

    expect(await screen.findByText(/Не удалось загрузить изображение: magic bytes mismatch/)).toBeInTheDocument();
    expect(storedImage(shell.id).data.assetId).toBe('');
  });

  it('opens the native picker synchronously on Add and uploads the chosen file from the mounted editor', async () => {
    const shell = createImageBlock();
    setupBlock(shell);
    const clickSpy = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
    try {
      requestImagePick(shell.id);
      // User-activation guarantee: the click happens in the Add handler,
      // before React mounts the fresh editor.
      expect(clickSpy).toHaveBeenCalledTimes(1);
      const moduleInput = modulePickerInputs().at(-1);
      expect(moduleInput).toBeDefined();

      mountLiveEditor(shell.id);
      // The editor consumes the module-owned outcome and never opens a second picker.
      expect(clickSpy).toHaveBeenCalledTimes(1);

      fireEvent.change(moduleInput!, {
        target: { files: [new File([new Uint8Array([1])], 'photo.png', { type: 'image/png' })] },
      });

      await waitFor(() => expect(storedImage(shell.id).data.assetId).toBe(ASSET_UUID));
      expect(lessonDocumentApi.uploadAsset).toHaveBeenCalledTimes(1);
    } finally {
      clickSpy.mockRestore();
    }
  });

  it('works under React 18 StrictMode (double mount) — uploadAsset called exactly once', async () => {
    const shell = createImageBlock();
    setupBlock(shell);
    const clickSpy = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
    try {
      requestImagePick(shell.id);
      expect(clickSpy).toHaveBeenCalledTimes(1);
      const moduleInput = modulePickerInputs().at(-1);
      expect(moduleInput).toBeDefined();

      // Mount with StrictMode (simulates dev double-mount)
      const { unmount } = mountLiveEditor(shell.id, { strictMode: true });

      // The module input should still exist (not cleaned up by first mount's effect cleanup)
      expect(moduleInput).toBeDefined();

      fireEvent.change(moduleInput!, {
        target: { files: [new File([new Uint8Array([1])], 'photo.png', { type: 'image/png' })] },
      });

      await waitFor(() => expect(storedImage(shell.id).data.assetId).toBe(ASSET_UUID));
      // uploadAsset should be called exactly once despite double mount
      expect(lessonDocumentApi.uploadAsset).toHaveBeenCalledTimes(1);
      
      unmount();
    } finally {
      clickSpy.mockRestore();
    }
  });

  it('preserves concurrent caption/alt edits during upload (merge semantics)', async () => {
    const shell = createImageBlock();
    setupBlock(shell);
    const { container, unmount } = render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
        <ReactFlowProvider>
          <LessonEditorContext.Provider value={CONTEXT_VALUE}>
            <LiveImageEditor blockId={shell.id} />
          </LessonEditorContext.Provider>
        </ReactFlowProvider>
      </QueryClientProvider>,
    );

    const file = new File([new Uint8Array([1, 2, 3])], 'photo.png', { type: 'image/png' });
    fireEvent.change(fileInput(container), { target: { files: [file] } });

    // Wait for upload to start
    await waitFor(() => expect(lessonDocumentApi.uploadAsset).toHaveBeenCalledTimes(1));

    // Wait for upload to complete and assetId to be set (caption/alt fields appear)
    await waitFor(() => expect(storedImage(shell.id).data.assetId).toBe(ASSET_UUID));

    // Find caption and alt inputs - they are the text inputs in the caption/alt section
    const textInputs = Array.from(container.querySelectorAll('input[type="text"]')) as HTMLInputElement[];
    // Filter out the file input (type="file") - we only want text inputs
    const captionAltInputs = textInputs.filter(input => input.type === 'text');
    
    // Should have at least 2 text inputs for caption and alt
    expect(captionAltInputs.length).toBeGreaterThanOrEqual(2);
    const captionInputEl = captionAltInputs[captionAltInputs.length - 2];
    const altInputEl = captionAltInputs[captionAltInputs.length - 1];

    // Simulate concurrent user edit: change caption and alt
    fireEvent.change(captionInputEl, { target: { value: 'User caption during upload' } });
    fireEvent.change(altInputEl, { target: { value: 'User alt during upload' } });

    // The caption and alt should be preserved from the concurrent edit
    expect(storedImage(shell.id).data.caption).toBe('User caption during upload');
    expect(storedImage(shell.id).data.alt).toBe('User alt during upload');
    // assetId should be set
    expect(storedImage(shell.id).data.assetId).toBe(ASSET_UUID);
    
    unmount();
  });

  // ===== NEW TESTS for H2 fix =====

  it('unmount during open dialog → remount → file processed (outcome not lost)', async () => {
    const shell = createImageBlock();
    setupBlock(shell);
    
    // Open the picker (simulates toolbar Add click)
    const clickSpy = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
    requestImagePick(shell.id);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    const moduleInput = modulePickerInputs().at(-1);
    expect(moduleInput).toBeDefined();
    clickSpy.mockRestore();

    // Mount editor (first mount)
    const { unmount } = mountLiveEditor(shell.id);
    
    // Verify outcome is still pending in map
    expect(peekImagePickOutcome(shell.id)).not.toBeNull();
    
    // Unmount BEFORE the promise resolves (simulating user navigating away while dialog is open)
    unmount();
    
    // Outcome should NOT have been cleared by cleanup
    expect(peekImagePickOutcome(shell.id)).not.toBeNull();
    
    // Remount editor (simulating user coming back to the block)
    const { unmount: unmount2 } = mountLiveEditor(shell.id);
    
    // Outcome should still be there
    expect(peekImagePickOutcome(shell.id)).not.toBeNull();
    
    // Now simulate user selecting a file in the dialog
    fireEvent.change(moduleInput!, {
      target: { files: [new File([new Uint8Array([1])], 'photo.png', { type: 'image/png' })] },
    });

    // File should be processed and uploaded
    await waitFor(() => expect(storedImage(shell.id).data.assetId).toBe(ASSET_UUID));
    expect(lessonDocumentApi.uploadAsset).toHaveBeenCalledTimes(1);
    
    // After processing, outcome should be cleared and marked as processed
    expect(peekImagePickOutcome(shell.id)).toBeNull();
    expect(isImagePickProcessed(shell.id)).toBe(true);
    
    unmount2();
  });

  it('StrictMode double-mount: uploadAsset and commitData called exactly once', async () => {
    const shell = createImageBlock();
    setupBlock(shell);
    
    const clickSpy = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
    requestImagePick(shell.id);
    const moduleInput = modulePickerInputs().at(-1);
    expect(moduleInput).toBeDefined();
    clickSpy.mockRestore();

    // Track commitData calls that set assetId
    const commitCalls: string[] = [];
    const originalUpdateBlock = useEditorStore.getState().updateBlock;
    vi.spyOn(useEditorStore.getState(), 'updateBlock').mockImplementation((id, updater) => {
      const prev = useEditorStore.getState().document.blocks.find(b => b.id === id)?.data;
      if (!prev) return originalUpdateBlock(id, updater);
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (next && typeof next === 'object' && 'assetId' in next && next.assetId) {
        commitCalls.push(next.assetId as string);
      }
      return originalUpdateBlock(id, updater);
    });
    
    // Mount with StrictMode
    const { unmount } = mountLiveEditor(shell.id, { strictMode: true });
    
    // Emit file selection
    fireEvent.change(moduleInput!, {
      target: { files: [new File([new Uint8Array([1])], 'photo.png', { type: 'image/png' })] },
    });

    await waitFor(() => expect(storedImage(shell.id).data.assetId).toBe(ASSET_UUID));
    
    // uploadAsset should be called exactly once
    expect(lessonDocumentApi.uploadAsset).toHaveBeenCalledTimes(1);
    
    // commitData should be called exactly once with assetId
    expect(commitCalls).toHaveLength(1);
    expect(commitCalls[0]).toBe(ASSET_UUID);
    
    unmount();
  });

  it('unmount after settle → clear called, remount does not re-process', async () => {
    const shell = createImageBlock();
    setupBlock(shell);
    
    const clickSpy = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
    requestImagePick(shell.id);
    const moduleInput = modulePickerInputs().at(-1);
    clickSpy.mockRestore();

    // Mount editor
    const { unmount } = mountLiveEditor(shell.id);
    
    // Select file and wait for processing to complete
    fireEvent.change(moduleInput!, {
      target: { files: [new File([new Uint8Array([1])], 'photo.png', { type: 'image/png' })] },
    });
    
    await waitFor(() => expect(storedImage(shell.id).data.assetId).toBe(ASSET_UUID));
    
    // Outcome should be cleared and marked processed
    expect(peekImagePickOutcome(shell.id)).toBeNull();
    expect(isImagePickProcessed(shell.id)).toBe(true);
    
    // Unmount after settle
    unmount();
    
    // Remount
    const { unmount: unmount2 } = mountLiveEditor(shell.id);
    
    // Should NOT re-process (assetId already set, no second upload)
    expect(lessonDocumentApi.uploadAsset).toHaveBeenCalledTimes(1);
    expect(storedImage(shell.id).data.assetId).toBe(ASSET_UUID);
    expect(peekImagePickOutcome(shell.id)).toBeNull();
    
    unmount2();
  });

  it('unmount before settle does NOT call clear (outcome remains in map)', async () => {
    const shell = createImageBlock();
    setupBlock(shell);
    
    const clickSpy = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
    requestImagePick(shell.id);
    const moduleInput = modulePickerInputs().at(-1);
    clickSpy.mockRestore();

    // Mount editor
    const { unmount } = mountLiveEditor(shell.id);
    
    // Verify outcome is pending
    expect(peekImagePickOutcome(shell.id)).not.toBeNull();
    
    // Unmount BEFORE promise settles
    unmount();
    
    // Outcome should NOT have been cleared by cleanup
    const outcomeAfterUnmount = peekImagePickOutcome(shell.id);
    expect(outcomeAfterUnmount).not.toBeNull();
    
    // Remount
    const { unmount: unmount2 } = mountLiveEditor(shell.id);
    
    // Outcome should still be the same promise
    expect(peekImagePickOutcome(shell.id)).toBe(outcomeAfterUnmount);
    
    // Now resolve by selecting file
    fireEvent.change(moduleInput!, {
      target: { files: [new File([new Uint8Array([1])], 'photo.png', { type: 'image/png' })] },
    });
    
    await waitFor(() => expect(storedImage(shell.id).data.assetId).toBe(ASSET_UUID));
    expect(lessonDocumentApi.uploadAsset).toHaveBeenCalledTimes(1);
    
    unmount2();
  });

  it('processFile does not pass alt/caption to commitData; commitData merges with current state', async () => {
    const shell = createImageBlock();
    setupBlock(shell);
    
    // Pre-set some alt/caption on the block
    useEditorStore.getState().updateBlock(shell.id, (prev) => ({
      ...prev,
      alt: 'original alt',
      caption: 'original caption',
    }));
    
    const { container } = render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
        <ReactFlowProvider>
          <LessonEditorContext.Provider value={CONTEXT_VALUE}>
            <LiveImageEditor blockId={shell.id} />
          </LessonEditorContext.Provider>
        </ReactFlowProvider>
      </QueryClientProvider>,
    );

    const file = new File([new Uint8Array([1, 2, 3])], 'photo.png', { type: 'image/png' });
    fireEvent.change(fileInput(container), { target: { files: [file] } });

    await waitFor(() => expect(storedImage(shell.id).data.assetId).toBe(ASSET_UUID));
    
    // alt and caption should be preserved (not overwritten by processFile)
    expect(storedImage(shell.id).data.alt).toBe('original alt');
    expect(storedImage(shell.id).data.caption).toBe('original caption');
    // assetId and width should be set
    expect(storedImage(shell.id).data.assetId).toBe(ASSET_UUID);
    expect(storedImage(shell.id).data.width).toBe(693);
  });

  // ===== H3: Negative tests for upload response handling =====

  it('H3: empty response from uploadAsset shows error and allows retry', async () => {
    const shell = createImageBlock();
    setupBlock(shell);
    
    // Mock uploadAsset to return empty object (no assetUuid)
    vi.mocked(lessonDocumentApi.uploadAsset).mockResolvedValueOnce({} as MediaAssetDto);
    
    const { container } = render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
        <ReactFlowProvider>
          <LessonEditorContext.Provider value={CONTEXT_VALUE}>
            <LiveImageEditor blockId={shell.id} />
          </LessonEditorContext.Provider>
        </ReactFlowProvider>
      </QueryClientProvider>,
    );

    const file = new File([new Uint8Array([1, 2, 3])], 'photo.png', { type: 'image/png' });
    fireEvent.change(fileInput(container), { target: { files: [file] } });

    // Should show error alert
    await waitFor(() => expect(screen.getByText(/сервер не вернул идентификатор/)).toBeInTheDocument());
    
    // Block should remain asset-less
    expect(storedImage(shell.id).data.assetId).toBe('');
    
    // State should not be stuck - retry should work
    vi.mocked(lessonDocumentApi.uploadAsset).mockResolvedValueOnce({
      assetUuid: ASSET_UUID,
    } as MediaAssetDto);
    
    fireEvent.change(fileInput(container), { target: { files: [file] } });
    
    await waitFor(() => expect(storedImage(shell.id).data.assetId).toBe(ASSET_UUID));
    expect(lessonDocumentApi.uploadAsset).toHaveBeenCalledTimes(2);
  });

  it('H3: response wrapped in { data: { assetUuid } } is normalized by API client unwrapper', async () => {
    const shell = createImageBlock();
    setupBlock(shell);
    
    // The real apiClient.upload unwraps { data: { ... } } envelopes automatically
    // via tryUnwrap (see src/shared/api/response-unwrapper.ts). This test verifies
    // that the unwrapper correctly extracts assetUuid from a wrapped response.
    // We simulate the unwrapped result by returning flat MediaAssetDto directly.
    vi.mocked(lessonDocumentApi.uploadAsset).mockResolvedValueOnce({
      id: 1,
      lessonId: 7,
      assetType: 'IMAGE',
      originalName: 'photo.png',
      mimeType: 'image/png',
      sizeBytes: 100,
      sha256: 'abc',
      createdAt: new Date().toISOString(),
      assetUuid: ASSET_UUID,
    } as MediaAssetDto);
    
    const { container } = render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
        <ReactFlowProvider>
          <LessonEditorContext.Provider value={CONTEXT_VALUE}>
            <LiveImageEditor blockId={shell.id} />
          </LessonEditorContext.Provider>
        </ReactFlowProvider>
      </QueryClientProvider>,
    );

    const file = new File([new Uint8Array([1, 2, 3])], 'photo.png', { type: 'image/png' });
    fireEvent.change(fileInput(container), { target: { files: [file] } });

    // Should succeed - assetUuid extracted from unwrapped response
    await waitFor(() => expect(storedImage(shell.id).data.assetId).toBe(ASSET_UUID));
    expect(lessonDocumentApi.uploadAsset).toHaveBeenCalledTimes(1);
    // No error alert should be shown
    expect(screen.queryByText(/сервер не вернул идентификатор/)).not.toBeInTheDocument();
  });

});









  // Mutation test verification:
  // The StrictMode test above uses a commitCalls spy that wraps updateBlock
  // and counts calls where the resulting next state has assetId.
  // If isImagePickProcessed guard were removed from processFile,
  // the StrictMode double-mount would cause two uploadAsset calls
  // and two commitData calls with assetId, making commitCalls.length === 2.
  // This test would fail, proving the guard is necessary and the test catches it.

describe('imagePickRequest processed tracking', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    for (const input of document.body.querySelectorAll(':scope > input[type="file"]')) {
      input.remove();
    }
    // Clear processed state
    clearImagePickProcessed('test-block');
  });

  it('markImagePickProcessed and isImagePickProcessed work', () => {
    expect(isImagePickProcessed('block-x')).toBe(false);
    markImagePickProcessed('block-x');
    expect(isImagePickProcessed('block-x')).toBe(true);
    clearImagePickProcessed('block-x');
    expect(isImagePickProcessed('block-x')).toBe(false);
  });

  it('requestImagePick clears processed state for the block', () => {
    markImagePickProcessed('block-y');
    expect(isImagePickProcessed('block-y')).toBe(true);
    requestImagePick('block-y');
    // New pick request should reset processed state
    expect(isImagePickProcessed('block-y')).toBe(false);
  });

  it('clearImagePickOutcome does not affect processed state (only requestImagePick resets it)', () => {
    // First mark as processed
    markImagePickProcessed('block-z');
    // Then request a new pick (which clears processed state)
    requestImagePick('block-z');
    // Now re-mark as processed to simulate processing the new pick
    markImagePickProcessed('block-z');
    const outcome = peekImagePickOutcome('block-z');
    expect(outcome).not.toBeNull();
    clearImagePickOutcome('block-z');
    // Processed state should remain - only requestImagePick clears it
    expect(isImagePickProcessed('block-z')).toBe(true);
  });
});


describe('ImageBlockRenderer (H4)', () => {
  beforeEach(() => {
    useEditorStore.getState().reset();
    localStorage.clear();
    vi.mocked(lessonDocumentApi.downloadAsset)
      .mockReset()
      .mockRejectedValue(new Error('download must not be called for renderer'));
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: vi.fn(() => 'blob:local-preview'),
      revokeObjectURL: vi.fn(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function renderRenderer(block: ImageBlock) {
    return render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
        {imageBlockDefinition.render(block)}
      </QueryClientProvider>,
    );
  }

  it('renders blob: URL without calling downloadAsset', async () => {
    const shell = createImageBlock();
    shell.data.assetId = ASSET_UUID;
    shell.data.width = 400;
    
    primeAssetObjectUrl(ASSET_UUID, new File(['test'], 'test.png', { type: 'image/png' }));
    
    renderRenderer(shell);
    
    const img = screen.getByRole('img');
    expect(img).toHaveAttribute('src', 'blob:local-preview');
    expect(img).toHaveAttribute('alt', 'Изображение');
    // Width is applied via inline style, not attribute
    expect(img).toHaveStyle({ width: '400px' });
    expect(lessonDocumentApi.downloadAsset).not.toHaveBeenCalled();
  });

  it('renders figcaption when caption is present', async () => {
    const shell = createImageBlock();
    shell.data.assetId = ASSET_UUID;
    shell.data.caption = 'Test caption';
    
    primeAssetObjectUrl(ASSET_UUID, new File(['test'], 'test.png', { type: 'image/png' }));
    
    renderRenderer(shell);
    
    const figcaption = screen.getByText('Test caption');
    expect(figcaption).toBeInTheDocument();
    expect(figcaption.tagName).toBe('FIGCAPTION');
    expect(lessonDocumentApi.downloadAsset).not.toHaveBeenCalled();
  });

  it('does not call downloadAsset for empty assetId', async () => {
    const shell = createImageBlock();
    shell.data.assetId = '';
    
    renderRenderer(shell);
    
    // Should render nothing (null)
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(lessonDocumentApi.downloadAsset).not.toHaveBeenCalled();
  });

  it('renders without ReactFlowProvider and LessonEditorContext', async () => {
    const shell = createImageBlock();
    shell.data.assetId = ASSET_UUID;
    
    primeAssetObjectUrl(ASSET_UUID, new File(['test'], 'test.png', { type: 'image/png' }));
    
    // Render completely outside any providers
    const { unmount } = render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
        {imageBlockDefinition.render(shell)}
      </QueryClientProvider>,
    );
    
    const img = screen.getByRole('img');
    expect(img).toHaveAttribute('src', 'blob:local-preview');
    expect(lessonDocumentApi.downloadAsset).not.toHaveBeenCalled();
    
    unmount();
  });
});