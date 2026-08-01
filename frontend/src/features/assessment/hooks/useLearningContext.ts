import { useState, useCallback } from 'react';
import type { LearningContext } from '../types/learningContext';

export function useLearningContext() {
  const [context, setContext] = useState<LearningContext>({});

  const setProgram = useCallback((id: number) => {
    setContext({ programId: id });
  }, []);

  const setCurriculum = useCallback((id: number) => {
    setContext((prev) => ({
      ...prev,
      curriculumId: id,
      topicId: undefined,
      lessonId: undefined,
    }));
  }, []);

  const setTopic = useCallback((id: number) => {
    setContext((prev) => ({
      ...prev,
      topicId: id,
      lessonId: undefined,
    }));
  }, []);

  const setLesson = useCallback((id: number) => {
    setContext((prev) => ({
      ...prev,
      lessonId: id,
    }));
  }, []);

  const clearContext = useCallback(() => {
    setContext({});
  }, []);

  return {
    context,
    setProgram,
    setCurriculum,
    setTopic,
    setLesson,
    clearContext,
  };
}
