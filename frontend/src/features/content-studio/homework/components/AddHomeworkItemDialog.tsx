import React, { useCallback, useMemo, useState } from 'react';
import {
  Box, Typography, Button, Dialog, DialogTitle, DialogContent, DialogActions,
  Radio, RadioGroup, FormControlLabel, FormControl, FormLabel, Skeleton, Alert,
  TextField, Chip,
} from '@mui/material';
import { Search as SearchIcon } from '@mui/icons-material';
import { useActivities } from '../../activities/hooks/useActivities';
import { useQuizList } from '../hooks/useQuizList';
import { useDebounce } from '../../../../shared/hooks/useDebounce';
import type { HomeworkItemType } from '../types/Homework';

interface AddHomeworkItemDialogProps {
  open: boolean;
  lessonId: number;
  existingItemIds: Set<number>;
  existingTestIds: Set<string>;
  canViewQuiz: boolean;
  isPending: boolean;
  onConfirm: (type: HomeworkItemType, exerciseId: number | null, testId: string | null) => void;
  onCancel: () => void;
}

export const AddHomeworkItemDialog: React.FC<AddHomeworkItemDialogProps> = ({
  open,
  lessonId,
  existingItemIds,
  existingTestIds,
  canViewQuiz,
  isPending,
  onConfirm,
  onCancel,
}) => {
  const [selectedType, setSelectedType] = useState<HomeworkItemType>('EXERCISE');
  const [selectedExerciseId, setSelectedExerciseId] = useState<number | null>(null);
  const [selectedTestId, setSelectedTestId] = useState<string | null>(null);
  const [searchValue, setSearchValue] = useState('');
  const debouncedSearch = useDebounce(searchValue, 300);

  const { data: activities, isLoading: activitiesLoading } = useActivities(
    open ? lessonId : null,
  );

  const { data: quizPage, isLoading: quizzesLoading, isError: quizzesError } = useQuizList(
    open && selectedType === 'TEST' ? { search: debouncedSearch || undefined, size: 20 } : undefined,
  );

  const exercises = useMemo(
    () => (activities ?? []).filter((a) => !existingItemIds.has(a.id)),
    [activities, existingItemIds],
  );

  const quizzes = useMemo(
    () => (quizPage?.content ?? []).filter((q) => !existingTestIds.has(q.id)),
    [quizPage, existingTestIds],
  );

  const resetState = useCallback(() => {
    setSelectedType('EXERCISE');
    setSelectedExerciseId(null);
    setSelectedTestId(null);
    setSearchValue('');
  }, []);

  const handleConfirm = () => {
    if (selectedType === 'EXERCISE' && selectedExerciseId != null) {
      onConfirm('EXERCISE', selectedExerciseId, null);
    } else if (selectedType === 'TEST' && selectedTestId != null) {
      onConfirm('TEST', null, selectedTestId);
    }
  };

  const canSubmit =
    (selectedType === 'EXERCISE' && selectedExerciseId != null) ||
    (selectedType === 'TEST' && selectedTestId != null);

  return (
    <Dialog
      open={open}
      onClose={() => { resetState(); onCancel(); }}
      maxWidth="sm"
      fullWidth
      aria-labelledby="add-homework-item-title"
    >
      <DialogTitle sx={{ fontWeight: 600 }} id="add-homework-item-title">
        Добавить задание
      </DialogTitle>
      <DialogContent>
        <FormControl component="fieldset" fullWidth sx={{ mt: 1 }}>
          <FormLabel component="legend" sx={{ mb: 1 }}>Тип задания</FormLabel>
          <RadioGroup
            row
            value={selectedType}
            onChange={(e) => {
              setSelectedType(e.target.value as HomeworkItemType);
              setSelectedExerciseId(null);
              setSelectedTestId(null);
              setSearchValue('');
            }}
            aria-label="Тип задания"
          >
            <FormControlLabel value="EXERCISE" control={<Radio size="small" />} label="Упражнение" />
            {canViewQuiz && (
              <FormControlLabel value="TEST" control={<Radio size="small" />} label="Тест" />
            )}
          </RadioGroup>
        </FormControl>

        {selectedType === 'EXERCISE' && (
          <Box sx={{ mt: 2 }}>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              Выберите упражнение
            </Typography>
            {activitiesLoading ? (
              <Skeleton variant="rounded" height={120} />
            ) : exercises.length === 0 ? (
              <Alert severity="info">
                В этом уроке нет доступных упражнений.
              </Alert>
            ) : (
              <RadioGroup
                value={selectedExerciseId ?? ''}
                onChange={(e) => setSelectedExerciseId(Number(e.target.value))}
                aria-label="Выберите упражнение"
              >
                {exercises.map((activity) => (
                  <FormControlLabel
                    key={activity.id}
                    value={activity.id}
                    control={<Radio size="small" />}
                    label={
                      <Box>
                        <Typography variant="body2" sx={{ fontWeight: 500 }}>
                          {activity.title}
                        </Typography>
                        {activity.description && (
                          <Typography variant="caption" color="text.secondary">
                            {activity.description}
                          </Typography>
                        )}
                      </Box>
                    }
                    sx={{ alignItems: 'flex-start', my: 0.5 }}
                  />
                ))}
              </RadioGroup>
            )}
          </Box>
        )}

        {selectedType === 'TEST' && (
          <Box sx={{ mt: 2 }}>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              Выберите тест
            </Typography>
            <TextField
              size="small"
              placeholder="Поиск теста..."
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              fullWidth
              sx={{ mb: 1.5 }}
              slotProps={{
                input: {
                  startAdornment: <SearchIcon fontSize="small" sx={{ mr: 1, color: 'text.disabled' }} />,
                },
              }}
              inputProps={{ 'aria-label': 'Поиск теста' }}
            />
            {quizzesLoading ? (
              <Skeleton variant="rounded" height={120} />
            ) : quizzesError ? (
              <Alert severity="error">Не удалось загрузить список тестов.</Alert>
            ) : quizzes.length === 0 ? (
              <Alert severity="info">
                {debouncedSearch
                  ? 'По вашему запросу тесты не найдены.'
                  : 'Тесты не найдены.'}
              </Alert>
            ) : (
              <RadioGroup
                value={selectedTestId ?? ''}
                onChange={(e) => setSelectedTestId(e.target.value)}
                aria-label="Выберите тест"
              >
                {quizzes.map((quiz) => (
                  <FormControlLabel
                    key={quiz.id}
                    value={quiz.id}
                    control={<Radio size="small" />}
                    label={
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                        <Typography variant="body2" sx={{ fontWeight: 500 }}>
                          {quiz.title}
                        </Typography>
                        <Chip label={quiz.quizType} size="small" variant="outlined" sx={{ height: 18, fontSize: '0.65rem' }} />
                        <Chip label={quiz.status} size="small" variant="outlined" sx={{ height: 18, fontSize: '0.65rem' }} />
                        <Typography variant="caption" color="text.secondary">
                          {quiz.questionCount} вопросов
                        </Typography>
                      </Box>
                    }
                    sx={{ alignItems: 'flex-start', my: 0.5 }}
                  />
                ))}
              </RadioGroup>
            )}
          </Box>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={() => { resetState(); onCancel(); }} disabled={isPending}>
          Отмена
        </Button>
        <Button
          variant="contained"
          onClick={handleConfirm}
          disabled={!canSubmit || isPending}
        >
          Добавить
        </Button>
      </DialogActions>
    </Dialog>
  );
};
