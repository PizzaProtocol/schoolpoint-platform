import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { Node, NodeProps } from '@xyflow/react';
import { ReactFlowProvider } from '@xyflow/react';

import { AudioBlockEditor } from './AudioBlock';
import { AudioNode } from '../../components/AudioNode';
import { LessonEditorContext, type LessonEditorContextValue } from '../../components/LessonEditorContext';
import { useLessonAssetUpload } from '../../hooks/useLessonAsset';
import { useEditorStore } from '../../model/editorStore';
import type { AudioBlock } from '../../model/types';
import type { CanvasNodeData } from '../../model/canvasAdapter';

/**
 * AUDIO presentation split (normal waveform vs detached linear).
 *
 * Both surfaces render the SAME `AudioBlockEditor` with the SAME ⋮ menu and
 * handlers — only the `waveform` presentation prop differs: every pinned /
 * band / preview surface keeps the default full-width waveform panel, while
 * the movable canvas node (`AudioNode`) opts into the compact detached card
 * with a thin linear progress bar and no waveform. Playback itself is
 * covered by the shared audio suites; the real player is mocked here and
 * its received props are asserted.
 */

const receivedPlayerProps: Array<{ waveform?: boolean }> = [];

vi.mock('../../hooks/useLessonAsset', () => ({
  useLessonAssetUpload: vi.fn(() => ({ mutate: vi.fn(), isPending: false, isError: false })),
}));

vi.mock('../../../../shared/audio', () => ({
  SchoolPointAudioPlayer: (props: { waveform?: boolean; actions?: import('react').ReactNode }) => {
    receivedPlayerProps.push({ waveform: props.waveform });
    return (
      <div data-testid="mock-audio-player">
        {props.actions}
      </div>
    );
  },
}));

const UUID_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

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

function commitAudio(title: string): string {
  const id = useEditorStore.getState().insertBlockAt('AUDIO', useEditorStore.getState().document.blocks.length)!;
  useEditorStore.getState().updateBlock(id, () => ({ assetId: UUID_A, title }));
  return id;
}

function blockOrThrow(id: string): AudioBlock {
  const block = useEditorStore.getState().document.blocks.find((item) => item.id === id);
  if (!block || block.type !== 'AUDIO') throw new Error(`Expected AUDIO block: ${id}`);
  return block;
}

function renderEditor(id: string, waveform?: boolean) {
  return render(
    <LessonEditorContext.Provider value={contextValue()}>
      <AudioBlockEditor block={blockOrThrow(id)} readOnly={false} waveform={waveform} />
    </LessonEditorContext.Provider>,
  );
}

function openMenu(): void {
  fireEvent.click(screen.getByRole('button', { name: 'Действия с аудио' }));
}

