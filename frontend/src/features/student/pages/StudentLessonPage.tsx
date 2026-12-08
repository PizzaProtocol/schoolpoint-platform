import React, { useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  IconButton,
  Stack,
  Typography,
} from '@mui/material';
import { ArrowBack as ArrowBackIcon } from '@mui/icons/material';
import { useStudentLessonActivities } from '../hooks/useStudentLessonActivities';
import { useStudentLegacyQuestions } from '../hooks/useStudentLegacyQuestions';
import { StudentSnapshotQuestionCard } from '../components/StudentSnapshotQuestionCard';
import { StudentLegacyQuestionCard } from '../components/StudentLegacyQuestionCard';
import type { StudentSnapshotActivity } from '../types/StudentActivity';

/**
 * Student page rendering a published lesson's activities.
 *
 * Data routes:
 * - Snapshot-backed activities (ExerciseReference): rendered from immutable snapshot,
 *   answered through Snapshot Submit Flow
 *   (POST /api/v1/student/exercise-references/{exerciseReferenceId}/questions/{questionSnapshotId}/attempts).
 *
 * - Legacy activities (no ExerciseReference): published questions loaded from live
 *   Exercise/Question tables, answered through Legacy Submit Flow
 *   (POST /api/v1/questions/{questionVersionId}/answer).
 */
export const StudentLessonPage: React.FC = () => {
  const { topicId, lessonId } = useParams<{ topicId: string; lessonId: string }>();
  const navigate = useNavigate();

  const numericTopicId = topicId != null ? Number(topicId) : undefined;
  const numericLessonId = lessonId != null ? Number(lessonId) : undefined;

  const { data, isLoading, error } = useStudentLessonActivities(numericTopicId, numericLessonId);

  const handleBack = useCallback(() => {
    navigate('/student');
  }, [navigate]);

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (error || !data) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error">Не удалось загрузить урок. Попробуйте позже.</Alert>
      </Box>
    );
  }

  return (
    <Box sx={{ width: '100%', px: { xs: 2, md: 3 } }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
        <IconButton onClick={handleBack} aria-label="Назад">
          <ArrowBackIcon />
        </IconButton>
        <Typography variant="h6" sx={{ fontWeight: 700 }}>
          {data.title || 'Урок'}
        </Typography>
        {data.publishedVersion != null && (
          <Chip size="small" variant="outlined" label={`v${data.publishedVersion}`} />
        )}
      </Box>

      {data.description && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {data.description}
        </Typography>
      )}

      {data.activities.length === 0 && (
        <Alert severity="info">В этом уроке пока нет заданий.</Alert>
      )}

      <Stack spacing={2}>
        {data.activities.map((activity: StudentSnapshotActivity) => (
          <Card key={activity.activityId} variant="outlined">
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mb: 1 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                  {activity.title}
                </Typography>
                <Chip size="small" variant="outlined" label={activity.activityType} />
                {activity.snapshotSchemaVersion != null && (
                  <Chip
                    size="small"
                    color="secondary"
                    variant="outlined"
                    label={`Snapshot V${activity.snapshotSchemaVersion}`}
                  />
                )}
                {activity.totalPoints > 0 && (
                  <Chip size="small" color="primary" variant="outlined" label={`${activity.totalPoints} б.`} />
                )}
              </Box>

              {activity.description && (
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                  {activity.description}
                </Typography>
              )}

              {/* Snapshot-backed flow (ExerciseReference) */}
              {activity.snapshotBacked && (
                <Stack spacing={1.5}>
                  {activity.questions.length === 0 && (
                    <Alert severity="info">В задании нет вопросов.</Alert>
                  )}
                  {activity.questions.map((question) => (
                    <StudentSnapshotQuestionCard
                      key={question.questionId}
                      question={question}
                    />
                  ))}
                </Stack>
              )}

              {/* Legacy flow (no ExerciseReference, but has exerciseId) */}
              {!activity.snapshotBacked && activity.exerciseId && (
                <StudentLegacyActivityQuestions
                  topicId={numericTopicId!}
                  lessonId={numericLessonId!}
                  activityId={activity.activityId}
                  exerciseTitle={activity.exerciseTitle}
                />
              )}

              {/* Legacy activity with no exercise at all */}
              {!activity.snapshotBacked && !activity.exerciseId && (
                <Alert severity="warning">
                  Задание недоступно: для этой активности не привязано упражнение.
                </Alert>
              )}
            </CardContent>
          </Card>
        ))}
      </Stack>
    </Box>
  );
};

/** Separate component to handle legacy questions loading with its own query. */
interface StudentLegacyActivityQuestionsProps {
  topicId: number;
  lessonId: number;
  activityId: number;
  exerciseTitle: string | null;
}

const StudentLegacyActivityQuestions: React.FC<StudentLegacyActivityQuestionsProps> = ({
  topicId,
  lessonId,
  activityId,
  exerciseTitle,
}) => {
  const { data, isLoading, error } = useStudentLegacyQuestions(
    topicId,
    lessonId,
    activityId,
    true,
  );

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
        <CircularProgress size={24} />
      </Box>
    );
  }

  if (error) {
    return (
      <Alert severity="error">
        Не удалось загрузить вопросы для этого задания.
      </Alert>
    );
  }

  if (!data || data.questions.length === 0) {
    return (
      <Alert severity="info">
        {exerciseTitle ? `В упражнении «${exerciseTitle}» нет опубликованных вопросов.` : 'В этом задании нет опубликованных вопросов.'}
      </Alert>
    );
  }

  return (
    <Stack spacing={1.5}>
      {data.questions.map((question) => (
        <StudentLegacyQuestionCard
          key={question.questionVersionId}
          question={question}
        />
      ))}
    </Stack>
  );
};

export default StudentLessonPage;
