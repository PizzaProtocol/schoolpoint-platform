import { useCallback, useEffect, useState, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Box, Alert, Skeleton, Typography, Button, Tabs, Tab } from '@mui/material';
import { useAcademicContext, useIsAcademicContextReadOnly } from '@/shared/context/academic/useAcademicContext';
import { useAcademicContextUIStore } from '@/shared/context/academic/AcademicContextUIStore';
import { useProgramGradeSubjectId } from '@/shared/hooks/useProgramGradeSubjectId';
import { useTopicDetail, useUpdateTopic, useDeleteTopic, usePublishTopic, useArchiveTopic, useRestoreTopic, useTopicContext } from '../hooks/useTopics';
import { TopicDialog } from '../components/TopicDialog';
import { TopicDetailHeader } from '../components/TopicDetailHeader';
import { TopicPublishPanel } from '../components/TopicPublishPanel';
import { ConfirmDialog } from '../../../../shared/design-system/components/ConfirmDialog';
import { ApiError } from '../../../../shared/api/errors/ApiError';
import { LessonSection } from '../../lessons/components/LessonSection';
import { topicHasContent } from '../components/topicMeta';
import { CONTENT_ROUTES, contentTopicRoute } from '../../../../app/router/routes';
import { useContentStudioCrumb } from '../../layout/ContentStudioLayout';
import { buildTopicContentViewModel } from '../lifecycle';
import { useUserPreferences } from '../../settings/hooks/useUserPreferences';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import {
  mapTopicSaveError,
  parseTargetLessonsCountInput,
  TARGET_LESSONS_COUNT_VALIDATION_MESSAGE,
} from '../utils/topicForm';
import type { TopicContext } from '../types/Topic';

/**
 * Вторичная навигация детальной страницы темы: разделы рабочего пространства.
 * В Workflow тема идёт «Уроки → Упражнения → Тесты → Публикация», а Tabs —
 * это способ переключаться между рабочими разделами, поэтому они разделены.
 * Ещё не реализованные разделы показаны как обычные disabled-вкладки —
 * без roadmap-подписей («скоро») внутри production UI.
 */
const TOPIC_TABS: ReadonlyArray<{ label: string; disabled?: boolean }> = [
  { label: 'Уроки' },
  { label: 'Активности', disabled: true },
  { label: 'Тесты', disabled: true },
  { label: 'Материалы', disabled: true },
  { label: 'История', disabled: true },
];

/**
 * Внешняя оболочка: выводит стабильный TopicContext (только синхронные
 * идентификаторы AcademicContext) и рендерит контент только при наличии
 * контекста. Содержимое монтируется с гарантированно не-null контекстом,
 * поэтому hooks контента не имеют «null»-масок и ключей от async-данных.
 */
export const TopicDetailPage: React.FC = () => {
  const context = useTopicContext();
  const { topicId } = useParams<{ topicId: string }>();
  const { openDrawer } = useAcademicContextUIStore();
  const id = topicId != null && !Number.isNaN(Number(topicId)) ? Number(topicId) : null;

  if (!context) {
    return (
      <Box sx={{ p: 4, textAlign: 'center' }}>
        <Typography variant="h6" gutterBottom>Рабочий контекст не выбран</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Для просмотра темы выберите образовательную систему, программу, класс и предмет.
        </Typography>
        <Button variant="contained" onClick={() => openDrawer('topics')}>Выбрать контекст</Button>
      </Box>
    );
  }

  if (id == null) {
    return (
      <Alert severity="warning" sx={{ m: 3 }}>
        Некорректный идентификатор темы.
      </Alert>
    );
  }

  return <TopicDetailContent context={context} topicId={id} />;
};

interface TopicDetailContentProps {
  context: TopicContext;
  topicId: number;
}

const isDev = import.meta.env.DEV;

