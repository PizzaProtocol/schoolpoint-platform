import { memo, useCallback, useRef, useEffect } from 'react';
import type { ReactNode } from 'react';
import { Box, IconButton, Tooltip, Typography } from '@mui/material';
import { DeleteOutline as DeleteIcon, ContentCopy as DuplicateIcon } from '@mui/icons-material';
import { NodeResizer } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import { useTaskEditorStore, useTaskEditorSelectedIds, useTaskEditorFocusedBlockId } from '../model/editorStore';
import { EditableRichBlock } from '../../lesson-editor/components/EditableRichBlock';
import { ParagraphNodesView } from '../../lesson-editor/components/InlineNodesView';
import type { TaskCanvasNodeData } from '../model/canvasAdapter';
import type { BlockChildNode } from '../../lesson-editor/model/types';
import './TaskTextNode.css';

function TaskTextNodeInner({ data, id }: NodeProps<Node<TaskCanvasNodeData>>): ReactNode {
  const blockId = data.kind === 'text' ? (data.blockId ?? null) : null;
  const actualId = blockId ?? id;
  const node = useTaskEditorStore((s) => s.document.nodes.find((n) => n.id === actualId));
  const selectedIds = useTaskEditorSelectedIds();
  const selectedNodeId = useTaskEditorStore((s) => s.selectedNodeId);
  const focusedNodeId = useTaskEditorFocusedBlockId();
  const readOnly = useTaskEditorStore((s) => s.readOnly);
  const updateChildren = useTaskEditorStore((s) => s.updateTextNodeChildren);
  const selectNode = useTaskEditorStore((s) => s.selectNode);
  const toggleSelection = useTaskEditorStore((s) => s.toggleSelection);
  const focusNode = useTaskEditorStore((s) => s.focusNode);
  const selectAnswer = useTaskEditorStore((s) => s.selectAnswer);
  const deleteNode = useTaskEditorStore((s) => s.deleteNode);
  const duplicateNode = useTaskEditorStore((s) => s.duplicateNode);
  const editorRef = useRef<{ focus(): void; syncFromValue(): void; insertHtmlAtCursor(html: string): boolean } | null>(null);

  const isSelected = selectedIds.includes(actualId) || selectedNodeId === actualId;
  const isEditing = focusedNodeId === actualId;

  const children: BlockChildNode[] = node?.type === 'TEXT' ? node.data.children : [];

  const isEmpty =
    children.length === 0 ||
    children.every(
      (child) =>
        child.type === 'paragraph'
          ? child.children.length === 0 ||
            child.children.every((n) => n.type === 'text' && n.text.length === 0)
          : child.type === 'text'
            ? child.text.length === 0
            : false,
    );

  const hasExplicitSize = node?.width != null || node?.height != null;

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      if (e.shiftKey || e.ctrlKey || e.metaKey) {
        e.stopPropagation();
        toggleSelection(actualId);
      } else {
        selectNode(actualId);
      }
    },
    [actualId, selectNode, toggleSelection],
  );

  const handleDoubleClick = useCallback(() => {
    focusNode(actualId);
  }, [actualId, focusNode]);

  const handleChange = useCallback(
    (next: BlockChildNode[]) => {
      updateChildren(actualId, next);
    },
    [actualId, updateChildren],
  );

  const handleFocusChange = useCallback(
    (focused: boolean) => {
      if (!focused) focusNode(null);
    },
    [focusNode],
  );

  const handleInlineAnswerInteraction = useCallback(
    (e: React.MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const answerSpan = target?.closest('[data-answer-id]') as HTMLElement | null;

      if (answerSpan) {
        const answerId = answerSpan.getAttribute('data-answer-id');
        if (answerId) {
          e.stopPropagation();
          e.preventDefault();
          selectAnswer(answerId);
        }
      }
    },
    [selectAnswer],
  );

  const handleDelete = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
      deleteNode(actualId);
    },
    [actualId, deleteNode],
  );

  const handleDuplicate = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
      duplicateNode(actualId);
    },
    [actualId, duplicateNode],
  );

  useEffect(() => {
    if (isEditing) {
      const timer = setTimeout(() => {
        editorRef.current?.focus();
      }, 30);
      return () => clearTimeout(timer);
    }
  }, [isEditing]);

  if (node == null || node.type !== 'TEXT') return null;

  return (
    <Box
      data-block-id={actualId}
      data-canvas-block="task-text"
      data-task-object-id={actualId}
      data-task-object-type="text"
      data-editing={isEditing ? 'true' : undefined}
      data-selected={isSelected || undefined}
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
      sx={{
        position: 'relative',
        width: hasExplicitSize ? '100%' : 'auto',
        height: hasExplicitSize ? '100%' : 'auto',
        boxSizing: 'border-box',
        minWidth: 90,
        minHeight: 36,
        p: 0.75,
        px: 1.25,
        borderRadius: '8px',
        border: isEditing
          ? 'none'
          : isSelected
            ? '1.5px solid #4ade80'
            : isEmpty
              ? '1px dashed rgba(255, 255, 255, 0.25)'
              : '1.5px solid transparent',
        boxShadow: !isEditing && isSelected ? '0 0 0 3px rgba(74, 222, 128, 0.2)' : 'none',
        bgcolor: isEditing || isSelected ? 'rgba(74, 222, 128, 0.04)' : 'rgba(255, 255, 255, 0.02)',
        transition: 'all 120ms ease',
        cursor: isEditing ? 'text' : 'grab',
        userSelect: 'text',
        wordBreak: 'break-word',
        whiteSpace: 'pre-wrap',
        '&:hover': {
          borderColor: isEditing || isSelected ? undefined : 'rgba(255, 255, 255, 0.15)',
        },
        '&:hover .block-action-buttons': { opacity: 1 },
        '& p': { m: 0 },
        '& p + p': { mt: 0.5 },
      }}
    >
      <Box sx={{ py: 0.25 }}>
        {isEditing ? (
          <Box onPointerDown={(e) => e.stopPropagation()}>
            <EditableRichBlock
              ref={editorRef}
              value={children}
              onChange={handleChange}
              onFocusChange={handleFocusChange}
              placeholder="Введите текст..."
              autoFocus
            />
          </Box>
        ) : (
          <Box
            onClick={handleInlineAnswerInteraction}
            onDoubleClick={handleInlineAnswerInteraction}
            sx={{ py: 0.5, whiteSpace: 'pre-wrap', wordBreak: 'break-word', userSelect: 'text', minHeight: 24, cursor: 'text' }}
          >
            {isEmpty ? (
              <Typography variant="body2" sx={{ color: 'rgba(255, 255, 255, 0.4)', fontStyle: 'italic', userSelect: 'none' }}>
                Введите текст...
              </Typography>
            ) : (
              <ParagraphNodesView>{children}</ParagraphNodesView>
            )}
          </Box>
        )}
      </Box>

      {!readOnly && !isEditing && (
        <NodeResizer
          isVisible={isSelected}
          minWidth={80}
          minHeight={36}
          maxWidth={1200}
          keepAspectRatio={false}
          handleStyle={{
            width: 8,
            height: 8,
            borderRadius: '50%',
            backgroundColor: '#22c55e',
            border: '2px solid #ffffff',
          }}
          lineStyle={{
            borderColor: '#22c55e',
            borderWidth: 1,
          }}
        />
      )}

      {(isSelected || !isEditing) && (
        <Box
          className="block-action-buttons"
          sx={{
            position: 'absolute',
            top: -12,
            right: -12,
            zIndex: 100,
            display: 'flex',
            gap: 0.5,
            opacity: isSelected ? 1 : 0,
            transition: 'opacity 120ms ease',
          }}
        >
          <Tooltip title="Дублировать" placement="top">
            <IconButton
              size="small"
              onClick={handleDuplicate}
              onPointerDown={(e) => e.stopPropagation()}
              sx={{
                width: 22,
                height: 22,
                borderRadius: '50%',
                bgcolor: 'background.paper',
                border: '1px solid',
                borderColor: 'divider',
                boxShadow: 1,
                '&:hover': { bgcolor: 'action.hover' },
              }}
            >
              <DuplicateIcon sx={{ fontSize: 13 }} />
            </IconButton>
          </Tooltip>

          <Tooltip title="Удалить" placement="top">
            <IconButton
              size="small"
              onClick={handleDelete}
              onPointerDown={(e) => e.stopPropagation()}
              sx={{
                width: 22,
                height: 22,
                borderRadius: '50%',
                bgcolor: 'background.paper',
                border: '1px solid',
                borderColor: 'divider',
                boxShadow: 1,
                '&:hover': { bgcolor: 'error.main', color: 'error.contrastText' },
              }}
            >
              <DeleteIcon sx={{ fontSize: 13 }} />
            </IconButton>
          </Tooltip>
        </Box>
      )}
    </Box>
  );
}

export const TaskTextNode = memo(TaskTextNodeInner);