beforeEach(() => {
  cleanup();
  receivedPlayerProps.length = 0;
  useEditorStore.getState().reset();
  useEditorStore.getState().setReadOnly(false);
  vi.mocked(useLessonAssetUpload).mockReturnValue({
    mutate: vi.fn(),
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useLessonAssetUpload>);
});

describe('AUDIO presentation split', () => {
  it('defaults to the waveform panel (pinned/band contract)', () => {
    const id = commitAudio('Track.mp3');
    renderEditor(id);
    expect(receivedPlayerProps).toHaveLength(1);
    expect(receivedPlayerProps[0]!.waveform).toBeFalsy();
  });

  it('opts into the detached linear card when requested (canvas contract)', () => {
    const id = commitAudio('Track.mp3');
    renderEditor(id, true);
    expect(receivedPlayerProps).toHaveLength(1);
    expect(receivedPlayerProps[0]!.waveform).toBe(true);
  });

  it('canvas AudioNode renders the detached linear card', () => {
    const id = commitAudio('Track.mp3');
    const props = { id, data: { kind: 'audio', blockId: id } } as unknown as NodeProps<Node<CanvasNodeData>>;
    render(
      <LessonEditorContext.Provider value={contextValue()}>
        <ReactFlowProvider>
          <AudioNode {...props} />
        </ReactFlowProvider>
      </LessonEditorContext.Provider>,
    );
    expect(receivedPlayerProps).toHaveLength(1);
    expect(receivedPlayerProps[0]!.waveform).toBe(true);
  });

  it('canvas node frame is transparent (single card: the player only)', () => {
    const id = commitAudio('Track.mp3');
    const props = { id, data: { kind: 'audio', blockId: id } } as unknown as NodeProps<Node<CanvasNodeData>>;
    const { container } = render(
      <LessonEditorContext.Provider value={contextValue()}>
        <ReactFlowProvider>
          <AudioNode {...props} />
        </ReactFlowProvider>
      </LessonEditorContext.Provider>,
    );
    const frame = container.querySelector('[data-canvas-block="audio"]') as HTMLElement | null;
    expect(frame).not.toBeNull();
    // No paper background on the frame: the player card inside is the only
    // visible surface (no second rounded rectangle behind it).
    expect(getComputedStyle(frame!).backgroundColor).toBe('rgba(0, 0, 0, 0)');
  });

  it('canvas node frame is compact content-driven (no full-width stretch)', () => {
    const id = commitAudio('Track.mp3');
    const props = { id, data: { kind: 'audio', blockId: id } } as unknown as NodeProps<Node<CanvasNodeData>>;
    const { container } = render(
      <LessonEditorContext.Provider value={contextValue()}>
        <ReactFlowProvider>
          <AudioNode {...props} />
        </ReactFlowProvider>
      </LessonEditorContext.Provider>,
    );
    const frame = container.querySelector('[data-canvas-block="audio"]') as HTMLElement | null;
    expect(frame).not.toBeNull();
    // Compact detached card: the frame caps itself instead of stretching
    // across the working area (a manual resize lifts the cap via the
    // node width prop — the TextNode `fixedWidth` precedent).
    expect(getComputedStyle(frame!).maxWidth).toBe('416px');
    expect(getComputedStyle(frame!).width).not.toBe('100%');
  });

  it('canvas node is move-only (no resize controls) and keeps the delete affordance', () => {
    const id = commitAudio('Track.mp3');
    const props = { id, data: { kind: 'audio', blockId: id } } as unknown as NodeProps<Node<CanvasNodeData>>;
    const { container } = render(
      <LessonEditorContext.Provider value={contextValue()}>
        <ReactFlowProvider>
          <AudioNode {...props} />
        </ReactFlowProvider>
      </LessonEditorContext.Provider>,
    );
    // Explicit user decision: the detached node is move-only — no resize
    // lines or corner handle even when selected (inserted blocks auto-select).
    expect(container.querySelector('.audio-node-resize-handle')).toBeNull();
    expect(container.querySelector('.audio-node-resize-line')).toBeNull();
    expect(screen.getByRole('button', { name: 'Удалить' })).toBeInTheDocument();
  });

  it('surface shows no Replace/Pin/Delete buttons; the ⋮ menu lists all three actions', () => {
    const id = commitAudio('Track.mp3');
    renderEditor(id, true);
    expect(screen.getByRole('button', { name: 'Действия с аудио' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Заменить файл' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Закрепить аудио' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Удалить аудио' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Заменить файл' })).not.toBeInTheDocument();
    openMenu();
    expect(screen.getByRole('menuitem', { name: 'Заменить файл' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Закрепить аудио' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Удалить аудио' })).toBeInTheDocument();
  });

  it('pin through the menu keeps id, asset and title (detached card)', () => {
    const id = commitAudio('Track.mp3');
    renderEditor(id, true);
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Закрепить аудио' }));
    const after = blockOrThrow(id);
    expect(after.id).toBe(id);
    expect(after.data.assetId).toBe(UUID_A);
    expect(after.data.title).toBe('Track.mp3');
    expect(after.data.pinned).toBe(true);
  });

  it('delete through the menu removes the block', () => {
    const id = commitAudio('Track.mp3');
    renderEditor(id, true);
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Удалить аудио' }));
    expect(useEditorStore.getState().document.blocks).toHaveLength(0);
    expect(id).toBeTruthy();
  });

  it('replace through the menu opens the file picker (existing handler)', () => {
    const id = commitAudio('Track.mp3');
    renderEditor(id, true);
    const clickSpy = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
    try {
      openMenu();
      fireEvent.click(screen.getByRole('menuitem', { name: 'Заменить файл' }));
      expect(clickSpy).toHaveBeenCalled();
    } finally {
      clickSpy.mockRestore();
    }
  });
});
