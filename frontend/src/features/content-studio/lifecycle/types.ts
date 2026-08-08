/**
 * Единая модель жизненного цикла контента Content Studio (ADR-014).
 * <p>
 * Все UI-компоненты работают только с {@link ContentLifecycleViewModel} и не
 * содержат бизнес-логики состояний. ViewModel строится через
 * {@link buildContentLifecycleViewModel}.
 */
export type ContentLifecycleStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

/** Коды причин невозможности публикации (типизированные, без строк в UI). */
export const PUBLISH_BLOCKERS = [
  'NO_TITLE',
  'NO_DESCRIPTION',
  'NO_ACTIVITY',
] as const;

export type PublishBlocker = (typeof PUBLISH_BLOCKERS)[number];

/** Один пункт Progress Checklist перед публикацией: условие и его выполнение. */
export interface ContentChecklistItem {
  key: string;
  /** Что нужно сделать: «Заполнить название», «Добавить хотя бы один урок». */
  label: string;
  /** Условие выполнено — пункт подсвечивается зелёным. */
  done: boolean;
}

/** Минимальные версионные поля сущности для построения модели жизненного цикла. */
export interface ContentLifecycleSource {
  status: ContentLifecycleStatus;
  currentVersion?: number | null;
  publishedVersion?: number | null;
}

/** Подготовленная модель жизненного цикла — единственный источник данных для UI. */
export interface ContentViewModel {
  status: ContentLifecycleStatus;
  /** Бейдж состояния (цвет и подпись). */
  badge: {
    label: string;
    color: 'warning' | 'success' | 'default';
  };
  /** Рабочая (текущая) версия — у неопубликованного черновика это будущая первая версия. */
  currentVersion: number | null;
  /** Опубликованная версия (если есть). */
  version: number | null;
  /** Есть ли рабочая копия поверх опубликованной версии. */
  hasUnpublishedChanges: boolean;
  /**
   * Контекст версии — полезная информация, которой нет в бейдже статуса:
   * «Первая версия», «Основано на опубликованной версии X» или
   * «Есть неопубликованные изменения». null — сообщать нечего.
   */
  context: string | null;
  /**
   * Короткое следующее действие (Action Hint): «Заполните описание»,
   * «Добавьте первый урок» или «Опубликуйте тему». Одна строка, без терминов.
   */
  nextStep: string | null;
  /**
   * Progress Checklist перед публикацией: все условия (выполненные и нет).
   * Пункты автоматически становятся зелёными по мере выполнения; кнопка
   * публикации активируется, когда выполнены все.
   */
  checklist: readonly ContentChecklistItem[];
  /**
   * Готовность к публикации, вычисленная из чеклиста. percent равен null,
   * если процент посчитать некорректно (нет требований или неравный вес) —
   * в UI тогда используется формат «X из N требований».
   */
  readiness: {
    done: number;
    total: number;
    percent: number | null;
  };
  canPublish: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canArchive: boolean;
  /** Редактирование опубликованной сущности автоматически создаёт рабочий черновик. */
  canEditViaDraft: boolean;
  /** Причины, по которым публикация сейчас недоступна. */
  publishBlockers: readonly PublishBlocker[];
  /** true — публикация возможна прямо сейчас. */
  publishAvailable: boolean;
}