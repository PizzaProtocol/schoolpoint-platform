/**
 * Декларативные правила жизненного цикла контента (ADR-014 Copy-on-Write).
 * <p>
 * Для каждого состояния заранее описаны: бейдж, цвет, доступные действия и
 * краткое объяснение. UI-компоненты не содержат switch по статусу — они лишь
 * рендерят готовую конфигурацию ({@link LIFECYCLE_DEFINITIONS}).
 */
import type {
  ContentChecklistItem,
  ContentLifecycleSource,
  ContentLifecycleStatus,
  ContentViewModel,
  PublishBlocker,
} from './types';

export type ContentStatusColor = 'warning' | 'success' | 'default';

export interface LifecycleActionRules {
  /** Базовая доступность публикации (для PUBLISHED — только при неопубликованных изменениях). */
  canPublish: boolean;
  /** Для PUBLISHED: публиковать можно только если есть неопубликованные изменения. */
  publishOnlyOnChanges: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canArchive: boolean;
  /** Доступно для PUBLISHED в read-only контексте: редактирование через рабочий черновик. */
  canEditViaDraft: boolean;
}

export interface LifecycleStateDefinition {
  status: ContentLifecycleStatus;
  badge: { label: string; color: ContentStatusColor };
  actions: LifecycleActionRules;
  /** Краткое объяснение состояния, показываемое пользователю. */
  stateDescription: string;
}

export const LIFECYCLE_DEFINITIONS: Record<ContentLifecycleStatus, LifecycleStateDefinition> = {
  DRAFT: {
    status: 'DRAFT',
    badge: { label: 'Черновик', color: 'warning' },
    actions: {
      canPublish: true,
      publishOnlyOnChanges: false,
      canEdit: true,
      canDelete: true,
      canArchive: false,
      canEditViaDraft: false,
    },
    stateDescription: 'Рабочая версия, ещё не опубликованная.',
  },
  PUBLISHED: {
    status: 'PUBLISHED',
    badge: { label: 'Опубликовано', color: 'success' },
    actions: {
      canPublish: true,
      publishOnlyOnChanges: true,
      canEdit: true,
      canDelete: false,
      canArchive: true,
      canEditViaDraft: true,
    },
    stateDescription: 'Доступная пользователям версия. Изменения публикуются отдельно.',
  },
  ARCHIVED: {
    status: 'ARCHIVED',
    badge: { label: 'Архив', color: 'default' },
    actions: {
      canPublish: false,
      publishOnlyOnChanges: false,
      canEdit: false,
      canDelete: false,
      canArchive: false,
      canEditViaDraft: false,
    },
    stateDescription: 'Контент в архиве — доступен только для просмотра.',
  },
};

export function hasUnpublishedChanges(
  currentVersion?: number | null,
  publishedVersion?: number | null,
): boolean {
  return currentVersion != null && publishedVersion != null && currentVersion !== publishedVersion;
}

export interface ContentViewModelBuildOptions {
  /** Контекст доступен только для чтения (ADR-003 Copy-on-Write). */
  readOnly?: boolean;
  /** Типозависимые блокировки публикации. */
  publishBlockers?: readonly PublishBlocker[];
  /**
   * Progress Checklist перед публикацией — единственный источник пунктов
   * и их состояния; блокеры должны выводиться из него (через ключи пунктов).
   */
  checklist?: readonly ContentChecklistItem[];
  /** Существительное для шага «Опубликовать …» (тему, урок и т.п.). */
  noun?: string;
}

/**
 * Строит {@link ContentViewModel} из исходных данных сущности по декларативным
 * правилам {@link LIFECYCLE_DEFINITIONS}.
 */
export function buildContentViewModel(
  source: ContentLifecycleSource,
  options: ContentViewModelBuildOptions = {},
): ContentViewModel {
  const { readOnly = false, publishBlockers = [], checklist = [], noun = 'контент' } = options;
  const def = LIFECYCLE_DEFINITIONS[source.status];
  const { actions } = def;

  const version = source.publishedVersion ?? null;
  const changes = hasUnpublishedChanges(source.currentVersion, source.publishedVersion);

  const doneCount = checklist.filter((item) => item.done).length;
  const readiness = {
    done: doneCount,
    total: checklist.length,
    percent: checklist.length > 0 ? Math.round((doneCount / checklist.length) * 100) : null,
  };

  return {
    status: source.status,
    badge: def.badge,
    currentVersion: source.currentVersion ?? null,
    version,
    hasUnpublishedChanges: changes,
    context: buildContext(source.status, version, changes),
    nextStep: readOnly ? null : buildNextStep(source.status, changes, publishBlockers, noun),
    checklist,
    readiness,
    canPublish: actions.canPublish && !readOnly && (!actions.publishOnlyOnChanges || changes),
    canEdit: actions.canEdit && !readOnly,
    canDelete: actions.canDelete && !readOnly,
    canArchive: actions.canArchive && !readOnly,
    canEditViaDraft: actions.canEditViaDraft && readOnly,
    publishBlockers,
    publishAvailable: publishBlockers.length === 0,
  };
}

/**
 * Контекст текущей версии — только информация, которой нет в бейдже статуса:
 * первая версия, происхождение черновика или неопубликованные изменения.
 * null — плашка не должна отображаться вовсе.
 */
function buildContext(
  status: ContentLifecycleStatus,
  publishedVersion: number | null,
  hasChanges: boolean,
): string | null {
  if (status === 'DRAFT') {
    return publishedVersion != null
      ? `Основано на опубликованной версии ${publishedVersion}`
      : 'Первая версия';
  }
  if (status === 'PUBLISHED' && hasChanges) {
    return 'Есть неопубликованные изменения';
  }
  return null;
}

/** Короткое действие по каждому блокеру публикации (без технических терминов). */
const PUBLISH_BLOCKER_NEXT_STEP: Record<PublishBlocker, string> = {
  NO_TITLE: 'Заполните название',
  NO_DESCRIPTION: 'Заполните описание',
  NO_ACTIVITY: 'Добавьте упражнения',
};

/**
 * Вычисляет единственное следующее действие исходя из состояния.
 * Сначала незакрытые блокеры (заполнить описание → добавить урок → …),
 * затем публикация; для опубликованного без изменений и архива шага нет.
 */
function buildNextStep(
  status: ContentLifecycleStatus,
  hasChanges: boolean,
  blockers: readonly PublishBlocker[],
  noun: string,
): string | null {
  for (const blocker of blockers) {
    const step = PUBLISH_BLOCKER_NEXT_STEP[blocker];
    if (step) return step;
  }
  if (status === 'DRAFT') return `Опубликуйте ${noun}`;
  if (status === 'PUBLISHED' && hasChanges) return `Опубликуйте ${noun}`;
  return null;
}