import type { LessonDraftResponse } from '../lessons/types/LessonDraftResponse';
import type { LessonReadinessSummary } from '../lessons/types/LessonReadiness';

export const UNTITLED_LESSON_LABEL = 'Без названия';
export const STALE_DRAFT_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

export function lessonDisplayTitle(title: string | null | undefined): string {
  const trimmed = title?.trim();
  return trimmed ? trimmed : UNTITLED_LESSON_LABEL;
}

function safeCount(v: number | null | undefined): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
}

function summaryNeedsAttention(s: LessonReadinessSummary | null | undefined): boolean {
  if (s == null) return false;
  const required = safeCount(s.required);
  const actual = safeCount(s.actual);
  return s.systemReady === false || actual < required || s.authorReady === false;
}

/**
 * Урок требует внимания (конкретного действия):
 * - системная неготовность (systemReady === false);
 * - не хватает вопросов (actual < required);
 * - не подтверждён автором (authorReady === false).
 * Это приоритетный блок; такие уроки исключаются из «Продолжить работу».
 */
function isLessonDraftResponse(
  value: LessonDraftResponse | LessonReadinessSummary,
): value is LessonDraftResponse {
  return 'status' in value && 'topicId' in value;
}

export function needsLessonAttention(lesson: LessonDraftResponse): boolean;
export function needsLessonAttention(summary: LessonReadinessSummary | null | undefined): boolean;
export function needsLessonAttention(
  value: LessonDraftResponse | LessonReadinessSummary | null | undefined,
): boolean {
  if (value == null) return false;
  const summary = isLessonDraftResponse(value) ? value.readinessSummary : value;
  return summaryNeedsAttention(summary);
}

/** Совместимый вариант для готовой readiness-сводки. */
export function needsLessonAttentionSummary(
  summary: LessonReadinessSummary | null | undefined,
): boolean {
  return summaryNeedsAttention(summary);
}

export function isContinueWorkingLesson(lesson: LessonDraftResponse): boolean {
  return lesson.status === 'DRAFT' || lesson.readinessSummary?.authorReady === false;
}

/** Системная проблема: не готово по системе или не хватает вопросов. */
export function hasSystemIssue(lesson: LessonDraftResponse): boolean {
  const s = lesson.readinessSummary;
  if (s == null) return false;
  const required = safeCount(s.required);
  const actual = safeCount(s.actual);
  return s.systemReady === false || actual < required;
}

export function isStaleDraft(lesson: LessonDraftResponse, now: number = Date.now()): boolean {
  const updated = new Date(lesson.updatedAt).getTime();
  if (Number.isNaN(updated)) return false;
  return now - updated > STALE_DRAFT_DAYS * DAY_MS;
}

/** Актуальные: системная проблема ИЛИ свежий черновик (не старше 3 дней). */
export function isActualContinueWorking(lesson: LessonDraftResponse, now: number = Date.now()): boolean {
  return hasSystemIssue(lesson) || !isStaleDraft(lesson, now);
}

/** Старые и без системной проблемы — в свёрнутый блок. */
export function isStaleContinueWorking(lesson: LessonDraftResponse, now: number = Date.now()): boolean {
  return isStaleDraft(lesson, now) && !hasSystemIssue(lesson);
}

export interface LessonProgressView {
  label: string;
  percent: number | null;
  barValue: number;
}

export function lessonProgressView(s: LessonReadinessSummary | null | undefined): LessonProgressView | null {
  if (s == null) return null;
  const required = safeCount(s.required);
  const actual = safeCount(s.actual);
  if (required === 0) {
    return { label: `${actual} / —`, percent: null, barValue: 0 };
  }
  const percent = Math.min(100, Math.round((actual / required) * 100));
  return { label: `${actual} / ${required}`, percent, barValue: percent };
}

export function lessonProgressText(s: LessonReadinessSummary | null | undefined): string | null {
  const progress = lessonProgressView(s);
  if (progress == null) return null;
  const required = safeCount(s?.required);
  return required === 0
    ? `Вопросы: ${progress.label} · требования не заданы`
    : `Прогресс: ${progress.label} · ${progress.percent}%`;
}

function exerciseWord(count: number): string {
  const abs = Math.abs(count) % 100;
  const lastDigit = abs % 10;
  if (lastDigit === 1 && abs !== 11) return 'упражнение';
  if (lastDigit >= 2 && lastDigit <= 4 && (abs < 10 || abs >= 20)) return 'упражнения';
  return 'упражнений';
}

export function lessonNextStep(s: LessonReadinessSummary | null | undefined): string {
  if (s == null) {
    return 'Открыть урок и проверить готовность';
  }
  const required = safeCount(s.required);
  const actual = safeCount(s.actual);
  if (actual < required) {
    const missing = required - actual;
    return `Добавить ещё ${missing} ${exerciseWord(missing)}`;
  }
  if (s.systemReady === false) {
    return 'Проверить готовность урока';
  }
  if (s.authorReady === false) {
    return 'Подтвердить готовность автором';
  }
  return 'Проверить урок перед публикацией';
}

export interface LessonStatusBadge {
  id: 'missing-exercises' | 'no-requirements' | 'system-check' | 'author-waiting' | 'ready';
  label: string;
  color: 'warning' | 'info' | 'default' | 'success';
}

export function lessonReadinessBadges(
  s: LessonReadinessSummary | null | undefined,
): LessonStatusBadge[] {
  if (s == null) return [];
  const required = safeCount(s.required);
  const actual = safeCount(s.actual);
  const badges: LessonStatusBadge[] = [];
  if (actual < required) {
    badges.push({ id: 'missing-exercises', label: 'Не хватает упражнений', color: 'warning' });
  } else if (required === 0) {
    badges.push({ id: 'no-requirements', label: 'Требования не заданы', color: 'default' });
  }
  if (s.systemReady === false && actual >= required) {
    badges.push({ id: 'system-check', label: 'Проверка системы', color: 'warning' });
  }
  if (s.authorReady === false) {
    badges.push({ id: 'author-waiting', label: 'Ждёт подтверждения автора', color: 'info' });
  }
  if (s.systemReady === true && s.authorReady === true) {
    badges.push({ id: 'ready', label: 'Готов', color: 'success' });
  }
  return badges;
}
