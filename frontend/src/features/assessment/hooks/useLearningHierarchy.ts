import { useMemo } from 'react';
import { useProgramsList } from '../../../features/reference/programs/hooks/usePrograms';
import { useCurricula } from './useCurricula';
import { useTopics } from './useTopics';
import { useLessons } from './useLessons';
import type { LearningContext } from '../types/learningContext';

export function useLearningHierarchy(context: LearningContext) {
  const programs = useProgramsList({ page: 0, size: 100 });
  const curricula = useCurricula(context.programId ?? null);
  const topics = useTopics(context.curriculumId ?? null);
  const lessons = useLessons(context.topicId ?? null);

  const data = useMemo(
    () => ({
      programs,
      curricula,
      topics,
      lessons,
    }),
    [programs, curricula, topics, lessons],
  );

  const hierarchyLoading =
    (programs.isLoading && context.programId !== undefined) ||
    (curricula.isLoading && context.curriculumId !== undefined) ||
    (topics.isLoading && context.topicId !== undefined) ||
    (lessons.isLoading && context.lessonId !== undefined);

  const hierarchyErrors = useMemo(
    () =>
      [
        context.programId !== undefined ? programs.error : null,
        context.curriculumId !== undefined ? curricula.error : null,
        context.topicId !== undefined ? topics.error : null,
        context.lessonId !== undefined ? lessons.error : null,
      ].filter(Boolean),
    [
      context,
      programs.error,
      curricula.error,
      topics.error,
      lessons.error,
    ],
  );

  return { data, hierarchyLoading, hierarchyErrors };
}
