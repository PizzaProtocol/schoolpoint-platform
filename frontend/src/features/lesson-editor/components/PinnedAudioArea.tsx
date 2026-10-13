import { useMemo } from 'react';
import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { useEditorBlocks, useEditorReadOnly } from '../model/editorStore';
import { isPdfTakeover, usePdfPanelStore } from '../model/pdfPanelStore';
import type { AudioBlock } from '../model/types';
import { AudioBlockEditor } from '../blocks/audio/AudioBlock';

/**
 * Pinned audio area — the editor-level layer for AUDIO blocks.
 *
 * Placement contract: this component mounts as a flex sibling of the
 * canvas/panel row in `LessonEditor` — OUTSIDE `CanvasViewport` and its
 * `ReactFlowProvider`. It is never inside the transformed viewport element,
 * so canvas pan/zoom/scroll cannot move or scale it by construction (no
 * `position: fixed`, no viewport-relative hacks, no extreme z-index).
 * The `top` slot renders ABOVE the row, the `bottom` slot BELOW it.
 *
 * Data contract: pure derivation of the canonical document — band order
 * is the document order, every player keyed by its stable block id. No
 * copy, no second store, no divergent list. Normally only blocks with
 * `data.pinned === true` render here (in the `top` slot; the `bottom`
 * slot stays empty). While the PDF panel holds the full-area takeover
 * (`isPdfTakeover` — the canvas wrapper leaves layout and canvas AUDIO
 * nodes become unreachable) the band temporarily hosts EVERY audio block
 * — split by document position relative to the expanded PDF, so the
 * visual order mirrors the document: audios above the PDF go to the
 * `top` slot, audios below it to the `bottom` slot. Pinned blocks always
 * stay in the `top` slot. When the expanded id is unresolvable (stale),
 * everything falls back to the `top` slot. The canvas projection is
 * untouched either way (hidden nodes stay projected — `display: none`
 * hides them without unmount), so nothing ever renders twice on screen.
 * Each card reuses `AudioBlockEditor` (the same `SchoolPointAudioPlayer`,
 * the same replace/rename/delete flows as the canvas node), so there is
 * exactly one player implementation. A slot returns `null` (no DOM, no
 * layout footprint) when it has nothing to show.
 *
 * Playback lifecycle (approved limitation): moving a block between the
 * canvas node and this area remounts the player, so in-flight playback
 * restarts with a fresh stream fetch. Pinned players keep their DOM
 * identity (stable keys) across takeover toggles, so pinned playback is
 * NOT interrupted by expanding/collapsing the PDF panel; takeover-hosted
 * unpinned players mount fresh on enter and unmount on exit. Nothing else
 * resets: id, asset reference, title and canvas position survive.
 */
export function PinnedAudioArea({ slot = 'top' }: { slot?: 'top' | 'bottom' }): ReactNode {
  const blocks = useEditorBlocks();
  const readOnly = useEditorReadOnly();
  const takeover = usePdfPanelStore(isPdfTakeover);
  const expandedBlockId = usePdfPanelStore((state) => state.expandedBlockId);
  const items = useMemo(() => {
    const audible = blocks.filter(
      (block): block is AudioBlock =>
        block.type === 'AUDIO' && (takeover || (block as AudioBlock).data.pinned === true),
    );
    // Calm modes: pinned-only on top, bottom slot always empty (canvas owns
    // every unpinned player — no duplication ever).
    if (!takeover) return slot === 'top' ? audible : [];
    // Takeover: split by document position relative to the expanded PDF, so
    // the visual order mirrors the document (above-PDF audios on top,
    // below-PDF audios at the bottom). Pinned blocks always stay on top.
    // Stale/unknown expanded id → splitAt = length → everything on top
    // (previous single-band behaviour), bottom empty.
    const indexOf = new Map(blocks.map((block, index) => [block.id, index] as const));
    const anchor = blocks.findIndex((block) => block.id === expandedBlockId);
    const splitAt = anchor < 0 ? blocks.length : anchor;
    const at = (id: string): number => indexOf.get(id) ?? -1;
    if (slot === 'top') {
      return audible.filter((block) => block.data.pinned === true || at(block.id) < splitAt);
    }
    return audible.filter((block) => block.data.pinned !== true && at(block.id) > splitAt);
  }, [blocks, takeover, slot, expandedBlockId]);

  if (items.length === 0) return null;

  const bottom = slot === 'bottom';
  return (
    <Box
      data-testid={bottom ? 'pinned-audio-area-bottom' : 'pinned-audio-area'}
      sx={{
        flex: '0 0 auto',
        flexShrink: 0,
        minWidth: 0,
        width: '100%',
        // The area sits OUTSIDE the canvas/panel row and must survive the PDF
        // panel takeover (which sets the canvas wrapper to `display: none`):
        // it is outside that wrapper by construction, and the explicit
        // stacking here additionally guarantees dock overlays can never cover
        // the players visually.
        position: 'relative',
        zIndex: 10,
        display: 'flex',
        flexDirection: 'column',
        // Compact band: the players start right under the header divider
        // with no empty gap — no title row, minimal breathing room only.
        gap: 0.5,
        px: 1.5,
        py: 0.5,
        borderTop: bottom ? 1 : undefined,
        borderBottom: bottom ? undefined : 1,
        borderColor: 'divider',
        // Many band players must never push the panel out: each band caps
        // its own height and scrolls internally.
        maxHeight: 288,
        overflowY: 'auto',
        overflowX: 'hidden',
      }}
    >
      {items.map((block) => (
        // Transparent slot, not a second card: the player itself is the only
        // paper surface, so a band block never renders as a frame in a
        // frame. Management actions stay in `AudioBlockEditor` below it.
        <Box
          key={block.id}
          data-block-id={block.id}
          data-band-audio="true"
          data-band-slot={slot}
          data-pinned-audio={block.data.pinned === true ? 'true' : 'false'}
          sx={{ minWidth: 0 }}
        >
          <AudioBlockEditor block={block} readOnly={readOnly} />
        </Box>
      ))}
    </Box>
  );
}
