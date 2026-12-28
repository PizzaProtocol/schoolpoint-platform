import { useCallback, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Box,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  List,
  ListItemButton,
  ListItemText,
  ListItemIcon,
  ListItem,
  ListItemAvatar,
  Avatar,
  CircularProgress,
  Alert,
  Typography,
  Chip,
  InputAdornment,
  TextField,
  IconButton,
  Radio,
} from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { ArrowBack as ArrowBackIcon, Search as SearchIcon, HelpOutline as QuestionIcon, Quiz as QuizIcon } from '@mui/icons-material';
import { useActivities } from '../../content-studio/activities/hooks/useActivities';
import { useQuestionsByExercise } from '../../content-studio/questions/hooks/useQuestions';
import { ACTIVITY_TYPE_LABELS, QUESTION_TYPE_LABELS } from '../../content-studio/activities/constants/activityLabels';
import type { Activity } from '../../content-studio/activities/types/Activity';

interface QuestionPickerModalProps {
  open: boolean;
  lessonId: number;
  onClose: () => void;
  onSelect: (activityId: number, questionId: string) => void;
}

/**
 * Modal for selecting a single question from an existing activity to reference
 * on the lesson canvas. Two steps:
 *   Step 1 — pick an activity (uses existing useActivities hook)
 *   Step 2 — pick a single question via radio (uses existing useQuestionsByExercise)
 */
