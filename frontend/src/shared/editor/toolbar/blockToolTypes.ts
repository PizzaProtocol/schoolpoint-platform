import type { ComponentType } from 'react';

/**
 * Editor context — determines which block tools are available.
 *
 * Each canvas editor declares its context; the toolbar uses it to filter
 * the registry and show only applicable tools.
 */
export type EditorContext = 'LESSON' | 'TASK' | 'EXERCISE' | 'QUESTION';

/**
 * Unified block-tool category taxonomy.
 *
 * Every block in the platform belongs to exactly one category. The category
 * drives grouping in the "Add block" menu and affects nothing else.
 */
export type BlockToolCategory = 'CONTENT' | 'INTERACTIVE' | 'MEDIA' | 'SPECIAL';

/**
 * Canonical block-tool identifier.
 *
 * Every canvas-capable block in any editor has a corresponding literal here.
 * Editors that do not support a particular tool mark it `disabled` in the
 * UI layer; the registry itself never filters.
 */
export type AddBlockTool =
  | 'TEXT'
  | 'HEADING'
  | 'QUOTE'
  | 'IMPORTANT'
  | 'DIVIDER'
  | 'MATH'
  | 'IMAGE'
  | 'AUDIO'
  | 'PDF'
  | 'EPUB'
  | 'STICKY_NOTE'
  | 'YOUTUBE'
  | 'ANSWER_INPUT'
  | 'NEW_QUESTION'
  | 'ACTIVITY_REFERENCE'
  | 'QUESTION_REFERENCE';

/**
 * Single definition of a block tool in the registry.
 *
 * The definition is purely declarative — no React Flow or DOM knowledge.
 */
export interface BlockToolDefinition {
  readonly key: AddBlockTool;
  readonly labelKey: string;
  readonly fallbackLabel: string;
  readonly descriptionKey?: string;
  readonly fallbackDescription?: string;
  readonly icon: ComponentType<{ fontSize?: 'small' | 'inherit' | 'medium'; className?: string }>;
  readonly category: BlockToolCategory;
  /** Editor contexts where this block is available. */
  readonly contexts: readonly EditorContext[];
  /** Keywords and synonyms for fast search (Russian + English). */
  readonly keywords?: readonly string[];
}
