import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import {
  Box, Typography, Button, Skeleton, Card, Divider,
} from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import { useTopics, useCreateTopic, useUpdateTopic, useDeleteTopic, usePublishTopic, useArchiveTopic } from '../hooks/useTopics';
import { ConfirmDialog } from '../../../../shared/design-system/components/ConfirmDialog';
import { useContentEditorService } from '../../services/content-editor.service';
import { ContentLifecycleStatus } from '../../lifecycle/ContentLifecycleStatus';
import { ContentLifecycleActions } from '../../lifecycle/ContentLifecycleActions';
import { ContentLifecyclePublish } from '../../lifecycle/ContentLifecyclePublish';
import { ContentLifecycleHint } from '../../lifecycle/ContentLifecycleHint';
import { ContentLifecycleReadiness } from '../../lifecycle/ContentLifecycleReadiness';
import { ContentLifecycleContext } from '../../lifecycle/ContentLifecycleContext';
import { buildTopicContentViewModel } from '../lifecycle';
import { TopicDialog } from './TopicDialog';
import { topicHasContent } from './topicMeta';
import { formatAcademicHours, formatExercisesCount, formatLessonsCount } from '../../../../shared/utils/formatters';
import { formatDate } from '../../../../shared/utils/date-utils';
import { usePermissions } from '../../../../shared/rbac/hooks/usePermissions';
import { PermissionCode } from '../../../../shared/rbac/constants/permission-codes';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { ProposeTopicDialog } from '../../../suggestions/components/ProposeTopicDialog';
import { useUserPreferences } from '../../settings/hooks/useUserPreferences';
import { topicLessonsProgress } from '../utils/effectiveTarget';
import {
  mapTopicSaveError,
  parseTargetLessonsCountInput,
  TARGET_LESSONS_COUNT_VALIDATION_MESSAGE,
} from '../utils/topicForm';
import type { Topic, TopicContext } from '../types/Topic';

interface TopicSectionProps {
  context: TopicContext;
  title: string;
  /** Read Only режим (ADR-014): опубликованная программа доступна только для просмотра */
  readOnly?: boolean;
}

/**
 * Карточка темы — два смысловых блока, читается сверху вниз:
 * <p>
 * ВЕРХНИЙ БЛОК — СОСТОЯНИЕ темы («В каком состоянии?»): название, краткое
 * описание, статус и версия, и сразу под ними действие «Опубликовать».
 * Статус → версия → публикация воспринимаются единым жизненным циклом.
 * <p>
 * НИЖНИЙ БЛОК — ДЕЙСТВИЕ («Что нужно сделать дальше?»): готовность
 * к публикации (прогресс «X из N требований») и следующий шаг.
 * <p>
 * Футер — вторичные метаданные.
 * <p>
 * Без правой колонки и панели: жизненный цикл встроен в контент
 * (справа — только компактные иконки действий). Бизнес-логика, API
 * и lifecycle НЕ меняются — только композиция.
 */
interface TopicRowProps {
  topic: Topic;
  readOnly?: boolean;
  defaultLessonsPerTopic?: number | null;
  isPublishing: boolean;
  onEdit: (topic: Topic) => void;
  onPublish: (id: number) => void;
  onDelete: (topic: Topic) => void;
  onArchive: (id: number) => void;
}

/**
 * Карточка отдельной темы — переиспользуется на странице Topic Details
 * и внутри списков (TopicSection). Композиция компонентов lifecycle,
 * бизнес-логики не содержит.
 */
