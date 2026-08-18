import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Box, Typography, Button, IconButton, Chip, Skeleton, Card,
  Alert, CircularProgress,
} from '@mui/material';
import {
  Add as AddIcon, Delete as DeleteIcon, EditNote as EditNoteIcon, MenuBook as MenuBookIcon,
  OpenInNew as OpenInNewIcon,
} from '@mui/icons-material';
import { useAcademicContext } from '@/shared/context/academic/useAcademicContext';
import { useTopicDetail } from '../../topics/hooks/useTopics';
import { TopicPicker } from '../../topics/components/TopicPicker';
import { formatAcademicHours } from '../../../../shared/utils/formatters';
import { useLessons, useCreateLesson, useDeleteLesson } from '../../lessons/hooks/useLessons';
import { ConfirmDialog } from '../../../../shared/design-system/components/ConfirmDialog';
import { contentLessonEditRoute, contentLessonRoute } from '../../../../app/router/routes';
import { PermissionCode, usePermissions } from '@/shared/rbac';
import type { Topic, TopicContext } from '../../topics/types/Topic';
import type { Lesson, LessonStatus } from '../../lessons/types/Lesson';

interface LessonSectionProps {
  context: TopicContext;
  /** Read Only режим (ADR-014): опубликованная программа доступна только для просмотра */
  readOnly?: boolean;
  /** Первичный выбор темы при открытии (Topic Details) — только UI, не логика. */
  defaultTopicId?: number;
  /** Тема зафиксирована (детальная страница темы) — панель выбора темы скрыта. */
  locked?: boolean;
  /** Оценка времени показывается только при реальном наполнении (см. страницу). */
  estimatedHours?: number | null;
  /** Объект темы из детальной страницы (locked): не требуется отдельная выборка списка. */
  topic?: Topic | null;
}

/** Человекочитаемые подписи статуса урока (backend LessonStatus). */
const STATUS_LABELS: Record<LessonStatus, string> = {
  DRAFT: 'Черновик',
  PUBLISHED: 'Опубликован',
  ARCHIVED: 'Архив',
};

/** Fallback для нулевого названия (null title — валидное состояние Draft). */
const UNTITLED_LESSON_LABEL = 'Без названия';

/**
 * Раздел «Уроки» рабочего пространства темы (Workspace): список уроков темы
 * и Draft-first создание. Кнопка «Создать урок» выполняет POST /topics/{id}/lessons
 * без тела, получает LessonResponse (201) и сразу открывает редактор урока —
 * без промежуточной формы. id/title/description/estimatedMinutes/sortOrder/code
 * при создании не отправляются (backend — источник truth).
 * <p>
 * В незакреплённом режиме (страница «Уроки» Content Studio) тема выбирается
 * через {@link TopicPicker}: серверный поиск, выбор и быстрый переход между
 * темами. Выбранная тема синхронизируется с URL (?topicId=) — refresh,
 * share и back/forward сохраняют контекст. Смена темы меняет queryKey уроков,
 * поэтому старый список не отображается под новой темой.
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
  const ctx = useAcademicContext();
  const [searchParams, setSearchParams] = useSearchParams();

  const [pickedTopic, setPickedTopic] = useState<Topic | null>(null);
  const [urlTopicId] = useState<number | null>(() => {
    if (locked) return null;
    const raw = searchParams.get('topicId');
    const parsed = raw != null ? Number(raw) : Number.NaN;
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  });

  // Тема из URL (?topicId=): подгружается детально до первого вмешательства
  // пользователя. Событийный выбор через picker и так приносит полный объект.
  const { data: urlTopic } = useTopicDetail(context, urlTopicId ?? 0, { enabled: urlTopicId != null });

  const selectedTopic = locked ? (topic ?? null) : (pickedTopic ?? urlTopic ?? null);
  const selectedTopicId = locked
    ? (topic?.id ?? defaultTopicId ?? null)
    : selectedTopic?.id ?? null;

  const { data: lessons, isLoading } = useLessons(selectedTopicId);
  const { hasPermission } = usePermissions();

  const createLesson = useCreateLesson(selectedTopicId ?? 0);
  const deleteLesson = useDeleteLesson(selectedTopicId ?? 0);

  const [createError, setCreateError] = useState<string | null>(null);
  const [deleteLessonTarget, setDeleteLessonTarget] = useState<Lesson | null>(null);

  const lessonList = lessons ?? [];
  const hasLessons = lessonList.length > 0;
  const canCreate = !readOnly && selectedTopicId != null && hasPermission(PermissionCode.LESSON_CREATE);

  /** Изменение темы: выбор и clear. URL — единый источник для текущей темы. */
  const handleTopicChange = (next: Topic | null) => {
    setPickedTopic(next);
    setCreateError(null);
    const params = new URLSearchParams(searchParams);
    if (next) {
      params.set('topicId', String(next.id));
    } else {
      params.delete('topicId');
    }
    setSearchParams(params, { replace: true });
  };

  const handleCreateLesson = () => {
    if (selectedTopicId == null || createLesson.isPending) return;
    setCreateError(null);
    createLesson.mutate(undefined, {
      onSuccess: (lesson) => {
        // POST response — источник truth: lessonId берётся только из response.id.
        navigate(contentLessonEditRoute(lesson.topicId, lesson.id));
      },
      onError: (error) => {
        setCreateError(error instanceof Error ? error.message : 'Не удалось создать урок. Попробуйте ещё раз.');
      },
    });
  };

  const contextTrail = [ctx.subjectName, ctx.gradeName].filter((name): name is string => Boolean(name)).join(' · ');

  return (
    <Card variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
      <Box sx={{ px: 2, py: 1.5, display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap' }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Уроки</Typography>
        <Typography
          variant="body2"
          component="span"
          color="text.secondary"
          sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}
        >
          ({lessonList.length})
        </Typography>
        {estimatedHours != null && hasLessons && (
          <Chip
            size="small"
            label={`≈ ${formatAcademicHours(estimatedHours)}`}
            sx={{ bgcolor: 'transparent', color: 'text.secondary', fontWeight: 500, border: '1px dashed', borderColor: 'divider' }}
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

      {createError && (
        <Box sx={{ px: 2, pb: 1.5 }}>
          <Alert severity="error" onClose={() => setCreateError(null)} sx={{ '& .MuiAlert-message': { width: '100%' } }}>
            {createError}
          </Alert>
        </Box>
      )}

      {!locked && (
        <Box sx={{ px: 2, pb: 2 }}>
          <TopicPicker
            context={context}
            value={selectedTopic}
            onChange={handleTopicChange}
          />
          {selectedTopic && contextTrail && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.75 }}>
              {contextTrail}
            </Typography>
          )}
        </Box>
      )}

      <Box sx={{ px: 2, pb: 2 }}>
        {isLoading ? (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} variant="rounded" height={48} />)}
          </Box>
        ) : (
          <Box sx={{ borderRadius: 1, border: '1px solid', borderColor: 'divider', overflow: 'hidden' }}>
            {!selectedTopicId ? (
              <Box sx={{ px: 2, py: 3, textAlign: 'center' }}>
                <Typography variant="body2" color="text.secondary">
                  Выберите тему, чтобы увидеть её уроки
                </Typography>
              </Box>
            ) : !hasLessons ? (
              <Box sx={{ px: 2, py: 2, display: 'flex', alignItems: 'center', gap: 1.5 }}>
                <MenuBookIcon sx={{ fontSize: 20, color: 'text.disabled', flexShrink: 0 }} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.4 }}>
                    Пока нет уроков
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.4, mt: 0.25 }}>
                    Создайте первый урок для этой темы.
                  </Typography>
                </Box>
              </Box>
            ) : (
              <Box>
                {lessonList.map((lesson) => (
                  <LessonRow
                    key={lesson.id}
                    lesson={lesson}
                    readOnly={readOnly}
                    onDelete={() => setDeleteLessonTarget(lesson)}
                  />
                ))}
              </Box>
            )}
          </Box>
        )}
      </Box>

      <ConfirmDialog
        open={!!deleteLessonTarget}
        title="Удаление урока"
        message={`Вы уверены, что хотите удалить урок "${deleteLessonTarget?.title ?? UNTITLED_LESSON_LABEL}"?`}
        confirmLabel="Удалить"
        confirmColor="error"
        isPending={deleteLesson.isPending}
        onConfirm={() => deleteLessonTarget && deleteLesson.mutate(deleteLessonTarget.id, { onSuccess: () => setDeleteLessonTarget(null) })}
        onCancel={() => setDeleteLessonTarget(null)}
      />
    </Card>
  );
};

