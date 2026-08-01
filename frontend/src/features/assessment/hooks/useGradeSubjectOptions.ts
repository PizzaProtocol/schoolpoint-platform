import { useMemo } from 'react';
import { useSubjectsList } from '../../reference/subjects/hooks/useSubjects';
import type { Subject } from '../../reference/subjects/types/subject';

export function useGradeSubjectOptions(_gradeId: number | null) {
  const { data: page, ...rest } = useSubjectsList({ page: 0, size: 100 });
  const subjects = page?.content ?? [];

  const subjectMap = useMemo(() => {
    const map: Record<number, string> = {};
    subjects.forEach((s) => { map[s.id] = s.name; });
    return map;
  }, [subjects]);

  const subjectOptions = subjects.map((s) => ({ value: s.id, label: s.name }));

  return {
    data: subjectOptions,
    subjectMap,
    curriculumBySubjectId: {} as Record<number, Subject>,
    subjects,
    ...rest,
  };
}
