import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PdfBlockEditor } from './PdfBlock';
import { requestPdfPick } from './pdfPickRequest';
import { createPdfBlock, documentToPayload } from '../../model/adapters';
import { useEditorStore } from '../../model/editorStore';
import type { EditorDocument, PdfBlock } from '../../model/types';
import { LessonEditorContext } from '../../components/LessonEditorContext';
import type { LessonEditorContextValue } from '../../components/LessonEditorContext';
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

const mutateMock = vi.fn();
let uploadError = false;

vi.mock('../../hooks/useLessonAsset', () => ({
  useLessonAssetUpload: () => ({
    mutate: mutateMock,
    isPending: false,
    // Read at render time so a test can flip the failed-upload state before
    // rendering the editor (mirrors useMutation's isError after onError).
    get isError() {
      return uploadError;
    },
  }),
  // Committed-block path downloads through the shared cache; the loader
  // stays stubbed below so bytes never reach pdf.js in these tests.
  downloadAssetBufferShared: () => Promise.resolve(new ArrayBuffer(8)),
}));

// Phase 4 loads real PDF.js documents for committed blocks; these upload-flow
// tests only exercise asset-less shells, so the document loader stays stubbed
// (first-page rendering has its own suite in pdfFirstPageRender.test.tsx).
vi.mock('../../../pdf-form/hooks/usePdfDocument', () => ({
  usePdfDocument: () => ({
    pdf: null,
    isLoading: false,
    error: null,
    numPages: 0,
    fields: [],
    diagnostics: null,
    fingerprint: null,
    loadDocument: vi.fn(),
    resetDocument: vi.fn(),
  }),
}));

function assetDto(): MediaAssetDto {
  return { assetUuid: ASSET_UUID } as MediaAssetDto;
}

function setShellDocument(): PdfBlock {
  const shell = createPdfBlock();
  useEditorStore.getState().reset();
  const document: EditorDocument = { schemaVersion: 1, blocks: [shell] };
  useEditorStore.getState().setDocument(document);
  return shell;
}

function renderEditor(block: PdfBlock): void {
  render(
    <LessonEditorContext.Provider value={CONTEXT_VALUE}>
      <PdfBlockEditor block={block} />
    </LessonEditorContext.Provider>,
  );
}

function fileInput(): HTMLInputElement {
  const input = document.querySelector('input[type="file"]');
  if (input == null) throw new Error('file input not rendered');
  return input as HTMLInputElement;
}

function storePdf(id: string): PdfBlock {
  const block = useEditorStore.getState().document.blocks.find((b) => b.id === id);
  if (block?.type !== 'PDF') throw new Error('expected PDF block in store');
  return block;
}

/** Ephemeral Add-flow picker inputs owned by `pdfPickRequest` (direct body children). */
function modulePickerInputs(): HTMLInputElement[] {
  return Array.from(document.body.querySelectorAll(':scope > input[type="file"]')) as HTMLInputElement[];
}

function settleModuleInput(input: HTMLInputElement): void {
  // `fireEvent.cancel` is not implemented by this testing-library version —
  // dispatch the native `cancel` event directly, like the browser does.
  fireEvent(input, new Event('cancel'));
}

beforeEach(() => {
  mutateMock.mockReset();
  mutateMock.mockImplementation(() => undefined);
  uploadError = false;
  useEditorStore.getState().reset();
  for (const input of modulePickerInputs()) input.remove();
});

describe('PDF upload flow — one-click picker (Phase 3)', () => {
  it('opens the native picker synchronously in the Add click; the editor never clicks by itself', async () => {
    const shell = setShellDocument();
    const clickSpy = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
    try {
      // No render, no effect yet: the picker is already open. This is the
      // user-activation guarantee — `input.click()` runs inside the Add
      // gesture, never in a mount effect.
      requestPdfPick(shell.id);
      expect(clickSpy).toHaveBeenCalledTimes(1);
      renderEditor(shell);
      // The editor consumes the outcome but never opens a picker itself.
      expect(clickSpy).toHaveBeenCalledTimes(1);
      settleModuleInput(modulePickerInputs()[0]!);
      await waitFor(() => expect(useEditorStore.getState().document.blocks).toHaveLength(0));
    } finally {
      clickSpy.mockRestore();
    }
  });

  it('does not auto-open the picker without a one-click request', () => {
    const shell = setShellDocument();
    const clickSpy = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
    try {
      renderEditor(shell);
      expect(clickSpy).not.toHaveBeenCalled();
    } finally {
      clickSpy.mockRestore();
    }
  });
});

