import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { CanvasViewport } from './CanvasViewport';
import { PdfPanelDock } from './PdfPanelDock';
import { useLessonEditorContext } from './LessonEditorContext';
import { usePdfPanelStore } from '../model/pdfPanelStore';

/**
 * LessonEditor: the editor surface. Hosts the spatial canvas viewport and,
 * when a PDF block is expanded, the docked PDF panel as a flex sibling.
 *
 * Layout stability contract: the canvas subtree keeps a stable key and tree
 * position in every dock/collapse state, so expand/collapse/dock switches
 * never remount CanvasViewport (no node rebuild, no viewport refit, no PDF
 * re-download). The panel is a plain flex sibling — canvas node positions,
 * sizes and the ReactFlow viewport are untouched by docking.
 *
 * Portal stability contract: exactly ONE PdfPanelDock instance exists whenever
 * expanded. It keeps a stable tree position (always the first child of the
 * content row/column); dock placement is CSS only (`flexDirection` on the
 * parent + `order` on the children), so switching RIGHT → LEFT → TOP never
 * unmounts the dock and its portal target div keeps its DOM identity — the
 * expanded LessonPdfHost only sees a style change, never a container change.
 * (Rendering the dock in three different tree positions with the same key
 * would unmount/remount it on every dock switch and flap `panelEl`.)
 */
export function LessonEditor(): ReactNode {
  const { lessonId } = useLessonEditorContext();
  const expandedBlockId = usePdfPanelStore((state) => state.expandedBlockId);
  const dock = usePdfPanelStore((state) => state.dock);
  const isMaximized = usePdfPanelStore((state) => state.isMaximized);
  const isCollapsed = usePdfPanelStore((state) => state.isCollapsed);
  const bindLesson = usePdfPanelStore((state) => state.bindLesson);

  useEffect(() => {
    if (lessonId > 0) bindLesson(lessonId);
  }, [lessonId, bindLesson]);

  const expanded = expandedBlockId != null;
  // COLLAPSED presentation is always TOP (horizontal full-width header),
  // regardless of the stored `dock` value — `dock` itself is never modified
  // here (no setDock call, no state change), only its visual mapping.
  const isTop = (expanded && dock === 'TOP') || (expanded && isCollapsed);
  // Full-area takeover (dock-agnostic): the panel slot takes the whole
  // content box while the canvas wrapper stays MOUNTED but leaves layout
  // (`display: none`). Same tree position + same keys on every toggle, so
  // neither the dock (portal target identity) nor ReactFlow (instance,
  // nodes, viewport) ever remounts — only CSS changes. COLLAPSED never
  // takes over: the slot shrinks to the header's natural height
  // (`flex: 0 0 auto`) and the canvas keeps the remaining space.
  const takeover = expanded && isMaximized && !isCollapsed;
  const collapsed = expanded && isCollapsed;
  return (
    <Box
      sx={{
        flex: 1,
        minHeight: 0,
        minWidth: 0,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          minWidth: 0,
          display: 'flex',
          flexDirection: isTop ? 'column' : 'row',
        }}
      >
        {expanded && (
          <Box
            key="pdf-panel-slot"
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
              // базиса). Collapsed: `0 0 auto` — только естественная высота
              // header, без fixed px и без absolute/fixed positioning.
              // В collapsed слот всегда первый (order 0 → верх колонки) и
              // шириной 100%: никакого collapsed справа/слева быть не должно.
              // Один маунт дока на все режимы и все три состояния.
              flex: takeover ? '1 1 100%' : collapsed ? '0 0 auto' : '0 1 40%',
              order: collapsed ? 0 : dock === 'RIGHT' ? 2 : 0,
              width: collapsed ? '100%' : undefined,
            }}
          >
            <PdfPanelDock />
          </Box>
        )}
        <Box
          key="lesson-canvas"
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
    </Box>
  );
}