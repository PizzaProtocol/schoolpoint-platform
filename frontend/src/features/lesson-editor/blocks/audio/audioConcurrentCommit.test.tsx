import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

import { AudioBlockEditor } from './AudioBlock';
import { LessonEditorContext, type LessonEditorContextValue } from '../../components/LessonEditorContext';
import { useLessonAssetUpload } from '../../hooks/useLessonAsset';
import { useEditorStore } from '../../model/editorStore';
import type { AudioBlock } from '../../model/types';

/**
 * Concurrent audio commits: uploads and renames outlive renders, and a pin
 * toggle may land between render and commit. Commits must compute from the
 * CURRENT store block (the `updateBlock` patch argument), never from a stale
 * render-prop snapshot — otherwise a concurrent change is clobbered
 * (PDF `commitPdfBlockAsset` precedent).
 *
 * `vitest` suites are PREPARED here and must be executed separately
 * (see the task verification scope).
 */

vi.mock('../../hooks/useLessonAsset', () => ({
  useLessonAssetUpload: vi.fn(() => ({ mutate: vi.fn(), isPending: false, isError: false })),
}));

vi.mock('../../../../shared/audio', () => ({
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

function renderEditor(id: string) {
  // The block prop is a snapshot: the editor does not subscribe to the store,
  // so later store writes leave this prop stale by construction — exactly the
  // concurrent-update shape the fix protects against.
  return render(
    <LessonEditorContext.Provider value={contextValue()}>
      <AudioBlockEditor block={blockOrThrow(id)} readOnly={false} />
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

describe('audio concurrent commits (CURRENT-store)', () => {
  it('rename preserves a pin set after the render snapshot', () => {
    const id = commitAudio('Track.mp3', UUID_A);
    renderEditor(id);
    // Concurrent change after the render that produced the `block` prop.
    useEditorStore.getState().setAudioPinned(id, true);
    fireEvent.click(screen.getByRole('button', { name: 'mock-rename' }));
    const after = blockOrThrow(id);
    expect(after.data.title).toBe('Renamed.mp3');
    expect(after.data.pinned).toBe(true);
  });

  it('replace preserves a pin toggled mid-upload', () => {
    const id = commitAudio('Track.mp3', UUID_A);
    let capturedSuccess: ((asset: { assetUuid: string }) => void) | undefined;
    vi.mocked(useLessonAssetUpload).mockReturnValue({
      mutate: ((_file: File, handlers?: { onSuccess?: (asset: { assetUuid: string }) => void }) => {
        capturedSuccess = handlers?.onSuccess;
      }) as unknown as ReturnType<typeof useLessonAssetUpload>['mutate'],
      isPending: false,
      isError: false,
    } as unknown as ReturnType<typeof useLessonAssetUpload>);
    const { container } = renderEditor(id);
    // Upload starts from the unpinned render snapshot…
    const input = container.querySelector('input[type="file"]') as HTMLInputElement | null;
    if (!input) throw new Error('Expected a hidden file input in the audio card');
    fireEvent.change(input, { target: { files: [new File(['audio-bytes'], 'replacement.mp3', { type: 'audio/mpeg' })] } });
    // …and the user pins before the upload resolves.
    useEditorStore.getState().setAudioPinned(id, true);
    capturedSuccess?.({ assetUuid: UUID_NEW });
    const after = blockOrThrow(id);
    expect(after.data.assetId).toBe(UUID_NEW);
    expect(after.data.title).toBe('replacement.mp3');
    expect(after.data.pinned).toBe(true);
  });

  it('rapid toggle reads the current placement instead of the stale prop', () => {
    const id = commitAudio('Track.mp3', UUID_A);
    renderEditor(id);
    // Prop snapshot says unpinned; the store moved on afterwards.
    useEditorStore.getState().setAudioPinned(id, true);
    // The menu label still reflects the stale prop ("Закрепить аудио"), but
    // the action must toggle the CURRENT placement (pinned → unpin).
    fireEvent.click(screen.getByRole('button', { name: 'Действия с аудио' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Закрепить аудио' }));
    expect(blockOrThrow(id).data.pinned).toBeUndefined();
  });
});
