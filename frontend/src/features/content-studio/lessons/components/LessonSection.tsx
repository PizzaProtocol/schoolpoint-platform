import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Typography, Button, IconButton, Chip, Skeleton, Card,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField,
} from '@mui/material';
import {
  Add as AddIcon, Delete as DeleteIcon, MenuBook as MenuBookIcon,
  OpenInNew as OpenInNewIcon,
} from '@mui/icons-material';
import { useTopics } from '../../topics/hooks/useTopics';
import { formatAcademicHours } from '../../../../shared/utils/formatters';
import { useLessons, useCreateLesson, useDeleteLesson } from '../../lessons/hooks/useLessons';
import { ConfirmDialog } from '../../../../shared/design-system/components/ConfirmDialog';
import { contentLessonRoute } from '../../../../app/router/routes';
import type { TopicContext } from '../../topics/types/Topic';
import type { Lesson } from '../../lessons/types/Lesson';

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
}

/**
 * Раздел «Уроки» рабочего пространства темы (Workspace): список уроков темы
 * с созданием и удалением. Содержимое конкретного урока (активности) открывается
 * на его детальной странице, поэтому строки списка ведут на неё.
 * <p>
 * Контейнер списка (bordered box) рендерится всегда — пустое состояние живёт
 * внутри него, поэтому при появлении первого урока layout не меняется.
 */
export const LessonSection: React.FC<LessonSectionProps> = ({
  context,
  readOnly = false,
  defaultTopicId,
  locked = false,
  estimatedHours,
}) => {
  const { data: topics } = useTopics(context);
  const [selectedTopicId, setSelectedTopicId] = useState<number | null>(defaultTopicId ?? null);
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

  const selectedTopic = topics?.find((t) => t.id === selectedTopicId);
  const lessonList = lessons ?? [];
  const hasLessons = lessonList.length > 0;

  const openAddLesson = () => {
    setLessonTitle('');
    setLessonCode('');
    setLessonDescription('');
    setLessonMinutes('');
    setLessonSortOrder(1);
    setLessonDialogOpen(true);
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
        {selectedTopic && !locked && (
          <Chip
            size="small"
            color="secondary"
            variant="outlined"
            label={selectedTopic.title}
            onDelete={() => setSelectedTopicId(null)}
          />
        )}
        <Box sx={{ flex: 1 }} />
        {!readOnly && selectedTopicId != null && (
          <Button
            size="small"
            variant="contained"
            startIcon={<AddIcon />}
            onClick={openAddLesson}
            sx={{ flexShrink: 0, minHeight: 28, px: 1.75 }}
          >
            {hasLessons ? 'Добавить урок' : 'Создать урок'}
          </Button>
        )}
      </Box>

      {!locked && (
        <Box sx={{ px: 2, pb: 2 }}>
          <Box sx={{ p: 1.25, borderRadius: 1, border: '1px dashed', borderColor: 'divider' }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, display: 'block', mb: 0.75 }}>
              Выберите тему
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
          </Box>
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
                    Создайте первый урок — он появится в этом списке.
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
    </Card>
  );
};

interface LessonRowProps {
  lesson: Lesson;
  readOnly: boolean;
  onDelete: () => void;
}

/**
 * Строка урока в списке. Клик открывает детальную страницу урока (Workspace
 * с активностями). Управление активностями здесь не дублируется — оно живёт
 * на странице урока (LessonActivitiesWorkspace).
 */
const LessonRow: React.FC<LessonRowProps> = ({ lesson, readOnly, onDelete }) => {
  const navigate = useNavigate();

  return (
    <Box
      sx={{
        display: 'flex', alignItems: 'center', gap: 2, p: 2,
        borderBottom: '1px solid', borderColor: 'divider',
        '&:hover': { bgcolor: 'action.hover' },
        cursor: 'pointer',
      }}
      onClick={() => navigate(contentLessonRoute(lesson.topicId, lesson.id))}
    >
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
      <OpenInNewIcon sx={{ fontSize: 16, color: 'text.disabled' }} />
      {!readOnly && (
        <IconButton size="small" color="error" onClick={(e) => { e.stopPropagation(); onDelete(); }}>
          <DeleteIcon fontSize="small" />
        </IconButton>
      )}
    </Box>
  );
};

export default LessonSection;