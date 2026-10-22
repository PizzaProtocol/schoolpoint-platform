import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Skeleton,
  TextField,
  Typography,
} from '@mui/material';
import { PermissionCode, usePermissions } from '@/shared/rbac';
import { ConfirmDialog } from '../../../../shared/design-system/components/ConfirmDialog';
import { useNotifier } from '../../../../app/providers/NotifierProvider';
import { formatDateTime } from '../../../../shared/utils/date-utils';
import {
  useConfirmLessonAuthorReadiness,
  useLessonReadiness,
  useUnconfirmLessonAuthorReadiness,
  useUpdateLessonReadinessRequirements,
} from '../hooks/useLessonReadiness';
import {
  LESSON_READINESS_MAX_EXERCISES,
  LESSON_READINESS_MIN_EXERCISES,
} from '../types/LessonReadiness';

export interface LessonReadinessPanelProps {
  topicId: number;
  lessonId: number;
  /** Canonical read-only mechanism (academic context). Archived lessons are rejected by the backend. */
  readOnly?: boolean;
}

function questionWord(count: number): string {
  const abs = Math.abs(count) % 100;
  const lastDigit = abs % 10;
  if (lastDigit === 1 && abs !== 11) return 'вопрос';
  if (lastDigit >= 2 && lastDigit <= 4 && (abs < 10 || abs >= 20)) return 'вопроса';
  return 'вопросов';
}

/**
 * Presentation-only explanations of the backend verdict.
 * `systemReady` itself always comes from the backend response — these strings
 * only translate it into actionable text. No readiness business logic here.
 */
function systemHelperText(systemReady: boolean, required: number, actual: number): string | null {
  if (required === 0) {
    return 'Требований к количеству вопросов нет';
  }
  if (!systemReady) {
    const remaining = required - actual;
    if (remaining > 0) {
      return `Добавьте ещё ${remaining} вопросов в редактор урока`;
    }
    return 'Требование пока не выполнено';
  }
  if (actual > required) {
    return 'Требование выполнено — дополнительные вопросы допустимы';
  }
  return 'Минимальное количество вопросов выполнено';
}

/** Display form of the backend progress (never a readiness verdict). */
function systemProgressText(required: number, actual: number): string {
  if (required === 0) {
    return `${actual} ${questionWord(actual)}`;
  }
  return `${actual} из ${required}`;
}

function parseMinExercises(raw: string): { value?: number; error?: string } {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return { error: 'Введите значение от 0 до 1000' };
  }
  const value = Number(trimmed);
  if (!Number.isFinite(value) || !Number.isInteger(value)) {
    return { error: 'Значение должно быть целым числом' };
  }
  if (value < LESSON_READINESS_MIN_EXERCISES || value > LESSON_READINESS_MAX_EXERCISES) {
    return {
      error: `Значение должно быть от ${LESSON_READINESS_MIN_EXERCISES} до ${LESSON_READINESS_MAX_EXERCISES}`,
    };
  }
  return { value };
}

/**
 * Lesson readiness panel (separate domain from the content-lifecycle
 * `ContentViewModel.readiness` publication checklist — do not mix).
 *
 * All state (`systemReady`, `actual`, `required`, `authorReady`) is rendered
 * directly from the backend response. The frontend never derives readiness.
 */
