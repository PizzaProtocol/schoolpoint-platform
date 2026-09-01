import { describe, it, expect } from 'vitest';
import { matchRoutes } from 'react-router-dom';
import { CONTENT_ROUTE_SEGMENTS } from './routes';

/**
 * Каноническая маршрутизация Content Studio (зеркало ContentStudioRoutes.tsx):
 * структура route-дерева повторяет реальные объекты, чтобы зафиксировать,
 * что сущности разрешаются именно в свои страницы:
 *
 *   /content/topics                          → TopicsListPage
 *   /content/topics/:topicId                 → TopicDetailPage
 *   /content/topics/:topicId/lessons         → TopicLessonsPage
 *   /content/topics/:topicId/lessons/:id     → LessonDetailPage (canonical route урока)
 *   /content/topics/:topicId/lessons/:id/edit → LessonEditorPage (единственный редактор)
 *   /content/exercises                       → ExercisesPage
 *   /content/exercises/new                   → ExerciseEditorPage (CREATE)
 *   /content/exercises/:id/edit              → ExerciseEditorPage (EDIT)
 *
 * Регресс-защита:
 * - клик по уроку в списке никогда не резолвится в раздел «Темы»
 * - /content/exercises/new НЕ резолвится в exerciseEdit (должен匹配 exercisesNew)
 */

/** Маркеры элементов — только для проверки резолвинга, не сами страницы. */
const MARKERS = {
  layout: 'content-studio-layout',
  dashboard: 'dashboard',
  topics: 'topics-list',
  topicsNew: 'topics-new',
  topicDetail: 'topic-detail',
  lessonDetail: 'lesson-detail',
  lessonsByTopic: 'topic-lessons',
  lessonEdit: 'lesson-editor',
  lessons: 'lessons',
  lessonsNew: 'lessons-new',
  exercises: 'exercises',
  exercisesNew: 'exercises-new',
  exerciseEdit: 'exercise-edit',
  tests: 'tests',
  testsNew: 'tests-new',
  scenarios: 'scenarios',
  scenariosNew: 'scenarios-new',
  suggestions: 'suggestions',
  drafts: 'drafts',
  history: 'history',
} as const;

const contentRootRoutes = [
  {
    element: MARKERS.layout,
    children: [
      { index: true, element: MARKERS.dashboard },
      { path: 'topics', element: MARKERS.topics },
      { path: CONTENT_ROUTE_SEGMENTS.topicsNew, element: MARKERS.topicsNew },
      { path: CONTENT_ROUTE_SEGMENTS.topicsDetail, element: MARKERS.topicDetail },
      { path: CONTENT_ROUTE_SEGMENTS.lessonDetail, element: MARKERS.lessonDetail },
      { path: CONTENT_ROUTE_SEGMENTS.lessonsByTopic, element: MARKERS.lessonsByTopic },
      { path: CONTENT_ROUTE_SEGMENTS.lessons, element: MARKERS.lessons },
      { path: CONTENT_ROUTE_SEGMENTS.lessonsNew, element: MARKERS.lessonsNew },
      { path: CONTENT_ROUTE_SEGMENTS.exercises, element: MARKERS.exercises },
      { path: CONTENT_ROUTE_SEGMENTS.exercisesNew, element: MARKERS.exercisesNew },
      { path: CONTENT_ROUTE_SEGMENTS.exerciseEdit, element: MARKERS.exerciseEdit },
      { path: CONTENT_ROUTE_SEGMENTS.tests, element: MARKERS.tests },
      { path: CONTENT_ROUTE_SEGMENTS.testsNew, element: MARKERS.testsNew },
      { path: CONTENT_ROUTE_SEGMENTS.scenarios, element: MARKERS.scenarios },
      { path: CONTENT_ROUTE_SEGMENTS.scenariosNew, element: MARKERS.scenariosNew },
      { path: CONTENT_ROUTE_SEGMENTS.suggestions, element: MARKERS.suggestions },
      { path: CONTENT_ROUTE_SEGMENTS.drafts, element: MARKERS.drafts },
      { path: CONTENT_ROUTE_SEGMENTS.history, element: MARKERS.history },
    ],
  },
  {
    path: CONTENT_ROUTE_SEGMENTS.lessonEdit,
    element: MARKERS.lessonEdit,
  },
] as const;