export const TopicRow: React.FC<TopicRowProps> = ({
  topic, readOnly = false, defaultLessonsPerTopic, isPublishing,
  onEdit, onPublish, onDelete, onArchive,
}) => {
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [descriptionOverflows, setDescriptionOverflows] = useState(false);
  const descriptionRef = useRef<HTMLParagraphElement>(null);

  /** Показывает переключатель описания, только если текст не помещается в 2 строки. */
  useLayoutEffect(() => {
    const el = descriptionRef.current;
    if (!el) return;
    setDescriptionOverflows(el.scrollHeight > el.clientHeight + 1);
  }, [topic.description]);

  const model = buildTopicContentViewModel(topic, { readOnly });
  /** Оценка времени показывается только при реальном наполнении (уроки + активности). */
  const showHours = topicHasContent(topic);
  const targetLabel = topic.targetLessonsCount != null
    ? `Цель: ${formatLessonsCount(topic.targetLessonsCount)}`
    : 'Цель: по умолчанию';
  const progress = topic.lessonCount != null
    ? topicLessonsProgress(topic, defaultLessonsPerTopic)
    : null;
  /** Единая строка футера: только вторичная информация, без фона и иконок. */
  const metaParts = [
    topic.estimatedHours != null && showHours ? formatAcademicHours(topic.estimatedHours) : null,
    topic.lessonCount != null ? formatLessonsCount(topic.lessonCount) : null,
    progress ? `Наполнение: ${progress.label}` : null,
    targetLabel,
    topic.activityCount != null ? formatExercisesCount(topic.activityCount) : null,
    topic.updatedAt ? `обновлено ${formatDate(topic.updatedAt)}` : null,
  ].filter((part): part is string => part != null);

  return (
    <Card
      variant="outlined"
      sx={{
        overflow: 'hidden',
        borderRadius: 2,
        transition: 'box-shadow 160ms ease, border-color 160ms ease',
        '&:hover': { boxShadow: 1, borderColor: 'divider' },
      }}
    >
      <Box sx={{ px: 2, pt: 1.5, pb: 1.25, display: 'flex', flexDirection: 'column', gap: 1 }}>
        {/* Название темы + компактные действия (только иконки) */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
          <Typography
            variant="body2"
            sx={{ minWidth: 28, textAlign: 'right', color: 'text.secondary', fontWeight: 600, flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}
          >
            {topic.sortOrder}.
          </Typography>
          <Typography
            component="span"
            variant="body1"
            sx={{
              fontWeight: 600,
              flex: 1,
              minWidth: 0,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {topic.title}
          </Typography>
          {!readOnly && (
            <ContentLifecycleActions
              model={model}
              onEdit={() => onEdit(topic)}
              onDelete={() => onDelete(topic)}
              onArchive={() => onArchive(topic.id)}
            />
          )}
        </Box>

        {/* Краткое описание — видимо всегда (обрезается до 2 строк) */}
        {topic.description ? (
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
            <Typography
              ref={descriptionRef}
              variant="body2"
              color="text.secondary"
              sx={{
                width: '100%',
                lineHeight: 1.5,
                ...(descriptionExpanded
                  ? {}
                  : {
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }),
              }}
            >
              {topic.description}
            </Typography>
            {descriptionOverflows && (
              <Button
                size="small"
                onClick={() => setDescriptionExpanded((v) => !v)}
                sx={{
                  px: 0,
                  mx: -1,
                  mt: 0.25,
                  textTransform: 'none',
                  color: 'text.secondary',
                  fontWeight: 500,
                }}
              >
                {descriptionExpanded ? 'Скрыть описание' : 'Показать полностью'}
              </Button>
            )}
          </Box>
        ) : (
          <Typography variant="body2" color="text.disabled">
            Описание отсутствует
          </Typography>
        )}

        {/* Статус и версия — часть жизненного цикла темы */}
        <ContentLifecycleStatus model={model} />

        {/* Действие «Опубликовать» — связано со статусом темы, в том же блоке */}
        {!readOnly && (
          <ContentLifecyclePublish
            model={model}
            isPending={isPublishing}
            onPublish={() => onPublish(topic.id)}
            compact
          />
        )}

        <ContentLifecycleContext model={model} />
      </Box>

      {/* Разделитель: состояние темы → «что нужно сделать дальше» */}
      {!readOnly && (model.checklist.length > 0 || model.nextStep) && (
        <Divider />
      )}

      {/* Нижний блок: готовность к публикации и следующий шаг */}
      {!readOnly && (
        <Box sx={{ px: 2, py: 1.25, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          {model.checklist.length > 0 && <ContentLifecycleReadiness model={model} />}
          {model.nextStep && <ContentLifecycleHint model={model} />}
        </Box>
      )}

      {/* 6. Метаданные: приглушённая строка (дополнительная информация) */}
      {metaParts.length > 0 && (
        <Typography
          variant="caption"
          color="text.disabled"
          sx={{
            display: 'block',
            px: 2,
            py: 1,
            borderTop: '1px solid',
            borderColor: 'divider',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {metaParts.join(' · ')}
        </Typography>
      )}
    </Card>
  );
};

export const TopicSection: React.FC<TopicSectionProps> = ({ context, title, readOnly = false }) => {
  const { t } = useTranslation();
  const { data: topics, isLoading } = useTopics(context);
  const createTopic = useCreateTopic(context);
  const updateTopic = useUpdateTopic(context);
  const deleteTopic = useDeleteTopic(context);
  const publishTopic = usePublishTopic(context);
  const archiveTopic = useArchiveTopic(context);
  const editor = useContentEditorService();
  const { hasPermission } = usePermissions();
  const { data: userPreferences } = useUserPreferences();
  const defaultLessonsPerTopic = userPreferences?.defaultLessonsPerTopic;

  const canCreateTopicDirectly = hasPermission(PermissionCode.TOPIC_CREATE);
  const canProposeTopic = hasPermission(PermissionCode.TOPIC_PROPOSAL_CREATE);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [proposeDialogOpen, setProposeDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Topic | null>(null);
  const [editTarget, setEditTarget] = useState<Topic | null>(null);

  const [formTitle, setFormTitle] = useState('');
  const [description, setDescription] = useState('');
  const [sortOrder, setSortOrder] = useState('');
  const [estimatedHours, setEstimatedHours] = useState('');
  const [targetLessonsCount, setTargetLessonsCount] = useState('');
  const [sortOrderError, setSortOrderError] = useState<string | null>(null);
  const [targetLessonsCountError, setTargetLessonsCountError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const resetForm = () => {
    setFormTitle('');
    setDescription('');
    setSortOrder('');
    setEstimatedHours('');
    setTargetLessonsCount('');
    setSortOrderError(null);
    setTargetLessonsCountError(null);
    setFormError(null);
    setEditTarget(null);
  };

  const openCreate = () => {
    resetForm();
    const nextSortOrder = topics?.reduce((max, t) => Math.max(max, t.sortOrder), 0) ?? 0;
    setSortOrder(String(nextSortOrder + 1));
    setDialogOpen(true);
  };

  const openPropose = () => {
    setProposeDialogOpen(true);
  };

  const openEdit = (topic: Topic) => {
    setEditTarget(topic);
    setFormTitle(topic.title);
    setDescription(topic.description || '');
    setSortOrder(String(topic.sortOrder));
    setEstimatedHours(topic.estimatedHours?.toString() || '');
    setTargetLessonsCount(
      topic.targetLessonsCount != null ? String(topic.targetLessonsCount) : '',
    );
    setSortOrderError(null);
    setTargetLessonsCountError(null);
    setFormError(null);
    setDialogOpen(true);
  };

  const handleSave = async () => {
    const parsedTarget = parseTargetLessonsCountInput(targetLessonsCount);
    setSortOrderError(null);
    setTargetLessonsCountError(null);
    setFormError(null);
    if (parsedTarget.error) {
      setTargetLessonsCountError(t(parsedTarget.error || TARGET_LESSONS_COUNT_VALIDATION_MESSAGE));
      return;
    }

    const data = {
      title: formTitle,
      description: description || null,
      sortOrder: sortOrder ? Number(sortOrder) : 0,
      estimatedHours: estimatedHours ? Number(estimatedHours) : null,
      targetLessonsCount: parsedTarget.value,
    };
    try {
      if (editTarget) {
        await updateTopic.mutateAsync({ id: editTarget.id, data });
      } else {
        await createTopic.mutateAsync(data);
      }
      setDialogOpen(false);
      resetForm();
    } catch (err) {
      const mapped = mapTopicSaveError(err);
      setSortOrderError(mapped.sortOrderError);
      setTargetLessonsCountError(mapped.targetLessonsCountError ? t(mapped.targetLessonsCountError) : null);
      setFormError(mapped.formError);
    }
  };

  /** Открывает редактор темы через сервис навигации (сам определяет контекст). */
  const handleEdit = useCallback(async (topic: Topic) => {
    if (editor.isPreparing) return;
    const ready = await editor.openEditor({ kind: 'topic', entityId: topic.id, code: topic.code });
    if (ready) openEdit(topic);
  }, [editor]);

  const handlePublish = useCallback((id: number) => publishTopic.mutate(id), [publishTopic]);
  const handleArchive = useCallback((id: number) => archiveTopic.mutate(id), [archiveTopic]);
  const handleDeleteRequest = useCallback((topic: Topic) => setDeleteTarget(topic), []);

  if (isLoading) {
    return (
      <Box sx={{ p: 2, pl: 5, display: 'flex', flexDirection: 'column', gap: 1 }}>
        {Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} variant="rounded" height={44} />)}
      </Box>
    );
  }

  return (
    <Box sx={{ p: 2, pl: 5, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="subtitle2" color="text.secondary">
          Темы «{title}» ({topics?.length ?? 0})
        </Typography>
        {!readOnly && canCreateTopicDirectly && (
          <Button size="small" startIcon={<AddIcon />} onClick={openCreate}>
            Добавить тему
          </Button>
        )}
        {!readOnly && !canCreateTopicDirectly && canProposeTopic && (
          <Button size="small" startIcon={<AddIcon />} onClick={openPropose}>
            Предложить тему
          </Button>
        )}
      </Box>

      {(!topics || topics.length === 0) && (
        <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
          В этом предмете пока нет тем
        </Typography>
      )}

      {topics?.map((topic) => (
        <TopicRow
          key={topic.id}
          topic={topic}
          readOnly={readOnly}
          defaultLessonsPerTopic={defaultLessonsPerTopic}
          isPublishing={publishTopic.isPending}
          onEdit={(t) => void handleEdit(t)}
          onPublish={handlePublish}
          onDelete={handleDeleteRequest}
          onArchive={handleArchive}
        />
      ))}

      <TopicDialog
        open={dialogOpen}
        title={editTarget ? 'Редактировать тему' : 'Создать тему'}
        titleValue={formTitle}
        descriptionValue={description}
        sortOrderValue={sortOrder}
        estimatedHoursValue={estimatedHours}
        targetLessonsCountValue={targetLessonsCount}
        isPending={createTopic.isPending || updateTopic.isPending}
        sortOrderError={sortOrderError}
        targetLessonsCountError={targetLessonsCountError}
        formError={formError}
        onTitleChange={setFormTitle}
        onDescriptionChange={setDescription}
        onSortOrderChange={(v) => { setSortOrderError(null); setSortOrder(v); }}
        onEstimatedHoursChange={setEstimatedHours}
        onTargetLessonsCountChange={(v) => { setTargetLessonsCountError(null); setTargetLessonsCount(v); }}
        onResetTargetLessonsCount={() => { setTargetLessonsCountError(null); setTargetLessonsCount(''); }}
        onSave={handleSave}
        onClose={() => { setDialogOpen(false); resetForm(); }}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Удаление темы"
        message={`Вы уверены, что хотите удалить тему "${deleteTarget?.title}"?`}
        confirmLabel="Удалить"
        confirmColor="error"
        isPending={deleteTopic.isPending}
        onConfirm={() => deleteTarget && deleteTopic.mutate(deleteTarget.id, { onSuccess: () => setDeleteTarget(null) })}
        onCancel={() => setDeleteTarget(null)}
      />

      <ProposeTopicDialog
        open={proposeDialogOpen}
        onClose={() => setProposeDialogOpen(false)}
        programGradeSubjectId={context.subjectId}
      />
    </Box>
  );
};