interface LessonRowProps {
  lesson: Lesson;
  readOnly: boolean;
  onDelete: () => void;
}

/**
 * Строка урока в списке. Клик по основной области открывает рабочее
 * пространство урока (детальную страницу). Действия справа («Редактировать»,
 * «Удалить») останавливают всплытие — они не инициируют переход строки.
 * title=null отображается как «Без названия» (валидное состояние Draft),
 * статус — чипом из backend LessonStatus.
 */
const LessonRow: React.FC<LessonRowProps> = ({ lesson, readOnly, onDelete }) => {
  const navigate = useNavigate();
  const title = lesson.title ?? UNTITLED_LESSON_LABEL;
  const openLesson = () => navigate(contentLessonRoute(lesson.topicId, lesson.id));
  const openEditor = () => navigate(contentLessonEditRoute(lesson.topicId, lesson.id));

  return (
    <Box
      sx={{
        display: 'flex', alignItems: 'center', gap: 2, p: 2,
        borderBottom: '1px solid', borderColor: 'divider',
        '&:hover': { bgcolor: 'action.hover' },
        cursor: 'pointer',
      }}
      onClick={openLesson}
    >
      <Typography variant="body2" color="text.secondary" sx={{ minWidth: 24, fontWeight: 600 }}>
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
        label={STATUS_LABELS[lesson.status]}
        size="small"
        variant={lesson.status === 'PUBLISHED' ? 'filled' : 'outlined'}
        color={lesson.status === 'PUBLISHED' ? 'success' : lesson.status === 'ARCHIVED' ? 'default' : 'default'}
      />
      <Chip label={`v${lesson.currentVersion}`} size="small" variant="outlined" />
      {lesson.estimatedMinutes != null && (
        <Chip label={`${lesson.estimatedMinutes} мин`} size="small" variant="outlined" />
      )}
      <OpenInNewIcon sx={{ fontSize: 16, color: 'text.disabled' }} />
      {!readOnly && (
        <>
          <IconButton
            size="small"
            color="default"
            aria-label={`Редактировать урок ${title}`}
            onClick={(e) => { e.stopPropagation(); openEditor(); }}
          >
            <EditNoteIcon fontSize="small" />
          </IconButton>
          <IconButton
            size="small"
            color="error"
            aria-label={`Удалить урок ${title}`}
            onClick={(e) => { e.stopPropagation(); onDelete(); }}
          >
            <DeleteIcon fontSize="small" />
          </IconButton>
        </>
      )}
    </Box>
  );
};

export default LessonSection;