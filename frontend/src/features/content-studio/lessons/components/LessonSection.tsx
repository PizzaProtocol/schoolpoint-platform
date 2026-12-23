import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Box, Typography, Button, IconButton, Chip, Skeleton, Card,
  Alert, CircularProgress, ButtonBase, Tooltip,
  ToggleButton, ToggleButtonGroup,
} from '@mui/material';
import {
  Add as AddIcon, DeleteOutline as DeleteIcon,
  MenuBook as MenuBookIcon, ChevronRight as ChevronRightIcon,
  Unarchive as RestoreIcon,
} from '@mui/icons-material';
import { useTopicDetail } from '../../topics/hooks/useTopics';
import { TopicPicker } from '../../topics/components/TopicPicker';
import { formatAcademicHours } from '../../../../shared/utils/formatters';
import { useLessons, useCreateLesson, useDeleteLesson, useRestoreLesson } from '../../lessons/hooks/useLessons';
import { ConfirmDialog } from '../../../../shared/design-system/components/ConfirmDialog';
import { contentLessonEditRoute, contentLessonRoute } from '../../../../app/router/routes';
import { PermissionCode, usePermissions } from '@/shared/rbac';
import type { Topic, TopicContext } from '../../topics/types/Topic';
import type { Lesson, LessonStatus } from '../../lessons/types/Lesson';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Человекочитаемые подписи статусов урока. */
const LESSON_STATUS_LABELS: Record<LessonStatus, string> = {
  DRAFT: 'Черновик',
  PUBLISHED: 'Опубликован',
  ARCHIVED: 'Архив',
};

type LessonListMode = 'active' | 'archived';

/** Fallback для нулевого названия (null title — валидное состояние Draft). */
const UNTITLED_LESSON_LABEL = 'Без названия';

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface LessonSectionProps {
  context: TopicContext;
  /** Read Only режим (ADR-014): опубликованная программа доступна только для просмотра */
  readonly readOnly?: boolean;
  /** Первичный выбор темы при открытии (Topic Details) — только UI, не логика. */
  readonly defaultTopicId?: number;
  /** Тема зафиксирована (детальная страница темы) — панель выбора темы скрыта. */
  readonly locked?: boolean;
  /** Оценка времени показывается только при реальном наполнении (см. страницу). */
  readonly estimatedHours?: number | null;
  /** Объект темы из детальной страницы (locked): не требуется отдельная выборка списка. */
  readonly topic?: Topic | null;
}

// ---------------------------------------------------------------------------
// LessonSection
// ---------------------------------------------------------------------------

/**
 * Раздел «Уроки» рабочего пространства темы (Workspace): список уроков темы
 * и Draft-first создание. Кнопка «Создать урок» выполняет POST /topics/{id}/lessons
 * без тела, получает LessonResponse (201) и сразу открывает редактор урока —
 * без промежуточной формы.
 *
 * В незакреплённом режиме тема выбирается через {@link TopicPicker}: серверный
 * поиск, выбор и быстрый переход между темами. Выбранная тема синхронизируется
 * с URL (?topicId=) — refresh, share и back/forward сохраняют контекст.
 * Локальный стейт отсутствует — URL является единственным источником правды.
 */
