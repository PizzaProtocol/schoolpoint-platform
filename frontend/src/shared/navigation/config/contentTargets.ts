import type { NavTargetEntry } from './types';

/**
 * Content workspace targets.
 *
 * Keys mirror the backend {@code NavigationTarget} screen codes returned in
 * the navigation tree (the backend contract); values resolve to frontend
 * routes via {@code WORKSPACE_PREFIX_MAP}.
 */
export const contentTargets = {
  CONTENT_DASHBOARD: { suffix: '', workspaces: ['content'] as const },
  TOPICS: { suffix: '/topics', workspaces: ['content'] as const },
  LESSONS: { suffix: '/lessons', workspaces: ['content'] as const },
  EXERCISES: { suffix: '/exercises', workspaces: ['content'] as const },
  TOPIC_PROPOSALS: { suffix: '/suggestions', workspaces: ['content'] as const },
  SCENARIOS: { suffix: '/scenarios', workspaces: ['content'] as const },
} as const satisfies Record<string, NavTargetEntry>;