export const LessonReadinessPanel: React.FC<LessonReadinessPanelProps> = ({
  topicId,
  lessonId,
  readOnly = false,
}) => {
  const { hasPermission } = usePermissions();
  const { notifyError, notifySuccess } = useNotifier();

  const canEdit = !readOnly && hasPermission(PermissionCode.LESSON_EDIT);

  const readinessQuery = useLessonReadiness(topicId, lessonId);
  const updateRequirements = useUpdateLessonReadinessRequirements(topicId, lessonId);
  const confirmAuthor = useConfirmLessonAuthorReadiness(topicId, lessonId);
  const unconfirmAuthor = useUnconfirmLessonAuthorReadiness(topicId, lessonId);

  const [requirementsOpen, setRequirementsOpen] = useState(false);
  const [minExercisesInput, setMinExercisesInput] = useState('');
  const [requirementsError, setRequirementsError] = useState<string | null>(null);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  const [unconfirmOpen, setUnconfirmOpen] = useState(false);
  const [unconfirmError, setUnconfirmError] = useState<string | null>(null);

  if (readinessQuery.isLoading) {
    return <Skeleton variant="rounded" height={120} />;
  }

  if (readinessQuery.isError || !readinessQuery.data) {
    return (
      <Alert
        severity="error"
        action={
          <Button color="inherit" size="small" onClick={() => readinessQuery.refetch()}>
            Повторить
          </Button>
        }
      >
        Не удалось загрузить готовность урока
      </Alert>
    );
  }

  const readiness = readinessQuery.data;
  const { actual, required } = readiness.progress.exercises;
  const systemHelper = systemHelperText(readiness.systemReady, required, actual);

  const openRequirements = () => {
    setMinExercisesInput(String(readiness.requirements.minExercises));
    setRequirementsError(null);
    setRequirementsOpen(true);
  };

  const handleSaveRequirements = () => {
    const parsed = parseMinExercises(minExercisesInput);
    if (parsed.error != null || parsed.value == null) {
      setRequirementsError(parsed.error ?? 'Некорректное значение');
      return;
    }
    setRequirementsError(null);
    updateRequirements.mutate(
      { minExercises: parsed.value },
      {
        onSuccess: () => {
          setRequirementsOpen(false);
          notifySuccess('Требования готовности обновлены');
        },
        onError: (error: Error) => {
          const message = error.message || 'Не удалось обновить требования';
          setRequirementsError(message);
          notifyError(message);
        },
      },
    );
  };

  const handleConfirmAuthor = () => {
    setConfirmError(null);
    confirmAuthor.mutate(undefined, {
      onSuccess: () => {
        setConfirmOpen(false);
        notifySuccess('Готовность автора подтверждена');
      },
      onError: (error: Error) => {
        const message = error.message || 'Не удалось подтвердить готовность';
        setConfirmError(message);
        notifyError(message);
      },
    });
  };

  const handleUnconfirmAuthor = () => {
    setUnconfirmError(null);
    unconfirmAuthor.mutate(undefined, {
      onSuccess: () => {
        setUnconfirmOpen(false);
        notifySuccess('Подтверждение готовности снято');
      },
      onError: (error: Error) => {
        const message = error.message || 'Не удалось снять подтверждение';
        setUnconfirmError(message);
        notifyError(message);
      },
    });
  };

  return (
    <>
      <Card variant="outlined" sx={{ borderRadius: 1, bgcolor: 'background.default' }}>
        <Box sx={{ px: 2, py: 1.5, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          <Box>
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              Готовность урока
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Автоматическая проверка и подтверждение автора независимы друг от друга.
              Публикация — отдельный шаг ниже.
            </Typography>
          </Box>

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap' }}>
            <Typography variant="body2" color="text.secondary" sx={{ minWidth: 160 }}>
              Системная готовность
            </Typography>
            <Chip
              size="small"
              variant="outlined"
              label={readiness.systemReady ? 'Выполнено' : 'Не выполнено'}
              color={readiness.systemReady ? 'success' : 'warning'}
              sx={{ height: 22, '& .MuiChip-label': { fontSize: '0.75rem', fontWeight: 600, px: 1 } }}
            />
            <Box sx={{ flex: 1 }} />
            <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
              Минимум упражнений: {readiness.requirements.minExercises}
            </Typography>
            {canEdit && (
              <Button
                size="small"
                onClick={openRequirements}
                disabled={updateRequirements.isPending}
                sx={{ textTransform: 'none', fontWeight: 600, minHeight: 28 }}
              >
                Изменить
              </Button>
            )}
          </Box>

          <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1.25, flexWrap: 'wrap' }}>
            <Typography variant="body2" color="text.secondary">
                            Вопросы в содержимом урока:
            </Typography>
            <Typography
              variant="body2"
              sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}
            >
              {systemProgressText(required, actual)}
            </Typography>
            {systemHelper && (
              <Typography variant="body2" color="text.secondary">
                {systemHelper}
              </Typography>
            )}
          </Box>


          <Divider />

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap' }}>
            <Typography variant="body2" color="text.secondary" sx={{ minWidth: 160 }}>
              Подтверждение автора
            </Typography>
            <Chip
              size="small"
              variant="outlined"
              label={readiness.authorReady ? 'Подтверждено' : 'Не подтверждено'}
              color={readiness.authorReady ? 'success' : 'default'}
              sx={{ height: 22, '& .MuiChip-label': { fontSize: '0.75rem', fontWeight: 600, px: 1 } }}
            />
            {readiness.authorReady && readiness.authorConfirmedAt && (
              <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
                {formatDateTime(readiness.authorConfirmedAt, 'ru')}
              </Typography>
            )}
            <Box sx={{ flex: 1 }} />
            {canEdit && !readiness.authorReady && (
              <Button
                size="small"
                variant="outlined"
                onClick={() => {
                  setConfirmError(null);
                  setConfirmOpen(true);
                }}
                disabled={confirmAuthor.isPending}
                sx={{ textTransform: 'none', fontWeight: 600, minHeight: 28 }}
              >
                Подтвердить готовность
              </Button>
            )}
            {canEdit && readiness.authorReady && (
              <Button
                size="small"
                onClick={() => {
                  setUnconfirmError(null);
                  setUnconfirmOpen(true);
                }}
                disabled={unconfirmAuthor.isPending}
                sx={{ textTransform: 'none', fontWeight: 600, minHeight: 28 }}
              >
                Снять подтверждение
              </Button>
            )}
          </Box>
          <Typography variant="caption" color="text.secondary">
            Автор подтверждает содержание вручную — это не автоматическая проверка.
          </Typography>
        </Box>
      </Card>

      <Dialog open={requirementsOpen} onClose={() => setRequirementsOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Минимум упражнений</DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
            <TextField
              label="Минимальное количество упражнений"
              type="number"
              value={minExercisesInput}
              onChange={(e) => setMinExercisesInput(e.target.value)}
              fullWidth
              autoFocus
              disabled={updateRequirements.isPending}
              error={requirementsError != null}
              helperText={requirementsError ?? `Целое число от ${LESSON_READINESS_MIN_EXERCISES} до ${LESSON_READINESS_MAX_EXERCISES}`}
              inputProps={{ min: LESSON_READINESS_MIN_EXERCISES, max: LESSON_READINESS_MAX_EXERCISES, step: 1 }}
            />
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setRequirementsOpen(false)} disabled={updateRequirements.isPending}>
            Отмена
          </Button>
          <Button variant="contained" onClick={handleSaveRequirements} disabled={updateRequirements.isPending}>
            Сохранить
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={confirmOpen}
        title="Подтвердить готовность автора?"
        message="Вы подтверждаете, что урок готов с вашей стороны. Системная готовность и статус публикации не изменятся."
        confirmLabel="Подтвердить готовность"
        isPending={confirmAuthor.isPending}
        error={confirmError ?? undefined}
        onConfirm={handleConfirmAuthor}
        onCancel={() => setConfirmOpen(false)}
      />

      <ConfirmDialog
        open={unconfirmOpen}
        title="Снять подтверждение готовности?"
        message="Подтверждение автора будет снято. Системная готовность и статус публикации не изменятся."
        confirmLabel="Снять подтверждение"
        isPending={unconfirmAuthor.isPending}
        error={unconfirmError ?? undefined}
        onConfirm={handleUnconfirmAuthor}
        onCancel={() => setUnconfirmOpen(false)}
      />
    </>
  );
};

export default LessonReadinessPanel;
