import type { ReactNode } from 'react';
import { Box, Tooltip, Typography } from '@mui/material';
import type { HeadingBlock, InlineNode } from '../../model/types';
import type { BlockDefinition } from '../../registry/blockRegistry';
import { Title as HeadingIcon } from '@mui/icons-material';
import { createHeadingBlock } from '../../model/adapters';
import { EditableRichBlock } from '../../components/EditableRichBlock';
import { TextColorPicker } from '../../components/TextColorPicker';
import type { TextFormattingToolbarProps } from '../../components/TextFormattingToolbar';
import { useEditorStore } from '../../model/editorStore';
import { InlineNodesView } from '../../components/InlineNodesView';
import { useRetellModeActive, useRetellCanControl } from '../../model/retellModeStore';

/**
 * HEADING block (registered editor + renderer).
 *
 * The document model stays the backend-compatible `{level: 1..6, children:
 * InlineNode[]}` — the canvas UI (HeadingNode) only offers H1/H2/H3, but a
 * persisted H4/H5/H6 must render, edit and round-trip unchanged. The level
 * selector therefore shows H1|H2/H3; a stored level above 3 is displayed as
 * a read-only indicator instead of being auto-downgraded.
 *
 * The heading is a SINGLE line of plain text: the full rich-text toolbar is
 * suppressed, but the editing surface keeps a minimal toolbar with the text
 * color picker (customToolbar). Enter finishes the editing session instead of
 * inserting a line break — the same live-commit pipeline as TEXT (each
 * keystroke → updateBlock → revision → autosave).
 */

/** Levels selectable in the canvas UI (higher levels stay read-only). */
const SELECTABLE_LEVELS: readonly (1 | 2 | 3)[] = [1, 2, 3];

/** Typography scale for display mode — level 4–6 included (backward compat). */
const FONT_SIZES: Record<number, number> = { 1: 28, 2: 24, 3: 20, 4: 18, 5: 16, 6: 15 };

/**
 * Minimal toolbar for the heading editor — only the text color picker.
 * Reuses the canonical mark state / callbacks from EditableRichBlock, so the
 * chosen color goes through textSelection → commit → AST textColor mark.
 */
function HeadingToolbar({
  marks,
  onSetTextColor,
  onClearTextColor,
  onPickerOpenChange,
  onMouseDown,
}: Pick<
  TextFormattingToolbarProps,
  'marks' | 'onSetTextColor' | 'onClearTextColor' | 'onPickerOpenChange' | 'onMouseDown'
>): ReactNode {
  return (
    <Box
      data-formatting-toolbar
      className="nodrag nopan"
      sx={{
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'nowrap',
        gap: 0.25,
        width: '100%',
        boxSizing: 'border-box',
        height: 44,
        px: 1,
        py: 0.5,
        borderBottom: '1px solid',
        borderColor: 'divider',
        overflowX: 'auto',
        overflowY: 'hidden',
        scrollbarWidth: 'none',
        '&::-webkit-scrollbar': { display: 'none' },
      }}
      onMouseDown={(event) => {
        event.preventDefault();
        onMouseDown?.(event);
      }}
    >
      {/* Keep the picker's own mousedown handling from bubbling to the shell. */}
      <Box onMouseDown={(event) => event.stopPropagation()}>
        <TextColorPicker
          color={marks.textColor}
          onChange={onSetTextColor}
          onClear={onClearTextColor}
          onOpenChange={onPickerOpenChange}
          onMouseDown={onMouseDown}
        />
      </Box>
    </Box>
  );
}

