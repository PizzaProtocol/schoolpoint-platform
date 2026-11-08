import StickyNote2OutlinedIcon from '@mui/icons-material/StickyNote2Outlined';
import type { StickyNoteBlock } from '../../model/types';
import type { BlockDefinition } from '../../registry/blockRegistry';
import { createStickyNoteBlock } from '../../model/adapters';
import { StickyNoteRenderer } from './StickyNoteRenderer';

/**
 * STICKY_NOTE — visual representation via StickyNoteRenderer (FE-2).
 *
 * The renderer is read-only (no editing, no resize handles, no toolbars) —
 * those remain scoped to later tasks (FE-3 editor, FE-4 resize).
 */
export const stickyNoteBlockDefinition: BlockDefinition<StickyNoteBlock> = {
  type: 'STICKY_NOTE',
  label: 'Стикер',
  description: 'Заметка на холсте с текстом и цветом',
  icon: <StickyNote2OutlinedIcon fontSize="small" />,
  createDefault: () => createStickyNoteBlock(),
  render: (block) => <StickyNoteRenderer block={block} />,
  editor: undefined,
};
