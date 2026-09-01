/**
 * @module topicLifecycle
 *
 * Topic status state machine — defines allowed transitions and context-specific
 * UI hints. This is the **single source of truth** for what transitions are
 * permitted between topic statuses.
 *
 * ## Transition Contract
 *
 * ```text
 *         ┌─────────── Publish ──────────► PUBLISHED
 *         │                                 │
 *       DRAFT                           Archive
 *         │                                 │
 *         ├── Archive ──► ARCHIVED ◄────────┘
 *         │                    │
 *         └───── Restore ─────┘ (STRICTLY to DRAFT!)
 * ```
 *
 * - **DRAFT → PUBLISHED**: publish (requires validation checks to pass).
 * - **DRAFT → ARCHIVED**: archive an irrelevant draft.
 * - **PUBLISHED → ARCHIVED**: archive a published topic.
 * - **ARCHIVED → DRAFT**: restore (never directly to PUBLISHED — the
 *   restored topic must be reviewed before re-publishing).
 * - All other transitions are **forbidden**.
 */

import type { TopicStatus } from './types/Topic';

// ---------------------------------------------------------------------------
// Transition Map
// ---------------------------------------------------------------------------

/**
 * Allowed target statuses for each source status.
 * Append-only: new transitions may be added, existing ones must not be removed
 * without a data migration plan.
 */
export const TOPIC_STATUS_TRANSITIONS = {
  DRAFT: ['PUBLISHED', 'ARCHIVED'],
  PUBLISHED: ['ARCHIVED'],
  ARCHIVED: ['DRAFT'],
} as const satisfies Record<TopicStatus, readonly TopicStatus[]>;

// ---------------------------------------------------------------------------
// Query Helpers
// ---------------------------------------------------------------------------

/**
 * Returns the list of statuses that `from` can transition to.
 */
export function getAvailableTransitions(from: TopicStatus): readonly TopicStatus[] {
  return TOPIC_STATUS_TRANSITIONS[from];
}

/**
 * Runtime check whether a specific transition is allowed.
 */
export function canTransitionTopic(from: TopicStatus, to: TopicStatus): boolean {
  return (TOPIC_STATUS_TRANSITIONS[from] as readonly TopicStatus[]).includes(to);
}

// ---------------------------------------------------------------------------
// UI Metadata per Status
// ---------------------------------------------------------------------------

export interface TopicStatusMeta {
  /** Human-readable badge label. */
  readonly badgeLabel: string;
  /** MUI Chip color for the status badge. */
  readonly badgeColor: 'warning' | 'success' | 'default';
  /** Descriptive text shown in the header for this status. */
  readonly description: string;
}

/**
 * Static metadata for each topic status — used by UI components to render
 * badges and explanatory text without switch/case logic.
 */
export const TOPIC_STATUS_META: Record<TopicStatus, TopicStatusMeta> = {
  DRAFT: {
    badgeLabel: 'Черновик',
    badgeColor: 'warning',
    description: 'Рабочая версия, ещё не опубликованная.',
  },
  PUBLISHED: {
    badgeLabel: 'Опубликована',
    badgeColor: 'success',
    description: 'Доступна ученикам. Изменения публикуются отдельно.',
  },
  ARCHIVED: {
    badgeLabel: 'В архиве',
    badgeColor: 'default',
    description: 'Контент в архиве. Для редактирования или публикации восстановите тему в черновик.',
  },
};
