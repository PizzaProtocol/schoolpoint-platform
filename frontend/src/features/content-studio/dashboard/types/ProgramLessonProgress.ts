/**
 * Минимальная проекция ProgramResponse, необходимая Dashboard
 * для агрегатов наполнения уроками. Backend считает эти значения
 * с учётом targetLessonsCount и defaultLessonsPerTopic пользователя.
 */
export interface ProgramLessonProgress {
  id: number;
  title: string;
  lessonsActualTotal: number;
  lessonsPlannedTotal: number;
}
