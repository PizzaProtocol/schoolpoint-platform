import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

import { PdfPanelDock } from './PdfPanelDock';
import { LessonEditorContext } from './LessonEditorContext';
import type { LessonEditorContextValue } from './LessonEditorContext';
import { useLessonAssetUpload } from '../hooks/useLessonAsset';
import { useEditorStore } from '../model/editorStore';
import { DEFAULT_PDF_PANEL_DOCK, usePdfPanelStore } from '../model/pdfPanelStore';

/**
 * Dock-header toolbar toggle (hide/show `PdfToolbar`, collapse upward).
 *
 * The button flips the persisted per-lesson `isToolbarHidden` flag only:
 * the dock stays mounted on the same block, the panel is never closed, and
 * the PDF runtime (page/zoom/tool) lives below in the portaled viewer and is
 * untouched — hiding only unmounts the toolbar subtree. Runtime preservation
 * itself is structural (same portal container, same `PdfEditorCore` element)
 * and covered by the transplant suite; the store persistence contract is
 * covered by `pdfPanelStore.test.ts`.
 */

vi.mock('../hooks/useLessonAsset', () => ({
  useLessonAssetUpload: vi.fn(() => ({ mutate: vi.fn(), isPending: false, isError: false })),
}));

vi.mock('../hooks/useLessonDocument', () => ({
  useLessonDocument: vi.fn(() => ({ data: undefined })),
}));

const UUID_PDF = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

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

function resetPanelStore(): void {
  localStorage.clear();
  usePdfPanelStore.setState({
    lessonId: null,
    expandedBlockId: null,
    dock: DEFAULT_PDF_PANEL_DOCK,
    panelEl: null,
    syncError: null,
    isMaximized: false,
    isCollapsed: false,
    isToolbarHidden: false,
  });
}

function commitPdf(title: string): string {
  const id = useEditorStore.getState().insertBlockAt('PDF', useEditorStore.getState().document.blocks.length)!;
  useEditorStore.getState().updateBlock(id, () => ({
    assetId: UUID_PDF,
    title,
    fields: [],
    annotations: [],
  }));
  return id;
}

function renderDock(): void {
  render(
    <LessonEditorContext.Provider value={contextValue()}>
      <PdfPanelDock />
    </LessonEditorContext.Provider>,
  );
}

beforeEach(() => {
  cleanup();
  localStorage.clear();
  useEditorStore.getState().reset();
  useEditorStore.getState().setReadOnly(false);
  resetPanelStore();
  vi.mocked(useLessonAssetUpload).mockReturnValue({
    mutate: vi.fn(),
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useLessonAssetUpload>);
});

describe('PdfPanelDock — toolbar visibility toggle', () => {
  it('shows the hide toggle while the toolbar is visible', () => {
    const id = commitPdf('Doc.pdf');
    usePdfPanelStore.getState().bindLesson(7);
    usePdfPanelStore.getState().open(id);
    renderDock();
    expect(screen.getByText('Doc.pdf')).toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: 'Скрыть панель инструментов' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
  });

  it('hiding keeps the dock mounted on the same block (panel never closes)', () => {
    const id = commitPdf('Doc.pdf');
    usePdfPanelStore.getState().bindLesson(7);
    usePdfPanelStore.getState().open(id);
    renderDock();
    fireEvent.click(screen.getByRole('button', { name: 'Скрыть панель инструментов' }));
    expect(usePdfPanelStore.getState().isToolbarHidden).toBe(true);
    // Same panel, same block: only the toolbar subtree is gone from the view.
    expect(screen.getByTestId('pdf-panel-dock')).toBeInTheDocument();
    expect(screen.getByText('Doc.pdf')).toBeInTheDocument();
    expect(usePdfPanelStore.getState().expandedBlockId).toBe(id);
    const toggle = screen.getByRole('button', { name: 'Показать панель инструментов' });
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
  });

  it('showing again restores the toggle without touching the panel', () => {
    const id = commitPdf('Doc.pdf');
    usePdfPanelStore.getState().bindLesson(7);
    usePdfPanelStore.getState().open(id);
    renderDock();
    fireEvent.click(screen.getByRole('button', { name: 'Скрыть панель инструментов' }));
    fireEvent.click(screen.getByRole('button', { name: 'Показать панель инструментов' }));
    expect(usePdfPanelStore.getState().isToolbarHidden).toBe(false);
    expect(screen.getByRole('button', { name: 'Скрыть панель инструментов' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(usePdfPanelStore.getState().expandedBlockId).toBe(id);
    expect(screen.getByTestId('pdf-panel-dock')).toBeInTheDocument();
  });
});