export function QuestionPickerModal({ open, lessonId, onClose, onSelect }: QuestionPickerModalProps): ReactNode {
  const theme = useTheme();
  const [step, setStep] = useState<1 | 2>(1);
  const [selectedActivity, setSelectedActivity] = useState<Activity | null>(null);
  const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const { data: activities, isLoading: activitiesLoading, error: activitiesError } = useActivities(lessonId, {
    search: step === 1 ? (search || undefined) : undefined,
    enabled: open && step === 1,
  });

  const exerciseId = selectedActivity?.exerciseId ?? null;
  const { data: questions, isLoading: questionsLoading, error: questionsError } = useQuestionsByExercise(
    open && step === 2 ? exerciseId : null,
  );

  const activityList = activities ?? [];
  const questionList = useMemo(() => questions ?? [], [questions]);

  const handleActivitySelect = useCallback((activity: Activity) => {
    setSelectedActivity(activity);
    setSelectedQuestionId(null);
    setSearch('');
    setStep(2);
  }, []);

  const handleBack = useCallback(() => {
    setStep(1);
    setSelectedActivity(null);
    setSelectedQuestionId(null);
    setSearch('');
  }, []);

  const handleClose = useCallback(() => {
    setStep(1);
    setSelectedActivity(null);
    setSelectedQuestionId(null);
    setSearch('');
    onClose();
  }, [onClose]);

  const handleConfirm = useCallback(() => {
    if (selectedActivity != null && selectedQuestionId != null) {
      onSelect(selectedActivity.id, selectedQuestionId);
      setStep(1);
      setSelectedActivity(null);
      setSelectedQuestionId(null);
      setSearch('');
    }
  }, [selectedActivity, selectedQuestionId, onSelect]);

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="sm"
      fullWidth
      disableRestoreFocus
      disableScrollLock
      PaperProps={{
        sx: { borderRadius: 2 },
      }}
    >
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1, pb: 1 }}>
        {step === 2 && (
          <IconButton onClick={handleBack} size="small" sx={{ mr: 0.5, color: 'primary.main' }}>
            <ArrowBackIcon fontSize="small" />
          </IconButton>
        )}
        <QuestionIcon color="primary" />
        <Typography variant="h6" component="span">
          {step === 1 ? 'Выберите упражнение урока' : `Вопросы: ${selectedActivity?.title ?? 'Без названия'}`}
        </Typography>
      </DialogTitle>

      {step === 1 && (
        <>
          <Box sx={{ px: 3, pb: 1 }}>
            <TextField
              size="small"
              fullWidth
              placeholder="Поиск упражнений..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
              }}
            />
          </Box>

          <DialogContent sx={{ pt: 1, px: 0 }}>
            {activitiesLoading && (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
                <CircularProgress size={32} />
              </Box>
            )}

            {activitiesError && (
              <Alert severity="error" sx={{ mx: 3, mb: 1 }}>
                Ошибка загрузки упражнений
              </Alert>
            )}

            {!activitiesLoading && !activitiesError && activityList.length === 0 && (
              <Box sx={{ textAlign: 'center', py: 4, px: 3 }}>
                <Typography variant="body2" color="text.secondary">
                  {search
                    ? 'Упражнения не найдены в этом уроке'
                    : 'В урок пока не добавлены упражнения из библиотеки. Добавьте упражнение через «Активности» урока.'}
                </Typography>
              </Box>
            )}

            {!activitiesLoading && !activitiesError && activityList.length > 0 && (
              <List sx={{ px: 2 }}>
                {activityList.map((activity) => (
                  <ListItemButton
                    key={activity.id}
                    onClick={() => handleActivitySelect(activity)}
                    disabled={activity.exerciseId == null || activity.questionCount === 0}
                    sx={{
                      borderRadius: 1,
                      mb: 0.5,
                      border: '1px solid',
                      borderColor: 'divider',
                      '&:hover': {
                        borderColor: alpha(theme.palette.primary.main, 0.4),
                        bgcolor: alpha(theme.palette.primary.main, 0.04),
                      },
                    }}
                  >
                    <ListItemIcon sx={{ minWidth: 40 }}>
                      <QuizIcon fontSize="small" color="action" />
                    </ListItemIcon>
                    <ListItemText
                      primaryTypographyProps={{ component: 'div' }}
                      primary={
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Typography variant="body2" component="span" sx={{ fontWeight: 500 }}>
                            {activity.title}
                          </Typography>
                          <Chip
                            label={ACTIVITY_TYPE_LABELS[activity.activityType] ?? activity.activityType}
                            size="small"
                            sx={{ height: 20, fontSize: '0.7rem' }}
                          />
                        </Box>
                      }
                      secondary={`${activity.questionCount} вопросов${activity.exerciseId == null ? ' · нет привязки к упражнению' : ''}`}
                    />
                  </ListItemButton>
                ))}
              </List>
            )}
          </DialogContent>
        </>
      )}

      {step === 2 && (
        <DialogContent sx={{ pt: 1, px: 0 }}>
          {questionsLoading && (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
              <CircularProgress size={32} />
            </Box>
          )}

          {questionsError && (
            <Alert severity="error" sx={{ mx: 3, mb: 1 }}>
              Ошибка загрузки вопросов
            </Alert>
          )}

          {!questionsLoading && !questionsError && questionList.length === 0 && (
            <Box sx={{ textAlign: 'center', py: 4, px: 3 }}>
              <Typography variant="body2" color="text.secondary">
                В упражнении пока нет вопросов
              </Typography>
            </Box>
          )}

          {!questionsLoading && !questionsError && questionList.length > 0 && (
            <List sx={{ px: 2 }}>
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
                        onChange={() => setSelectedQuestionId(question.id)}
                        value={question.id}
                        sx={{
                          color: theme.palette.text.secondary,
                          '&.Mui-checked': {
                            color: theme.palette.primary.main,
                          },
                        }}
                      />
                    }
                    sx={{
                      borderRadius: 1,
                      mb: 0.5,
                      border: '1px solid',
                      borderColor: isSelected ? theme.palette.primary.main : theme.palette.divider,
                      bgcolor: isSelected ? alpha(theme.palette.primary.main, 0.08) : 'transparent',
                      '&:hover': {
                        borderColor: isSelected
                          ? theme.palette.primary.main
                          : alpha(theme.palette.primary.main, 0.4),
                        bgcolor: isSelected
                          ? alpha(theme.palette.primary.main, 0.14)
                          : alpha(theme.palette.primary.main, 0.04),
                      },
                    }}
                  >
                    <ListItemButton
                      onClick={() => setSelectedQuestionId(question.id)}
                      dense
                      sx={{ pr: 6 }}
                    >
                      <ListItemAvatar sx={{ minWidth: 40 }}>
                        <Avatar
                          sx={{
                            width: 32,
                            height: 32,
                            bgcolor: isSelected
                              ? alpha(theme.palette.primary.main, 0.16)
                              : theme.palette.action.hover,
                            color: isSelected
                              ? theme.palette.primary.main
                              : theme.palette.text.secondary,
                          }}
                        >
                          <QuestionIcon fontSize="small" />
                        </Avatar>
                      </ListItemAvatar>
                      <ListItemText
                        primaryTypographyProps={{ component: 'div' }}
                        secondaryTypographyProps={{ component: 'div' }}
                        primary={
                          <Typography
                            variant="body2"
                            component="div"
                            sx={{
                              fontWeight: isSelected ? 600 : 400,
                              display: '-webkit-box',
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: 'vertical',
                              overflow: 'hidden',
                              wordBreak: 'break-word',
                            }}
                          >
                            {displayTitle}
                          </Typography>
                        }
                        secondary={
                          <Box sx={{ display: 'flex', gap: 0.5, mt: 0.3 }}>
                            {questionType != null && (
                              <Chip
                                label={QUESTION_TYPE_LABELS[questionType] ?? questionType}
                                size="small"
                                sx={{ height: 18, fontSize: '0.65rem' }}
                              />
                            )}
                            {points != null && points > 0 && (
                              <Chip
                                label={`${points} баллов`}
                                size="small"
                                variant="outlined"
                                sx={{ height: 18, fontSize: '0.65rem' }}
                              />
                            )}
                          </Box>
                        }
                      />
                    </ListItemButton>
                  </ListItem>
                );
              })}
            </List>
          )}
        </DialogContent>
      )}

      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={handleClose} color="inherit">
          Отмена
        </Button>
        {step === 2 && (
          <Button
            onClick={handleConfirm}
            variant="contained"
            color="primary"
            disabled={selectedQuestionId == null}
          >
            Добавить вопрос
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
