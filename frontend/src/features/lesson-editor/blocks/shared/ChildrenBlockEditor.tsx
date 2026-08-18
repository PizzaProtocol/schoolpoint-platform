import { useCallback } from 'react';
import type { ReactNode } from 'react';
import type { BlockChildNode, LessonBlock } from '../../model/types';
import type { ConvertToMathPayload } from '../../model/textSplit';
import type { ConversionResult } from '../../model/canvasAdapter';
import { EditableRichBlock } from '../../components/EditableRichBlock';
import type { InsertionReservation } from '../../components/EditableRichBlock';
import { useEditorStore } from '../../model/editorStore';

/**
 * Shared contentEditable editor for block types whose data payload is
 * `children: BlockChildNode[]` (TEXT / QUOTE / CALLOUT).
 */
export function useChildrenBlockUpdate(blockId: string) {
  return useCallback(
    (next: BlockChildNode[]) => {
      useEditorStore.getState().updateBlock(blockId, () => ({ children: next }));
    },
    [blockId],
  );
}

interface ChildrenBlockEditorProps {
  block: Extract<LessonBlock, { data: { children: BlockChildNode[] } }>;
  placeholder?: string;
  readOnly?: boolean;
  /** Focus the editor on mount (used when a block enters canvas editing mode). */
  autoFocus?: boolean;
  /** Convert-to-math (Σ) — set only for TEXT blocks on the canvas. Returns conversion result on success. */
  onConvertToMath?(payload: ConvertToMathPayload): ConversionResult | null;
  /**
   * Persistent MATH insertion reservations (canvas TEXT blocks only): the
   * editor reserves the same space the idle spacer boxes would, purely via
   * CSS margins on the paragraphs — MATH never overlaps the text while
   * editing and the document content is untouched.
   */
  insertionReservations?: readonly InsertionReservation[];
}

export function ChildrenBlockEditor({
  block,
  placeholder,
  readOnly,
  autoFocus,
  onConvertToMath,
  insertionReservations,
}: ChildrenBlockEditorProps): ReactNode {
  const update = useChildrenBlockUpdate(block.id);
  // No wrapper chrome: the EditableRichBlock shell IS the editor surface, so
  // its footprint on the canvas equals the idle preview of the same AST.
  return (
    <EditableRichBlock
      value={block.data.children}
      onChange={update}
      placeholder={placeholder ?? 'Текст…'}
      readOnly={readOnly}
      autoFocus={autoFocus}
      onConvertToMath={onConvertToMath}
      insertionReservations={insertionReservations}
      reservationBlockId={block.id}
    />
  );
}