const TopicDetailContent: React.FC<TopicDetailContentProps> = ({ context, topicId }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const setCrumb = useContentStudioCrumb();

  const ctx = useAcademicContext();
  const readOnly = useIsAcademicContextReadOnly();
  const { data: programGradeSubjectId, isLoading: pgsLoading, error: pgsError } = useProgramGradeSubjectId(
    context.programId,
    context.gradeId,
    context.subjectId,
  );

  const { data: topic, isLoading: topicLoading, error: topicError } = useTopicDetail(context, topicId);
  const model = topic ? buildTopicContentViewModel(topic, { readOnly }) : null;

  const diagnosticInfo = useMemo(() => ({
    topicId,
    status: topic?.status,
    publishedVersion: topic?.publishedVersion,
    currentVersion: topic?.currentVersion,
    snapshotId: topic?.snapshotId,
    programGradeSubjectId,
    readOnly,
    topicLoading,
    pgsLoading,
    topicError: topicError ? { message: topicError.message, name: topicError.name } : null,
    pgsError: pgsError ? { message: pgsError.message, name: pgsError.name } : null,
  }), [topicId, topic, programGradeSubjectId, readOnly, topicLoading, pgsLoading, topicError, pgsError]);

  useEffect(() => {
    if (topic) {
      console.info('[TopicWorkspace] Topic loaded:', diagnosticInfo);
    }
  }, [topic, diagnosticInfo]);

  useEffect(() => {
    if (topicError) {
      console.error('[TopicWorkspace] Topic query failed:', {
        topicId,
        status: topic?.status,
        error: topicError,
      });
    }
  }, [topicError, topicId, topic]);

  useEffect(() => {
    if (pgsError) {
      console.error('[TopicWorkspace] ProgramGradeSubject resolution failed:', {
        context,
        error: pgsError,
      });
    }
  }, [pgsError, context]);

  useEffect(() => {
    if (!topic) return;
    setCrumb({ label: topic.title, href: contentTopicRoute(topic.id) });
    return () => setCrumb(null);
  }, [topic, setCrumb]);

  const updateTopic = useUpdateTopic(context);
  const deleteTopic = useDeleteTopic(context);
  const publishTopic = usePublishTopic(context);
  const archiveTopic = useArchiveTopic(context);
  const restoreTopic = useRestoreTopic(context);
  const { data: userPreferences } = useUserPreferences();
  const defaultLessonsPerTopic = userPreferences?.defaultLessonsPerTopic;

  // Короткий трейл места темы («Математика · 6 класс»); полный путь — в шапке Layout.
  const contextTrail = [
    ctx.subjectName,
    ctx.gradeName,
  ].filter((name): name is string => Boolean(name)).join(' · ');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('Уроки');
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formSortOrder, setFormSortOrder] = useState('');
  const [formEstimatedHours, setFormEstimatedHours] = useState('');
  const [formTargetLessonsCount, setFormTargetLessonsCount] = useState('');
  const [sortOrderError, setSortOrderError] = useState<string | null>(null);
  const [targetLessonsCountError, setTargetLessonsCountError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const resetForm = () => {
    setFormTitle('');
    setFormDescription('');
    setFormSortOrder('');
    setFormEstimatedHours('');
    setFormTargetLessonsCount('');
    setSortOrderError(null);
    setTargetLessonsCountError(null);
    setFormError(null);
  };

  const openEdit = () => {
    if (!topic) return;
    setFormTitle(topic.title);
    setFormDescription(topic.description || '');
    setFormSortOrder(String(topic.sortOrder));
    setFormEstimatedHours(topic.estimatedHours?.toString() || '');
    setFormTargetLessonsCount(
      topic.targetLessonsCount != null ? String(topic.targetLessonsCount) : '',
    );
    setSortOrderError(null);
    setTargetLessonsCountError(null);
    setFormError(null);
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!topic) return;
    const parsedTarget = parseTargetLessonsCountInput(formTargetLessonsCount);
    setSortOrderError(null);
    setTargetLessonsCountError(null);
    setFormError(null);
    if (parsedTarget.error) {
      setTargetLessonsCountError(t(parsedTarget.error || TARGET_LESSONS_COUNT_VALIDATION_MESSAGE));
      return;
    }
    try {
      await updateTopic.mutateAsync({
        id: topic.id, data: {
          title: formTitle,
          description: formDescription || null,
          sortOrder: formSortOrder ? Number(formSortOrder) : 0,
          estimatedHours: formEstimatedHours ? Number(formEstimatedHours) : null,
          targetLessonsCount: parsedTarget.value,
        },
      });
      setDialogOpen(false);
      resetForm();
    } catch (err) {
      const mapped = mapTopicSaveError(err);
      setSortOrderError(mapped.sortOrderError);
      setTargetLessonsCountError(mapped.targetLessonsCountError ? t(mapped.targetLessonsCountError) : null);
      setFormError(mapped.formError);
    }
  };

  const handlePublish = useCallback(() => { if (topic) publishTopic.mutate(topic.id); }, [publishTopic, topic]);
  const handleArchive = useCallback(() => { if (topic) archiveTopic.mutate(topic.id); }, [archiveTopic, topic]);
  const handleRestore = useCallback(() => { if (topic) restoreTopic.mutate(topic.id); }, [restoreTopic, topic]);

  const handleDeleteConfirm = () => {
    if (!topic) return;
    deleteTopic.mutate(topic.id, { onSuccess: () => navigate(CONTENT_ROUTES.topics) });
  };

  if (pgsLoading) {
    return <Skeleton variant="rounded" height={200} />;
  }

  if (!programGradeSubjectId) {
    return (
      <Alert severity="warning" sx={{ m: 3 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
          Не удалось определить структуру программы
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {isDev && pgsError
            ? `Ошибка: ${pgsError instanceof ApiError ? pgsError.message : pgsError.message || 'Неизвестная ошибка'}`
            : 'Не удалось определить структуру программы для выбранного класса.'}
        </Typography>
        {isDev && (
          <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
            Программа: {context.programId} | Класс: {context.gradeId} | Предмет: {context.subjectId}
          </Typography>
        )}
      </Alert>
    );
  }

  return (
    <Box sx={{ p: { xs: 2, sm: 3 }, display: 'flex', flexDirection: 'column', gap: 2 }}>
      {topicLoading ? (
        <Skeleton variant="rounded" height={220} />
      ) : topicError ? (
        <Alert severity="error" sx={{ m: 3 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
            Ошибка загрузки темы
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {isDev && topicError instanceof ApiError
              ? `Код ${topicError.status}: ${topicError.message}`
              : 'Не удалось загрузить данные темы. Попробуйте обновить страницу.'}
          </Typography>
          {isDev && (
            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
              Topic ID: {topicId} | PGS ID: {programGradeSubjectId ?? 'не определён'}
            </Typography>
          )}
        </Alert>
      ) : !topic || !model ? (
        <Alert severity="warning">Тема не найдена</Alert>
      ) : (
        <>
          <TopicDetailHeader
            topic={topic}
            readOnly={readOnly}
            defaultLessonsPerTopic={defaultLessonsPerTopic}
            context={contextTrail || undefined}
            onEdit={openEdit}
            onDelete={() => setDeleteOpen(true)}
            onPublish={handlePublish}
            onArchive={handleArchive}
            onRestore={handleRestore}
          />

          <Box sx={{ borderBottom: '1px solid', borderColor: 'divider' }}>
            <Tabs
              value={activeTab}
              onChange={(_e, v: string) => setActiveTab(v)}
              sx={{
                minHeight: 40,
                '& .MuiTabs-indicator': { height: 2, borderRadius: 1 },
              }}
            >
              {TOPIC_TABS.map((tab) => (
                <Tab
                  key={tab.label}
                  value={tab.label}
                  label={tab.label}
                  disabled={tab.disabled}
                  sx={{
                    textTransform: 'none',
                    fontWeight: 600,
                    minHeight: 40,
                    px: 2.5,
                    color: 'text.secondary',
                    borderRadius: 1,
                    '&.Mui-selected': { color: 'text.primary', fontWeight: 700 },
                    '&:hover': { color: 'text.primary', bgcolor: 'action.hover' },
                  }}
                />
              ))}
            </Tabs>
          </Box>
          {activeTab === 'Уроки' && (
            <LessonSection
              context={context}
              readOnly={readOnly}
              defaultTopicId={topic.id}
              locked
              estimatedHours={topicHasContent(topic) ? topic.estimatedHours : undefined}
              topic={topic}
            />
          )}

          <TopicPublishPanel
            model={model}
            isPublishing={publishTopic.isPending}
            onPublish={handlePublish}
          />
        </>
      )}

      <TopicDialog
        open={dialogOpen}
        title="Редактировать тему"
        titleValue={formTitle}
        descriptionValue={formDescription}
        sortOrderValue={formSortOrder}
        estimatedHoursValue={formEstimatedHours}
        targetLessonsCountValue={formTargetLessonsCount}
        isPending={updateTopic.isPending}
        sortOrderError={sortOrderError}
        targetLessonsCountError={targetLessonsCountError}
        formError={formError}
        onTitleChange={setFormTitle}
        onDescriptionChange={setFormDescription}
        onSortOrderChange={(v) => { setSortOrderError(null); setFormSortOrder(v); }}
        onEstimatedHoursChange={setFormEstimatedHours}
        onTargetLessonsCountChange={(v) => { setTargetLessonsCountError(null); setFormTargetLessonsCount(v); }}
        onResetTargetLessonsCount={() => { setTargetLessonsCountError(null); setFormTargetLessonsCount(''); }}
        onSave={handleSave}
        onClose={() => { setDialogOpen(false); resetForm(); }}
      />

      <ConfirmDialog
        open={deleteOpen}
        title="Удаление темы"
        message={`Вы уверены, что хотите удалить тему "${topic?.title}"?`}
        confirmLabel="Удалить"
        confirmColor="error"
        isPending={deleteTopic.isPending}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteOpen(false)}
      />
    </Box>
  );
};

export default TopicDetailPage;