describe('PDF upload flow — success and persistence (Phase 3)', () => {
  it('commits assetId + title on successful upload, keeping empty fields/annotations', () => {
    const shell = setShellDocument();
    renderEditor(shell);
    mutateMock.mockImplementation((_file: File, opts?: { onSuccess?: (asset: MediaAssetDto) => void }) => {
      opts?.onSuccess?.(assetDto());
    });

    fireEvent.change(fileInput(), {
      target: { files: [new File(['%PDF-1.4'], 'lecture.pdf', { type: 'application/pdf' })] },
    });

    expect(mutateMock).toHaveBeenCalledTimes(1);
    const committed = storePdf(shell.id);
    expect(committed.data.assetId).toBe(ASSET_UUID);
    expect(committed.data.title).toBe('lecture.pdf');
    expect(committed.data.fields).toEqual([]);
    expect(committed.data.annotations).toEqual([]);
    // pageCount stays absent until Phase 4 determines it at runtime.
    expect(committed.data.pageCount).toBeUndefined();
  });

  it('persisted payload carries the reference only — no bytes, blobs, or runtime objects', () => {
    const shell = setShellDocument();
    renderEditor(shell);
    mutateMock.mockImplementation((_file: File, opts?: { onSuccess?: (asset: MediaAssetDto) => void }) => {
      opts?.onSuccess?.(assetDto());
    });
    fireEvent.change(fileInput(), {
      target: { files: [new File(['%PDF-1.4'], 'lecture.pdf', { type: 'application/pdf' })] },
    });

    const document = useEditorStore.getState().document;
    const payload = documentToPayload(document);
    expect(payload.blocks).toHaveLength(1);
    const raw = JSON.stringify(payload);
    expect(raw).toContain(ASSET_UUID);
    expect(raw).not.toContain('blob:');
    expect(raw).not.toContain('ArrayBuffer');
    expect(raw).not.toContain('PDFDocumentProxy');
    expect(raw).not.toContain('currentPageIndex');
  });
});

describe('PDF upload flow — cancel and errors (Phase 3)', () => {
  it('cancel of a fresh pick removes the shell: no block is created', async () => {
    const shell = setShellDocument();
    vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
    requestPdfPick(shell.id);
    renderEditor(shell);

    // Dismissing the native dialog fires `cancel` on the Add-flow input.
    fireEvent(modulePickerInputs()[0]!, new Event('cancel'));

    await waitFor(() => expect(useEditorStore.getState().document.blocks).toHaveLength(0));
    expect(documentToPayload(useEditorStore.getState().document).blocks).toHaveLength(0);
  });

  it('dismiss reported as an empty change removes the fresh shell', async () => {
    const shell = setShellDocument();
    vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
    requestPdfPick(shell.id);
    renderEditor(shell);

    fireEvent.change(modulePickerInputs()[0]!, { target: { files: [] } });

    await waitFor(() => expect(useEditorStore.getState().document.blocks).toHaveLength(0));
  });

  it('wrong file type shows an error and never starts the upload', () => {
    const shell = setShellDocument();
    renderEditor(shell);

    fireEvent.change(fileInput(), {
      target: { files: [new File(['text'], 'notes.txt', { type: 'text/plain' })] },
    });

    expect(mutateMock).not.toHaveBeenCalled();
    expect(screen.getByText(/должен быть PDF-документом/i)).toBeInTheDocument();
    // The shell stays editor-transient with the retry affordance, but is
    // omitted from the save payload — no asset-less block persists.
    expect(storePdf(shell.id).data.assetId).toBe('');
    expect(documentToPayload(useEditorStore.getState().document).blocks).toHaveLength(0);
  });

  it.each([['scan.png', 'image/png'], ['photo.jpg', 'image/jpeg']])(
    'image file %s is rejected like any non-PDF file',
    (name, type) => {
      const shell = setShellDocument();
      renderEditor(shell);
      fireEvent.change(fileInput(), { target: { files: [new File(['x'], name, { type })] } });
      expect(mutateMock).not.toHaveBeenCalled();
      expect(screen.getByText(/должен быть PDF-документом/i)).toBeInTheDocument();
    },
  );

  it('failed upload keeps no committed state (error shown, shell stays transient)', () => {
    const shell = setShellDocument();
    uploadError = true;
    renderEditor(shell);

    expect(screen.getByText(/Не удалось загрузить PDF/i)).toBeInTheDocument();
    expect(storePdf(shell.id).data.assetId).toBe('');
    expect(documentToPayload(useEditorStore.getState().document).blocks).toHaveLength(0);
  });
});

