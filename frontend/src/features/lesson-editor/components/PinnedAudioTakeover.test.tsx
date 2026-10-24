import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';

import { LessonEditor } from './LessonEditor';
import { LessonEditorContext } from './LessonEditorContext';
import type { LessonEditorContextValue } from './LessonEditorContext';
import { useLessonAssetUpload } from '../hooks/useLessonAsset';
import { useEditorStore } from '../model/editorStore';
import { documentBlocksToCanvasNodes } from '../model/canvasAdapter';
import { usePdfPanelStore } from '../model/pdfPanelStore';

/**
 * Audio-band survival across the Lesson PDF panel takeover
 * (`isMaximized`: the canvas wrapper leaves layout via `display: none`
 * while staying mounted).
 *
 * Contract under guard:
 * - `PinnedAudioArea` is a flex sibling ABOVE the canvas/panel row
 *   (outside the canvas wrapper), so the takeover must never hide it.
 * - Normally only `pinned === true` blocks render in the band; while the
 *   takeover holds, the band temporarily hosts EVERY audio block (canvas
 *   nodes are unreachable), SPLIT by document position relative to the
 *   expanded PDF — audios above it on top, audios below it in a bottom
 *   band under the panel — so no player ever jumps across the PDF and the
 *   visual order mirrors the document. Pinned blocks always stay on top.
 * - Band cards stack strictly vertically (single column, document order)
 *   with an internal scroll cap, so N players never push the
 *   canvas/panel out and never overlap each other.
 * - Pinned players keep DOM identity across takeover toggles (pinned
 *   playback is not interrupted); takeover-hosted unpinned players mount
 *   fresh on enter and unmount on exit (approved remount limitation).
 *
 * Heavy subtrees are stubbed (`CanvasViewport` = ReactFlow,
 * `PdfPanelDock` = Query/upload wiring, `useLessonEditorStateSync` =
 * server persistence) — the layout under test (the real `LessonEditor`
 * flex column + the real `PinnedAudioArea`) is untouched. The real
 * `SchoolPointAudioPlayer` (MSE/wavesurfer transport) is mocked out —
 * playback itself is covered by the shared audio suites.
 */

vi.mock('./CanvasViewport', () => ({
  CanvasViewport: () => <div data-testid="stub-canvas" />,
}));

vi.mock('./PdfPanelDock', () => ({
  PdfPanelDock: () => <div data-testid="stub-pdf-dock" />,
}));

vi.mock('../hooks/useLessonEditorStateSync', () => ({
  useLessonEditorStateSync: vi.fn(),
}));

vi.mock('../hooks/useLessonAsset', () => ({
  useLessonAssetUpload: vi.fn(() => ({ mutate: vi.fn(), isPending: false, isError: false })),
}));

vi.mock('../../../shared/audio', () => ({
  SchoolPointAudioPlayer: ({ assetUuid, title }: { assetUuid: string; title?: string }) => (
    <div data-testid="mock-audio-player" data-asset={assetUuid}>
      {title}
    </div>
  ),
}));

const UUID_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const UUID_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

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

function insertPdfShell(): string {
  return useEditorStore.getState().insertBlockAt('PDF', useEditorStore.getState().document.blocks.length)!;
}

function renderEditor() {
  return render(
    <LessonEditorContext.Provider value={contextValue()}>
      <LessonEditor />
    </LessonEditorContext.Provider>,
  );
}

