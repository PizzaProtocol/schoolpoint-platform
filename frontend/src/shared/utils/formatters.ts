/**
 * Единые форматы отображения платформы (время, количество, метаданные).
 * <p>
 * Используются во всех списках Content Studio, чтобы один и тот же параметр
 * (часы, уроки) отображался одинаково для любого типа контента.
 */

/** Русские формы множественного числа: 1 урок, 2 урока, 5 уроков. */
export function pluralRu(n: number, one: string, few: string, many: string): string {
  if (!Number.isInteger(n)) return few;
  const mod10 = Math.abs(n) % 10;
  const mod100 = Math.abs(n) % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

/** Оценочное время в читаемом виде: «1 час», «4 часа», «12 часов». */
export function formatAcademicHours(n: number): string {
  return `${n} ${pluralRu(n, 'час', 'часа', 'часов')}`;
}

/** Количество уроков: «1 урок», «3 урока», «10 уроков». */
export function formatLessonsCount(n: number): string {
  return `${n} ${pluralRu(n, 'урок', 'урока', 'уроков')}`;
}

/** Количество упражнений: «1 упражнение», «3 упражнения», «10 упражнений». */
export function formatExercisesCount(n: number): string {
  return `${n} ${pluralRu(n, 'упражнение', 'упражнения', 'упражнений')}`;
}

/**
 * Собирает метаданные в одну строку через « • ».
 * Пустые части пропускаются; если нет ни одной — вернёт null.
 */
export function joinMeta(...parts: Array<string | null | undefined>): string | null {
  const joined = parts.filter((p): p is string => Boolean(p)).join(' • ');
  return joined.length > 0 ? joined : null;
}