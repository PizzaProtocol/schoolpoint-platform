import type { AddBlockTool } from '../../../shared/editor/toolbar/blockToolTypes';
import type { LessonBlockType } from '../../lesson-editor/model/types';

/**
 * Maps a shared `AddBlockTool` identifier to the lesson editor's
 * `LessonBlockType` union.  Tools not supported by the lesson editor return
 * `null` — the caller should ignore them.
 */
export function addBlockToolToLessonType(tool: AddBlockTool): LessonBlockType | null {
  switch (tool) {
    case 'TEXT':
      return 'TEXT';
    case 'HEADING':
      return 'HEADING';
    case 'QUOTE':
      return 'QUOTE';
    case 'IMPORTANT':
      return 'CALLOUT';
    case 'DIVIDER':
      return 'DIVIDER';
    case 'MATH':
      return 'MATH';
    case 'IMAGE':
      return 'IMAGE';
    case 'AUDIO':
      return 'AUDIO';
    case 'PDF':
      return 'PDF';
    case 'EPUB':
      return 'EPUB';
    case 'STICKY_NOTE':
      return 'STICKY_NOTE';
    case 'YOUTUBE':
      return 'YOUTUBE';
    case 'QUESTION_REFERENCE':
      return 'QUESTION_REFERENCE';
    // Not yet mapped to lesson blocks
    case 'ANSWER_INPUT':
    case 'NEW_QUESTION':
      return null;
    default:
      return null;
  }
}
