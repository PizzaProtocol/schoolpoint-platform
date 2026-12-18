import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import type { ReactNode } from 'react';
import { ImageNode } from '../../components/ImageNode';
import { imageBlockDefinition } from './ImageBlock';
import {
  createImageBlock,
  createTextBlock,
  documentToPayload,
  isLocalOnlyBlock,
  payloadToDocument,
} from '../../model/adapters';
import { useEditorStore } from '../../model/editorStore';
import {
  releaseAssetObjectUrl,
  useAssetObjectUrl,
} from '../../hooks/useLessonAsset';
import { lessonDocumentApi } from '../../api/lessonDocumentApi';
import { registerAllBlocks } from '../../registry';
import { resetRegistry } from '../../registry/blockRegistry';
import type { ImageBlock } from '../../model/types';

vi.mock('@xyflow/react', () => ({
  useReactFlow: () => ({ getZoom: () => 1, getViewport: () => ({ x: 0, y: 0, zoom: 1 }) }),
  applyNodeChanges: (_changes: unknown, nodes: unknown) => nodes,
}));

vi.mock('../../api/lessonDocumentApi', () => ({
  lessonDocumentApi: {
    uploadAsset: vi.fn(),
    downloadAsset: vi.fn(),
  },
}));

const ASSET_UUID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const ASSET_UUID_2 = 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff';
const ASSET_UUID_3 = 'cccccccc-dddd-4eee-8fff-000000000000';
const ASSET_UUID_4 = 'dddddddd-eeee-4fff-8aaa-111111111111';

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function imagePayload(assetId: string, extra: Partial<ImageBlock['data']> = {}) {
  return {
    schemaVersion: 1,
    blocks: [
      {
        id: '11111111-2222-4333-8444-555555555555',
        type: 'IMAGE',
        version: 1,
        position: { x: 100, y: 120 },
        data: { assetId, ...extra },
      },
    ],
  };
}

function imageNodeElement(blockId: string): ReactNode {
  return (
    <ImageNode
      id={blockId}
      data={{ kind: 'image', blockId } as never}
      selected={false}
      type="image"
      zIndex={0}
      positionAbsoluteX={0}
      positionAbsoluteY={0}
      dragging={false}
      draggable={false}
      selectable={false}
      deletable={false}
      isConnectable={false}
      width={0}
      height={0}
      sourcePosition={undefined as never}
      targetPosition={undefined as never}
      dragHandle={undefined}
      parentId={undefined}
    />
  );
}

function renderWithQuery(children: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}>{children}</QueryClientProvider>);
}

let objectUrlSeq = 0;

