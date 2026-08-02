import { useState } from 'react';
import {
  Box, Paper, Typography, Button, IconButton, Chip, Skeleton,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField, MenuItem,
} from '@mui/material';
import {
  Add as AddIcon, Delete as DeleteIcon, ExpandMore as ExpandMoreIcon,
  ExpandLess as ExpandLessIcon,
} from '@mui/icons-material';
import { useCurriculums } from '../../../features/programs/hooks/useCurriculums';
import { useTopics } from '../../../features/programs/hooks/useTopics';
import { useLessons, useCreateLesson, useDeleteLesson } from '../../../features/programs/hooks/useLessons';
import { useActivities, useCreateActivity, useDeleteActivity } from '../../../features/programs/hooks/useActivities';
import { ConfirmDialog } from '../../../shared/design-system/components/ConfirmDialog';
import type { Lesson } from '../../../features/programs/types/Lesson';
import type { Activity, ActivityType } from '../../../features/programs/types/Activity';
import type { CurriculumSubject } from './CurriculumTopicsWorkspace';

const ACTIVITY_TYPES: ActivityType[] = ['QUIZ', 'MEDIA', 'TASK', 'ASSIGNMENT'];

interface LessonsActivitiesWorkspaceProps {
  subjectId: number;
  subject: CurriculumSubject;
  initialCurriculumId?: number | null;
}

