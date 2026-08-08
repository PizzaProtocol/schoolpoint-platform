/**
 * Показывать ли оценку времени темы: только при реальном наполнении
 * (хотя бы один урок и хотя бы одно упражнение). Пустая тема-контейнер
 * не отображает «≈ N часов».
 */
export function topicHasContent(topic: {
  lessonCount?: number | null;
  activityCount?: number | null;
}): boolean {
  return (topic.lessonCount ?? 0) > 0 && (topic.activityCount ?? 0) > 0;
}
