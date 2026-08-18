import { createContext, useContext } from 'react';

/**
 * Environment for the lesson editor: lesson/topic identifiers and derived
 * permission/readonly flags that UI components need without coupling to
 * routing or the permission store.
 */
export interface LessonEditorContextValue {
  topicId: number;
  lessonId: number;
  lessonTitle: string;
  readOnly: boolean;
  disabled: boolean;
  canEdit: boolean;
  canPublish: boolean;
  canArchive: boolean;
  canRestore: boolean;
  canUnpublish: boolean;
}

export const LessonEditorContext = createContext<LessonEditorContextValue | null>(null);

export function useLessonEditorContext(): LessonEditorContextValue {
  const ctx = useContext(LessonEditorContext);
  if (!ctx) {
    throw new Error('useLessonEditorContext must be used inside LessonEditorContext provider');
  }
  return ctx;
}