beforeEach(() => {
  cleanup();
  localStorage.clear();
  useEditorStore.getState().reset();
  useEditorStore.getState().setReadOnly(false);
  // Panel store has no reset: restore the neutral (non-expanded) mode.
  usePdfPanelStore.getState().close();
  vi.mocked(useLessonAssetUpload).mockReturnValue({
    mutate: vi.fn(),
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useLessonAssetUpload>);
});

describe('PinnedAudioArea across PDF panel takeover', () => {
  it('keeps the pinned stack visible while the canvas wrapper leaves layout', () => {
    const first = commitAudio('First.mp3', UUID_A);
    const second = commitAudio('Second.mp3', UUID_B);
    useEditorStore.getState().setAudioPinned(first, true);
    useEditorStore.getState().setAudioPinned(second, true);
    renderEditor();

    // Sanity: before takeover both the pinned band and the canvas are laid out.
    expect(screen.getByTestId('pinned-audio-area')).not.toBeNull();
    expect(screen.getByTestId('lesson-canvas')).toHaveStyle({ display: 'flex' });

    // Enter the fullscreen-equivalent takeover: panel takes the whole editor
    // area, the canvas wrapper stays mounted with `display: none`.
    act(() => {
      usePdfPanelStore.getState().open('pdf-block-1');
      usePdfPanelStore.getState().setMaximized(true);
    });

    const area = screen.getByTestId('pinned-audio-area');
    const canvas = screen.getByTestId('lesson-canvas');
    // The canvas wrapper is removed from layout…
    expect(canvas).toHaveStyle({ display: 'none' });
    // …but the pinned band (outside that wrapper) stays rendered and laid out.
    expect(area).not.toHaveStyle({ display: 'none' });
    expect(screen.getByTestId('stub-pdf-dock')).toBeInTheDocument();
    // Both players survive the takeover, still in document order.
    const cards = area.querySelectorAll('[data-band-audio="true"]');
    expect(cards).toHaveLength(2);
    expect(cards[0]?.getAttribute('data-block-id')).toBe(first);
    expect(cards[1]?.getAttribute('data-block-id')).toBe(second);
    expect(screen.getByText('First.mp3')).toBeInTheDocument();
    expect(screen.getByText('Second.mp3')).toBeInTheDocument();
  });

  it('stacks pinned cards in a single scroll-capped column (never overlapping)', () => {
    const first = commitAudio('First.mp3', UUID_A);
    const second = commitAudio('Second.mp3', UUID_B);
    useEditorStore.getState().setAudioPinned(first, true);
    useEditorStore.getState().setAudioPinned(second, true);
    renderEditor();
    act(() => {
      usePdfPanelStore.getState().open('pdf-block-1');
      usePdfPanelStore.getState().setMaximized(true);
    });

    const area = screen.getByTestId('pinned-audio-area');
    const style = getComputedStyle(area);
    // Vertical stack: one column, cards strictly one under another.
    expect(style.flexDirection).toBe('column');
    // Height cap with internal scroll: many pinned players must never push
    // the canvas/panel out nor overlap each other.
    expect(style.overflowY).toBe('auto');
    expect(style.maxHeight).toBe('288px');
  });

  it('restores the canvas layout when the takeover ends, pinned band intact', () => {
    const id = commitAudio('Track.mp3', UUID_A);
    useEditorStore.getState().setAudioPinned(id, true);
    renderEditor();
    act(() => {
      usePdfPanelStore.getState().open('pdf-block-1');
      usePdfPanelStore.getState().setMaximized(true);
    });
    expect(screen.getByTestId('lesson-canvas')).toHaveStyle({ display: 'none' });

    act(() => {
      usePdfPanelStore.getState().close();
    });
    expect(screen.getByTestId('lesson-canvas')).toHaveStyle({ display: 'flex' });
    expect(screen.getByTestId('pinned-audio-area')).toBeInTheDocument();
    expect(screen.getByText('Track.mp3')).toBeInTheDocument();
  });

  it('takeover hosts an unpinned player in the band (the reported fullscreen case)', () => {
    // Lesson 734 shape: a plain canvas AUDIO (no `pinned` key) above a PDF.
    // Without takeover the band stays empty (canvas owns the player)…
    const id = commitAudio('In the Elevator.mp3', UUID_A);
    expect((useEditorStore.getState().document.blocks.find((b) => b.id === id) as { data: unknown }).data).not.toHaveProperty(
      'pinned',
    );
    renderEditor();
    expect(screen.queryByTestId('pinned-audio-area')).toBeNull();

    // …but maximizing the PDF must not strand the user without playback:
    // the canvas node is unreachable (`display: none`), so the band
    // temporarily hosts the unpinned player — flagged as unpinned.
    act(() => {
      usePdfPanelStore.getState().open('pdf-block-1');
      usePdfPanelStore.getState().setMaximized(true);
    });
    const area = screen.getByTestId('pinned-audio-area');
    expect(screen.getByTestId('lesson-canvas')).toHaveStyle({ display: 'none' });
    const cards = area.querySelectorAll('[data-band-audio="true"]');
    expect(cards).toHaveLength(1);
    expect(cards[0]?.getAttribute('data-block-id')).toBe(id);
    expect(cards[0]?.getAttribute('data-pinned-audio')).toBe('false');
    expect(screen.getByText('In the Elevator.mp3')).toBeInTheDocument();
    // The document itself is untouched: no implicit pin was written.
    expect(
      (useEditorStore.getState().document.blocks.find((b) => b.id === id) as { data: unknown }).data,
    ).not.toHaveProperty('pinned');
  });

  it('collapse returns the unpinned player to the canvas (band empties, no pin written)', () => {
    const id = commitAudio('Track.mp3', UUID_A);
    renderEditor();
    act(() => {
      usePdfPanelStore.getState().open('pdf-block-1');
      usePdfPanelStore.getState().setMaximized(true);
    });
    expect(screen.getByTestId('pinned-audio-area')).toBeInTheDocument();

    act(() => {
      usePdfPanelStore.getState().close();
    });
    // No pinned audio → the band leaves no footprint…
    expect(screen.queryByTestId('pinned-audio-area')).toBeNull();
    // …and the block is back to a plain canvas projection (flag still absent).
    const blocks = useEditorStore.getState().document.blocks;
    expect((blocks.find((b) => b.id === id) as { data: unknown }).data).not.toHaveProperty('pinned');
    expect(documentBlocksToCanvasNodes(blocks, new Map()).map((n) => n.id)).toContain(id);
  });

  it('mixed pinned + unpinned keep document order in takeover, pinned keeps DOM identity', () => {
    const first = commitAudio('First.mp3', UUID_A);
    const second = commitAudio('Second.mp3', UUID_B);
    useEditorStore.getState().setAudioPinned(second, true);
    renderEditor();
    const pinnedBefore = screen.getByText('Second.mp3').closest('[data-band-audio="true"]');

    act(() => {
      usePdfPanelStore.getState().open('pdf-block-1');
      usePdfPanelStore.getState().setMaximized(true);
    });
    const area = screen.getByTestId('pinned-audio-area');
    const cards = area.querySelectorAll('[data-band-audio="true"]');
    expect(cards).toHaveLength(2);
    expect(cards[0]?.getAttribute('data-block-id')).toBe(first);
    expect(cards[0]?.getAttribute('data-pinned-audio')).toBe('false');
    expect(cards[1]?.getAttribute('data-block-id')).toBe(second);
    expect(cards[1]?.getAttribute('data-pinned-audio')).toBe('true');
    // Stable keys: the pinned host is the SAME DOM node (its playback is
    // not interrupted by the takeover); only the unpinned card mounted fresh.
    expect(screen.getByText('Second.mp3').closest('[data-band-audio="true"]')).toBe(pinnedBefore);
  });

  it('collapsed unmounts the dock: canvas owns the full area, audio untouched', () => {
    // Lesson 734 shape: AUDIO above PDF in the document. Collapsing must
    // not render any panel strip — the PDF block stays an ordinary canvas
    // node right below the audio (tight in-chain adjacency).
    const audioId = commitAudio('In the Elevator.mp3', UUID_A);
    renderEditor();
    act(() => {
      usePdfPanelStore.getState().open('pdf-block-1');
      usePdfPanelStore.getState().collapsePanel();
    });
    // No panel chrome anywhere...
    expect(screen.queryByTestId('pdf-panel-slot')).toBeNull();
    expect(screen.queryByTestId('stub-pdf-dock')).toBeNull();
    // ...canvas keeps the full visible area...
    expect(screen.getByTestId('lesson-canvas')).toHaveStyle({ display: 'flex' });
    // ...and the unpinned canvas audio node is untouched (still projected,
    // still unpinned — collapsing writes nothing to the document).
    const blocks = useEditorStore.getState().document.blocks;
    expect((blocks.find((b) => b.id === audioId) as { data: unknown }).data).not.toHaveProperty('pinned');
    expect(documentBlocksToCanvasNodes(blocks, new Map()).map((n) => n.id)).toContain(audioId);
  });

  it('collapsed with pinned audio keeps the band above the canvas, no strip', () => {
    const id = commitAudio('Track.mp3', UUID_A);
    useEditorStore.getState().setAudioPinned(id, true);
    renderEditor();
    // The user's exact flow: fullscreen first, then collapse.
    act(() => {
      usePdfPanelStore.getState().open('pdf-block-1');
      usePdfPanelStore.getState().setMaximized(true);
    });
    const pinnedBefore = screen.getByText('Track.mp3').closest('[data-band-audio="true"]');
    act(() => {
      usePdfPanelStore.getState().collapsePanel();
    });
    // Dock gone, band (first flex child) directly above the full canvas.
    expect(screen.queryByTestId('pdf-panel-slot')).toBeNull();
    expect(screen.getByTestId('lesson-canvas')).toHaveStyle({ display: 'flex' });
    expect(screen.getByTestId('pinned-audio-area')).toBeInTheDocument();
    expect(screen.getByText('Track.mp3').closest('[data-band-audio="true"]')).toBe(pinnedBefore);
  });

  it('expandPanel() from collapsed remounts the dock (takeover back)', () => {    const id = commitAudio('Track.mp3', UUID_A);
    renderEditor();
    act(() => {
      usePdfPanelStore.getState().open('pdf-block-1');
      usePdfPanelStore.getState().collapsePanel();
    });
    expect(screen.queryByTestId('pdf-panel-slot')).toBeNull();

    act(() => {
      usePdfPanelStore.getState().expandPanel();
    });
    expect(screen.getByTestId('pdf-panel-slot')).toBeInTheDocument();
    expect(screen.getByTestId('stub-pdf-dock')).toBeInTheDocument();
    expect(screen.getByTestId('lesson-canvas')).toHaveStyle({ display: 'none' });
    // Unpinned audio is takeover-hosted again (flag still absent).
    expect((useEditorStore.getState().document.blocks.find((b) => b.id === id) as { data: unknown }).data).not.toHaveProperty(
      'pinned',
    );
    expect(screen.getByText('Track.mp3')).toBeInTheDocument();
  });

  it('takeover splits audios around the PDF: above on top, below at bottom', () => {
    // Lesson 734 shape: [audio, PDF, audio] — the lower player belongs to
    // a different file and must not jump across the PDF when it expands.
    const first = commitAudio('First.mp3', UUID_A);
    const pdf = insertPdfShell();
    const second = commitAudio('Second.mp3', UUID_B);
    renderEditor();
    act(() => {
      usePdfPanelStore.getState().open(pdf);
      usePdfPanelStore.getState().setMaximized(true);
    });
    expect(screen.getByTestId('lesson-canvas')).toHaveStyle({ display: 'none' });

    const top = screen.getByTestId('pinned-audio-area');
    const topCards = top.querySelectorAll('[data-band-audio="true"]');
    expect(topCards).toHaveLength(1);
    expect(topCards[0]?.getAttribute('data-block-id')).toBe(first);
    expect(topCards[0]?.getAttribute('data-band-slot')).toBe('top');

    const bottom = screen.getByTestId('pinned-audio-area-bottom');
    const bottomCards = bottom.querySelectorAll('[data-band-audio="true"]');
    expect(bottomCards).toHaveLength(1);
    expect(bottomCards[0]?.getAttribute('data-block-id')).toBe(second);
    expect(bottomCards[0]?.getAttribute('data-band-slot')).toBe('bottom');
    expect(bottomCards[0]?.getAttribute('data-pinned-audio')).toBe('false');
    // No document mutation: split is presentation-only, no implicit pins.
    for (const b of useEditorStore.getState().document.blocks) {
      expect((b as { data: unknown }).data).not.toHaveProperty('pinned');
    }
  });

  it('stale expanded id falls back to a single top band (previous behaviour)', () => {    const first = commitAudio('First.mp3', UUID_A);
    const second = commitAudio('Second.mp3', UUID_B);
    insertPdfShell();
    renderEditor();
    act(() => {
      usePdfPanelStore.getState().open('ghost-block-id');
      usePdfPanelStore.getState().setMaximized(true);
    });
    const topCards = screen.getByTestId('pinned-audio-area').querySelectorAll('[data-band-audio="true"]');
    expect(topCards).toHaveLength(2);
    expect(topCards[0]?.getAttribute('data-block-id')).toBe(first);
    expect(topCards[1]?.getAttribute('data-block-id')).toBe(second);
    expect(screen.queryByTestId('pinned-audio-area-bottom')).toBeNull();
  });

  it('collapse after a split takeover empties both slots (canvas owns all)', () => {
    const first = commitAudio('First.mp3', UUID_A);
    const pdf = insertPdfShell();
    const second = commitAudio('Second.mp3', UUID_B);
    renderEditor();
    act(() => {
      usePdfPanelStore.getState().open(pdf);
      usePdfPanelStore.getState().setMaximized(true);
    });
    expect(screen.getByTestId('pinned-audio-area-bottom')).toBeInTheDocument();

    act(() => {
      usePdfPanelStore.getState().close();
    });
    expect(screen.queryByTestId('pinned-audio-area')).toBeNull();
    expect(screen.queryByTestId('pinned-audio-area-bottom')).toBeNull();
    expect(screen.getByTestId('lesson-canvas')).toHaveStyle({ display: 'flex' });
    // Both audios back on canvas (plus the PDF shell) — order kept.
    const ids = documentBlocksToCanvasNodes(useEditorStore.getState().document.blocks, new Map()).map((n) => n.id);
    expect(ids).toContain(first);
    expect(ids).toContain(second);
    expect(ids).toContain(pdf);
  });

  it('pinned audio below the PDF stays in the top slot (pin wins over position)', () => {
    const first = commitAudio('First.mp3', UUID_A);
    const pdf = insertPdfShell();
    const second = commitAudio('Second.mp3', UUID_B);
    useEditorStore.getState().setAudioPinned(second, true);
    renderEditor();
    act(() => {
      usePdfPanelStore.getState().open(pdf);
      usePdfPanelStore.getState().setMaximized(true);
    });
    // Top keeps document order across the pin boundary; bottom stays empty
    // (pinned blocks never sink, unpinned-above keeps its place).
    const topCards = screen.getByTestId('pinned-audio-area').querySelectorAll('[data-band-audio="true"]');
    expect(topCards).toHaveLength(2);
    expect(topCards[0]?.getAttribute('data-block-id')).toBe(first);
    expect(topCards[0]?.getAttribute('data-pinned-audio')).toBe('false');
    expect(topCards[1]?.getAttribute('data-block-id')).toBe(second);
    expect(topCards[1]?.getAttribute('data-pinned-audio')).toBe('true');
    expect(screen.queryByTestId('pinned-audio-area-bottom')).toBeNull();
  });

  it('neutral mode with a real PDF shell keeps both slots empty', () => {
    commitAudio('First.mp3', UUID_A);
    insertPdfShell();
    commitAudio('Second.mp3', UUID_B);
    renderEditor();
    expect(screen.queryByTestId('pinned-audio-area')).toBeNull();
    expect(screen.queryByTestId('pinned-audio-area-bottom')).toBeNull();
  });
});
