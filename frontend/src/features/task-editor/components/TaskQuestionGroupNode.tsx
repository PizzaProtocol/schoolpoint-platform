import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Node, NodeProps } from '@xyflow/react';
import { NodeResizer, useUpdateNodeInternals } from '@xyflow/react';
import {
  Box,
  Button,
  TextField,
  IconButton,
  InputBase,
  Tooltip,
  Typography,
  useTheme,
  alpha,
} from '@mui/material';
import {
  DeleteOutline as DeleteIcon,
  ContentCopy as DuplicateIcon,
} from '@mui/icons-material';
import { EquationPreview } from '../../lesson-editor/blocks/math/MathBlock';
import { ParagraphNodesView } from '../../lesson-editor/components/InlineNodesView';
import { EditableRichBlock } from '../../lesson-editor/components/EditableRichBlock';
import {
  useTaskEditorStore,
  useTaskEditorSelectedIds,
  useTaskEditorFocusedBlockId,
} from '../model/editorStore';
import type { TaskNode } from '../model/types';
import type { BlockChildNode } from '../../lesson-editor/model/types';
import { inlineNodesToPlainText } from '../../lesson-editor/model/textAst';
import { parseMathExpression } from '../../lesson-editor/model/mathExpression';
import { createMathNode } from '../model/types';
import { findInlineAnswerSpan, getInlineAnswerId, buildInlineAnswerHtml, nextInlineAnswerId } from '../model/inlineAnswerUtils';
import { registerInlineAnswerInsertion } from '../model/inlineAnswerInsertion';
import './InlineAnswerNodeView.css';

const MATH_PLACEHOLDER = 'Введите формулу, например \\sqrt{x^2+1}';

interface QuestionGroupData extends Record<string, unknown> {
  kind: 'question';
  blockId: string;
  contentNodes: TaskNode[];
}

const MathContent = memo(function MathContent({
  node,
  isEditing,
  onEdit,
}: {
  node: TaskNode;
  isEditing: boolean;
  onEdit: () => void;
}): ReactNode {
  const mathValue = node.type === 'MATH' ? node.data.value : '';
  const liveValueRef = useRef(mathValue);
  const [live, setLive] = useState(mathValue);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const updateValue = useTaskEditorStore((s) => s.updateMathNodeValue);
  const focusNode = useTaskEditorStore((s) => s.focusNode);
  const updateNodeInternalsFn = useUpdateNodeInternals();
  const updateNodeInternalsRef = useRef(updateNodeInternalsFn);
  useEffect(() => {
    updateNodeInternalsRef.current = updateNodeInternalsFn;
  });

  useEffect(() => {
    setLive(mathValue);
    liveValueRef.current = mathValue;
  }, [mathValue]);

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
      updateNodeInternalsRef.current(node.id);
    });
    return () => cancelAnimationFrame(raf);
  }, [mathValue, node.id]);

  const commit = useCallback(
    (next: string) => {
      liveValueRef.current = next;
      setLive(next);
      updateValue(node.id, next);
    },
    [node.id, updateValue],
  );

  const closeEditor = useCallback(() => {
    focusNode(null);
  }, [focusNode]);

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

  if (isEditing) {
    return (
      <Box
        data-math-editor-surface
        sx={{ display: 'flex', flexDirection: 'column', gap: 1, width: '100%' }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <TextField
          inputRef={inputRef}
          value={live}
          onChange={(e) => commit(e.target.value)}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          size="small"
          multiline
          minRows={1}
          maxRows={4}
          autoFocus
          placeholder={MATH_PLACEHOLDER}
          inputProps={{ spellCheck: false, 'aria-label': 'Математическое выражение (LaTeX)' }}
          sx={{ flex: 1 }}
        />
        {live.trim().length > 0 && <EquationPreview latex={live} />}
        <Button size="small" variant="contained" onClick={closeEditor} disabled={live.trim().length === 0}>
          Готово
        </Button>
      </Box>
    );
  }

  const isEmpty = mathValue.length === 0;
  return (
    <Box
      onDoubleClick={onEdit}
      sx={{
        textAlign: 'center',
        minHeight: 36,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '1.25rem',
        cursor: 'text',
        '& .katex-display': { my: 0.2 },
        '& .katex': { fontSize: '1.05em' },
      }}
    >
      {isEmpty ? (
        <Typography variant="body2" color="text.disabled" fontStyle="italic">
          Добавить формулу
        </Typography>
      ) : (
        <EquationPreview latex={mathValue} />
      )}
    </Box>
  );
});

