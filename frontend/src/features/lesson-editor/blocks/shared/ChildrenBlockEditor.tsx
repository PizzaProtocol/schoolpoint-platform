import { useCallback, useRef } from 'react';
import type { ReactNode } from 'react';
import type { BlockChildNode, LessonBlock, TextBlockData, TextHideMode } from '../../model/types';
import type { ConvertToMathPayload } from '../../model/textSplit';
import type { ConversionResult } from '../../model/canvasAdapter';
import { EditableRichBlock } from '../../components/EditableRichBlock';
import type {
  EditableRichBlockHandle,
  FloatingToolbarViewportSource,
  InsertionReservation,
} from '../../components/EditableRichBlock';
import { useEditorStore } from '../../model/editorStore';
import { useRetellModeActive, useRetellCanControl } from '../../model/retellModeStore';

/**
 * Shared contentEditable editor for block types whose data payload is
 * `children: BlockChildNode[]` (TEXT / QUOTE / CALLOUT).
 */
export function useChildrenBlockUpdate(blockId: string) {
  return useCallback(
    (next: BlockChildNode[]) => {
      const state = useEditorStore.getState();
      const existing = state.document.blocks.find((b) => b.id === blockId) as Extract<LessonBlock, { data: { children: BlockChildNode[] } }> | undefined;
      const blanks = (existing?.data as { blanks?: Record<string, import('../../model/types').InlineBlankAnswer> })?.blanks;
      useEditorStore.getState().updateBlock(blockId, (prev) => {
        // Preserve all existing TEXT data fields (blanks, hide settings) —
        // editing the text content must not reset them.
        const prevRecord = prev as unknown as Record<string, unknown>;
        const prevBlanks = (prev as { blanks?: Record<string, import('../../model/types').InlineBlankAnswer> }).blanks;
        const nextData: Record<string, unknown> = { ...prevRecord, children: next };
        if (prevBlanks || blanks) {
          nextData.blanks = prevBlanks ?? blanks;
        } else {
          delete nextData.blanks;
        }
        return nextData as typeof prev;
      });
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
  /** Floating toolbar mode (canvas TEXT blocks): renders toolbar above the block. */
  floatingToolbar?: boolean;
  /** React Flow viewport subscription used to keep the floating Popper aligned. */
  floatingToolbarViewportSource?: FloatingToolbarViewportSource;
  /** Maximum content height in px (flow units for canvas blocks). When set, the contentEditable surface will be capped at this height with internal vertical scrolling. */
  maxContentHeight?: number | null;
  /** Block ID for retell controls (canvas TEXT blocks only). */
  blockId?: string;
  /** Force show toolbar even when not focused (e.g., retell mode read-only). */
  forceShowToolbar?: boolean;
}

function generateBlankIdForBlock(block: Extract<LessonBlock, { data: { children: BlockChildNode[] } }>): string {
  const ids: string[] = [];
  const walk = (children: readonly BlockChildNode[]) => {
    for (const child of children) {
      if (child.type === 'paragraph') {
        for (const n of child.children) if (n.type === 'inline-answer') ids.push(n.id);
      } else if ((child as { type: string }).type === 'inline-answer') ids.push((child as { id: string }).id);
    }
  };
  walk(block.data.children);
  const blanks = (block.data as { blanks?: Record<string, unknown> }).blanks;
  if (blanks) ids.push(...Object.keys(blanks));
  let max = 0;
  for (const id of ids) {
    const m = id.match(/^blank-(\d+)$/);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return `blank-${max + 1}`;
}

export function ChildrenBlockEditor({
  block,
  placeholder,
  readOnly,
  autoFocus,
  onConvertToMath,
  insertionReservations,
  floatingToolbar,
  floatingToolbarViewportSource,
  maxContentHeight = null,
  blockId,
  forceShowToolbar = false,
}: ChildrenBlockEditorProps): ReactNode {
  const update = useChildrenBlockUpdate(block.id);
  const editableRef = useRef<EditableRichBlockHandle>(null);
  const isTextBlock = block.type === 'TEXT';
  const textData = isTextBlock ? (block.data as TextBlockData) : null;

  const handleHideModeChange = useCallback(
    (mode: TextHideMode) => {
      if (!isTextBlock || readOnly) return;
      useEditorStore.getState().updateBlock(block.id, (prev) => {
        const data = prev as TextBlockData;
        return { ...data, hideMode: mode } as typeof prev;
      });
    },
    [block.id, isTextBlock, readOnly],
  );

  const handleHiddenByDefaultChange = useCallback(
    (next: boolean) => {
      if (!isTextBlock || readOnly) return;
      useEditorStore.getState().updateBlock(block.id, (prev) => {
        const data = prev as TextBlockData;
        return { ...data, hiddenByDefault: next } as typeof prev;
      });
    },
    [block.id, isTextBlock, readOnly],
  );
  const handleInsertBlank = useCallback(() => {
    if (block.type !== 'TEXT') return;
    const blankId = generateBlankIdForBlock(block as Extract<LessonBlock, { data: { children: BlockChildNode[] } }>);
    const html = `<span data-inline-blank-id="${blankId}" data-answer-id="${blankId}" data-answer-type="TEXT" contenteditable="false" class="inline-blank-pill">Введите ответ...</span>&nbsp;`;
    const inserted = editableRef.current?.insertHtmlAtCursor(html) ?? false;
    // Ensure blanks entry exists even if commit hasn't flushed yet
    // Do it after a tick to let the children's updateBlock finish
    setTimeout(() => {
      const store = useEditorStore.getState();
      const current = store.document.blocks.find((b) => b.id === block.id) as unknown as { data: { blanks?: Record<string, unknown> } } | undefined;
      if (!current?.data.blanks?.[blankId]) {
        store.updateBlankAnswers(block.id, blankId, [], false);
      }
      store.openInlineBlank(block.id, blankId);
    }, 0);
    if (!inserted) {
      // Fallback: directly update via store if no cursor
      const store = useEditorStore.getState();
      store.updateBlankAnswers(block.id, blankId, [], false);
      store.openInlineBlank(block.id, blankId);
    }
  }, [block]);

  // No wrapper chrome: the EditableRichBlock shell IS the editor surface, so
  // its footprint on the canvas equals the idle preview of the same AST.
  return (
    <EditableRichBlock
      ref={editableRef}
      value={block.data.children}
      onChange={update}
      placeholder={placeholder ?? 'Текст…'}
      readOnly={readOnly}
      autoFocus={autoFocus}
      onConvertToMath={onConvertToMath}
      onInsertInlineBlank={block.type === 'TEXT' ? handleInsertBlank : undefined}
      insertionReservations={insertionReservations}
      reservationBlockId={block.id}
      blockId={blockId ?? block.id}
      floatingToolbar={floatingToolbar}
      floatingToolbarViewportSource={floatingToolbarViewportSource}
      maxContentHeight={maxContentHeight}
      hideMode={isTextBlock ? textData?.hideMode : undefined}
      hiddenByDefault={isTextBlock ? textData?.hiddenByDefault : undefined}
      onHideModeChange={isTextBlock && !readOnly ? handleHideModeChange : undefined}
      onHiddenByDefaultChange={isTextBlock && !readOnly ? handleHiddenByDefaultChange : undefined}
      forceShowToolbar={forceShowToolbar}
    />
  );
}