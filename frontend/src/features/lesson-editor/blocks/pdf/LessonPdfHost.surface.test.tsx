import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { LessonPdfHost } from './LessonPdfHost';
import { createPdfBlock } from '../../model/adapters';
import { useEditorStore } from '../../model/editorStore';
import { usePdfPanelStore } from '../../model/pdfPanelStore';
import type { PdfBlock } from '../../model/types';

/**
 * Lesson authoring-surface contract (`LessonPdfHost` → `PdfEditorCore`):
 * the host enables the shared Exercise-parity sections via
 * `enableLessonActions` (never via `enableExerciseActions`), forwards the
 * fetched text layer for search, and owns the add-pages asset swap
 * (upload merged bytes → commit assetId/pageCount/sourcePageIndices together).
 */

const captured = vi.hoisted(() => ({
  core: null as Record<string, unknown> | null,
  auth: {
    isSystemAdmin: false as boolean,
    user: { permissions: ['EXERCISE_EDIT'] as string[] } as { permissions: string[] } | null,
  },
  fetchTextLayer: vi.fn(() => Promise.resolve({ pages: [] })),
}));

vi.mock('../../../../app/providers/AuthProvider', () => ({
  useOptionalAuthState: () => captured.auth,
}));

vi.mock('../../../pdf-form/components/PdfEditorCore', () => ({
  PdfEditorCore: (props: Record<string, unknown>) => {
    captured.core = props;
    return <div data-testid="stub-editor-core" />;
  },
}));

vi.mock('../../../pdf-form/hooks/usePdfDocument', () => ({
  usePdfDocument: () => ({
    pdf: { numPages: 3, getData: async () => new Uint8Array([1]) },
    isLoading: false,
    error: null,
    numPages: 3,
    loadDocument: vi.fn(),
    resetDocument: vi.fn(),
  }),
}));

const mutateAsync = vi.fn().mockResolvedValue({ assetUuid: 'new-asset-uuid-0000-1111-222233334444' });

vi.mock('../../hooks/useLessonAsset', () => ({
  downloadAssetBufferShared: () => Promise.resolve(new ArrayBuffer(8)),
  useLessonAssetUpload: () => ({ mutateAsync }),
}));

vi.mock('../../components/LessonEditorContext', () => ({
  useLessonEditorContext: () => ({ lessonId: 1 }),
}));

vi.mock('../../../pdf-form/api/textLayerClient', () => ({
  fetchTextLayer: captured.fetchTextLayer,
}));

const ASSET_UUID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

function blockWith(data: Partial<PdfBlock['data']>): PdfBlock {
  const shell = createPdfBlock();
  return {
    ...shell,
    data: { ...shell.data, assetId: ASSET_UUID, title: 'lecture.pdf', ...data },
  };
}

function renderHost(block: PdfBlock, readOnly: boolean) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <LessonPdfHost block={block} readOnly={readOnly} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  cleanup();
  localStorage.clear();
  mutateAsync.mockClear();
  captured.core = null;
  captured.fetchTextLayer.mockClear();
  captured.auth.isSystemAdmin = false;
  captured.auth.user = { permissions: ['EXERCISE_EDIT'] };
  useEditorStore.getState().reset();
  useEditorStore.getState().setReadOnly(false);
  usePdfPanelStore.getState().close();
});

describe('LessonPdfHost authoring surface', () => {
  it('enables lesson actions, forwards the text layer and the add-pages callback', async () => {
    const block = blockWith({});
    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [block] });
    renderHost(block, false);
    await waitFor(() => expect(screen.getByTestId('stub-editor-core')).toBeInTheDocument());
    await waitFor(() => expect((captured.core as { textLayer: unknown }).textLayer).toEqual({ pages: [] }));

    const core = captured.core as Record<string, unknown>;
    expect(core.enableLessonActions).toBe(true);
    expect(core.enableExerciseActions).toBeUndefined();
    expect(core.fillPersistence).toBe('ephemeral');
    expect(core.onPdfBytesChange).toBeTypeOf('function');
  });

  it('read-only sessions never enable authoring actions and skip /api/detect-text', async () => {
    const block = blockWith({});
    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [block] });
    renderHost(block, true);
    await waitFor(() => expect(screen.getByTestId('stub-editor-core')).toBeInTheDocument());
    expect((captured.core as { textLayer: unknown }).textLayer).toBeNull();
    expect((captured.core as Record<string, unknown>).enableLessonActions).toBe(false);
    expect(captured.fetchTextLayer).not.toHaveBeenCalled();
  });

  it('authoring without EXERCISE_EDIT also skips /api/detect-text (no 403)', async () => {
    captured.auth.user = { permissions: ['EXERCISE_VIEW'] };
    const block = blockWith({});
    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [block] });
    renderHost(block, false);
    await waitFor(() => expect(screen.getByTestId('stub-editor-core')).toBeInTheDocument());
    expect((captured.core as { textLayer: unknown }).textLayer).toBeNull();
    expect(captured.fetchTextLayer).not.toHaveBeenCalled();
  });

  it('add-pages commits assetId + pageCount + sourcePageIndices in one store write', async () => {
    const block = blockWith({ sourcePageIndices: [0, 2], pageCount: 3 });
    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [block] });
    renderHost(block, false);
    await waitFor(() => expect(screen.getByTestId('stub-editor-core')).toBeInTheDocument());

    const onPdfBytesChange = (captured.core as { onPdfBytesChange: (b: ArrayBuffer, n: number) => Promise<void> })
      .onPdfBytesChange;
    await onPdfBytesChange(new ArrayBuffer(8), 5);

    expect(mutateAsync).toHaveBeenCalledTimes(1);
    const committed = useEditorStore.getState().document.blocks.find((b) => b.id === block.id);
    expect(committed?.type).toBe('PDF');
    if (committed?.type !== 'PDF') return;
    expect(committed.data.assetId).toBe('new-asset-uuid-0000-1111-222233334444');
    expect(committed.data.pageCount).toBe(5);
    expect(committed.data.sourcePageIndices).toEqual([0, 2, 3, 4]);
    expect(committed.data.title).toBe('lecture.pdf');
  });

  it('add-pages from the null subset keeps the key absent (all pages of the merged asset)', async () => {
    const block = blockWith({});
    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [block] });
    renderHost(block, false);
    await waitFor(() => expect(screen.getByTestId('stub-editor-core')).toBeInTheDocument());

    const onPdfBytesChange = (captured.core as { onPdfBytesChange: (b: ArrayBuffer, n: number) => Promise<void> })
      .onPdfBytesChange;
    await onPdfBytesChange(new ArrayBuffer(8), 5);

    const committed = useEditorStore.getState().document.blocks.find((b) => b.id === block.id);
    if (committed?.type !== 'PDF') throw new Error('expected PDF block');
    expect(committed.data.pageCount).toBe(5);
    expect(committed.data.sourcePageIndices).toBeUndefined();
  });
});