function TextContent({ node }: { node: TaskNode }): ReactNode {
  const focusedNodeId = useTaskEditorFocusedBlockId();
  const updateChildren = useTaskEditorStore((s) => s.updateTextNodeChildren);
  const focusNode = useTaskEditorStore((s) => s.focusNode);
  const replaceNode = useTaskEditorStore((s) => s.replaceNode);
  const selectNode = useTaskEditorStore((s) => s.selectNode);
  const editorRef = useRef<{ focus(): void; syncFromValue(): void; insertHtmlAtCursor(html: string): boolean } | null>(null);

  const isEditing = focusedNodeId === node.id;
  const children = node.type === 'TEXT' ? node.data.children : [];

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

  const handleChange = useCallback(
    (next: BlockChildNode[]) => {
      updateChildren(node.id, next);
    },
    [node.id, updateChildren],
  );

  const handleFocusChange = useCallback(
    (focused: boolean) => {
      if (!focused) focusNode(null);
    },
    [focusNode],
  );

  const handleConvertWholeBlock = useCallback((): boolean => {
    if (node.type !== 'TEXT') return false;
    const text = node.data.children
      .map((child) => {
        if (child.type === 'paragraph') {
          return inlineNodesToPlainText(child.children);
        }
        return inlineNodesToPlainText([child as import('../../lesson-editor/model/types').InlineNode]);
      })
      .join(' ')
      .trim();
    if (text.length === 0) return false;
    const parsed = parseMathExpression(text);
    if (!parsed.valid) return false;
    const mathId = `math_${Date.now()}`;
    const mathNode = createMathNode(mathId, node.position, parsed.latex);
    replaceNode(node.id, mathNode);
    selectNode(mathId);
    return true;
  }, [node, replaceNode, selectNode]);

  const handleInlineAnswerClick = useCallback(
    (e: React.MouseEvent) => {
      const span = findInlineAnswerSpan(e.target as unknown as globalThis.Node);
      if (span != null) {
        const answerId = getInlineAnswerId(span);
        if (answerId != null) {
          e.stopPropagation();
          selectNode(answerId);
        }
      }
    },
    [selectNode],
  );

  const handleInsertInlineAnswer = useCallback(() => {
    const nodes = useTaskEditorStore.getState().document.nodes.filter((n) => n.type === 'TEXT');
    const answerId = nextInlineAnswerId(nodes);
    // No separate INPUT canvas node — InlineAnswerNode is the canonical representation.
    const html = buildInlineAnswerHtml(answerId, 'TEXT');
    editorRef.current?.insertHtmlAtCursor(html);
  }, []);

  useEffect(() => {
    if (isEditing) {
      return registerInlineAnswerInsertion(handleInsertInlineAnswer);
    }
  }, [isEditing, handleInsertInlineAnswer]);

  if (isEditing) {
    return (
      <Box onPointerDown={(e) => e.stopPropagation()} onClick={handleInlineAnswerClick}>
        <EditableRichBlock
          ref={editorRef}
          value={children}
          onChange={handleChange}
          onFocusChange={handleFocusChange}
          onConvertWholeBlock={handleConvertWholeBlock}
          onInsertInlineAnswer={handleInsertInlineAnswer}
          placeholder="Введите текст..."
          autoFocus
        />
      </Box>
    );
  }

  return (
    <Box
      onDoubleClick={() => focusNode(node.id)}
      onClick={handleInlineAnswerClick}
      sx={{
        py: 0.5,
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
        userSelect: 'text',
        minHeight: 24,
        cursor: 'text',
        '& p': { m: 0 },
        '& p + p': { mt: 0.5 },
        '& a': { color: 'primary.main' },
        '& code': {
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
          fontSize: '0.92em',
          bgcolor: 'action.hover',
          borderRadius: 0.5,
          px: 0.4,
          py: 0.1,
        },
        '& .inline-answer': {
          display: 'inline-block',
          minWidth: 80,
          maxWidth: 300,
          px: 0.5,
          py: 0,
          borderBottom: '1.5px solid',
          borderColor: 'text.secondary',
          color: 'text.secondary',
          verticalAlign: 'baseline',
          cursor: 'pointer',
          userSelect: 'none',
          transition: 'border-color 120ms ease, box-shadow 120ms ease',
          '&:hover': {
            borderColor: 'primary.main',
          },
          '&[data-selected]': {
            borderColor: 'primary.main',
            boxShadow: '0 0 0 1px',
            boxShadowColor: 'primary.light',
          },
        },
      }}
    >
      {isEmpty ? (
        <Typography variant="body2" color="text.disabled" fontStyle="italic">
          Введите условие задания...
        </Typography>
      ) : (
        <ParagraphNodesView>{children}</ParagraphNodesView>
      )}
    </Box>
  );
}

