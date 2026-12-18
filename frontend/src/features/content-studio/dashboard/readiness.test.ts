import { describe, expect, it } from 'vitest';
import {
  hasSystemIssue,
  isActualContinueWorking,
  isStaleContinueWorking,
  lessonDisplayTitle,
  lessonNextStep,
  lessonProgressText,
  lessonProgressView,
  lessonReadinessBadges,
} from './readiness';
import type { LessonDraftResponse } from '../lessons/types/LessonDraftResponse';

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-12-17T12:00:00Z');

function draft(overrides: Partial<LessonDraftResponse> = {}): LessonDraftResponse {
  return {
    id: 1,
    code: 'L1',
    title: 'Урок',
    status: 'DRAFT',
    topicId: 1,
    topicTitle: 'Тема',
    readinessSummary: { systemReady: true, authorReady: false, required: 0, actual: 0 },
    updatedAt: new Date(NOW - 10 * DAY_MS).toISOString(),
    ...overrides,
  };
}

describe('readiness helpers', () => {
  it('lessonDisplayTitle(null) returns Без названия', () => {
    expect(lessonDisplayTitle(null)).toBe('Без названия');
    expect(lessonDisplayTitle('  ')).toBe('Без названия');
    expect(lessonDisplayTitle('  Урок  ')).toBe('Урок');
  });

  it('detects system issue', () => {
    expect(
      hasSystemIssue(
        draft({ readinessSummary: { systemReady: false, authorReady: false, required: 3, actual: 1 } }),
      ),
    ).toBe(true);
    expect(
      hasSystemIssue(
        draft({ readinessSummary: { systemReady: true, authorReady: false, required: 3, actual: 1 } }),
      ),
    ).toBe(true);
    expect(
      hasSystemIssue(
        draft({ readinessSummary: { systemReady: true, authorReady: false, required: 0, actual: 0 } }),
      ),
    ).toBe(false);
  });

  it('old draft without system issue is stale, not actual', () => {
    const oldDraft = draft();
    expect(isStaleContinueWorking(oldDraft, NOW)).toBe(true);
    expect(isActualContinueWorking(oldDraft, NOW)).toBe(false);
  });

  it('old draft with system issue stays actual', () => {
    const problematic = draft({
      updatedAt: new Date(NOW - 30 * DAY_MS).toISOString(),
      readinessSummary: { systemReady: false, authorReady: false, required: 3, actual: 1 },
    });
    expect(isStaleContinueWorking(problematic, NOW)).toBe(false);
    expect(isActualContinueWorking(problematic, NOW)).toBe(true);
  });

  it('required=0 progress has barValue 0 and no-requirements text', () => {
    const summary = { systemReady: true, authorReady: false, required: 0, actual: 1 };
    expect(lessonProgressView(summary)).toEqual({ label: '1 / —', percent: null, barValue: 0 });
    expect(lessonProgressText(summary)).toBe('Вопросы: 1 / — · требования не заданы');
  });

  it('builds next step for missing exercises with correct plural form', () => {
    expect(
      lessonNextStep({ systemReady: false, authorReady: false, required: 3, actual: 1 }),
    ).toBe('Добавить ещё 2 упражнения');
    expect(
      lessonNextStep({ systemReady: false, authorReady: false, required: 3, actual: 2 }),
    ).toBe('Добавить ещё 1 упражнение');
    expect(
      lessonNextStep({ systemReady: false, authorReady: false, required: 8, actual: 3 }),
    ).toBe('Добавить ещё 5 упражнений');
  });

  it('builds next step for system/author/ready states and null summary', () => {
    expect(lessonNextStep(null)).toBe('Открыть урок и проверить готовность');
    expect(
      lessonNextStep({ systemReady: false, authorReady: false, required: 3, actual: 3 }),
    ).toBe('Проверить готовность урока');
    expect(
      lessonNextStep({ systemReady: true, authorReady: false, required: 0, actual: 0 }),
    ).toBe('Подтвердить готовность автором');
    expect(
      lessonNextStep({ systemReady: true, authorReady: true, required: 3, actual: 3 }),
    ).toBe('Проверить урок перед публикацией');
  });

  it('builds readiness badges', () => {
    expect(
      lessonReadinessBadges({ systemReady: false, authorReady: false, required: 3, actual: 1 })
        .map((badge) => badge.label),
    ).toEqual(['Не хватает упражнений', 'Ждёт подтверждения автора']);
    expect(
      lessonReadinessBadges({ systemReady: true, authorReady: false, required: 0, actual: 0 })
        .map((badge) => badge.label),
    ).toEqual(['Требования не заданы', 'Ждёт подтверждения автора']);
    expect(
      lessonReadinessBadges({ systemReady: true, authorReady: true, required: 3, actual: 3 })
        .map((badge) => badge.label),
    ).toEqual(['Готов']);
    expect(lessonReadinessBadges(null)).toEqual([]);
  });
});