export const LessonsActivitiesWorkspace: React.FC<LessonsActivitiesWorkspaceProps> = ({
  subjectId,
  subject,
  initialCurriculumId,
}) => {
  const { data: curriculums } = useCurriculums(subjectId);

  const [selectedCurriculumId, setSelectedCurriculumId] = useState<number | null>(initialCurriculumId ?? null);
  const [selectedTopicId, setSelectedTopicId] = useState<number | null>(null);

  const { data: topics } = useTopics(selectedCurriculumId);
  const { data: lessons, isLoading } = useLessons(selectedTopicId);

  const createLesson = useCreateLesson(selectedTopicId ?? 0);
  const deleteLesson = useDeleteLesson(selectedTopicId ?? 0);

  const [lessonDialogOpen, setLessonDialogOpen] = useState(false);
  const [deleteLessonTarget, setDeleteLessonTarget] = useState<Lesson | null>(null);
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonCode, setLessonCode] = useState('');
  const [lessonDescription, setLessonDescription] = useState('');
  const [lessonMinutes, setLessonMinutes] = useState('');
  const [lessonSortOrder, setLessonSortOrder] = useState(1);

  const selectedCurriculum = curriculums?.find((c) => c.id === selectedCurriculumId) ?? curriculums?.[0];
  const effectiveCurriculumId = selectedCurriculumId ?? selectedCurriculum?.id ?? null;
  const selectedTopic = topics?.find((t) => t.id === selectedTopicId);

  const handleCurriculumChange = (curriculumId: number) => {
    setSelectedCurriculumId(curriculumId);
    setSelectedTopicId(null);
  };

  const handleLessonCreate = () => {
    if (!selectedTopicId) return;
    createLesson.mutate(
      {
        topicId: selectedTopicId,
        code: lessonCode,
        title: lessonTitle,
        description: lessonDescription || undefined,
        estimatedMinutes: lessonMinutes ? Number(lessonMinutes) : undefined,
        sortOrder: lessonSortOrder,
      },
      {
        onSuccess: () => {
          setLessonDialogOpen(false);
          setLessonTitle('');
          setLessonCode('');
          setLessonDescription('');
          setLessonMinutes('');
          setLessonSortOrder(1);
        },
      },
    );
  };

  if (!effectiveCurriculumId) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Typography variant="h6" sx={{ fontWeight: 600 }}>Уроки</Typography>
        <Paper sx={{ p: 4, borderRadius: 2, textAlign: 'center' }}>
          <Typography variant="body1" color="text.secondary">
            В предмете ещё нет учебных планов — создайте план во вкладке «Учебные планы»
          </Typography>
        </Paper>
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Typography variant="h6" sx={{ fontWeight: 600 }}>Уроки</Typography>
          {selectedCurriculum && (
            <Chip
              label={selectedCurriculum.title}
              size="small"
              color="primary"
              onDelete={selectedCurriculumId != null ? () => { setSelectedCurriculumId(null); setSelectedTopicId(null); } : undefined}
            />
          )}
          {selectedTopic && (
            <Chip
              label={selectedTopic.title}
              size="small"
              color="secondary"
              onDelete={() => setSelectedTopicId(null)}
            />
          )}
        </Box>
        <Button size="small" startIcon={<AddIcon />} disabled={!selectedTopicId} onClick={() => {
          setLessonTitle('');
          setLessonCode('');
          setLessonDescription('');
          setLessonMinutes('');
          setLessonSortOrder(1);
          setLessonDialogOpen(true);
        }}>
          Добавить урок
        </Button>
      </Box>

      <Paper sx={{ p: 2, borderRadius: 2 }}>
        <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
          1. Выберите учебный план ({subject.subjectName}, {subject.gradeLevel} класс)
        </Typography>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
          {curriculums?.map((c) => (
            <Chip
              key={c.id}
              label={`${c.sortOrder}. ${c.title}`}
              color={c.id === effectiveCurriculumId ? 'primary' : 'default'}
              variant={c.id === effectiveCurriculumId ? 'filled' : 'outlined'}
              onClick={() => handleCurriculumChange(c.id)}
              sx={{ cursor: 'pointer', fontWeight: 500 }}
            />
          ))}
        </Box>
        <Typography variant="subtitle2" color="text.secondary" sx={{ mt: 2, mb: 1 }}>
          2. Выберите тему
        </Typography>
        {!topics || topics.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            В этом учебном плане пока нет тем
          </Typography>
        ) : (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {topics.map((topic) => (
              <Chip
                key={topic.id}
                label={topic.title}
                color={topic.id === selectedTopicId ? 'secondary' : 'default'}
                variant={topic.id === selectedTopicId ? 'filled' : 'outlined'}
                onClick={() => setSelectedTopicId(topic.id)}
                sx={{ cursor: 'pointer', fontWeight: 500 }}
              />
            ))}
          </Box>
        )}
      </Paper>

      {isLoading ? (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} variant="rounded" height={48} />)}
        </Box>
      ) : !selectedTopicId ? (
        <Paper sx={{ p: 4, borderRadius: 2, textAlign: 'center' }}>
          <Typography variant="body1" color="text.secondary">
            Выберите тему, чтобы увидеть её уроки
          </Typography>
        </Paper>
      ) : !lessons || lessons.length === 0 ? (
        <Paper sx={{ p: 4, borderRadius: 2, textAlign: 'center' }}>
          <Typography variant="body1" color="text.secondary">
            В этой теме пока нет уроков
          </Typography>
        </Paper>
      ) : (
        <Paper sx={{ borderRadius: 2, overflow: 'hidden' }}>
          {lessons.map((lesson) => (
            <LessonRow
              key={lesson.id}
              lesson={lesson}
              onDelete={() => setDeleteLessonTarget(lesson)}
            />
          ))}
        </Paper>
      )}

      <Dialog open={lessonDialogOpen} onClose={() => setLessonDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Создать урок</DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
            <TextField label="Название" value={lessonTitle} onChange={(e) => setLessonTitle(e.target.value)} fullWidth required />
            <TextField label="Код" value={lessonCode} onChange={(e) => setLessonCode(e.target.value)} fullWidth required helperText="Уникальный код урока" />
            <TextField label="Описание" value={lessonDescription} onChange={(e) => setLessonDescription(e.target.value)} fullWidth multiline rows={3} />
            <TextField label="Длительность (минуты)" type="number" value={lessonMinutes} onChange={(e) => setLessonMinutes(e.target.value)} fullWidth />
            <TextField label="Порядок сортировки" type="number" value={lessonSortOrder} onChange={(e) => setLessonSortOrder(Number(e.target.value))} fullWidth />
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setLessonDialogOpen(false)}>Отмена</Button>
          <Button variant="contained" onClick={handleLessonCreate} disabled={!lessonTitle || !lessonCode}>
            Сохранить
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={!!deleteLessonTarget}
        title="Удаление урока"
        message={`Вы уверены, что хотите удалить урок "${deleteLessonTarget?.title}"?`}
        confirmLabel="Удалить"
        confirmColor="error"
        isPending={deleteLesson.isPending}
        onConfirm={() => deleteLessonTarget && deleteLesson.mutate(deleteLessonTarget.id, { onSuccess: () => setDeleteLessonTarget(null) })}
        onCancel={() => setDeleteLessonTarget(null)}
      />
    </Box>
  );
};

interface LessonRowProps {
  lesson: Lesson;
  onDelete: () => void;
}

