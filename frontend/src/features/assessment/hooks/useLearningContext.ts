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
      curriculumGradeId: undefined,
      curriculumGradeSubjectId: undefined,
      topicId: undefined,
      sectionId: undefined,
      lessonId: undefined,
    }));
  }, []);

  const setCurriculumGrade = useCallback((id: number) => {
    setContext((prev) => ({
      ...prev,
      curriculumGradeId: id,
      curriculumGradeSubjectId: undefined,
      topicId: undefined,
      sectionId: undefined,
      lessonId: undefined,
    }));
  }, []);

  const setCurriculumGradeSubject = useCallback((id: number) => {
    setContext((prev) => ({
      ...prev,
      curriculumGradeSubjectId: id,
      topicId: undefined,
      sectionId: undefined,
      lessonId: undefined,
    }));
  }, []);

  const setTopic = useCallback((id: number) => {
    setContext((prev) => ({
      ...prev,
      topicId: id,
      sectionId: undefined,
      lessonId: undefined,
    }));
  }, []);

  const setSection = useCallback((id: number) => {
    setContext((prev) => ({
      ...prev,
      sectionId: id,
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
    setCurriculumGrade,
    setCurriculumGradeSubject,
    setTopic,
    setSection,
    setLesson,
    clearContext,
  };
}
