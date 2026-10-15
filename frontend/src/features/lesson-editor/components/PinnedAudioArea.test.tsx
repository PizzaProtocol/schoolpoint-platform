import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

import { PinnedAudioArea } from './PinnedAudioArea';
import { AudioBlockEditor } from '../blocks/audio/AudioBlock';
import { LessonEditorContext } from './LessonEditorContext';
import type { LessonEditorContextValue } from './LessonEditorContext';
import { useLessonAssetUpload } from '../hooks/useLessonAsset';
import { documentBlocksToCanvasNodes } from '../model/canvasAdapter';
import { useEditorStore } from '../model/editorStore';
import type { AudioBlock } from '../model/types';

/**
 * Editor-level pinned audio area (`data.pinned === true`).
 *
 * The area is a pure derivation of the canonical document: pinned order is
 * the document order, every card keyed by block id. Pin/unpin moves the
 * block between the canvas projection and this area without touching id,
 * asset reference, title or canvas position. The real
 * `SchoolPointAudioPlayer` (MSE/wavesurfer transport) is mocked out —
 * playback itself is covered by the shared audio suites.
 */

vi.mock('../hooks/useLessonAsset', () => ({
  useLessonAssetUpload: vi.fn(() => ({ mutate: vi.fn(), isPending: false, isError: false })),
}));

vi.mock('../../../shared/audio', () => ({
  SchoolPointAudioPlayer: ({
    assetUuid,
    title,
    onRename,
    actions,
  }: {
    assetUuid: string;
    title?: string;
    onRename?: (next: string) => void;
    actions?: import('react').ReactNode;
  }) => (
    <div data-testid="mock-audio-player" data-asset={assetUuid}>
      {title}
      {onRename && <button type="button" aria-label="mock-rename" onClick={() => onRename('Renamed.mp3')} />}
      {actions}
    </div>
  ),
}));

const UUID_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const UUID_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const UUID_NEW = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

function contextValue(): LessonEditorContextValue {
  return {
    topicId: 1,
    lessonId: 7,
    lessonTitle: 'Lesson',
    readOnly: false,
    disabled: false,
    canEdit: true,
    canPublish: false,
    canArchive: false,
    canRestore: false,
    canUnpublish: false,
  };
}

function commitAudio(title: string, assetId: string): string {
  const id = useEditorStore.getState().insertBlockAt('AUDIO', useEditorStore.getState().document.blocks.length)!;
  useEditorStore.getState().updateBlock(id, () => ({ assetId, title }));
  return id;
}

function blockOrThrow(id: string): AudioBlock {
  const block = useEditorStore.getState().document.blocks.find((item) => item.id === id);
  if (!block || block.type !== 'AUDIO') throw new Error(`Expected AUDIO block: ${id}`);
  return block;
}

function renderArea() {
  return render(
    <LessonEditorContext.Provider value={contextValue()}>
      <PinnedAudioArea />
    </LessonEditorContext.Provider>,
  );
}

