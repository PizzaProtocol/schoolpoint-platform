import type { ReactNode } from 'react';
import {
  Alert,
  Box,
  Chip,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Typography,
} from '@mui/material';
import { Quiz as QuizIcon } from '@mui/icons-material';
import { QUESTION_TYPE_LABELS } from '../../content-studio/activities/constants/activityLabels';
import type { QuestionResponse } from '../../content-studio/questions/types/Question';
import { canHydrateInTaskEditor } from '../hooks/useTaskDocument';

function resolveQuestionTypeLabel(questionType: string | null | undefined): string | null {
  if (questionType == null) return null;
  return QUESTION_TYPE_LABELS[questionType as keyof typeof QUESTION_TYPE_LABELS] ?? questionType;
}

interface ActivityQuestionsPanelProps {
  /** Questions of the exercise linked to the current Activity (already fetched). */
  questions: QuestionResponse[] | undefined;
  /** True when the questions query failed (distinct from an empty result). */
  isError: boolean;
  /** Exercise linked to the Activity; `null` when the Activity has no exercise. */
  exerciseId: number | null;
  /** Open an existing question by its real id — never a creation route. */
  onSelectQuestion: (questionId: string) => void;
  /** Currently open question (highlight in the list). */
  selectedQuestionId?: string | null;
}

/**
 * Read-only browser for the questions that belong to the exercise linked to the
 * current Activity. It is shown when the Activity's content cannot be opened
 * directly in the lesson TaskEditor (unsupported type, e.g. INTERACTIVE_PDF),
 * when the exercise has no questions yet, or when the questions failed to load.
 *
 * The panel never creates or mutates anything: it only lists data that was
 * already fetched for the Activity/Exercise and forwards a question id on click.
 */
export function ActivityQuestionsPanel({
  questions,
  isError,
  exerciseId,
  onSelectQuestion,
  selectedQuestionId,
}: ActivityQuestionsPanelProps): ReactNode {
  // Missing linkage wins over fetch status: when the Activity has no
  // exercise the page still queries with a sentinel id, so a transport error
  // for that sentinel must never mask the "no exercise" state.
  if (exerciseId == null) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="info">К этой активности не привязано упражнение.</Alert>
      </Box>
    );
  }

  if (isError) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error">Не удалось загрузить вопросы упражнения.</Alert>
      </Box>
    );
  }

  const list = questions ?? [];

  if (list.length === 0) {
    return (
      <Box sx={{ p: 3, display: 'flex', alignItems: 'center', gap: 1.5 }}>
        <QuizIcon sx={{ fontSize: 24, color: 'text.disabled', flexShrink: 0 }} />
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 500 }}>
            В упражнении пока нет вопросов.
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Содержимое появится здесь, когда в упражнении появятся вопросы.
          </Typography>
        </Box>
      </Box>
    );
  }

  return (
    <List sx={{ px: 2, py: 2, maxWidth: 880 }}>
      {list.map((question, index) => {
        const version = question.currentVersion;
        const typeLabel = resolveQuestionTypeLabel(version?.questionType);
        return (
          <ListItem key={question.id} disablePadding sx={{ mb: 0.5 }}>
            <ListItemButton
              data-question-id={question.id}
              selected={question.id === selectedQuestionId}
              onClick={() => onSelectQuestion(question.id)}
              sx={{
                borderRadius: 1,
                border: '1px solid',
                borderColor: question.id === selectedQuestionId ? 'primary.main' : 'divider',
              }}
            >
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ minWidth: 24, fontWeight: 600 }}
              >
                {index + 1}
              </Typography>
              <ListItemText
                primaryTypographyProps={{ component: 'div' }}
                secondaryTypographyProps={{ component: 'div' }}
                primary={
                  <Typography variant="body2" component="div" sx={{ fontWeight: 500 }}>
                    {version?.title || 'Без названия'}
                  </Typography>
                }
                secondary={
                  <Box sx={{ display: 'flex', gap: 0.5, mt: 0.3, flexWrap: 'wrap' }}>
                    {typeLabel != null && (
                      <Chip
                        label={typeLabel}
                        size="small"
                        variant="outlined"
                        sx={{ height: 18, fontSize: '0.65rem' }}
                      />
                    )}
                    {canHydrateInTaskEditor(question) ? (
                      <Chip label="Редактирование" size="small" color="success" variant="outlined" sx={{ height: 18, fontSize: '0.65rem' }} />
                    ) : (
                      <Chip label="Просмотр" size="small" variant="outlined" sx={{ height: 18, fontSize: '0.65rem' }} />
                    )}
                    {version?.points != null && (
                      <Chip
                        label={`${version.points} баллов`}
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
  );
}

interface UnsupportedQuestionDetailProps {
  /** Existing question that cannot be edited in the lesson TaskEditor. */
  question: QuestionResponse;
}

/**
 * Read-only view of an existing question whose type is not editable in the
 * lesson. It renders only data already present in the question DTO (title,
 * type, points, question text) — no editor, no mutation.
 */
export function UnsupportedQuestionDetail({ question }: UnsupportedQuestionDetailProps): ReactNode {
  const version = question.currentVersion;
  const typeLabel = resolveQuestionTypeLabel(version?.questionType);

  return (
    <Box sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 2, maxWidth: 720 }}>
      <Typography variant="h6" sx={{ fontWeight: 600 }}>
        {version?.title || 'Без названия'}
      </Typography>
      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
        {typeLabel != null && <Chip label={typeLabel} size="small" variant="outlined" />}
        {version?.points != null && (
          <Chip label={`${version.points} баллов`} size="small" variant="outlined" />
        )}
      </Box>
      {version?.questionText ? (
        <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-wrap' }}>
          {version.questionText}
        </Typography>
      ) : null}
      <Alert severity="info">
        Редактирование этого типа содержимого доступно в библиотеке упражнений. Здесь показан
        существующий вопрос без изменений.
      </Alert>
    </Box>
  );
}
