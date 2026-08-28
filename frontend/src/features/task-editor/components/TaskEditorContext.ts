import { createContext, useContext } from 'react';

export interface TaskEditorContextValue {
  lessonId: number;
  topicId: number;
  activityId: number;
  questionId: string | null;
  readOnly: boolean;
  previewMode: boolean;
  setPreviewMode: (v: boolean) => void;
}

export const TaskEditorContext = createContext<TaskEditorContextValue | null>(null);

export function useTaskEditorContext(): TaskEditorContextValue {
  const ctx = useContext(TaskEditorContext);
  if (ctx == null) throw new Error('useTaskEditorContext must be used within TaskEditorContext');
  return ctx;
}