export const LessonSection: React.FC<LessonSectionProps> = ({
  context,
  readOnly = false,
  defaultTopicId,
  locked = false,
  estimatedHours,
  topic,
}) => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { hasPermission } = usePermissions();
  const prevContextRef = useRef<{ programId: number | null; gradeId: number | null; subjectId: number | null } | null>(null);

  // --- URL-derived state (Single Source of Truth) ---------------------------

  const urlTopicId = useMemo(() => {
    if (locked) return null;
    const raw = searchParams.get('topicId');
    const parsed = raw == null ? NaN : Number(raw);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  }, [locked, searchParams]);

  const { data: urlTopic, isError: topicDetailError } = useTopicDetail(
    context,
    urlTopicId ?? 0,
    { enabled: urlTopicId != null },
  );

  /**
   * Если тема по topicId из URL не найдена (удалена, не принадлежит предмету,
   * или бэкенд вернул ошибку) — сбрасываем topicId из URL, чтобы селектор
   * показал плейсхолдер, а не застрял на несуществующем значении.
   */
  useEffect(() => {
    if (urlTopicId != null && topicDetailError) {
      const params = new URLSearchParams(searchParams);
      params.delete('topicId');
      setSearchParams(params, { replace: true });
    }
  }, [urlTopicId, topicDetailError, searchParams, setSearchParams]);

  /**
   * При смене учебного контекста (предмет/класс/программа) сбрасываем topicId
   * из URL, чтобы не пытаться открыть чужую тему в новом предмете.
   * Срабатывает только при реальном изменении контекста — не при первом монтировании.
   */
  useEffect(() => {
    const current = {
      programId: context.programId ?? null,
      gradeId: context.gradeId ?? null,
      subjectId: context.subjectId ?? null,
    };
    if (prevContextRef.current === null) {
      prevContextRef.current = current;
      return;
    }
    const changed =
      current.programId !== prevContextRef.current.programId ||
      current.gradeId !== prevContextRef.current.gradeId ||
      current.subjectId !== prevContextRef.current.subjectId;
    if (!locked && changed && urlTopicId != null) {
      const params = new URLSearchParams(searchParams);
      params.delete('topicId');
      setSearchParams(params, { replace: true });
    }
    prevContextRef.current = current;
  }, [context.programId, context.gradeId, context.subjectId, locked, searchParams, setSearchParams, urlTopicId]);

  const selectedTopic = locked ? (topic ?? null) : (urlTopic ?? null);
  const selectedTopicId = locked
    ? (topic?.id ?? defaultTopicId ?? null)
    : selectedTopic?.id ?? null;

  // --- Queries & mutations -------------------------------------------------

  const { data: lessons, isLoading, error: lessonsError } = useLessons(selectedTopicId);
  const createLesson = useCreateLesson(selectedTopicId ?? 0);
  const deleteLesson = useDeleteLesson(selectedTopicId ?? 0);
  const restoreLesson = useRestoreLesson(selectedTopicId ?? 0);

  // --- UI state ------------------------------------------------------------

  const [lessonListMode, setLessonListMode] = useState<LessonListMode>('active');
  const [createError, setCreateError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [deleteLessonTarget, setDeleteLessonTarget] = useState<Lesson | null>(null);

  // При смене темы всегда показываем основной (неархивный) список.
  useEffect(() => {
    setLessonListMode('active');
    setRestoreError(null);
  }, [selectedTopicId]);

  // --- Derived -------------------------------------------------------------

  const lessonList = useMemo(() => lessons ?? [], [lessons]);
  // Архивные уроки по умолчанию скрыты из основного списка и счётчика «Уроки (N)».
  const activeLessons = useMemo(
    () => lessonList.filter((lesson) => lesson.status !== 'ARCHIVED'),
    [lessonList],
  );
  const archivedLessons = useMemo(
    () => lessonList.filter((lesson) => lesson.status === 'ARCHIVED'),
    [lessonList],
  );
  const isArchivedMode = lessonListMode === 'archived';
  const visibleLessons = isArchivedMode ? archivedLessons : activeLessons;
  const hasLessons = activeLessons.length > 0;
  const showModeToggle = selectedTopicId != null
    && !isLoading
    && !lessonsError
    && (activeLessons.length > 0 || archivedLessons.length > 0);

  // --- Granular permissions ------------------------------------------------

  const canCreate = !readOnly
    && selectedTopicId != null
    && hasPermission(PermissionCode.LESSON_CREATE);
  const canEdit = !readOnly && hasPermission(PermissionCode.LESSON_EDIT);
  const canDelete = !readOnly && hasPermission(PermissionCode.LESSON_DELETE);
  const canRestore = !readOnly && hasPermission(PermissionCode.LESSON_RESTORE);

  // --- Handlers ------------------------------------------------------------

  const handleTopicChange = useCallback((next: Topic | null) => {
    setCreateError(null);
    setDeleteError(null);
    setRestoreError(null);
    setLessonListMode('active');

    const params = new URLSearchParams(searchParams);
    if (next) {
      params.set('topicId', String(next.id));
    } else {
      params.delete('topicId');
    }
    setSearchParams(params, { replace: true });
  }, [searchParams, setSearchParams]);

  const handleCreateLesson = useCallback(() => {
    if (selectedTopicId == null || createLesson.isPending) return;
    setCreateError(null);
    createLesson.mutate(undefined, {
      onSuccess: (lesson) => {
        navigate(contentLessonEditRoute(lesson.topicId, lesson.id));
      },
      onError: (error) => {
        setCreateError(error instanceof Error ? error.message : 'Не удалось создать урок. Попробуйте ещё раз.');
      },
    });
  }, [selectedTopicId, createLesson, navigate]);

  const handleDeleteConfirm = useCallback(() => {
    if (!deleteLessonTarget) return;
    // Если в уроке есть активности — удаление заблокировано на бэкенде (409),
    // поэтому не позволяем подтвердить удаление с активностями.
    if (deleteLessonTarget.activities && deleteLessonTarget.activities.length > 0) {
      return;
    }
    setDeleteError(null);
    deleteLesson.mutate(deleteLessonTarget.id, {
      onSuccess: () => setDeleteLessonTarget(null),
      onError: (error) => {
        setDeleteLessonTarget(null);
        setDeleteError(error instanceof Error ? error.message : 'Не удалось удалить урок. Попробуйте ещё раз.');
      },
    });
  }, [deleteLessonTarget, deleteLesson]);

  const handleRestoreLesson = useCallback((lesson: Lesson) => {
    if (selectedTopicId == null || restoreLesson.isPending) return;
    setRestoreError(null);
    restoreLesson.mutate(lesson.id, {
      onError: (error) => {
        setRestoreError(error instanceof Error ? error.message : 'Не удалось восстановить урок. Попробуйте ещё раз.');
      },
    });
  }, [selectedTopicId, restoreLesson]);

  // --- Render --------------------------------------------------------------

  return (
    <Card variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
      {/* Header */}
      <Box sx={{ px: 2, py: 1.5, display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap' }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
          {isArchivedMode ? 'Архив' : 'Уроки'}
        </Typography>
        <Typography
          variant="body2"
          component="span"
          color="text.secondary"
          sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}
        >
          ({isArchivedMode ? archivedLessons.length : activeLessons.length})
        </Typography>
        {estimatedHours != null && hasLessons && (
          <Chip
            size="small"
            label={`≈ ${formatAcademicHours(estimatedHours)}`}
            sx={{ backgroundColor: 'transparent', color: 'text.secondary', fontWeight: 500, border: '1px dashed', borderColor: 'divider' }}
          />
        )}
        <Box sx={{ flex: 1 }} />
        {canCreate && (
          <Button
            size="small"
            variant="contained"
            startIcon={createLesson.isPending ? <CircularProgress size={14} color="inherit" /> : <AddIcon />}
            onClick={handleCreateLesson}
            disabled={createLesson.isPending}
            sx={{ flexShrink: 0, minHeight: 28, px: 1.75 }}
          >
            Создать урок
          </Button>
        )}
      </Box>

      {/* Create error */}
      {createError && (
        <Box sx={{ px: 2, pb: 1.5 }}>
          <Alert severity="error" onClose={() => setCreateError(null)} sx={{ '& .MuiAlert-message': { width: '100%' } }}>
            {createError}
          </Alert>
        </Box>
      )}

      {/* Delete error */}
      {deleteError && (
        <Box sx={{ px: 2, pb: 1.5 }}>
          <Alert severity="error" onClose={() => setDeleteError(null)} sx={{ '& .MuiAlert-message': { width: '100%' } }}>
            {deleteError}
          </Alert>
        </Box>
      )}

      {/* Restore error */}
      {restoreError && (
        <Box sx={{ px: 2, pb: 1.5 }}>
          <Alert severity="error" onClose={() => setRestoreError(null)} sx={{ '& .MuiAlert-message': { width: '100%' } }}>
            {restoreError}
          </Alert>
        </Box>
      )}

      {/* Topic not found error */}
      {topicDetailError && urlTopicId != null && (
        <Box sx={{ px: 2, pb: 1.5 }}>
          <Alert severity="error" sx={{ '& .MuiAlert-message': { width: '100%' } }}>
            Тема не найдена. Возможно, она была удалена или не относится к выбранному предмету.
          </Alert>
        </Box>
      )}

      {/* Topic picker (always visible in unlocked mode) */}
      {!locked && (
        <Box sx={{ px: 2, pb: 1 }}>
          <TopicPicker
            context={context}
            value={selectedTopic}
            onChange={handleTopicChange}
          />
        </Box>
      )}

      {/* Active / archived filter — in the same ToggleButtonGroup style as TopicsListPage */}
      {showModeToggle && (
        <Box sx={{ px: 2, pb: 1.25, display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={lessonListMode}
            onChange={(_event, value: LessonListMode | null) => {
              if (value == null) return;
              setLessonListMode(value);
              setRestoreError(null);
            }}
            aria-label="Фильтр уроков по архиву"
          >
            <ToggleButton value="active" sx={{ textTransform: 'none', px: 1.5 }}>
              Активные
            </ToggleButton>
            <ToggleButton value="archived" sx={{ textTransform: 'none', px: 1.5 }}>
              Архив ({archivedLessons.length})
            </ToggleButton>
          </ToggleButtonGroup>
        </Box>
      )}

      {/* Lesson list */}
      <Box sx={{ px: 2, pb: 2 }}>
        {isLoading ? (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} variant="rounded" height={48} />)}
          </Box>
        ) : lessonsError ? (
          <Alert
            severity="error"
            onClose={() => {}}
            sx={{ '& .MuiAlert-message': { width: '100%' } }}
          >
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              Не удалось загрузить уроки
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {lessonsError instanceof Error ? lessonsError.message : 'Проверьте подключение к сети и попробуйте снова.'}
            </Typography>
          </Alert>
        ) : !selectedTopicId ? (
          <Box sx={{ py: 4, textAlign: 'center', color: 'text.secondary' }}>
            <Typography variant="body2">Выберите тему, чтобы увидеть её уроки</Typography>
          </Box>
        ) : visibleLessons.length === 0 ? (
          <Box sx={{ px: 2, py: 2, display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <MenuBookIcon sx={{ fontSize: 20, color: 'text.disabled', flexShrink: 0 }} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.4 }}>
                {isArchivedMode
                  ? 'Архивных уроков нет'
                  : archivedLessons.length > 0
                    ? 'Нет активных уроков'
                    : 'Пока нет уроков'}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.4, mt: 0.25 }}>
                {isArchivedMode
                  ? 'Восстановленные из архива уроки снова появятся в основном списке.'
                  : archivedLessons.length > 0
                    ? `Архивные уроки доступны в разделе «Архив» (${archivedLessons.length}).`
                    : 'Создайте первый урок для этой темы.'}
              </Typography>
            </Box>
          </Box>
        ) : (
          <Box sx={{ borderRadius: 1, border: '1px solid', borderColor: 'divider', overflow: 'hidden' }}>
            {visibleLessons.map((lesson) => (
              <LessonRow
                key={lesson.id}
                lesson={lesson}
                canEdit={canEdit}
                canDelete={canDelete}
                canRestore={canRestore}
                restorePending={restoreLesson.isPending}
                onRestore={() => handleRestoreLesson(lesson)}
                onDelete={() => setDeleteLessonTarget(lesson)}
              />
            ))}

          </Box>
        )}
      </Box>

      {/* Delete confirmation dialog */}
      <ConfirmDialog
        open={!!deleteLessonTarget}
        title="Удаление урока"
        message={
          deleteLessonTarget?.activities && deleteLessonTarget.activities.length > 0
            ? `В уроке «${deleteLessonTarget.title ?? UNTITLED_LESSON_LABEL}» есть активности (${deleteLessonTarget.activities.length}). Сначала удалите их, затем удалите урок.`
            : `Вы уверены, что хотите удалить урок "${deleteLessonTarget?.title ?? UNTITLED_LESSON_LABEL}"?`
        }
        confirmLabel="Удалить"
        confirmColor="error"
        isPending={deleteLesson.isPending}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteLessonTarget(null)}
      />
    </Card>
  );
};