describe('PDF upload flow — rapid double Add and replace semantics', () => {
  it('two rapid Add → PDF clicks open one picker per request with per-block outcomes', async () => {
    const shellA = createPdfBlock();
    const shellB = createPdfBlock();
    useEditorStore.getState().reset();
    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [shellA, shellB] });
    // Capture programmatic picker clicks via the dispatched click event
    // (avoids prototype-spy stacking across tests in this file).
    const seen: string[] = [];
    const capture = (event: Event): void => {
      const target = event.target as HTMLElement;
      if (target.tagName === 'INPUT' && (target as HTMLInputElement).type === 'file') {
        seen.push(
          `${document.body.contains(target) ? 'BODY' : 'DETACHED'}:${(target as HTMLInputElement).accept}:${new Error().stack?.split('\n').slice(2, 6).join(' | ')}`,
        );
      }
    };
    document.addEventListener('click', capture, true);
    try {
      requestPdfPick(shellA.id);
      requestPdfPick(shellB.id);
      render(
        <LessonEditorContext.Provider value={CONTEXT_VALUE}>
          <PdfBlockEditor block={shellA} />
          <PdfBlockEditor block={shellB} />
        </LessonEditorContext.Provider>,
      );
      const [inputA, inputB] = modulePickerInputs();
      mutateMock.mockImplementation((_file: File, opts?: { onSuccess?: (asset: MediaAssetDto) => void }) => {
        opts?.onSuccess?.(assetDto());
      });

      // B receives a file → only B commits; A stays an asset-less shell.
      fireEvent.change(inputB!, {
        target: { files: [new File(['%PDF-1.4'], 'b.pdf', { type: 'application/pdf' })] },
      });
      await waitFor(() => expect(storePdf(shellB.id).data.assetId).toBe(ASSET_UUID));
      expect(mutateMock).toHaveBeenCalledTimes(1);
      expect(storePdf(shellA.id).data.assetId).toBe('');

      // A is cancelled → only the fresh shell vanishes, the committed B stays.
      fireEvent(inputA!, new Event('cancel'));
      await waitFor(() => expect(useEditorStore.getState().document.blocks).toHaveLength(1));
      expect(storePdf(shellB.id).data.assetId).toBe(ASSET_UUID);
    } finally {
      document.removeEventListener('click', capture, true);
    }
  });

  it('cancel of Replace on a committed PDF keeps the existing asset', () => {
    const shell = createPdfBlock();
    const committed: PdfBlock = { ...shell, data: { ...shell.data, assetId: ASSET_UUID, title: 'lecture.pdf' } };
    useEditorStore.getState().reset();
    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [committed] });
    renderEditor(committed);

    // The initial one-click cancellation flow must not apply here: dismissing
    // the Replace picker leaves the committed block untouched.
    fireEvent.change(fileInput(), { target: { files: [] } });

    const kept = storePdf(committed.id);
    expect(kept.data.assetId).toBe(ASSET_UUID);
    expect(kept.data.title).toBe('lecture.pdf');
    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
  });

  it('oversize PDF shows an error and never starts the upload', () => {
    const shell = setShellDocument();
    renderEditor(shell);
    const huge = new File([new ArrayBuffer(8)], 'huge.pdf', { type: 'application/pdf' });
    Object.defineProperty(huge, 'size', { value: 60 * 1024 * 1024 });

    fireEvent.change(fileInput(), { target: { files: [huge] } });

    expect(mutateMock).not.toHaveBeenCalled();
    expect(screen.getByText(/не должен превышать 50/i)).toBeInTheDocument();
    expect(storePdf(shell.id).data.assetId).toBe('');
  });
});

describe('PDF upload flow — duplication (Phase 3)', () => {
  it('duplicateBlock creates an independent block with the same asset reference', () => {
    const shell = createPdfBlock();
    const committed: PdfBlock = {
      ...shell,
      data: { ...shell.data, assetId: ASSET_UUID, title: 'lecture.pdf' },
    };
    useEditorStore.getState().reset();
    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [committed] });

    useEditorStore.getState().duplicateBlock(committed.id);

    const blocks = useEditorStore.getState().document.blocks;
    expect(blocks).toHaveLength(2);
    const [original, copy] = blocks;
    if (original?.type !== 'PDF' || copy?.type !== 'PDF') throw new Error('expected PDF blocks');
    expect(copy.id).not.toBe(original.id);
    expect(copy.data.assetId).toBe(ASSET_UUID);
    // Independence: mutating the copy leaves the original untouched.
    copy.data.title = 'CHANGED';
    copy.data.fields.push({
      id: '11111111-2222-4ccc-8ddd-eeeeeeeeeeee',
      pageIndex: 0,
      rect: { x: 1, y: 2, width: 10, height: 8 },
      fieldType: 'TEXT',
      name: 'extra',
    });
    const reloaded = storePdf(original.id);
    expect(reloaded.data.title).toBe('lecture.pdf');
    expect(reloaded.data.fields).toEqual([]);
  });
});
