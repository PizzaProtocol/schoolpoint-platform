import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { Box, Button } from '@mui/material';
import { VisibilityOff as ExitRetellIcon } from '@mui/icons-material';
import { CanvasViewport } from './CanvasViewport';
import { PdfPanelDock } from './PdfPanelDock';
import { PinnedAudioArea } from './PinnedAudioArea';
import { useLessonEditorContext } from './LessonEditorContext';
import { isPdfDocked, isPdfTakeover, usePdfPanelStore } from '../model/pdfPanelStore';
import { useLessonEditorStateSync } from '../hooks/useLessonEditorStateSync';
import { useRetellCanControl, useRetellModeStore } from '../model/retellModeStore';

/**
 * LessonEditor: the editor surface. Hosts the spatial canvas viewport and,
 * when a PDF block is docked (expanded, not collapsed), the docked PDF
 * panel as a flex sibling.
 *
 * Layout stability contract: the canvas subtree keeps a stable key and tree
 * position in every dock/collapse state, so expand/collapse/dock switches
 * never remount CanvasViewport (no node rebuild, no viewport refit, no PDF
 * re-download). The panel is a plain flex sibling — canvas node positions,
 * sizes and the ReactFlow viewport are untouched by docking.
 *
 * Collapsed-inline contract: in COLLAPSED the dock is NOT mounted — the
 * block renders as an ordinary compact canvas node (tight in-chain
 * adjacency right below its neighbours, no panel strip anywhere), while
 * the viewer runtime parks invisibly through the transplant fallback.
 * Collapse/expand therefore never moves canvas content: neighbours keep
 * their document order in every state.
 *
 * Portal stability contract: exactly ONE PdfPanelDock instance exists
 * whenever docked. It keeps a stable tree position (always the first child
 * of the content row/column); dock placement is CSS only (`flexDirection`
 * on the parent + `order` on the children), so switching RIGHT → LEFT → TOP
 * never unmounts the dock and its portal target div keeps its DOM identity
 * — the expanded LessonPdfHost only sees a style change, never a container
 * change. (Rendering the dock in three different tree positions with the
 * same key would unmount/remount it on every dock switch and flap
 * `panelEl`.) Collapse/expand remounts the dock itself, which is safe by
 * design: the viewer lives in the host-owned stable portal box, so only
 * the target div identity changes — never the runtime.
 *
  * Pinned audio contract: `PinnedAudioArea slot="top"` renders ABOVE the
  * canvas/panel row as a plain flex sibling — outside `CanvasViewport` (and
  * its `ReactFlowProvider`), so viewport transforms never reach it. It
  * returns `null` when it has nothing to show, so unaffected lessons render
  * byte-identically to before. The canvas subtree keeps its stable key and
  * tree position in every pinned state, so pin/unpin never remounts
  * CanvasViewport (no node rebuild, no viewport refit) — only the pinned
   * block's own player remounts (documented playback limitation).
   * While a takeover holds, the bands temporarily host EVERY audio block
  * (canvas nodes are unreachable) — split by document position: above-PDF
  * audios on top, below-PDF audios in `slot="bottom"` under the panel —
  * see `PinnedAudioArea`.
  */
export function LessonEditor(): ReactNode {
  const { topicId, lessonId } = useLessonEditorContext();
  const dock = usePdfPanelStore((state) => state.dock);
  const bindLesson = usePdfPanelStore((state) => state.bindLesson);
  const retellControllable = useRetellCanControl();

  useEffect(() => {
    if (lessonId > 0) bindLesson(lessonId);
  }, [lessonId, bindLesson]);

  // Per-user panel state (expanded PDF): server is the source of truth,
  // synced independently of the lesson document (no revision/version churn).
  useLessonEditorStateSync({ topicId, lessonId });

  const docked = usePdfPanelStore(isPdfDocked);
  const isTop = docked && dock === 'TOP';
  // Full-area takeover (dock-agnostic): the panel slot takes the whole
  // content box while the canvas wrapper stays MOUNTED but leaves layout
  // (`display: none`). Same tree position + same keys on every toggle, so
  // neither the dock (portal target identity) nor ReactFlow (instance,
  // nodes, viewport) ever remounts — only CSS changes.
  // Single derivation shared with `PinnedAudioArea` (see `isPdfTakeover`):
  // the canvas wrapper stays MOUNTED but leaves layout (`display: none`).
  const takeover = usePdfPanelStore(isPdfTakeover);
  return (
    <Box
      sx={{
        position: 'relative',
        flex: 1,
        minHeight: 0,
        minWidth: 0,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {retellControllable && (
        <Button
          type="button"
          size="small"
          variant="contained"
          startIcon={<ExitRetellIcon />}
          aria-label="Завершить режим скрытия"
          aria-pressed="true"
          data-testid="retell-toggle-mode"
          onClick={() => useRetellModeStore.getState().exit()}
          sx={{
            position: 'absolute',
            top: 12,
            right: 12,
            zIndex: 20,
            textTransform: 'none',
            boxShadow: 2,
          }}
        >
          Завершить режим скрытия
        </Button>
      )}
      <PinnedAudioArea slot="top" />
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          minWidth: 0,
          display: 'flex',
          flexDirection: isTop ? 'column' : 'row',
        }}
      >
        {docked && (
          <Box
            key="pdf-panel-slot"
            data-testid="pdf-panel-slot"
            sx={{
              display: 'flex',
              flexDirection: 'column',
              minWidth: 0,
              minHeight: 0,
              // Normal split: 40% editor area (значение из существующей
              // архитектуры, без fixed px), сжатие разрешено; `minHeight: 0`
              // обязательно, иначе flex-item не ужмётся ниже контента и
              // выдавит Canvas. Takeover: явный `1 1 100%` — весь content
              // box, без auto-basis (исключает любую content-зависимость
              // базиса). Collapsed renders no slot at all (see `docked`
              // above) — there is deliberately no `collapsed` branch here.
              // Один маунт дока на normal/takeover (collapsed монтирует
              // заново при expand — портал переживает через стабильный
              // бокс, ремаунта рантайма нет).
              flex: takeover ? '1 1 100%' : '0 1 40%',
              order: dock === 'RIGHT' ? 2 : 0,
              width: undefined,
            }}
          >
            <PdfPanelDock />
          </Box>
        )}
        <Box
          key="lesson-canvas"
          data-testid="lesson-canvas"
          sx={{
            flex: 1,
            minHeight: 0,
            minWidth: 0,
            // Takeover keeps CanvasViewport MOUNTED (same key/position —
            // ReactFlow instance, nodes and viewport survive) while removing
            // it from layout, so the panel owns 100% of the editor area with
            // zero overlap and zero viewport operations.
            display: takeover ? 'none' : 'flex',
            flexDirection: 'column',
            order: 1,
          }}
        >
          <CanvasViewport />
        </Box>
      </Box>
      {/* Takeover bottom band: unpinned audios positioned BELOW the expanded
          PDF in the document stay below the panel (document order mirrored);
          null in every other mode (canvas owns them) — zero footprint. */}
      <PinnedAudioArea slot="bottom" />
    </Box>
  );
}