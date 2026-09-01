import { useState, useEffect } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions,
  Button, TextField, MenuItem, Box, Typography, Alert, Skeleton,
} from '@mui/material';
import { useTopics, useTopicContext } from '../../topics/hooks/useTopics';
import { useLessons } from '../../lessons/hooks/useLessons';
import { useCreateActivity } from '../../activities/hooks/useActivities';
import { mapExerciseToActivityPayload } from '../../activities/utils/activityPayloadHelper';
import type { Exercise } from '../types/Exercise';
import { EXERCISE_TYPE_LABELS } from '../types/Exercise';

interface AttachExerciseToLessonDialogProps {
  open: boolean;
  exercise: Exercise | null;
  onClose: () => void;
  onSuccess?: (lessonId: number) => void;
}

export const AttachExerciseToLessonDialog: React.FC<AttachExerciseToLessonDialogProps> = ({
  open,
  exercise,
  onClose,
  onSuccess,
}) => {
  const context = useTopicContext();
  const [selectedTopicId, setSelectedTopicId] = useState<number | null>(null);
  const [selectedLessonId, setSelectedLessonId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data: topics, isLoading: topicsLoading } = useTopics(context);
  const { data: lessons, isLoading: lessonsLoading } = useLessons(selectedTopicId);
  const createActivity = useCreateActivity();

  useEffect(() => {
    if (open) {
      setSelectedTopicId(null);
      setSelectedLessonId(null);
      setError(null);
    }
  }, [open]);

  useEffect(() => {
    setSelectedLessonId(null);
  }, [selectedTopicId]);

  const handleConfirm = () => {
    if (!exercise || !selectedLessonId) return;

    setError(null);
    createActivity.mutate(
      {
        lessonId: selectedLessonId,
        data: mapExerciseToActivityPayload(exercise),
      },
      {
        onSuccess: () => {
          onSuccess?.(selectedLessonId);
          onClose();
        },
        onError: (err) => {
          setError(err instanceof Error ? err.message : 'Ошибка при добавлении в урок');
        },
      },
    );
  };

  const selectedLesson = lessons?.find((l) => l.id === selectedLessonId);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>
        Использовать в уроке
      </DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
          {exercise && (
            <Alert severity="info" sx={{ mb: 1 }}>
              Упражнение «{exercise.title}» ({EXERCISE_TYPE_LABELS[exercise.exerciseType]}) будет добавлено как активность в выбранный урок.
            </Alert>
          )}

          {error && <Alert severity="error">{error}</Alert>}

          {!context && (
            <Alert severity="info">
              Выберите программу, класс и предмет в шапке страницы для продолжения.
            </Alert>
          )}

          {context && (topicsLoading ? (
            <Skeleton variant="rounded" height={56} />
          ) : (
            <TextField
              label="Тема"
              select
              value={selectedTopicId ?? ''}
              onChange={(e) => setSelectedTopicId(Number(e.target.value) || null)}
              fullWidth
            >
              <MenuItem value="">Выберите тему</MenuItem>
              {topics?.map((topic) => (
                <MenuItem key={topic.id} value={topic.id}>{topic.title}</MenuItem>
              ))}
            </TextField>
          ))}

          {selectedTopicId && (
            lessonsLoading ? (
              <Skeleton variant="rounded" height={56} />
            ) : (
              <TextField
                label="Урок"
                select
                value={selectedLessonId ?? ''}
                onChange={(e) => setSelectedLessonId(Number(e.target.value) || null)}
                fullWidth
              >
                <MenuItem value="">Выберите урок</MenuItem>
                {lessons?.map((lesson) => (
                  <MenuItem key={lesson.id} value={lesson.id}>{lesson.title}</MenuItem>
                ))}
              </TextField>
            )
          )}

          {selectedLesson && (
            <Typography variant="body2" color="text.secondary">
              Активность будет добавлена в конец урока «{selectedLesson.title}».
            </Typography>
          )}
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>Отмена</Button>
        <Button
          variant="contained"
          onClick={handleConfirm}
          disabled={!selectedLessonId || createActivity.isPending}
        >
          {createActivity.isPending ? 'Добавление...' : 'Добавить в урок'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