beforeEach(() => {
  resetRegistry();
  registerAllBlocks();
  useEditorStore.getState().reset();
  useEditorStore.getState().setReadOnly(false);
  objectUrlSeq = 0;
  vi.mocked(lessonDocumentApi.downloadAsset).mockReset();
  vi.mocked(lessonDocumentApi.uploadAsset).mockReset();
  vi.stubGlobal('URL', {
    ...URL,
    createObjectURL: vi.fn(() => `blob:reload-${(objectUrlSeq += 1)}`),
    revokeObjectURL: vi.fn(),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('IMAGE reload regression (H1/H4: persistence + hydration)', () => {
  it('isLocalOnlyBlock keeps a committed IMAGE, payload round-trip preserves assetId', () => {
    const payload = imagePayload(ASSET_UUID, { width: 420, caption: 'Подпись' });
    const parsed = payloadToDocument(payload)!;
    const block = parsed.blocks[0] as ImageBlock;

    expect(isLocalOnlyBlock(block)).toBe(false);
    expect(isLocalOnlyBlock(createImageBlock())).toBe(true);

    const wire = documentToPayload(parsed);
    expect((wire.blocks[0] as ImageBlock).data.assetId).toBe(ASSET_UUID);
    expect((wire.blocks[0] as ImageBlock).data.width).toBe(420);
    expect(JSON.stringify(wire)).not.toContain('blob:');

    const reloaded = payloadToDocument(JSON.parse(JSON.stringify(wire)))!;
    expect((reloaded.blocks[0] as ImageBlock).data.assetId).toBe(ASSET_UUID);
  });

  it('setDocument applies a same-id server snapshot that supplies the IMAGE assetId', () => {
    const parsed = payloadToDocument(imagePayload(ASSET_UUID, { width: 320 }))!;
    const shell = {
      ...parsed.blocks[0],
      data: { ...(parsed.blocks[0] as ImageBlock).data, assetId: '' },
    };

    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [shell] });
    expect((useEditorStore.getState().document.blocks[0] as ImageBlock).data.assetId).toBe('');

    // Same schemaVersion, same length, same block id — only the assetId differs.
    // The old id-only sameShape guard swallowed this apply; the content-aware
    // guard must let the server snapshot through.
    useEditorStore.getState().setDocument(parsed);

    const stored = useEditorStore.getState().document.blocks[0] as ImageBlock;
    expect(stored.data.assetId).toBe(ASSET_UUID);
    expect(stored.data.width).toBe(320);
  });
  it('passive stale server snapshot cannot wipe dirty TEXT/IMAGE edits; force load still can', () => {
    const text = createTextBlock([
      { type: 'paragraph', children: [{ type: 'text', text: 'Сохранённый текст' }] },
    ]);
    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [text] });

    // Local unsaved edits: type new text and commit an IMAGE assetId.
    useEditorStore.getState().updateBlock(text.id, () => ({
      children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Новый локальный текст' }] }],
    }));
    const imageId = useEditorStore.getState().insertBlockAt('IMAGE', 1)!;
    useEditorStore.getState().updateBlock(imageId, () => ({ assetId: ASSET_UUID, width: 360 }));
    expect(useEditorStore.getState().isDirty).toBe(true);

    // Passive apply of an OLD server snapshot (old text, no IMAGE). With the
    // previous id-only guard this was skipped by accident; the content-aware
    // guard must still refuse it while local edits are unsaved.
    const staleServer = payloadToDocument({
      schemaVersion: 1,
      blocks: [
        {
          id: text.id,
          type: 'TEXT',
          version: 1,
          position: text.position,
          data: {
            children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Сохранённый текст' }] }],
          },
        },
      ],
    })!;
    useEditorStore.getState().setDocument(staleServer);

    let state = useEditorStore.getState();
    expect(state.document.blocks).toHaveLength(2);
    expect(state.document.blocks[0].id).toBe(text.id);
    expect((state.document.blocks[0] as import('../../model/types').TextBlock).data.children).toEqual([
      { type: 'paragraph', children: [{ type: 'text', text: 'Новый локальный текст' }] },
    ]);
    expect((state.document.blocks[1] as ImageBlock).data.assetId).toBe(ASSET_UUID);
    expect(state.isDirty).toBe(true);

    // Explicit server load (conflict resolution "load server version") is the
    // only path allowed to replace the dirty local document.
    useEditorStore.getState().setDocument(staleServer, { force: true });
    state = useEditorStore.getState();
    expect(state.document.blocks).toHaveLength(1);
    expect(state.isDirty).toBe(false);
  });
});