const LessonRow: React.FC<LessonRowProps> = ({ lesson, onDelete }) => {
  const [expanded, setExpanded] = useState(false);
  const { data: activities, isLoading } = useActivities(expanded ? lesson.id : null);
  const createActivity = useCreateActivity(lesson.id);
  const deleteActivity = useDeleteActivity(lesson.id);

  const [activityDialogOpen, setActivityDialogOpen] = useState(false);
  const [deleteActivityTarget, setDeleteActivityTarget] = useState<Activity | null>(null);
  const [activityTitle, setActivityTitle] = useState('');
  const [activityCode, setActivityCode] = useState('');
  const [activityType, setActivityType] = useState<string>('TASK');
  const [activitySortOrder, setActivitySortOrder] = useState(1);

  const handleActivityCreate = () => {
    createActivity.mutate(
      {
        lessonId: lesson.id,
        code: activityCode,
        title: activityTitle,
        activityType,
        sortOrder: activitySortOrder,
      },
      {
        onSuccess: () => {
          setActivityDialogOpen(false);
          setActivityTitle('');
          setActivityCode('');
          setActivityType('TASK');
          setActivitySortOrder(1);
        },
      },
    );
  };

  return (
    <Box sx={{ borderBottom: '1px solid', borderColor: 'divider' }}>
      <Box
        sx={{
          display: 'flex', alignItems: 'center', gap: 2, p: 2,
          '&:hover': { bgcolor: 'action.hover' },
          cursor: 'pointer',
        }}
        onClick={() => setExpanded(!expanded)}
      >
        {expanded ? <ExpandLessIcon color="action" /> : <ExpandMoreIcon color="action" />}
        <Typography variant="body2" color="text.secondary" sx={{ minWidth: 24, fontWeight: 600 }}>
          {lesson.sortOrder}
        </Typography>
        <Box sx={{ flex: 1 }}>
          <Typography variant="body1" sx={{ fontWeight: 500 }}>{lesson.title}</Typography>
          {lesson.description && (
            <Typography variant="caption" color="text.secondary">{lesson.description}</Typography>
          )}
        </Box>
        <Chip label={`v${lesson.currentVersion}`} size="small" variant="outlined" />
        {lesson.estimatedMinutes != null && (
          <Chip label={`${lesson.estimatedMinutes} мин`} size="small" variant="outlined" />
        )}
        <IconButton size="small" color="error" onClick={(e) => { e.stopPropagation(); onDelete(); }}>
          <DeleteIcon fontSize="small" />
        </IconButton>
      </Box>
      {expanded && (
        <Box sx={{ p: 2, pl: 7, display: 'flex', flexDirection: 'column', gap: 1, bgcolor: 'action.hover' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography variant="subtitle2" color="text.secondary">
              Активности урока ({activities?.length ?? 0})
            </Typography>
            <Button size="small" startIcon={<AddIcon />} onClick={() => {
              setActivityTitle('');
              setActivityCode('');
              setActivityType('TASK');
              setActivitySortOrder(1);
              setActivityDialogOpen(true);
            }}>
              Добавить активность
            </Button>
          </Box>
          {isLoading && <Skeleton variant="rounded" height={40} />}
          {!isLoading && (!activities || activities.length === 0) && (
            <Typography variant="body2" color="text.secondary">
              Активностей пока нет
            </Typography>
          )}
          {activities?.map((activity, idx) => (
            <Box
              key={activity.id}
              sx={{
                display: 'flex', alignItems: 'center', gap: 2, p: 1.5,
                borderBottom: idx < activities.length - 1 ? '1px solid' : 'none',
                borderColor: 'divider',
                '&:hover': { bgcolor: 'background.paper' },
              }}
            >
              <Typography variant="body2" color="text.secondary" sx={{ minWidth: 24, fontWeight: 600 }}>
                {activity.sortOrder}
              </Typography>
              <Box sx={{ flex: 1 }}>
                <Typography variant="body1" sx={{ fontWeight: 500 }}>{activity.title}</Typography>
              </Box>
              <Chip label={activity.activityType} size="small" variant="outlined" />
              <IconButton size="small" color="error" onClick={() => setDeleteActivityTarget(activity)}>
                <DeleteIcon fontSize="small" />
              </IconButton>
            </Box>
          ))}

          <Dialog open={activityDialogOpen} onClose={() => setActivityDialogOpen(false)} maxWidth="sm" fullWidth>
            <DialogTitle sx={{ fontWeight: 600 }}>Создать активность</DialogTitle>
            <DialogContent>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
                <TextField label="Название" value={activityTitle} onChange={(e) => setActivityTitle(e.target.value)} fullWidth required />
                <TextField label="Код" value={activityCode} onChange={(e) => setActivityCode(e.target.value)} fullWidth required />
                <TextField
                  label="Тип активности"
                  select
                  value={activityType}
                  onChange={(e) => setActivityType(e.target.value)}
                  fullWidth
                >
                  {ACTIVITY_TYPES.map((type) => (
                    <MenuItem key={type} value={type}>{type}</MenuItem>
                  ))}
                </TextField>
                <TextField label="Порядок сортировки" type="number" value={activitySortOrder} onChange={(e) => setActivitySortOrder(Number(e.target.value))} fullWidth />
              </Box>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2 }}>
              <Button onClick={() => setActivityDialogOpen(false)}>Отмена</Button>
              <Button variant="contained" onClick={handleActivityCreate} disabled={!activityTitle || !activityCode}>
                Сохранить
              </Button>
            </DialogActions>
          </Dialog>

          <ConfirmDialog
            open={!!deleteActivityTarget}
            title="Удаление активности"
            message={`Вы уверены, что хотите удалить активность "${deleteActivityTarget?.title}"?`}
            confirmLabel="Удалить"
            confirmColor="error"
            isPending={deleteActivity.isPending}
            onConfirm={() => deleteActivityTarget && deleteActivity.mutate(deleteActivityTarget.id, { onSuccess: () => setDeleteActivityTarget(null) })}
            onCancel={() => setDeleteActivityTarget(null)}
          />
        </Box>
      )}
    </Box>
  );
};

export default LessonsActivitiesWorkspace;