function TaskQuestionGroupNodeInner({
  data,
  id,
}: NodeProps<Node<QuestionGroupData>>): ReactNode {
  const theme = useTheme();
  const blockId = data.kind === 'question' ? (data.blockId ?? null) : null;
  const actualId = blockId ?? id;
  const contentNodes = useMemo(() => data.contentNodes ?? [], [data.contentNodes]);
  const readOnly = useTaskEditorStore((s) => s.readOnly);

  // Find the TEXT node containing an inline answer for the answer block
  const answerNode = useMemo(() => {
    for (const node of contentNodes) {
      if (node.type === 'TEXT') {
        for (const child of node.data.children) {
          if (child.type === 'inline-answer') return node;
          if (child.type === 'paragraph') {
            for (const inline of child.children) {
              if (inline.type === 'inline-answer') return node;
            }
          }
        }
      }
    }
    return null;
  }, [contentNodes]);

  // Extract the inline-answer ID from the answer text node
  const answerId = useMemo(() => {
    if (!answerNode) return null;
    for (const child of answerNode.data.children) {
      if (child.type === 'inline-answer') return child.id;
      if (child.type === 'paragraph') {
        for (const inline of child.children) {
          if (inline.type === 'inline-answer') return inline.id;
        }
      }
    }
    return null;
  }, [answerNode]);

  const boxRef = useRef<HTMLDivElement | null>(null);
  const updateNodeInternals = useUpdateNodeInternals();
  const updateNodeInternalsRef = useRef(updateNodeInternals);
  useEffect(() => {
    updateNodeInternalsRef.current = updateNodeInternals;
  });

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      updateNodeInternalsRef.current(actualId);
    });
    return () => cancelAnimationFrame(raf);
  }, [contentNodes, actualId]);

  const selectedIds = useTaskEditorSelectedIds();
  const focusedNodeId = useTaskEditorFocusedBlockId();
  const selectNode = useTaskEditorStore((s) => s.selectNode);
  const toggleSelection = useTaskEditorStore((s) => s.toggleSelection);
  const focusNode = useTaskEditorStore((s) => s.focusNode);
  const deleteNode = useTaskEditorStore((s) => s.deleteNode);
  const duplicateGroup = useTaskEditorStore((s) => s.duplicateGroup);
  const selectAnswer = useTaskEditorStore((s) => s.selectAnswer);

  const isSelected = selectedIds.includes(actualId) ||
    contentNodes.some((n) => selectedIds.includes(n.id));

  const isEditing = focusedNodeId === actualId ||
    contentNodes.some((n) => focusedNodeId === n.id);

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
      const ids = contentNodes.map((n) => n.id);
      duplicateGroup(ids);
    },
    [contentNodes, duplicateGroup],
  );

  const handleDoubleClick = useCallback(() => {
    const firstContent = contentNodes[0];
    if (firstContent != null) {
      focusNode(firstContent.id);
    }
  }, [contentNodes, focusNode]);

  // outlineColor and hoverOutline are now inlined in the component

  const borderColor = isEditing
    ? alpha(theme.palette.primary.main, 0.6)
    : isSelected
      ? '#4ade80'
      : theme.palette.mode === 'dark'
        ? 'rgba(255,255,255,0.06)'
        : 'rgba(0,0,0,0.06)';

  const bgColor = isEditing
    ? alpha(theme.palette.primary.main, 0.03)
    : isSelected
      ? alpha(theme.palette.primary.main, 0.02)
      : alpha(theme.palette.background.paper, 0.9);

  return (
    <Box
      ref={boxRef}
      data-block-id={actualId}
      data-canvas-block="task-question-group"
      data-task-object-id={actualId}
      data-task-object-type="question"
      data-selected={isSelected || undefined}
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
      sx={{
        position: 'relative',
        width: '100%',
        height: '100%',
        boxSizing: 'border-box',
        minWidth: 240,
        minHeight: 60,
        borderRadius: '12px',
        border: '1px solid',
        borderColor: borderColor,
        bgcolor: bgColor,
        boxShadow: isSelected || isEditing
          ? `0 0 0 1px ${alpha(theme.palette.primary.main, 0.08)}`
          : 'none',
        transition: 'border-color 150ms ease, background-color 150ms ease, box-shadow 150ms ease',
        px: 3,
        py: 2.5,
        '&:hover': {
          borderColor: isEditing || isSelected
            ? undefined
            : theme.palette.mode === 'dark'
              ? 'rgba(255,255,255,0.12)'
              : 'rgba(0,0,0,0.10)',
        },
        '&:hover .block-delete-button': { opacity: 1 },
      }}
    >
      {/* Content area */}
      <Box
        sx={{
          fontSize: '1.25rem',
          textAlign: 'center',
          minHeight: 36,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {contentNodes.map((node) => {
          if (node.type === 'MATH') {
            return (
              <MathContent
                key={node.id}
                node={node}
                isEditing={focusedNodeId === node.id}
                onEdit={() => focusNode(node.id)}
              />
            );
          }
          return null;
        })}
      </Box>

      {/* Answer block under math formula */}
      {answerId && (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1.5, mt: 2.5 }}>
          <Typography variant="body2" sx={{ color: 'text.secondary', fontWeight: 500, fontSize: '0.9375rem', userSelect: 'none' }}>
            Ответ:
          </Typography>
          <InputBase
            readOnly
            placeholder=""
            onClick={(e) => {
              e.stopPropagation();
              selectAnswer(answerId);
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              selectAnswer(answerId);
            }}
            sx={{
              height: 38,
              width: 120,
              px: 1.5,
              fontSize: '0.9375rem',
              fontWeight: 500,
              borderRadius: '12px',
              border: '1px solid',
              borderColor: isSelected ? '#4ade80' : 'rgba(255, 255, 255, 0.2)',
              bgcolor: 'rgba(255, 255, 255, 0.03)',
              cursor: 'pointer',
              transition: 'all 150ms ease',
              '&:hover': {
                borderColor: '#4ade80',
                bgcolor: 'rgba(74, 222, 128, 0.05)',
              },
            }}
          />
        </Box>
      )}

      {/* Action buttons */}
      <Box
        className="block-delete-button"
        sx={{
          position: 'absolute',
          top: -8,
          right: -8,
          zIndex: 2,
          display: 'flex',
          gap: 0.5,
          opacity: 0,
          transition: 'opacity 150ms ease',
          '&:focus-within': { opacity: 1 },
        }}
      >
        <Tooltip title="Дублировать" placement="top">
          <IconButton
            size="small"
            onClick={handleDuplicate}
            onPointerDown={(e) => e.stopPropagation()}
            sx={{
              width: 20,
              height: 20,
              borderRadius: '6px',
              bgcolor: 'background.paper',
              border: '1px solid',
              borderColor: 'divider',
              boxShadow: 1,
              '&:hover': { bgcolor: 'action.hover' },
            }}
          >
            <DuplicateIcon sx={{ fontSize: 12 }} />
          </IconButton>
        </Tooltip>
        <Tooltip title="Удалить" placement="top">
          <IconButton
            size="small"
            onClick={handleDelete}
            onPointerDown={(e) => e.stopPropagation()}
            sx={{
              width: 20,
              height: 20,
              borderRadius: '6px',
              bgcolor: 'background.paper',
              border: '1px solid',
              borderColor: 'divider',
              boxShadow: 1,
              '&:hover': { bgcolor: 'error.main', color: 'error.contrastText' },
            }}
          >
            <DeleteIcon sx={{ fontSize: 12 }} />
          </IconButton>
        </Tooltip>
      </Box>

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
    </Box>
  );
}

export const TaskQuestionGroupNode = memo(TaskQuestionGroupNodeInner);
