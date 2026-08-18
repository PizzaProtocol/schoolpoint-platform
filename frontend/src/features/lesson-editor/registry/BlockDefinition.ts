import type { ComponentType, ReactNode } from 'react';
import type { LessonBlock } from '../model/types';

export interface BlockEditorProps<TBlock extends LessonBlock = LessonBlock> {
  block: TBlock;
  readOnly?: boolean;
}

/**
 * Frontend block definition — the extension point for new block types.
 * Register a definition via `defineBlock`; the editor (palette, canvas,
 * renderer, autosave validation) consumes the registry, never a giant switch.
 */
export interface BlockDefinition<TBlock extends LessonBlock = LessonBlock> {
  type: TBlock['type'];
  label: string;
  /** Short helper text for palette/slash menu. */
  description?: string;
  icon: ReactNode;
  /** Factory used by the canvas/palette to insert a fresh block. */
  createDefault: () => TBlock;
  /** Editor-independent renderer (used by LessonDocumentRenderer + preview). */
  render(block: TBlock): ReactNode;
  /** Editing component; absent for non-editable blocks (DIVIDER). */
  editor?: ComponentType<BlockEditorProps<TBlock>>;
}