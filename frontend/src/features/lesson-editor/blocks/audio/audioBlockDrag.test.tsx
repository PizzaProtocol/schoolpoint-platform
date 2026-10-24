import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';

import { AudioBlockEditor, shouldShieldAudioPress } from './AudioBlock';
import { LessonEditorContext, type LessonEditorContextValue } from '../../components/LessonEditorContext';
import { useLessonAssetUpload } from '../../hooks/useLessonAsset';
import { useEditorStore } from '../../model/editorStore';
import type { AudioBlock } from '../../model/types';

/**
 * AUDIO canvas drag zones (per-control press shield, the ImageNode precedent).
 *
 * The player-zone wrapper carries no `nodrag`, so a press on any empty card
 * area bubbles to React Flow and starts a node drag — the block is grabbed
 * from any part of the player, like any other node. Presses landing on
 * interactive controls are stopped at the wrapper (`shouldShieldAudioPress`,
 * primary button only), so transport gestures never drag. The asset-less
 * dropzone is draggable too, guarded by a press-travel check so a drag
 * never pops the file picker on release.
 */

vi.mock('../../hooks/useLessonAsset', () => ({
  useLessonAssetUpload: vi.fn(() => ({ mutate: vi.fn(), isPending: false, isError: false })),
}));

vi.mock('../../../../shared/audio', () => ({
  SchoolPointAudioPlayer: ({ actions }: { actions?: import('react').ReactNode }) => (
    <div data-testid="mock-audio-player">{actions}</div>
  ),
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

function blockOrThrow(id: string): AudioBlock {
  const block = useEditorStore.getState().document.blocks.find((item) => item.id === id);
  if (!block || block.type !== 'AUDIO') throw new Error(`Expected AUDIO block: ${id}`);
  return block;
}

function renderEditor(id: string) {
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

describe('AUDIO canvas drag zones', () => {
  it('committed player: root and player zone carry no nodrag (empty areas drag)', () => {
    const id = useEditorStore.getState().insertBlockAt('AUDIO', 0)!;
    useEditorStore.getState().updateBlock(id, () => ({ assetId: UUID_A, title: 'Track.mp3' }));
    const { container } = renderEditor(id);
    const root = container.firstElementChild as HTMLElement | null;
    expect(root).not.toBeNull();
    // Neither the frame (root) nor the player zone may carry nodrag —
    // otherwise the node is undraggable from the card. Controls are
    // shielded per-press instead (see below).
    expect(root).not.toHaveClass('nodrag');
    const playerZone = container.querySelector('[data-testid="mock-audio-player"]')?.parentElement;
    expect(playerZone).not.toBeNull();
    expect(playerZone).not.toHaveClass('nodrag');
    // …while pan stays off inside the editor (unchanged).
    expect(playerZone).toHaveClass('nopan');
  });

  it('presses on controls are shielded, empty areas bubble to the drag engine', () => {
    const id = useEditorStore.getState().insertBlockAt('AUDIO', 0)!;
    useEditorStore.getState().updateBlock(id, () => ({ assetId: UUID_A, title: 'Track.mp3' }));
    const onAncestorPress = vi.fn();
    // An ancestor BUBBLE listener stands in for React Flow's drag engine
    // (its d3 listener is bubble-phase on the node element, i.e. it runs
    // after the wrapper's capture guard had its chance — a capture spy
    // above the guard would see the press first and prove nothing).
    const { container } = render(
      <LessonEditorContext.Provider value={contextValue()}>
        <div onPointerDown={onAncestorPress}>
          <AudioBlockEditor block={blockOrThrow(id)} readOnly={false} />
        </div>
      </LessonEditorContext.Provider>,
    );
    // The ⋮ menu trigger is shielded: no drag starts from a control.
    const menuButton = container.querySelector('[aria-label="Действия с аудио"]') as HTMLElement | null;
    expect(menuButton).not.toBeNull();
    fireEvent.pointerDown(menuButton!, { clientX: 10, clientY: 10, button: 0 });
    expect(onAncestorPress).not.toHaveBeenCalled();
    // An empty card area bubbles: the drag engine sees the press.
    const emptyArea = container.querySelector('[data-testid="mock-audio-player"]') as HTMLElement | null;
    expect(emptyArea).not.toBeNull();
    fireEvent.pointerDown(emptyArea!, { clientX: 10, clientY: 10, button: 0 });
    expect(onAncestorPress).toHaveBeenCalledTimes(1);
    // Right-clicks keep bubbling even on controls (context menu preserved).
    fireEvent.pointerDown(menuButton!, { clientX: 10, clientY: 10, button: 2 });
    expect(onAncestorPress).toHaveBeenCalledTimes(2);
  });

  it('shouldShieldAudioPress routes real control types, nothing else', () => {
    const host = document.createElement('div');
    const cases: Array<[string, HTMLElement, boolean]> = [
      ['button', Object.assign(document.createElement('button'), {}), true],
      ['icon svg inside a button', (() => {
        const button = document.createElement('button');
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        button.appendChild(svg);
        host.appendChild(button);
        return svg as unknown as HTMLElement;
      })(), true],
      ['range input', (() => {
        const input = document.createElement('input');
        input.type = 'range';
        return input;
      })(), true],
      ['text input (rename field)', (() => {
        const input = document.createElement('input');
        input.type = 'text';
        return input;
      })(), true],
      ['ARIA slider (seek bars, waveform)', (() => {
        const bar = document.createElement('div');
        bar.setAttribute('role', 'slider');
        return bar;
      })(), true],
      ['MUI slider root (volume)', (() => {
        const slider = document.createElement('span');
        slider.className = 'MuiSlider-root';
        return slider as unknown as HTMLElement;
      })(), true],
      ['waveform mount point', (() => {
        const wave = document.createElement('div');
        wave.setAttribute('data-testid', 'audio-waveform');
        return wave;
      })(), true],
      ['menu item (portal content shape)', (() => {
        const item = document.createElement('li');
        item.setAttribute('role', 'menuitem');
        return item;
      })(), true],
      ['plain badge/title/time text', document.createElement('span'), false],
      ['empty gap div', document.createElement('div'), false],
      ['paragraph caption', document.createElement('p'), false],
    ];
    for (const [name, el, expected] of cases) {
      if (el.parentElement == null) host.appendChild(el);
      expect({ name, shielded: shouldShieldAudioPress(el) }, name).toEqual({ name, shielded: expected });
    }
    expect(shouldShieldAudioPress(null)).toBe(false);
    expect(shouldShieldAudioPress(document.createTextNode('x'))).toBe(false);
  });

  it('asset-less shell: root is draggable (dropzone click still opens the picker)', () => {
    const id = useEditorStore.getState().insertBlockAt('AUDIO', 0)!;
    const { container } = renderEditor(id);
    const root = container.firstElementChild as HTMLElement | null;
    expect(root).not.toBeNull();
    expect(root).not.toHaveClass('nodrag');
    const clickSpy = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
    try {
      const dropzone = container.querySelector('[role="button"]') as HTMLElement | null;
      if (!dropzone) throw new Error('Expected a dropzone button in the audio shell');
      fireEvent.pointerDown(dropzone, { clientX: 10, clientY: 10 });
      fireEvent.click(dropzone, { clientX: 12, clientY: 11 });
      expect(clickSpy).toHaveBeenCalledTimes(1);
    } finally {
      clickSpy.mockRestore();
    }
  });

  it('dropzone drag never pops the picker on release (press-travel guard)', () => {
    const id = useEditorStore.getState().insertBlockAt('AUDIO', 0)!;
    const { container } = renderEditor(id);
    const clickSpy = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
    try {
      const dropzone = container.querySelector('[role="button"]') as HTMLElement | null;
      if (!dropzone) throw new Error('Expected a dropzone button in the audio shell');
      fireEvent.pointerDown(dropzone, { clientX: 10, clientY: 10 });
      fireEvent.click(dropzone, { clientX: 200, clientY: 150 });
      expect(clickSpy).not.toHaveBeenCalled();
    } finally {
      clickSpy.mockRestore();
    }
  });
});