export function HeadingBlockEditor({
  block,
  autoFocus = false,
  blockId,
  forceShowToolbar = false,
}: {
  block: HeadingBlock;
  readOnly?: boolean;
  /** Focus the editor on mount (used when the canvas enters editing mode). */
  autoFocus?: boolean;
  blockId?: string;
  forceShowToolbar?: boolean;
}): ReactNode {
  const updateChildren = (next: unknown) => {
    useEditorStore.getState().updateBlock(block.id, () => ({
      level: block.data.level,
      children: next as InlineNode[],
    }));
  };
  const setLevel = (level: 1 | 2 | 3): void => {
    useEditorStore.getState().updateBlock(block.id, () => ({
      level,
      children: block.data.children,
    }));
  };
  const level = block.data.level;
  return (
    <Box
      sx={{ py: 0.25 }}
      onKeyDown={(event) => {
        // Single-line heading: Enter never inserts a line break. On the
        // canvas it ends the editing session (the same exit path as Escape).
        if (event.key !== 'Enter' || event.metaKey || event.ctrlKey) return;
        event.preventDefault();
        event.stopPropagation();
        const store = useEditorStore.getState();
        if (store.focusedBlockId === block.id) store.focusBlock(null);
      }}
    >
      <Box
        role="group"
        aria-label="Уровень заголовка"
        sx={{ display: 'flex', gap: 0.25, mb: 0.5, alignItems: 'center' }}
        onMouseDown={(e) => e.preventDefault()}
      >
        {SELECTABLE_LEVELS.map((selectableLevel) => (
          <Typography
            key={selectableLevel}
            component="button"
            type="button"
            onClick={() => setLevel(selectableLevel)}
            aria-label={`Заголовок уровня ${selectableLevel}`}
            aria-pressed={level === selectableLevel}
            sx={{
              minWidth: 32,
              height: 28,
              px: 0.75,
              border: 1,
              borderColor: level === selectableLevel ? 'primary.main' : 'divider',
              borderRadius: 1,
              bgcolor: level === selectableLevel ? 'action.selected' : 'transparent',
              color: 'text.secondary',
              fontWeight: 700,
              fontSize: selectableLevel === 1 ? 16 : selectableLevel === 2 ? 15 : 14,
              cursor: 'pointer',
              lineHeight: 1,
              fontFamily: 'inherit',
            }}
          >
            H{selectableLevel}
          </Typography>
        ))}
        {level > 3 && (
          <Tooltip title={`Уровень ${level} не редактируется в этой версии редактора — уровень сохранён`}>
            <Typography
              component="span"
              aria-label={`Заголовок уровня ${level} (не редактируется в этой версии)`}
              sx={{
                ml: 0.75,
                px: 0.75,
                height: 28,
                display: 'inline-flex',
                alignItems: 'center',
                borderRadius: 1,
                bgcolor: 'action.hover',
                color: 'text.disabled',
                fontWeight: 700,
                fontSize: 14,
                lineHeight: 1,
              }}
            >
              H{level}
            </Typography>
          </Tooltip>
        )}
      </Box>
      <EditableRichBlock
        inline
        customToolbar={HeadingToolbar}
        autoFocus={autoFocus}
        value={block.data.children}
        onChange={(next) => updateChildren(next)}
        placeholder="Введите заголовок"
        editorFontSize={FONT_SIZES[level]}
        editorFontWeight={700}
        editorLineHeight={1.3}
        blockId={blockId}
        forceShowToolbar={forceShowToolbar}
        floatingToolbar={forceShowToolbar}
      />
    </Box>
  );
}

export function HeadingBlockRenderer({ block }: { block: HeadingBlock }): ReactNode {
  const level = block.data.level;
  const H = ('h' + level) as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
  return (
    <Box
      component={H}
      sx={{
        m: 0,
        fontWeight: 700,
        lineHeight: 1.3,
        fontSize: FONT_SIZES[level],
      }}
    >
      <InlineNodesView nodes={block.data.children} />
    </Box>
  );
}

export const headingBlockDefinition: BlockDefinition<HeadingBlock> = {
  type: 'HEADING',
  label: 'Заголовок',
  description: 'Заголовок для структурирования урока',
  icon: <HeadingIcon fontSize="small" />,
  createDefault: () => createHeadingBlock(),
  render: (block) => <HeadingBlockRenderer block={block} />,
  editor: (props) => <HeadingBlockEditor {...props} block={props.block} />,
};