beforeEach(() => {
  cleanup();
  useEditorStore.getState().reset();
  useEditorStore.getState().setReadOnly(false);
  vi.mocked(useLessonAssetUpload).mockReturnValue({
    mutate: vi.fn(),
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useLessonAssetUpload>);
});

function mockImmediateUploadSuccess(assetUuid: string): void {
  vi.mocked(useLessonAssetUpload).mockReturnValue({
    mutate: ((_file: File, handlers?: { onSuccess?: (asset: { assetUuid: string }) => void }) => {
      handlers?.onSuccess?.({ assetUuid });
    }) as unknown as ReturnType<typeof useLessonAssetUpload>['mutate'],
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useLessonAssetUpload>);
}

function replaceFile(container: HTMLElement, filename: string): void {
  const input = container.querySelector('input[type="file"]') as HTMLInputElement | null;
  if (!input) throw new Error('Expected a hidden file input in the audio card');
  fireEvent.change(input, { target: { files: [new File(['audio-bytes'], filename, { type: 'audio/mpeg' })] } });
}

describe('PinnedAudioArea', () => {
  it('renders nothing when no AUDIO block is pinned', () => {
    commitAudio('Track.mp3', UUID_A);
    renderArea();
    expect(screen.queryByTestId('pinned-audio-area')).toBeNull();
  });

  it('renders nothing when there are no AUDIO blocks at all', () => {
    useEditorStore.getState().insertBlockAt('TEXT', 0);
    renderArea();
    expect(screen.queryByTestId('pinned-audio-area')).toBeNull();
  });

  it('renders pinned players in document order, excluding unpinned audio', () => {
    const first = commitAudio('First.mp3', UUID_A);
    commitAudio('Draft.mp3', UUID_B);
    const third = commitAudio('Third.mp3', UUID_B);
    useEditorStore.getState().setAudioPinned(third, true);
    useEditorStore.getState().setAudioPinned(first, true);
    renderArea();
    expect(screen.getByTestId('pinned-audio-area')).not.toBeNull();
    const cards = screen.getByTestId('pinned-audio-area').querySelectorAll('[data-band-audio="true"]');
    expect(cards).toHaveLength(2);
    expect(cards[0]?.getAttribute('data-block-id')).toBe(first);
    expect(cards[1]?.getAttribute('data-block-id')).toBe(third);
    expect(cards[0]?.getAttribute('data-pinned-audio')).toBe('true');
    expect(cards[1]?.getAttribute('data-pinned-audio')).toBe('true');
    expect(screen.getByText('First.mp3')).toBeInTheDocument();
    expect(screen.getByText('Third.mp3')).toBeInTheDocument();
    expect(screen.queryByText('Draft.mp3')).not.toBeInTheDocument();
  });

  it('pin shows the area, unpin from the card removes it and the flag', () => {
    const id = commitAudio('Track.mp3', UUID_A);
    useEditorStore.getState().setAudioPinned(id, true);
    renderArea();
    expect(screen.getByTestId('pinned-audio-area')).not.toBeNull();
    // Actions live in the ⋮ menu: open it first, then unpin.
    fireEvent.click(screen.getByRole('button', { name: 'Действия с аудио' }));
    // The pinned card carries an "Открепить аудио" action for the same block id.
    fireEvent.click(screen.getByRole('menuitem', { name: 'Открепить аудио' }));
    const after = blockOrThrow(id);
    expect(after.data.pinned).toBeUndefined();
    expect(screen.queryByTestId('pinned-audio-area')).toBeNull();
  });

  it('pinned card offers rename/replace affordances, read-only hides pin actions', () => {    const id = commitAudio('Track.mp3', UUID_A);
    useEditorStore.getState().setAudioPinned(id, true);
    const { unmount } = renderArea();
    // Inline rename flows through the player `onRename` into the same
    // commit path (title capped at 255 by the editor, store updated).
    fireEvent.click(screen.getByRole('button', { name: 'mock-rename' }));
    expect(blockOrThrow(id).data.title).toBe('Renamed.mp3');
    // The ⋮ menu is closed by default and lists the three editor actions.
    expect(screen.queryByRole('menuitem', { name: 'Заменить файл' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Действия с аудио' }));
    expect(screen.getByRole('menuitem', { name: 'Заменить файл' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Открепить аудио' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Удалить аудио' })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(screen.queryByRole('menuitem', { name: 'Заменить файл' })).not.toBeInTheDocument();
    unmount();
    cleanup();

    useEditorStore.getState().setReadOnly(true);
    renderArea();
    expect(screen.getByTestId('mock-audio-player')).toBeInTheDocument();
    expect(screen.queryByLabelText('Название записи')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Закрепить' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Открепить' })).not.toBeInTheDocument();
    useEditorStore.getState().setReadOnly(false);
  });

  it('replacing the file of a pinned player keeps it pinned with the new asset', () => {
    const id = commitAudio('Track.mp3', UUID_A);
    useEditorStore.getState().setAudioPinned(id, true);
    mockImmediateUploadSuccess(UUID_NEW);
    const { container } = renderArea();
    replaceFile(container, 'replacement.mp3');
    const after = blockOrThrow(id);
    expect(after.data.assetId).toBe(UUID_NEW);
    expect(after.data.title).toBe('replacement.mp3');
    expect(after.data.pinned).toBe(true);
    // Still rendered in the pinned area (same card), still out of the canvas.
    expect(screen.getByTestId('pinned-audio-area').querySelector('[data-band-audio="true"]')).not.toBeNull();
    expect(documentBlocksToCanvasNodes(useEditorStore.getState().document.blocks, new Map())).toHaveLength(0);
  });

  it('replacing the file of an unpinned player leaves the pinned key absent', () => {
    const id = commitAudio('Track.mp3', UUID_A);
    mockImmediateUploadSuccess(UUID_NEW);
    // The committed AudioBlockEditor is shared between the canvas node and
    // the pinned card — exercise the same onSuccess path directly.
    const { container: editorContainer } = render(
      <LessonEditorContext.Provider value={contextValue()}>
        <AudioBlockEditor block={blockOrThrow(id)} readOnly={false} />
      </LessonEditorContext.Provider>,
    );
    replaceFile(editorContainer, 'replacement.mp3');
    expect(blockOrThrow(id).data).toEqual({ assetId: UUID_NEW, title: 'replacement.mp3' });
  });

  it('upload commit of a fresh shell stays on canvas (no autopin)', () => {
    // Add → Audio is born as an ordinary canvas block: the upload commit
    // must not pin it implicitly — pinning stays an explicit menu action.
    const id = useEditorStore.getState().insertBlockAt('AUDIO', useEditorStore.getState().document.blocks.length)!;
    expect(blockOrThrow(id).data.pinned).toBeUndefined();
    mockImmediateUploadSuccess(UUID_NEW);
    const { container: editorContainer } = render(
      <LessonEditorContext.Provider value={contextValue()}>
        <AudioBlockEditor block={blockOrThrow(id)} readOnly={false} />
      </LessonEditorContext.Provider>,
    );
    replaceFile(editorContainer, 'fresh.mp3');
    const after = blockOrThrow(id);
    expect(after.data.assetId).toBe(UUID_NEW);
    expect(after.data.title).toBe('fresh.mp3');
    expect(after.data.pinned).toBeUndefined();
    expect(documentBlocksToCanvasNodes(useEditorStore.getState().document.blocks, new Map())).toHaveLength(1);
  });
});
