import { useMemo } from 'react';
import { useProgramsList } from '../../../features/reference/programs/hooks/usePrograms';
import { useCurricula } from './useCurricula';
import { useCurriculumGrades } from './useCurriculumGrades';
import { useCurriculumGradeSubjects } from './useCurriculumGradeSubjects';
import { useTopics } from './useTopics';
import { useSections } from './useSections';
import { useLessons } from './useLessons';
import type { LearningContext } from '../types/learningContext';

export function useLearningHierarchy(context: LearningContext) {
  const programs = useProgramsList({ page: 0, size: 100 });
  const curricula = useCurricula(context.programId ?? null);
  const curriculumGrades = useCurriculumGrades(context.curriculumId ?? null);
  const curriculumGradeSubjects = useCurriculumGradeSubjects(context.curriculumGradeId ?? null);
  const topics = useTopics(context.curriculumGradeSubjectId ?? null);
  const sections = useSections(context.topicId ?? null);
  const lessons = useLessons(context.sectionId ?? null);

  const data = useMemo(
    () => ({
      programs,
      curricula,
      curriculumGrades,
      curriculumGradeSubjects,
      topics,
      sections,
      lessons,
    }),
    [programs, curricula, curriculumGrades, curriculumGradeSubjects, topics, sections, lessons],
  );

  const hierarchyLoading =
    (programs.isLoading && context.programId !== undefined) ||
    (curricula.isLoading && context.curriculumId !== undefined) ||
    (curriculumGrades.isLoading && context.curriculumGradeId !== undefined) ||
    (curriculumGradeSubjects.isLoading && context.curriculumGradeSubjectId !== undefined) ||
    (topics.isLoading && context.topicId !== undefined) ||
    (sections.isLoading && context.sectionId !== undefined) ||
    (lessons.isLoading && context.lessonId !== undefined);

  const hierarchyErrors = useMemo(
    () =>
      [
        context.programId !== undefined ? programs.error : null,
        context.curriculumId !== undefined ? curricula.error : null,
        context.curriculumGradeId !== undefined ? curriculumGrades.error : null,
        context.curriculumGradeSubjectId !== undefined ? curriculumGradeSubjects.error : null,
        context.topicId !== undefined ? topics.error : null,
        context.sectionId !== undefined ? sections.error : null,
        context.lessonId !== undefined ? lessons.error : null,
      ].filter(Boolean),
    [
      context,
      programs.error,
      curricula.error,
      curriculumGrades.error,
      curriculumGradeSubjects.error,
      topics.error,
      sections.error,
      lessons.error,
    ],
  );

  return { data, hierarchyLoading, hierarchyErrors };
}
