import type { ContentChecklistItem } from './types';

const SHORT_CHECKLIST_LABELS: Record<string, string> = {
  title: 'Название',
  description: 'Описание',
};

const CRITERIA_CHECKLIST_LABELS: Record<string, string> = {
  title: 'Есть название',
  description: 'Есть описание',
};

export function checklistItemShortLabel(item: ContentChecklistItem): string {
  return SHORT_CHECKLIST_LABELS[item.key] ?? item.label;
}

/** Полный критерий готовности: «Есть хотя бы один урок». Используется в Readiness. */
export function checklistItemCriteriaLabel(item: ContentChecklistItem): string {
  return CRITERIA_CHECKLIST_LABELS[item.key] ?? item.label;
}