/**
 * Корень, повторяющий AppRouter route `content/*` — внутри него живут
 * относительные пути ContentStudioRoutes.
 */
const appContentRoutes = [
  {
    path: 'content/*',
    children: contentRootRoutes,
  },
];

function resolveLeaf(path: string): string | null {
  const matches = matchRoutes(appContentRoutes as never, path);
  if (matches == null || matches.length === 0) return null;
  return matches[matches.length - 1].route.element as string;
}

function resolveChain(path: string): string[] {
  const matches = matchRoutes(appContentRoutes as never, path);
  if (matches == null) return [];
  return matches
    .map((m) => m.route.element as string | undefined)
    .filter((el): el is string => el != null);
}

describe('Content Studio canonical routing (зеркало ContentStudioRoutes)', () => {
  it('list topics: /content/topics → TopicsListPage', () => {
    expect(resolveLeaf('/content/topics')).toBe(MARKERS.topics);
  });

  it('topic detail: /content/topics/307 → TopicDetailPage', () => {
    expect(resolveLeaf('/content/topics/307')).toBe(MARKERS.topicDetail);
  });

  it('topic lessons: /content/topics/307/lessons → TopicLessonsPage', () => {
    expect(resolveChain('/content/topics/307/lessons')).toEqual([MARKERS.layout, MARKERS.lessonsByTopic]);
  });

  it('lesson: /content/topics/307/lessons/42 → LessonDetailPage (canonical route урока)', () => {
    expect(resolveChain('/content/topics/307/lessons/42')).toEqual([MARKERS.layout, MARKERS.lessonDetail]);
  });

  it('lesson никогда не резолвится в раздел Темы (/content/topics)', () => {
    expect(resolveLeaf('/content/topics/307/lessons/42')).not.toBe(MARKERS.topics);
  });

  it('lesson editor: /content/topics/307/lessons/42/edit → LessonEditorPage', () => {
    expect(resolveLeaf('/content/topics/307/lessons/42/edit')).toBe(MARKERS.lessonEdit);
  });

  it('editor не существует в двух экземплярах — единственный route /edit', () => {
    const matches = matchRoutes(appContentRoutes as never, '/content/topics/307/lessons/42/edit');
    const editors = matches?.filter((m) => m.route.element === MARKERS.lessonEdit) ?? [];
    expect(editors).toHaveLength(1);
  });

  // ── Exercise routing ──────────────────────────────────────────────────────

  it('exercises list: /content/exercises → ExercisesPage', () => {
    expect(resolveLeaf('/content/exercises')).toBe(MARKERS.exercises);
  });

  it('exercise create: /content/exercises/new → ExerciseEditorPage (CREATE mode, inside layout)', () => {
    expect(resolveChain('/content/exercises/new')).toEqual([MARKERS.layout, MARKERS.exercisesNew]);
  });

  it('exercise edit: /content/exercises/42/edit → ExerciseEditorPage (EDIT mode, inside layout)', () => {
    expect(resolveChain('/content/exercises/42/edit')).toEqual([MARKERS.layout, MARKERS.exerciseEdit]);
  });

  it('/content/exercises/new НЕ резолвится в exerciseEdit — статический маршрут먼ьше динамического', () => {
    const matches = matchRoutes(appContentRoutes as never, '/content/exercises/new');
    const exerciseEditMatches = matches?.filter((m) => m.route.element === MARKERS.exerciseEdit) ?? [];
    expect(exerciseEditMatches).toHaveLength(0);
  });

  it('exerciseEdit существует в одном экземпляре', () => {
    const matches = matchRoutes(appContentRoutes as never, '/content/exercises/42/edit');
    const editors = matches?.filter((m) => m.route.element === MARKERS.exerciseEdit) ?? [];
    expect(editors).toHaveLength(1);
  });
});