// ---------------------------------------------------------------------------
// LessonRow
// ---------------------------------------------------------------------------

interface LessonRowProps {
  readonly lesson: Lesson;
  readonly canEdit: boolean;
  readonly canDelete: boolean;
  readonly canRestore: boolean;
  readonly restorePending: boolean;
  readonly onRestore: () => void;
  readonly onDelete: () => void;
}

/**
 * Строка урока в списке. Основная область кликабельна и открывает
 * рабочее пространство урока через SPA-навигацию. Кнопки «Редактировать»
 * и «Удалить» останавливают всплытие — они не инициируют переход строки.
 *
 * Используется {@link ButtonBase} для семантической интерактивности
 * и клавиатурной доступности (Tab, Enter, Space).
 */
const LessonRow: React.FC<LessonRowProps> = ({
  lesson, canEdit, canDelete, canRestore, restorePending, onRestore, onDelete,
}) => {
  const navigate = useNavigate();
  const title = lesson.title ?? UNTITLED_LESSON_LABEL;
  const activitiesCount = lesson.activities?.length ?? 0;
  const hasActivities = activitiesCount > 0;

  const openLesson = useCallback(() => {
    navigate(contentLessonRoute(lesson.topicId, lesson.id));
  }, [navigate, lesson.topicId, lesson.id]);

  const handleKeyDown = useCallback((event: React.KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openLesson();
    }
  }, [openLesson]);

  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 2,
        borderBottom: '1px solid',
        borderColor: 'divider',
        '&:last-child': { borderBottom: 'none' },
      }}
    >
      <ButtonBase
        component="div"
        onClick={openLesson}
        onKeyDown={handleKeyDown}
        aria-label={`Открыть урок: ${title}`}
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 2,
          flex: 1,
          minWidth: 0,
          p: 2,
          textAlign: 'left',
          justifyContent: 'flex-start',
          borderRadius: 0,
          '&:hover': { backgroundColor: 'action.hover' },
        }}
      >
        <Typography variant="body2" color="text.secondary" sx={{ minWidth: 24, fontWeight: 600, flexShrink: 0 }}>
          {lesson.sortOrder}
        </Typography>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography
            variant="body1"
            sx={{ fontWeight: 500, ...(lesson.title == null ? { color: 'text.disabled', fontStyle: 'italic' } : {}) }}
            noWrap
          >
            {title}
          </Typography>
          {lesson.description && (
            <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
              {lesson.description}
            </Typography>
          )}
        </Box>
        <Chip
          label={LESSON_STATUS_LABELS[lesson.status]}
          size="small"
          variant={lesson.status === 'PUBLISHED' ? 'filled' : 'outlined'}
          color={lesson.status === 'PUBLISHED' ? 'success' : 'default'}
        />
        <Chip label={`v${lesson.currentVersion}`} size="small" variant="outlined" />
        {lesson.estimatedMinutes != null && (
          <Chip label={`${lesson.estimatedMinutes} мин`} size="small" variant="outlined" />
        )}
        <Tooltip title="Открыть урок" placement="top">
          <ChevronRightIcon sx={{ fontSize: 16, color: 'text.disabled', flexShrink: 0 }} />
        </Tooltip>
      </ButtonBase>

      {/* Action buttons */}
      {(canEdit || canDelete || (canRestore && lesson.status === 'ARCHIVED')) && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, pr: 1, flexShrink: 0 }}>
          {canRestore && lesson.status === 'ARCHIVED' && (
            <Tooltip title={restorePending ? 'Восстановление…' : 'Восстановить урок из архива'} placement="top">
              <span>
                <IconButton
                  size="small"
                  color="primary"
                  aria-label={`Восстановить урок: ${title}`}
                  disabled={restorePending}
                  onClick={(e) => { e.stopPropagation(); onRestore(); }}
                >
                  <RestoreIcon fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
          )}
          {canDelete && (
            <Tooltip
              title={hasActivities ? 'Сначала удалите активности из урока' : 'Удалить урок'}
              placement="top"
            >
              <IconButton
                size="small"
                color="error"
                aria-label={`Удалить урок: ${title}`}
                disabled={hasActivities}
                onClick={(e) => { e.stopPropagation(); onDelete(); }}
              >
                <DeleteIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Box>
      )}
    </Box>
  );
};

export default LessonSection;
