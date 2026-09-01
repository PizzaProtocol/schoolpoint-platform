import type { AddBlockTool } from '../../../shared/editor/toolbar/blockToolTypes';

/**
 * Maps a shared `AddBlockTool` identifier to the task editor's internal
 * block type.  Tools not supported by the task editor return `null`.
 */
export type TaskBlockType = 'TEXT' | 'ANSWER_INPUT' | 'NEW_QUESTION';

export function addBlockToolToTaskType(tool: AddBlockTool): TaskBlockType | null {
  switch (tool) {
    case 'TEXT':
      return 'TEXT';
    case 'ANSWER_INPUT':
      return 'ANSWER_INPUT';
    case 'NEW_QUESTION':
      return 'NEW_QUESTION';
    default:
      return null;
  }
}
