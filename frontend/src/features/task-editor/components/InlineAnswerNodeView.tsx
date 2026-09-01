import { useCallback, useState } from 'react';
import type { ReactNode } from 'react';
import type { InlineAnswerNode } from '../model/types';
import { useTaskEditorStore } from '../model/editorStore';
import { useShallow } from 'zustand/react/shallow';

interface Props {
  node: InlineAnswerNode;
  preview?: boolean;
}

export function InlineAnswerNodeView({ node, preview = false }: Props): ReactNode {
  const selectAnswer = useTaskEditorStore((s) => s.selectAnswer);
  const toggleSelection = useTaskEditorStore((s) => s.toggleSelection);
  const selectedAnswerId = useTaskEditorStore((s) => s.selectedAnswerId);
  const selectedNodeId = useTaskEditorStore((s) => s.selectedNodeId);
  const isSelected = selectedAnswerId === node.id || Boolean(selectedNodeId);

  const updateInputDefinition = useTaskEditorStore((s) => s.updateInputDefinition);

  const inputDef = useTaskEditorStore(
    useShallow((s) => {
      const found = s.document.inputs.find((i) => i.id === node.id);
      return found
        ? { id: found.id, charWidth: found.charWidth, correctAnswers: found.correctAnswers }
        : undefined;
    }),
  );
  const correctAnswer = inputDef?.correctAnswers?.[0] ?? '';
  const baseCharWidth = inputDef?.charWidth ?? Math.max(correctAnswer.length, 4);
  const [dragCharWidth, setDragCharWidth] = useState<number | null>(null);
  const currentCharWidth = dragCharWidth ?? baseCharWidth;
  const dynamicWidth = `${currentCharWidth + 1}ch`;
  const hasValue = Boolean(correctAnswer && correctAnswer.trim().length > 0);

  const handleResizeStart = useCallback(
    (e: React.PointerEvent) => {
      e.stopPropagation();
      e.preventDefault();

      const startX = e.clientX;
      const startWidth = currentCharWidth;
      const pxPerChar = 10;

      const handlePointerMove = (moveEvent: PointerEvent) => {
        const deltaX = moveEvent.clientX - startX;
        const deltaChars = Math.round(deltaX / pxPerChar);
        const newWidth = Math.max(8, Math.min(60, startWidth + deltaChars));
        setDragCharWidth(newWidth);
      };

      const handlePointerUp = (upEvent: PointerEvent) => {
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerup', handlePointerUp);

        const deltaX = upEvent.clientX - startX;
        const deltaChars = Math.round(deltaX / pxPerChar);
        const finalWidth = Math.max(8, Math.min(60, startWidth + deltaChars));

        setDragCharWidth(null);
        if (inputDef) {
          updateInputDefinition(inputDef.id, { charWidth: finalWidth });
        }
      };

      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp);
    },
    [currentCharWidth, inputDef, updateInputDefinition],
  );

  const handleClick = useCallback(
    (event: React.MouseEvent) => {
      if (event.shiftKey || event.ctrlKey || event.metaKey) {
        event.stopPropagation();
        const textBlockEl = (event.target as HTMLElement).closest('[data-block-id]');
        const blockId = textBlockEl?.getAttribute('data-block-id');
        if (blockId) {
          toggleSelection(blockId);
        }
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      selectAnswer(node.id);
    },
    [node.id, selectAnswer, toggleSelection],
  );

  const handleDoubleClick = useCallback(
    (event: React.MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      selectAnswer(node.id);
    },
    [node.id, selectAnswer],
  );

  if (preview) {
    return (
      <input
        type={node.answerType === 'NUMBER' || node.answerType === 'DECIMAL' ? 'number' : 'text'}
        data-answer-id={node.id}
        className="inline-answer-input"
        style={{ width: dynamicWidth }}
        onClick={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
        autoComplete="off"
      />
    );
  }

  return (
    <span
      className="inline-answer"
      data-answer-id={node.id}
      data-answer-type={node.answerType}
      data-selected={isSelected ? 'true' : 'false'}
      data-has-value={hasValue ? 'true' : 'false'}
      style={{
        display: 'inline-block',
        width: dynamicWidth,
        minWidth: '3ch',
        verticalAlign: 'middle',
      }}
      contentEditable={false}
      role="button"
      tabIndex={0}
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
      onPointerDown={(event) => event.stopPropagation()}
    >
      {'\u00A0'}

      {isSelected && (
        <span
          className="inline-answer-resize-handle"
          onPointerDown={handleResizeStart}
          title="Потяните вправо или влево для изменения ширины"
        />
      )}
    </span>
  );
}
