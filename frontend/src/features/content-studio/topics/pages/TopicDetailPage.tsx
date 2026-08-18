import { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Box, Alert, Skeleton, Typography, Button, Tabs, Tab } from '@mui/material';
import { useAcademicContext, useIsAcademicContextReadOnly } from '@/shared/context/academic/useAcademicContext';
import { useAcademicContextUIStore } from '@/shared/context/academic/AcademicContextUIStore';
import { useProgramGradeSubjectId } from '@/shared/hooks/useProgramGradeSubjectId';
import { useTopicDetail, useUpdateTopic, useDeleteTopic, usePublishTopic, useArchiveTopic, useTopicContext } from '../hooks/useTopics';
import { useContentEditorService } from '../../services/content-editor.service';
import { TopicDialog } from '../components/TopicDialog';
import { TopicDetailHeader } from '../components/TopicDetailHeader';
import { TopicPublishPanel } from '../components/TopicPublishPanel';
import { ConfirmDialog } from '../../../../shared/design-system/components/ConfirmDialog';
import { LessonSection } from '../../lessons/components/LessonSection';
import { PublishedProgramBanner } from '../../components/PublishedProgramBanner';
import { topicHasContent } from '../components/topicMeta';
import { CONTENT_ROUTES, contentTopicRoute } from '../../../../app/router/routes';
import { useContentStudioCrumb } from '../../layout/ContentStudioLayout';
import { buildTopicContentViewModel } from '../lifecycle';
import type { Topic, TopicContext } from '../types/Topic';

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

const TopicDetailContent: React.FC<TopicDetailContentProps> = ({ context, topicId }) => {
  const navigate = useNavigate();
  const setCrumb = useContentStudioCrumb();

  const ctx = useAcademicContext();
  const readOnly = useIsAcademicContextReadOnly();
  const { data: programGradeSubjectId, isLoading: pgsLoading } = useProgramGradeSubjectId(
    context.programId,
    context.gradeId,
    context.subjectId,
  );

  const { data: topic, isLoading: topicLoading } = useTopicDetail(context, topicId);
  const model = topic ? buildTopicContentViewModel(topic, { readOnly }) : null;

  useEffect(() => {
    if (!topic) return;
    setCrumb({ label: topic.title, href: contentTopicRoute(topic.id) });
    return () => setCrumb(null);
  }, [topic, setCrumb]);

  const updateTopic = useUpdateTopic(context);
  const deleteTopic = useDeleteTopic(context);
  const publishTopic = usePublishTopic(context);
  const archiveTopic = useArchiveTopic(context);
  const editor = useContentEditorService();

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
  const [formSortOrder, setFormSortOrder] = useState(1);
  const [formEstimatedHours, setFormEstimatedHours] = useState('');

  const resetForm = () => {
    setFormTitle('');
    setFormDescription('');
    setFormSortOrder(1);
    setFormEstimatedHours('');
  };

  const openEdit = (target: Topic) => {
    setFormTitle(target.title);
    setFormDescription(target.description || '');
    setFormSortOrder(target.sortOrder);
    setFormEstimatedHours(target.estimatedHours?.toString() || '');
    setDialogOpen(true);
  };

  const handleEdit = useCallback(async (target: Topic) => {
    if (editor.isPreparing) return;
    const ready = await editor.openEditor({ kind: 'topic', entityId: target.id, code: target.code });
    if (ready) openEdit(target);
  }, [editor]);

  const handleSave = () => {
    if (!topic) return;
    updateTopic.mutate(
      { id: topic.id, data: {
        title: formTitle,
        description: formDescription || undefined,
        sortOrder: formSortOrder,
        estimatedHours: formEstimatedHours ? Number(formEstimatedHours) : undefined,
      } },
      { onSuccess: () => { setDialogOpen(false); resetForm(); } },
    );
  };

  const handlePublish = useCallback(() => { if (topic) publishTopic.mutate(topic.id); }, [publishTopic, topic]);
  const handleArchive = useCallback(() => { if (topic) archiveTopic.mutate(topic.id); }, [archiveTopic, topic]);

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
        Не удалось определить структуру программы для выбранного класса.
      </Alert>
    );
  }

  return (
    <Box sx={{ p: { xs: 2, sm: 3 }, display: 'flex', flexDirection: 'column', gap: 2 }}>
      {readOnly && ctx.programId != null && <PublishedProgramBanner programId={ctx.programId} />}

      {topicLoading ? (
        <Skeleton variant="rounded" height={220} />
      ) : !topic || !model ? (
        <Alert severity="warning">Тема не найдена</Alert>
      ) : (
        <>
          <TopicDetailHeader
            topic={topic}
            readOnly={readOnly}
            model={model}
            context={contextTrail || undefined}
            onEdit={handleEdit}
            onDelete={() => setDeleteOpen(true)}
            onArchive={handleArchive}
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
        isPending={updateTopic.isPending}
        onTitleChange={setFormTitle}
        onDescriptionChange={setFormDescription}
        onSortOrderChange={setFormSortOrder}
        onEstimatedHoursChange={setFormEstimatedHours}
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
