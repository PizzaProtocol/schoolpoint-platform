import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

import { LessonEditor } from './LessonEditor';
import { LessonEditorContext } from './LessonEditorContext';
import type { LessonEditorContextValue } from './LessonEditorContext';
import { useEditorStore } from '../model/editorStore';
import { usePdfPanelStore } from '../model/pdfPanelStore';

/**
 * Production structure guard for the editor surface.
 *
 * BlockPalette was temporarily mounted as a sibling of CanvasViewport while
 * canvasing live viewport geometry. That palette was never part of the
 * production tree: blocks are added through EditorToolbar / AddBlockPopover
 * inside CanvasViewport. Keeping the palette in LessonEditor added a second
 * "Блоки" column and shifted the canvas controls away from the left edge.
 *
 * The production contract is therefore: LessonEditor → CanvasViewport only
 * (plus the dock/pinned-audio siblings), with the canvas viewport owning its
 * own ReactFlowProvider and visible-pane context.
 */

vi.mock('./CanvasViewport', () => ({
  CanvasViewport: () => <div data-testid="stub-canvas" />,
}));

vi.mock('./PdfPanelDock', () => ({
  PdfPanelDock: () => <div data-testid="stub-pdf-dock" />,
}));

vi.mock('./PinnedAudioArea', () => ({
  PinnedAudioArea: () => null,
}));

vi.mock('../hooks/useLessonEditorStateSync', () => ({
  useLessonEditorStateSync: vi.fn(),
}));

const CONTEXT_VALUE: LessonEditorContextValue = {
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

function renderEditor() {
  return render(
    <LessonEditorContext.Provider value={CONTEXT_VALUE}>
      <LessonEditor />
    </LessonEditorContext.Provider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  useEditorStore.getState().reset();
  usePdfPanelStore.setState({
    lessonId: null,
    expandedBlockId: null,
    expandedBlockKind: null,
    isMaximized: false,
    isCollapsed: false,
    dock: 'RIGHT',
    panelEl: null,
  });
});

describe('LessonEditor — production structure (no palette sibling)', () => {
  it('renders the self-contained canvas without a BlockPalette column', () => {
    renderEditor();

    expect(screen.getByTestId('stub-canvas')).toBeInTheDocument();
    expect(screen.getByTestId('lesson-canvas')).toBeInTheDocument();
    // The palette is a unit-tested component but NOT production UI here:
    // adding blocks goes through the in-canvas EditorToolbar / AddBlockPopover.
    expect(screen.queryByRole('navigation', { name: 'Блоки урока' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Добавить блок: Изображение' })).toBeNull();
  });

  it('keeps the dock slot as a direct sibling of the canvas slot', () => {
    usePdfPanelStore.setState({
      lessonId: 7,
      expandedBlockId: 'pdf-1',
      expandedBlockKind: 'PDF',
      isMaximized: false,
      isCollapsed: false,
    });
    renderEditor();

    const canvasSlot = screen.getByTestId('lesson-canvas');
    const panelSlot = screen.getByTestId('pdf-panel-slot');
    expect(canvasSlot.parentElement).toBe(panelSlot.parentElement);
    expect(screen.queryByRole('navigation', { name: 'Блоки урока' })).toBeNull();
  });
});
