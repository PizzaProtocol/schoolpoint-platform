import React, { memo, useCallback, useEffect, useState } from 'react';
import type { NodeProps, ResizeDragEvent, ResizeParams } from '@xyflow/react';
import { NodeResizer, useReactFlow } from '@xyflow/react';
import { StickyNoteSurface } from './StickyNoteSurface';
import { StickyNoteToolbar } from './StickyNoteToolbar';
import type { StickyNoteBlock, StickyNoteBlockData } from '../../model/types';
import {
  useEditorBlock,
  useEditorFocusedBlockId,
  useEditorReadOnly,
  useEditorSelectionIds,
  useEditorStore,
} from '../../model/editorStore';
import { STICKY_NOTE_MAX_SIZE } from '../../model/constants';
import { useLessonEditorContext } from '../../components/LessonEditorContext';
import { loadBlockLayouts, saveBlockLayout } from '../../model/blockLayout';

const STICKY_NOTE_RESIZE_MIN_SIZE = 120;

export const StickyNoteNode: React.FC<NodeProps> = memo(function StickyNoteNodeInner({
                                                                                       id,
                                                                                       data,
                                                                                       selected = false,
                                                                                       dragging = false,
                                                                                       width,
                                                                                       height,
                                                                                     }) {
  const [isDragging, setIsDragging] = useState(false);
  const [suppressToolbar, setSuppressToolbar] = useState(false);
  const { lessonId } = useLessonEditorContext();
  const reactFlow = useReactFlow();

  const blockFromData =
      data?.kind === 'sticky_note' || data?.kind === 'block'
          ? (data.block as StickyNoteBlock | undefined)
          : undefined;
  const blockId = blockFromData?.id ?? (data?.blockId as string | undefined) ?? id;

  const blockFromStore = useEditorBlock(blockId ?? null) as StickyNoteBlock | undefined;
  const focusedBlockId = useEditorFocusedBlockId();
  const readOnly = useEditorReadOnly();
  const selectedBlockIds = useEditorSelectionIds();

  const block = blockFromStore ?? blockFromData;
  const isFocused = block != null && focusedBlockId === block.id;
  const isSelected = block != null && selectedBlockIds.includes(block.id);
  const isNodeSelected = Boolean(selected || isSelected || isFocused);

  useEffect(() => {
    setIsDragging(dragging);
    if (dragging) {
      setSuppressToolbar(true);
      if (isFocused) {
        useEditorStore.getState().focusBlock(null);
      }
    }
  }, [dragging, isFocused]);

  const handleUpdateData = useCallback(
      (patch: Partial<StickyNoteBlockData>) => {
        if (!block) return;
        useEditorStore.getState().updateBlockData(block.id, {
          ...block.data,
          ...patch,
        });
      },
      [block],
  );

  const handleResizeStart = useCallback(() => {
    setSuppressToolbar(true);
    setIsDragging(true);
    useEditorStore.getState().beginHistoryTransaction();
  }, []);

  // Live-синхронизация во время перетаскивания ползунка ресайза
  const handleResize = useCallback(
      (_event: ResizeDragEvent, params: ResizeParams) => {
        if (!block) return;
        const w = Math.min(
            STICKY_NOTE_MAX_SIZE,
            Math.max(STICKY_NOTE_RESIZE_MIN_SIZE, Math.round(params.width)),
        );
        const h = Math.min(
            STICKY_NOTE_MAX_SIZE,
            Math.max(STICKY_NOTE_RESIZE_MIN_SIZE, Math.round(params.height)),
        );
        useEditorStore.getState().updateBlockData(block.id, {
          ...block.data,
          width: w,
          height: h,
        });
      },
      [block],
  );

  const handleResizeEnd = useCallback(
      (_event: ResizeDragEvent, params: ResizeParams) => {
        if (!block) return;
        setSuppressToolbar(true);
        setIsDragging(false);
        const clampedWidth = Math.min(
            STICKY_NOTE_MAX_SIZE,
            Math.max(STICKY_NOTE_RESIZE_MIN_SIZE, Math.round(params.width)),
        );
        const clampedHeight = Math.min(
            STICKY_NOTE_MAX_SIZE,
            Math.max(STICKY_NOTE_RESIZE_MIN_SIZE, Math.round(params.height)),
        );

        const existingLayout = loadBlockLayouts(lessonId).get(block.id);
        saveBlockLayout(lessonId, block.id, {
          x: Math.round(params.x ?? existingLayout?.x ?? block.position?.x ?? 0),
          y: Math.round(params.y ?? existingLayout?.y ?? block.position?.y ?? 0),
          width: clampedWidth,
          height: clampedHeight,
        });

        useEditorStore.getState().updateBlockData(block.id, {
          ...block.data,
          width: clampedWidth,
          height: clampedHeight,
        });

        useEditorStore.getState().commitHistoryTransaction();
      },
      [block, lessonId],
  );

  // Ресайз через кнопки S / M / L в тулбаре
  const handleResizeBlock = useCallback(
      (nextWidth: number, nextHeight: number): void => {
        if (!block || readOnly) return;
        const store = useEditorStore.getState();
        store.beginHistoryTransaction();

        // 1. Обновляем layout в localStorage
        const existingLayout = loadBlockLayouts(lessonId).get(block.id);
        const posX = existingLayout?.x ?? block.position?.x ?? 0;
        const posY = existingLayout?.y ?? block.position?.y ?? 0;
        saveBlockLayout(lessonId, block.id, {
          x: posX,
          y: posY,
          width: nextWidth,
          height: nextHeight,
        });

        // 2. Обновляем размеры ноды напрямую в ReactFlow, чтобы синяя рамка сразу изменилась
        reactFlow.setNodes((nds) =>
            nds.map((n) =>
                n.id === block.id
                    ? {
                      ...n,
                      width: nextWidth,
                      height: nextHeight,
                      style: { ...n.style, width: nextWidth, height: nextHeight },
                    }
                    : n,
            ),
        );

        // 3. Обновляем данные блока в сторе
        store.updateBlockData(block.id, {
          ...block.data,
          width: nextWidth,
          height: nextHeight,
        });
        store.commitHistoryTransaction();
      },
      [block, lessonId, reactFlow, readOnly],
  );

  if (block == null) {
    return null;
  }

  // Активация выделения и фокус для ввода текста
  const handleActivateAndFocus = (e: React.MouseEvent) => {
    if (readOnly) return;
    e.stopPropagation();
    setSuppressToolbar(false);
    setIsDragging(false);
    const store = useEditorStore.getState();
    if (!store.selectedBlockIds.includes(block.id)) {
      store.selectManyBlocks([block.id]);
    }
    if (store.focusedBlockId !== block.id) {
      store.focusBlock(block.id);
    }
  };

  const showToolbar =
      isNodeSelected && !readOnly && !dragging && !isDragging && !suppressToolbar;
  const effectiveWidth = typeof width === 'number' && width > 0 ? width : block.data.width;
  const effectiveHeight = typeof height === 'number' && height > 0 ? height : block.data.height;

  return (
      <div
          data-block-id={block.id}
          data-canvas-block="sticky_note"
          style={{
            width: '100%',
            height: '100%',
            minWidth: STICKY_NOTE_RESIZE_MIN_SIZE,
            minHeight: STICKY_NOTE_RESIZE_MIN_SIZE,
            position: 'relative',
            boxSizing: 'border-box',
          }}
          onClick={handleActivateAndFocus}
          onDoubleClick={handleActivateAndFocus}
      >
        <StickyNoteSurface block={block} />

        {showToolbar && (
            <StickyNoteToolbar
                block={block}
                width={effectiveWidth}
                height={effectiveHeight}
                onUpdateData={handleUpdateData}
                onResizeBlock={handleResizeBlock}
            />
        )}

        {!readOnly && (
            <NodeResizer
                isVisible={isNodeSelected}
                minWidth={STICKY_NOTE_RESIZE_MIN_SIZE}
                minHeight={STICKY_NOTE_RESIZE_MIN_SIZE}
                maxWidth={STICKY_NOTE_MAX_SIZE}
                maxHeight={STICKY_NOTE_MAX_SIZE}
                lineClassName="sticky-note-resize-line"
                handleClassName="sticky-note-resize-handle"
                lineStyle={{ borderColor: '#3B82F6', borderWidth: 2 }}
                handleStyle={{
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  backgroundColor: '#ffffff',
                  border: '2px solid #3B82F6',
                  boxSizing: 'border-box',
                }}
                onResizeStart={handleResizeStart}
                onResize={handleResize}
                onResizeEnd={handleResizeEnd}
            />
        )}
        <style>{`
        .sticky-note-resize-handle:hover,
        .sticky-note-resize-handle:active {
          background-color: #3B82F6 !important;
          border-color: #2563EB !important;
          transform: scale(1.15);
        }
      `}</style>
      </div>
  );
});