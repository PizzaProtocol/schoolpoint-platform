import React, { useEffect, useState } from 'react';
import {
  Box, Typography, Chip, Skeleton, TextField, InputAdornment, List, ListItemButton,
  ListItemText, Divider, Button, ListItem, ListItemAvatar, Avatar, Radio, CircularProgress, Alert,
} from '@mui/material';
import { Search as SearchIcon, LibraryBooks as LibraryIcon, HelpOutline as QuestionIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { alpha, useTheme } from '@mui/material/styles';
import { useExercises } from '../hooks/useExercises';
import { useQuestionsByExercise } from '../../questions/hooks/useQuestions';
import type { Exercise } from '../types/Exercise';
import { EXERCISE_TYPE_LABELS } from '../types/Exercise';
import { QUESTION_TYPE_LABELS } from '../../activities/constants/activityLabels';

interface ExerciseLibraryPickerProps {
  open: boolean;
  selectedExercise: Exercise | null;
  onSelect: (exercise: Exercise) => void;
  existingExerciseIds?: Set<number>;
  onEmptyNavigate?: () => void;
  // Optional second step: select concrete Question from the chosen Exercise
  selectedQuestionId?: string | null;
  onSelectQuestion?: (questionId: string | null) => void;
  enableQuestionStep?: boolean;
}

export const ExerciseLibraryPicker: React.FC<ExerciseLibraryPickerProps> = ({
  open,
  selectedExercise,
  onSelect,
  existingExerciseIds,
  onEmptyNavigate,
  selectedQuestionId,
  onSelectQuestion,
  enableQuestionStep = false,
}) => {
  const theme = useTheme();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    if (!open) {
      setSearch('');
      setDebouncedSearch('');
    }
  }, [open]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 350);
    return () => clearTimeout(timer);
  }, [search]);

  const {
    data: libraryExercises,
    isLoading: libraryLoading,
    isError: libraryIsError,
    refetch: refetchLibrary,
  } = useExercises(
    { search: debouncedSearch || undefined, status: 'PUBLISHED' },
    0,
    20,
    open,
  );

  const filteredContent = React.useMemo(() => {
    const content = libraryExercises?.content ?? [];
    if (!existingExerciseIds || existingExerciseIds.size === 0) return content;
    return content.filter((ex) => !existingExerciseIds.has(ex.id));
  }, [libraryExercises, existingExerciseIds]);

  const hasSearch = debouncedSearch.trim().length > 0;
  // Empty is strictly "loaded successfully and nothing to show": a load
  // failure must never masquerade as an empty library.
  const isEmpty = !libraryLoading && !libraryIsError && filteredContent.length === 0;

  // Question step — fetch questions for the selected exercise when enabled
  const exerciseIdForQuestions = enableQuestionStep && selectedExercise ? selectedExercise.id : null;
  const { data: questions, isLoading: questionsLoading, error: questionsError } = useQuestionsByExercise(
    exerciseIdForQuestions,
  );
  const questionList = React.useMemo(() => questions ?? [], [questions]);

  // Reset question selection when exercise changes
  useEffect(() => {
    if (enableQuestionStep && onSelectQuestion) {
      onSelectQuestion(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedExercise?.id]);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <TextField
        placeholder="Поиск упражнений..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        fullWidth
        size="small"
        InputProps={{
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon fontSize="small" />
            </InputAdornment>
          ),
        }}
      />
      {libraryLoading ? (
        <Skeleton variant="rounded" height={200} />
      ) : libraryIsError ? (
        <Box sx={{ py: 2, px: 2 }}>
          <Alert
            severity="error"
            action={
              <Button color="inherit" size="small" onClick={() => refetchLibrary()}>
                Повторить
              </Button>
            }
          >
            Не удалось загрузить упражнения из библиотеки.
          </Alert>
        </Box>
      ) : isEmpty ? (
        <Box sx={{ py: 4, px: 2, textAlign: 'center' }}>
          <LibraryIcon sx={{ fontSize: 40, color: 'text.disabled', mb: 1 }} />
          <Typography variant="body1" sx={{ fontWeight: 600, mb: 0.5 }}>
            Нет доступных упражнений
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {hasSearch
              ? 'По вашему запросу ничего не найдено. Измените поисковый запрос.'
              : 'В урок можно добавить только опубликованные упражнения из библиотеки.'}
          </Typography>
          <Button
            variant="outlined"
            size="small"
            startIcon={<LibraryIcon />}
            onClick={() => {
              if (onEmptyNavigate) onEmptyNavigate();
              else navigate('/content/exercises');
            }}
          >
            Перейти в библиотеку упражнений
          </Button>
        </Box>
      ) : (
        <Box sx={{ maxHeight: 280, overflow: 'auto', border: '1px solid', borderColor: 'divider', borderRadius: 1 }}>
          <List dense disablePadding>
            {filteredContent.map((exercise, idx) => (
              <React.Fragment key={exercise.id}>
                <ListItemButton
                  selected={selectedExercise?.id === exercise.id}
                  onClick={() => onSelect(exercise)}
                >
                  <ListItemText
                    primary={
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Typography variant="body2" sx={{ fontWeight: 500 }}>{exercise.title}</Typography>
                        <Chip label={exercise.code} size="small" variant="outlined" sx={{ height: 20, fontSize: '0.7rem' }} />
                      </Box>
                    }
                    primaryTypographyProps={{ component: 'div' }}
                    secondary={
                      <Box sx={{ display: 'flex', gap: 0.5, mt: 0.5, flexWrap: 'wrap' }}>
                        <Chip label={EXERCISE_TYPE_LABELS[exercise.exerciseType]} size="small" variant="outlined" sx={{ height: 20 }} />
                        <Chip label={`Вопросов: ${exercise.questionsCount ?? 0}`} size="small" variant="outlined" sx={{ height: 20 }} />
                        {exercise.estimatedTimeMinutes != null && exercise.estimatedTimeMinutes > 0 && (
                          <Chip label={`~${exercise.estimatedTimeMinutes} мин`} size="small" variant="outlined" sx={{ height: 20 }} />
                        )}
                      </Box>
                    }
                    secondaryTypographyProps={{ component: 'div' }}
                  />
                </ListItemButton>
                {idx < filteredContent.length - 1 && <Divider />}
              </React.Fragment>
            ))}
          </List>
        </Box>
      )}
      {selectedExercise && (
        <Box sx={{ p: 1.5, bgcolor: 'action.hover', borderRadius: 1 }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>{selectedExercise.title}</Typography>
          {selectedExercise.description && (
            <Typography variant="caption" color="text.secondary">{selectedExercise.description}</Typography>
          )}
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
            Активность будет создана на основе этого упражнения.
          </Typography>
        </Box>
      )}

      {/* Step 2: Question selection — mandatory when enableQuestionStep */}
      {enableQuestionStep && selectedExercise && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mt: 1 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
            Выберите вопрос из упражнения «{selectedExercise.title}»
          </Typography>
          {questionsLoading && (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
              <CircularProgress size={24} />
            </Box>
          )}
          {questionsError && (
            <Alert severity="error">Не удалось загрузить вопросы упражнения</Alert>
          )}
          {!questionsLoading && !questionsError && questionList.length === 0 && (
            <Alert severity="info">В упражнении пока нет вопросов — будет добавлено всё упражнение.</Alert>
          )}
          {!questionsLoading && !questionsError && questionList.length > 0 && (
            <Box sx={{ maxHeight: 260, overflow: 'auto', border: '1px solid', borderColor: 'divider', borderRadius: 1 }}>
              <List dense disablePadding sx={{ px: 1, py: 1 }}>
                {questionList.map((question) => {
                  const version = question.currentVersion ?? question.publishedVersion;
                  const displayTitle = version?.title?.trim()
                    ? version.title
                    : version?.questionText?.trim()
                      ? version.questionText
                      : 'Без названия';
                  const questionType = version?.questionType;
                  const points = version?.points;
                  const isSelected = selectedQuestionId === question.id;
                  return (
                    <ListItem
                      key={question.id}
                      disablePadding
                      secondaryAction={
                        <Radio
                          checked={isSelected}
                          onChange={() => onSelectQuestion?.(question.id)}
                          value={question.id}
                          sx={{
                            color: theme.palette.text.secondary,
                            '&.Mui-checked': { color: theme.palette.primary.main },
                          }}
                        />
                      }
                      sx={{
                        borderRadius: 1,
                        mb: 0.5,
                        border: '1px solid',
                        borderColor: isSelected ? theme.palette.primary.main : theme.palette.divider,
                        bgcolor: isSelected ? alpha(theme.palette.primary.main, 0.08) : 'transparent',
                      }}
                    >
                      <ListItemButton
                        onClick={() => onSelectQuestion?.(question.id)}
                        dense
                        sx={{ pr: 6 }}
                      >
                        <ListItemAvatar sx={{ minWidth: 36 }}>
                          <Avatar
                            sx={{
                              width: 28,
                              height: 28,
                              bgcolor: isSelected ? alpha(theme.palette.primary.main, 0.16) : theme.palette.action.hover,
                              color: isSelected ? theme.palette.primary.main : theme.palette.text.secondary,
                            }}
                          >
                            <QuestionIcon fontSize="small" />
                          </Avatar>
                        </ListItemAvatar>
                        <ListItemText
                          primaryTypographyProps={{ component: 'div' }}
                          secondaryTypographyProps={{ component: 'div' }}
                          primary={
                            <Typography variant="body2" sx={{ fontWeight: isSelected ? 600 : 400, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                              {displayTitle}
                            </Typography>
                          }
                          secondary={
                            <Box sx={{ display: 'flex', gap: 0.5, mt: 0.3 }}>
                              {questionType != null && (
                                <Chip label={QUESTION_TYPE_LABELS[questionType] ?? questionType} size="small" sx={{ height: 18, fontSize: '0.65rem' }} />
                              )}
                              {points != null && points > 0 && (
                                <Chip label={`${points} баллов`} size="small" variant="outlined" sx={{ height: 18, fontSize: '0.65rem' }} />
                              )}
                            </Box>
                          }
                        />
                      </ListItemButton>
                    </ListItem>
                  );
                })}
              </List>
            </Box>
          )}
          {selectedQuestionId && (
            <Typography variant="caption" color="text.secondary">
              Выбран вопрос — при добавлении будет использовано это упражнение (вопрос доступен внутри него).
            </Typography>
          )}
        </Box>
      )}
    </Box>
  );
};

export default ExerciseLibraryPicker;
