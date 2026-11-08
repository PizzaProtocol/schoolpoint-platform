import React, { useRef, useCallback, useEffect } from 'react';
import { useEditorStore } from '../../model/editorStore';
import type { StickyNoteBlock } from '../../model/types';
import { STICKY_NOTE_MAX_TEXT_LENGTH } from '../../model/constants';

/**
 * Inline editor component for sticky note text.
 *
 * Key features:
 * - Prevents React Flow drag/pan conflicts via `.nodrag .nopan` classes
 * - Stops pointer/mouse event propagation in capture phase
 * - Renders a <textarea> with block typography styling
 * - Integrates with useEditorStore for focus management
 * - Limits text to 5000 characters
 * - Supports line breaks and space preservation
 * - Escape key handled locally on textarea (no global document listener)
 */
export const StickyNoteEditor: React.FC<{
  block: StickyNoteBlock;
  onSave: (text: string) => void;
  onExit: () => void;
}> = ({ block, onSave, onExit }) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const focusedBlockId = useEditorStore((state) => state.focusedBlockId);
  const isFocused = focusedBlockId === block.id;

  useEffect(() => {
    if (!isFocused) return;
    const focusTimer = window.setTimeout(() => textareaRef.current?.focus(), 0);
    return () => window.clearTimeout(focusTimer);
  }, [isFocused]);

  // Handle text change - limit to STICKY_NOTE_MAX_TEXT_LENGTH chars
  const handleTextChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    let value = e.target.value;
    if (value.length > STICKY_NOTE_MAX_TEXT_LENGTH) {
      value = value.slice(0, STICKY_NOTE_MAX_TEXT_LENGTH);
      e.target.value = value;
    }
    onSave(value);
  }, [onSave]);

  if (!isFocused) {
    return null;
  }

  return (
    <textarea
      ref={textareaRef}
      data-block-id={block.id}
      data-canvas-block="sticky_note"
      className="nodrag nopan"
      onPointerDownCapture={(e) => e.stopPropagation()}
      onMouseDownCapture={(e) => e.stopPropagation()}
      value={block.data.text ?? ''}
      onChange={handleTextChange}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onExit();
          e.currentTarget.blur();
        }
      }}
      style={{
        width: '100%',
        height: '100%',
        background: 'transparent',
        border: 'none',
        outline: 'none',
        resize: 'none',
        boxSizing: 'border-box',
        padding: 0,
        margin: 0,
        color: '#1F2937',
        fontSize: `${block.data.fontSize}px`,
        fontWeight: block.data.fontWeight === 'BOLD' ? 700 : 400,
        textAlign: block.data.textAlign.toLowerCase() as 'left' | 'center' | 'right',
        lineHeight: 1.4,
        fontFamily: 'inherit',
      }}
      placeholder="Заметка..."
      aria-label="Заметка"
      aria-multiline="true"
    />
  );
};
