import { useState, useMemo } from 'react';
import type { ProgramGradeStructure } from '../../../types/Program';

/**
 * Выбор класса программы.
 *
 * Модель выбора — производная от актуального списка `grades`, а не от
 * порядка первого рендера. В состоянии хранится только явный выбор
 * пользователя; если он отсутствует либо указывает на несуществующий класс,
 * автоматически выбирается первый класс из списка.
 *
 * Инварианты:
 * - `grades` непустой и выбор отсутствует/устарел → первый класс выбран;
 * - выбранный класс удалён → автоматически выбирается первый существующий;
 * - `grades` пуст → `selectedGrade === null`;
 * - refetch структуры не меняет выбор, пока выбранный класс существует;
 * - ручной выбор пользователя не сбрасывается.
 */
export function useSelectedGrade(grades: ProgramGradeStructure[]) {
  const sortedGrades = useMemo(
    () => [...grades].sort((a, b) => a.gradeLevel - b.gradeLevel),
    [grades],
  );

  const [userSelectedGradeLevelId, setUserSelectedGradeLevelId] = useState<number | null>(null);

  const selectedGradeLevelId =
    userSelectedGradeLevelId != null &&
    sortedGrades.some((g) => g.gradeLevelId === userSelectedGradeLevelId)
      ? userSelectedGradeLevelId
      : (sortedGrades[0]?.gradeLevelId ?? null);

  const selectedGrade = useMemo(
    () => sortedGrades.find((g) => g.gradeLevelId === selectedGradeLevelId) ?? null,
    [sortedGrades, selectedGradeLevelId],
  );

  console.log('[useSelectedGrade]', {
    gradesCount: grades.length,
    sortedGradeIds: sortedGrades.map((g) => g.gradeLevelId),
    userSelectedGradeLevelId,
    selectedGradeLevelId,
    selectedGradeId: selectedGrade?.gradeLevelId ?? null,
  });

  return {
    sortedGrades,
    selectedGradeLevelId,
    selectedGrade,
    setSelectedGradeLevelId: setUserSelectedGradeLevelId,
  };
}
