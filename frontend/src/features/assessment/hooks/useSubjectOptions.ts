import { useMemo } from 'react';
import { useSubjectsList } from '../../reference/subjects/hooks/useSubjects';

export function useSubjectOptions() {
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
    ...rest,
  };
}
