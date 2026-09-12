import { useState, useCallback, useMemo } from 'react';
import type { Exercise } from '../types/Exercise';

export interface ExerciseMultiSelectState {
  selectedIds: Set<number>;
  isSelected: (id: number) => boolean;
  toggle: (id: number) => void;
  toggleAll: (exercises: Exercise[], canDelete: (e: Exercise) => boolean) => void;
  clear: () => void;
  selectedCount: number;
  allPageSelected: boolean;
  somePageSelected: boolean;
}

export function useExerciseMultiSelect(): ExerciseMultiSelectState {
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());

  const isSelected = useCallback((id: number) => selectedIds.has(id), [selectedIds]);

  const toggle = useCallback((id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const toggleAll = useCallback(
    (exercises: Exercise[], canDelete: (e: Exercise) => boolean) => {
      setSelectedIds((prev) => {
        const deletable = exercises.filter(canDelete);
        const allSelected = deletable.length > 0 && deletable.every((e) => prev.has(e.id));

        if (allSelected) {
          const next = new Set(prev);
          for (const e of deletable) {
            next.delete(e.id);
          }
          return next;
        }

        const next = new Set(prev);
        for (const e of deletable) {
          next.add(e.id);
        }
        return next;
      });
    },
    [],
  );

  const clear = useCallback(() => setSelectedIds(new Set()), []);

  const selectedCount = selectedIds.size;

  const allPageSelected = useMemo(() => {
    return selectedCount > 0;
  }, [selectedCount]);

  const somePageSelected = useMemo(() => {
    return selectedCount > 0;
  }, [selectedCount]);

  return {
    selectedIds,
    isSelected,
    toggle,
    toggleAll,
    clear,
    selectedCount,
    allPageSelected,
    somePageSelected,
  };
}
