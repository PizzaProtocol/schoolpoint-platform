import { useEffect, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { Box, Alert, Skeleton, Typography, Button, Tabs, Tab } from '@mui/material';
import { useIsAcademicContextReadOnly } from '@/shared/context/academic/useAcademicContext';
import { useAcademicContextUIStore } from '@/shared/context/academic/AcademicContextUIStore';
import { useProgramGradeSubjectId } from '@/shared/hooks/useProgramGradeSubjectId';
import { useTopicDetail, useTopicContext } from '../../topics/hooks/useTopics';
import { useLesson, usePatchLesson, useDeleteLesson } from '../hooks/useLessons';
import { LessonDetailHeader } from '../components/LessonDetailHeader';
import { LessonReadinessPanel } from '../components/LessonReadinessPanel';
import { LessonActivitiesWorkspace } from '../components/LessonActivitiesWorkspace';
import { LessonAudioSection } from '../components/LessonAudioSection';
import { useOptionalAuthState } from '@/app/providers/AuthProvider';
import { hasPermission, PermissionCode } from '@/shared/rbac';
import { LessonHomeworkWorkspace } from '../../homework/components/LessonHomeworkWorkspace';
import { LessonPublishFooter } from '../components/LessonPublishFooter';
import { LessonDialog } from '../components/LessonDialog';
import { ConfirmDialog } from '../../../../shared/design-system/components/ConfirmDialog';
import { contentTopicRoute, contentTopicLessonsRoute, contentLessonEditRoute } from '../../../../app/router/routes';
import { useContentStudioCrumb, type ContentCrumb } from '../../layout/ContentStudioLayout';
import { buildLessonContentViewModel } from '../lifecycle';
import { buildTopicContentViewModel } from '../../topics/lifecycle';
import { useActivities } from '../../activities/hooks/useActivities';
import type { TopicContext } from '../../topics/types/Topic';

/**
 * Вторичная навигация страницы урока: разделы рабочего пространства.
 * Theory tab opens the Lesson Editor canvas (LessonEditorPage).
 * Practice tab shows activities list (LessonActivitiesWorkspace).
 */
type LessonTab = 'theory' | 'practice' | 'homework';

/**
 * Внешняя оболочка: выводит стабильный TopicContext из AcademicContext
 * и рендерит контент только при наличии контекста и валидного topicId из URL.
 */
export const LessonDetailPage: React.FC = () => {
  const context = useTopicContext();
  const { topicId } = useParams<{ topicId: string }>();
  const { openDrawer } = useAcademicContextUIStore();
  const tid = topicId != null && !Number.isNaN(Number(topicId)) ? Number(topicId) : null;

  if (!context) {
    return (
      <Box sx={{ p: 4, textAlign: 'center' }}>
        <Typography variant="h6" gutterBottom>Рабочий контекст не выбран</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Для просмотра урока выберите образовательную систему, программу, класс и предмет.
        </Typography>
        <Button variant="contained" onClick={() => openDrawer('topics')}>Выбрать контекст</Button>
      </Box>
    );
  }

  if (tid == null) {
    return (
      <Alert severity="warning" sx={{ m: 3 }}>
        Некорректный идентификатор темы в адресе урока.
      </Alert>
    );
  }

  return <LessonDetailContent context={context} topicId={tid} />;
};

interface LessonDetailContentProps {
  context: TopicContext;
  topicId: number;
}

const LessonDetailContent: React.FC<LessonDetailContentProps> = ({ context, topicId }) => {
  const { lessonId } = useParams<{ lessonId: string }>();
  const navigate = useNavigate();
  const setCrumb = useContentStudioCrumb();

  const readOnly = useIsAcademicContextReadOnly();
  // Tolerant auth read: outside AuthProvider (unit tests / standalone previews)
  // the attach button stays hidden instead of throwing.
  const authState = useOptionalAuthState();
  const canEditLesson =
    !readOnly &&
    (authState?.isSystemAdmin === true ||
      hasPermission(authState?.user?.permissions ?? [], PermissionCode.LESSON_EDIT));
  const { data: programGradeSubjectId, isLoading: pgsLoading } = useProgramGradeSubjectId(
    context.programId,
    context.gradeId,
    context.subjectId,
  );

  const lid = lessonId != null && !Number.isNaN(Number(lessonId)) ? Number(lessonId) : null;

  const { data: lesson, isLoading: lessonLoading } = useLesson(topicId, lid);
  const { data: topic, isLoading: topicLoading } = useTopicDetail(context, topicId);

  useEffect(() => {
    const crumbs: ContentCrumb[] = [];
    if (topic && lesson) {
      crumbs.push({ label: topic.title, href: contentTopicRoute(topic.id) });
    }
    if (lesson) {
      crumbs.push({ label: lesson.title ?? 'Без названия' });
    }
    setCrumb(crumbs.length > 0 ? crumbs : null);
    return () => setCrumb(null);
  }, [topic, lesson, setCrumb]);

  const patchLesson = usePatchLesson(topicId, lid ?? -1);
  const deleteLesson = useDeleteLesson(topicId);

  const topicModel = topic ? buildTopicContentViewModel(topic, { readOnly }) : null;
  const lessonModel = lesson ? buildLessonContentViewModel(lesson, {
    readOnly,
  }) : null;

  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const activeTab: LessonTab = rawTab === 'practice' || rawTab === 'homework' ? rawTab : 'theory';

  const { data: activitiesData } = useActivities(lid ?? -1);
  const activitiesCount = activitiesData?.length ?? 0;

  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formMinutes, setFormMinutes] = useState('');

  const openEdit = () => {
    if (!lesson) return;
    setFormTitle(lesson.title ?? '');
    setFormDescription(lesson.description ?? '');
    setFormMinutes(lesson.estimatedMinutes?.toString() ?? '');
    setDialogOpen(true);
  };

  const handleSave = () => {
    if (!lesson) return;
    patchLesson.mutate(
      {
        title: formTitle.trim(),
        description: formDescription.trim() ? formDescription.trim() : null,
        estimatedMinutes: formMinutes ? Number(formMinutes) : null,
      },
      { onSuccess: () => { setDialogOpen(false); } },
    );
  };

  const handleDeleteConfirm = () => {
    if (!lesson) return;
    // Если в уроке есть активности — удаление заблокировано на бэкенде (409),
    // поэтому не позволяем подтвердить удаление с активностями.
    if (lesson.activities && lesson.activities.length > 0) {
      return;
    }
    deleteLesson.mutate(lesson.id, {
      onSuccess: () => navigate(contentTopicLessonsRoute(lesson.topicId)),
    });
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
      {lessonLoading || topicLoading || !topicModel || !lessonModel ? (
        <Skeleton variant="rounded" height={220} />
      ) : !lesson ? (
        <Alert severity="warning">Урок не найден</Alert>
      ) : (
        <>
          <LessonDetailHeader
            lesson={lesson}
            readOnly={readOnly}
            model={lessonModel}
            onEdit={openEdit}
            onDelete={() => setDeleteOpen(true)}
          />

          <LessonReadinessPanel topicId={topicId} lessonId={lesson.id} readOnly={readOnly} />

          <Box sx={{ borderBottom: '1px solid', borderColor: 'divider' }}>
            <Tabs
              value={activeTab}
              onChange={(_e, v: LessonTab) => setSearchParams({ tab: v }, { replace: true })}
              sx={{
                minHeight: 40,
                '& .MuiTabs-indicator': { height: 2, borderRadius: 1 },
              }}
            >
              <Tab
                value="theory"
                label="Теория и материалы"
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
              <Tab
                value="practice"
                label={`Практика и задания (${activitiesCount})`}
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
              <Tab
                value="homework"
                label="Домашнее задание"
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
            </Tabs>
          </Box>

          {activeTab === 'theory' && (
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, py: 4 }}>
              <Typography variant="h6" color="text.secondary">
                Теоретический материал урока
              </Typography>
              <Typography variant="body2" color="text.disabled">
                Создайте и отредактируйте содержание урока в редакторе
              </Typography>
              <Button
                variant="contained"
                onClick={() => navigate(contentLessonEditRoute(topicId, lid ?? lesson.id))}
              >
                Открыть редактор урока
              </Button>
            </Box>
          )}

          {activeTab === 'practice' && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <LessonActivitiesWorkspace lessonId={lesson.id} readOnly={readOnly} />
              <LessonAudioSection lessonId={lesson.id} canEdit={canEditLesson} />
            </Box>
          )}

          {activeTab === 'homework' && (
            <LessonHomeworkWorkspace lessonId={lesson.id} readOnly={readOnly} />
          )}

          <LessonPublishFooter
            topicModel={topicModel}
            onOpenTopic={() => navigate(contentTopicRoute(lesson.topicId))}
          />
        </>
      )}

      <LessonDialog
        open={dialogOpen}
        title="Редактировать урок"
        titleValue={formTitle}
        descriptionValue={formDescription}
        minutesValue={formMinutes}
        isPending={patchLesson.isPending}
        onTitleChange={setFormTitle}
        onDescriptionChange={setFormDescription}
        onMinutesChange={setFormMinutes}
        onSave={handleSave}
        onClose={() => setDialogOpen(false)}
      />

      <ConfirmDialog
        open={deleteOpen}
        title="Удаление урока"
        message={
          lesson?.activities && lesson.activities.length > 0
            ? `В уроке "${lesson.title}" есть активности (${lesson.activities.length}). Сначала удалите их, затем удалите урок.`
            : `Вы уверены, что хотите удалить урок "${lesson?.title ?? ''}"?`
        }
        confirmLabel="Удалить"
        confirmColor="error"
        isPending={deleteLesson.isPending}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteOpen(false)}
      />
    </Box>
  );
};

export default LessonDetailPage;