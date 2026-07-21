import { useMemo } from 'react';
import { useCurriculumGradeSubjects } from './useCurriculumGradeSubjects';
import type { CurriculumGradeSubjectLookup } from '../types/question';

export function useGradeSubjectOptions(gradeId: number | null) {
  const { data: subjects = [], ...rest } = useCurriculumGradeSubjects(gradeId);

  const subjectMap = useMemo(() => {
    const map: Record<number, string> = {};
    subjects.forEach((s) => { map[s.id] = s.subjectName; });
    return map;
  }, [subjects]);

  const subjectOptions = subjects.map((s) => ({ value: s.id, label: s.subjectName }));

  return {
    data: subjectOptions,
    subjectMap,
    curriculumBySubjectId: {} as Record<number, CurriculumGradeSubjectLookup>,
    subjects,
    ...rest,
  };
}
