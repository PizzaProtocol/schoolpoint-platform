import { memo, useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Box, Button, TextField, IconButton, Tooltip, Typography, useTheme, alpha } from '@mui/material';
import { DeleteOutline as DeleteIcon, ContentCopy as DuplicateIcon, Functions as MathIcon } from '@mui/icons-material';
import { NodeResizer } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import { useUpdateNodeInternals } from '@xyflow/react';
import { EquationPreview } from '../../lesson-editor/blocks/math/MathBlock';
import { useTaskEditorStore, useTaskEditorSelectedIds, useTaskEditorFocusedBlockId } from '../model/editorStore';
import type { TaskCanvasNodeData } from '../model/canvasAdapter';

const PLACEHOLDER = 'Введите формулу, например \\sqrt{x^2+1}';

function TaskMathNodeInner({ data, id }: NodeProps<Node<TaskCanvasNodeData>>): ReactNode {
  const theme = useTheme();
  const blockId = data.kind === 'math' ? (data.blockId ?? null) : null;
  const actualId = blockId ?? id;
  const node = useTaskEditorStore((s) => s.document.nodes.find((n) => n.id === actualId));
  const focusedNodeId = useTaskEditorFocusedBlockId();
  const selectedIds = useTaskEditorSelectedIds();
  const readOnly = useTaskEditorStore((s) => s.readOnly);
  const updateValue = useTaskEditorStore((s) => s.updateMathNodeValue);
  const selectNode = useTaskEditorStore((s) => s.selectNode);
  const toggleSelection = useTaskEditorStore((s) => s.toggleSelection);
  const focusNode = useTaskEditorStore((s) => s.focusNode);
  const deleteNode = useTaskEditorStore((s) => s.deleteNode);
  const duplicateNode = useTaskEditorStore((s) => s.duplicateNode);
  const updateNodeInternals = useUpdateNodeInternals();

  const [live, setLive] = useState(node?.type === 'MATH' ? node.data.value : '');
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const isEditing = focusedNodeId === actualId;
  const isSelected = selectedIds.includes(actualId);

  const nodeValue = node?.type === 'MATH' ? node.data.value : '';

  useEffect(() => {
    setLive(nodeValue);
  }, [nodeValue]);

  useEffect(() => {
    if (isEditing) {
      const input = inputRef.current;
      if (input == null) return;
      const { length } = input.value;
      input.setSelectionRange(length, length);
      input.focus();
    }
  }, [isEditing]);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      updateNodeInternals(actualId);
    });
    return () => cancelAnimationFrame(raf);
  }, [nodeValue, actualId, updateNodeInternals]);

  const commit = useCallback(
    (next: string) => {
      updateValue(actualId, next);
    },
    [actualId, updateValue],
  );

  const closeEditor = useCallback(() => {
    focusNode(null);
  }, [focusNode]);

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      if (e.ctrlKey || e.metaKey) {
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

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Escape') closeEditor();
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) closeEditor();
    },
    [closeEditor],
  );

  const handleBlur = useCallback(
    (e: React.FocusEvent) => {
      const related = e.relatedTarget as HTMLElement | null;
      if (related != null && related.closest('[data-math-editor-surface]')) return;
      closeEditor();
    },
    [closeEditor],
  );

  const handleDelete = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      deleteNode(actualId);
    },
    [actualId, deleteNode],
  );

  const handleDuplicate = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      duplicateNode(actualId);
    },
    [actualId, duplicateNode],
  );

  if (node == null || node.type !== 'MATH') return null;

  const isEmpty = nodeValue.length === 0;
  const hoverOutline = alpha(theme.palette.text.primary, theme.palette.mode === 'dark' ? 0.35 : 0.25);

  const outlineColor = isEditing ? 'primary.main' : isSelected ? 'primary.main' : 'transparent';

  return (
    <Box
      data-block-id={actualId}
      data-canvas-block="task-math"
      data-task-object-id={actualId}
      data-task-object-type="math"
      data-selected={isSelected || undefined}
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
      onKeyDown={handleKeyDown}
      sx={{
        width: '100%',
        height: '100%',
        boxSizing: 'border-box',
        minWidth: 200,
        minHeight: 36,
        borderRadius: 1,
        border: '1px solid',
        borderColor: outlineColor,
        bgcolor: isEditing
          ? alpha(theme.palette.primary.main, 0.04)
          : alpha(theme.palette.background.paper, 0.5),
        transition: 'border-color 120ms ease, background-color 120ms ease',
        '&:hover': {
          borderColor: isEditing || isSelected ? undefined : hoverOutline,
        },
        '&:hover .block-delete-button': { opacity: 1 },
        '& .katex-display': { m: 0.25, py: 0.5 },
        '& .katex': { fontSize: '1.1em' },
      }}
    >
      {isEditing ? (
        <Box
          data-math-editor-surface
          sx={{ p: 1, display: 'flex', flexDirection: 'column', gap: 1 }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, color: 'text.secondary' }}>
            <MathIcon fontSize="inherit" sx={{ fontSize: 16 }} />
            <Typography variant="caption" sx={{ lineHeight: 1.2 }}>
              Математика
            </Typography>
          </Box>
          <TextField
            inputRef={inputRef}
            value={live}
            onChange={(e) => {
              const next = e.target.value;
              setLive(next);
              commit(next);
            }}
            onBlur={handleBlur}
            size="small"
            multiline
            minRows={1}
            maxRows={4}
            autoFocus
            placeholder={PLACEHOLDER}
            inputProps={{ spellCheck: false, 'aria-label': 'Математическое выражение (LaTeX)' }}
            sx={{ flex: 1 }}
          />
          {live.trim().length > 0 && <EquationPreview latex={live} />}
          <Button size="small" variant="contained" onClick={closeEditor} disabled={live.trim().length === 0}>
            Готово
          </Button>
        </Box>
      ) : (
        <Box sx={{ p: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, color: 'text.secondary', mb: 0.5 }}>
            <MathIcon fontSize="inherit" sx={{ fontSize: 16 }} />
            <Typography variant="caption" sx={{ lineHeight: 1.2 }}>
              Математика
            </Typography>
          </Box>
          <Box
            sx={{
              textAlign: 'center',
              minHeight: 28,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.35rem',
            }}
          >
            {isEmpty ? (
              <Typography variant="body2" color="text.disabled" fontStyle="italic">
                Добавить формулу
              </Typography>
            ) : (
              <EquationPreview latex={nodeValue} />
            )}
          </Box>
        </Box>
      )}

      {!readOnly && !isEditing && (
        <NodeResizer
          isVisible={isSelected}
          minWidth={240}
          minHeight={60}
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

      {!isEditing && (
        <Box
          className="block-delete-button"
          sx={{
            position: 'absolute',
            top: -12,
            right: -12,
            zIndex: 2,
            display: 'flex',
            gap: 0.5,
            opacity: 0,
            transition: 'opacity 120ms',
            '&:focus-within': { opacity: 1 },
          }}
        >
          <Tooltip title="Дублировать" placement="top">
            <IconButton
              size="small"
              onClick={handleDuplicate}
              onPointerDown={(e) => e.stopPropagation()}
              sx={{
                width: 24,
                height: 24,
                borderRadius: '50%',
                bgcolor: 'background.paper',
                border: '1px solid',
                borderColor: 'divider',
                boxShadow: 1,
                '&:hover': { bgcolor: 'action.hover' },
              }}
            >
              <DuplicateIcon sx={{ fontSize: 14 }} />
            </IconButton>
          </Tooltip>
          <Tooltip title="Удалить" placement="top">
            <IconButton
              size="small"
              onClick={handleDelete}
              onPointerDown={(e) => e.stopPropagation()}
              sx={{
                width: 24,
                height: 24,
                borderRadius: '50%',
                bgcolor: 'background.paper',
                border: '1px solid',
                borderColor: 'divider',
                boxShadow: 1,
                '&:hover': { bgcolor: 'error.main', color: 'error.contrastText' },
              }}
            >
              <DeleteIcon sx={{ fontSize: 14 }} />
            </IconButton>
          </Tooltip>
        </Box>
      )}
    </Box>
  );
}

export const TaskMathNode = memo(TaskMathNodeInner);