describe('IMAGE reload regression (H2/H3/H5: download, placeholder, object URL lifetime)', () => {
  it('after reload shows a placeholder while download is pending, then the blob image', async () => {
    const parsed = payloadToDocument(imagePayload(ASSET_UUID, { width: 400 }))!;
    const block = parsed.blocks[0] as ImageBlock;
    useEditorStore.getState().setDocument(parsed);

    const pending = deferred<Blob>();
    vi.mocked(lessonDocumentApi.downloadAsset).mockReturnValueOnce(pending.promise);

    const { unmount } = renderWithQuery(imageNodeElement(block.id));

    // No silent null: while the authenticated download is in flight the node
    // must show an explicit loading state.
    expect(screen.getByRole('status', { name: 'Загрузка изображения' })).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();

    await act(async () => {
      pending.resolve(new Blob(['png-bytes'], { type: 'image/png' }));
      await pending.promise;
    });

    const img = await screen.findByRole('img');
    expect(img).toHaveAttribute('src', 'blob:reload-1');
    expect(lessonDocumentApi.downloadAsset).toHaveBeenCalledTimes(1);
    expect(lessonDocumentApi.downloadAsset).toHaveBeenCalledWith(ASSET_UUID);

    // The URL is cached and shared: unmounting the node must not revoke an
    // object URL that another mount (or a re-render) may still need.
    unmount();
    expect(vi.mocked(URL.revokeObjectURL)).not.toHaveBeenCalled();
  });

  it('keeps the loading placeholder when the auth-gated download fails', async () => {
    const parsed = payloadToDocument(imagePayload(ASSET_UUID_2))!;
    const block = parsed.blocks[0] as ImageBlock;
    useEditorStore.getState().setDocument(parsed);
    vi.mocked(lessonDocumentApi.downloadAsset).mockRejectedValueOnce(new Error('403 Forbidden'));

    renderWithQuery(imageNodeElement(block.id));

    await waitFor(() => expect(lessonDocumentApi.downloadAsset).toHaveBeenCalledWith(ASSET_UUID_2));
    // A failed download must not crash or silently remove the block: the
    // placeholder remains, the block's assetId stays in the document.
    expect(screen.getByRole('status', { name: 'Загрузка изображения' })).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect((useEditorStore.getState().document.blocks[0] as ImageBlock).data.assetId).toBe(ASSET_UUID_2);
  });

  it('ImageBlockRenderer renders a placeholder instead of null while downloading', async () => {
    const parsed = payloadToDocument(imagePayload(ASSET_UUID_2))!;
    const block = parsed.blocks[0] as ImageBlock;
    const pending = deferred<Blob>();
    vi.mocked(lessonDocumentApi.downloadAsset).mockReturnValueOnce(pending.promise);

    renderWithQuery(<>{imageBlockDefinition.render!(block)}</>);

    expect(screen.getByRole('status', { name: 'Загрузка изображения' })).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();

    await act(async () => {
      pending.resolve(new Blob(['png-bytes'], { type: 'image/png' }));
      await pending.promise;
    });

    expect(await screen.findByRole('img')).toHaveAttribute('src', 'blob:reload-1');
  });

  it('concurrent consumers of one asset share a single download and object URL', async () => {
    const pending = deferred<Blob>();
    vi.mocked(lessonDocumentApi.downloadAsset).mockReturnValueOnce(pending.promise);

    function Probe(): ReactNode {
      const url = useAssetObjectUrl(ASSET_UUID_4);
      return <span data-testid="asset-url">{url ?? 'pending'}</span>;
    }

    const { unmount } = renderWithQuery(
      <StrictMode>
        <Probe />
        <Probe />
      </StrictMode>,
    );

    expect(lessonDocumentApi.downloadAsset).toHaveBeenCalledTimes(1);

    await act(async () => {
      pending.resolve(new Blob(['png-bytes'], { type: 'image/png' }));
      await pending.promise;
    });

    await waitFor(() => {
      const values = screen.getAllByTestId('asset-url').map((node) => node.textContent);
      expect(values).toEqual(['blob:reload-1', 'blob:reload-1']);
    });
    expect(vi.mocked(URL.createObjectURL)).toHaveBeenCalledTimes(1);

    unmount();
    expect(vi.mocked(URL.revokeObjectURL)).not.toHaveBeenCalled();
  });

  it('explicit release while mounted is deferred until the last consumer unmounts', async () => {
    vi.mocked(lessonDocumentApi.downloadAsset).mockResolvedValueOnce(
      new Blob(['png-bytes'], { type: 'image/png' }),
    );

    const { result, unmount } = renderHook(() => useAssetObjectUrl(ASSET_UUID_3));
    await waitFor(() => expect(result.current).toBe('blob:reload-1'));

    releaseAssetObjectUrl(ASSET_UUID_3);
    // Still on screen → must not be revoked yet.
    expect(vi.mocked(URL.revokeObjectURL)).not.toHaveBeenCalled();

    unmount();
    expect(vi.mocked(URL.revokeObjectURL)).toHaveBeenCalledWith('blob:reload-1');
  });
});
