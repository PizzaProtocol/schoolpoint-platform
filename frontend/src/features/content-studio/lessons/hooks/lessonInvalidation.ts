import type { QueryClient } from '@tanstack/react-query';

/**
 * Создание/редактирование/удаление/перемещение/архивация/восстановление урока
 * меняет агрегаты уроков ({@code lessonsActualTotal}, {@code topic.lessonCount})
 * у предмета, программы, тем и Dashboard, поэтому инвалидируем все источники.
 *
 * Уроки в статусе ARCHIVED не учитываются в агрегатах (учитываются DRAFT и PUBLISHED),
 * поэтому archive/restore также должны обновлять эти запросы.
 */
export function invalidateLessonAggregateQueries(queryClient: QueryClient): void {
  queryClient.invalidateQueries({ queryKey: ['content', 'programs'] });
  queryClient.invalidateQueries({ queryKey: ['content', 'program-grade-subjects'] });
  queryClient.invalidateQueries({ queryKey: ['content', 'dashboard'] });
  // topic.lessonCount меняется при создании/удалении/архивации/восстановлении урока.
  queryClient.invalidateQueries({ queryKey: ['content', 'topics'] });
}
