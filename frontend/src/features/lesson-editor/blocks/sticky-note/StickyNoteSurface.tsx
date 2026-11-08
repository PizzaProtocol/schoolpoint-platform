import { StickyNoteRenderer } from './StickyNoteRenderer';
import { StickyNoteEditor } from './StickyNoteEditor';
import { useEditorFocusedBlockId, useEditorReadOnly, useEditorStore } from '../../model/editorStore';
import type { StickyNoteBlock } from '../../model/types';
import { STICKY_NOTE_MAX_TEXT_LENGTH, STICKY_NOTE_COLORS } from '../../model/constants';

export const StickyNoteSurface = ({ block }: { block: StickyNoteBlock }) => {
  const isFocused = useEditorFocusedBlockId() === block.id;
  const readOnly = useEditorReadOnly();
  const isEditing = isFocused && !readOnly;

  if (isEditing) {
    return (
      <div
        style={{
          width: `${block.data.width}px`,
          height: `${block.data.height}px`,
          position: 'relative',
          borderRadius: '8px',
          padding: '14px',
          overflow: 'hidden',
          backgroundColor: STICKY_NOTE_COLORS[block.data.color]?.hex ?? STICKY_NOTE_COLORS.SUNSHINE.hex,
          color: '#1F2937',
          boxSizing: 'border-box',
        }}
      >
        <StickyNoteEditor
          block={block}
          onSave={(text) =>
            useEditorStore.getState().updateBlockData(block.id, {
              ...block.data,
              text: text.slice(0, STICKY_NOTE_MAX_TEXT_LENGTH),
            })
          }
          onExit={() => useEditorStore.getState().focusBlock(null)}
        />
      </div>
    );
  }

  return <StickyNoteRenderer block={block} />;
};