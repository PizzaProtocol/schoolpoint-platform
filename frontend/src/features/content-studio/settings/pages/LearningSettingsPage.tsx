import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Paper, Skeleton, TextField, Typography,
} from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { useUserPreferences, useUpdateUserPreferences } from '../hooks/useUserPreferences';
import { ApiError } from '../../../../shared/api/errors/ApiError';
import { ValidationError } from '../../../../shared/api/errors/ValidationError';
import {
  MAX_DEFAULT_LESSONS_PER_TOPIC,
  MIN_DEFAULT_LESSONS_PER_TOPIC,
} from '../types/userPreferences';

/**
 * «Настройки обучения»: персональные учебные предпочтения пользователя.
 * Сейчас содержит «Количество уроков по умолчанию» (GET/PATCH /api/v1/users/me/preferences).
 */
export const LearningSettingsPage: React.FC = () => {
  const { t } = useTranslation();
  const { data, isLoading, isError, error, refetch } = useUserPreferences();
  const updatePreferences = useUpdateUserPreferences();

  const [value, setValue] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (data?.defaultLessonsPerTopic != null) {
      setValue(String(data.defaultLessonsPerTopic));
    }
  }, [data?.defaultLessonsPerTopic]);

  const DEFAULT_LESSONS_PER_TOPIC_INVALID_KEY = 'settings.defaultLessonsPerTopic.invalid';

  const mapBackendErrorToKey = (err: unknown, field: string, translationKey: string): string | null => {
    if (err instanceof ValidationError) {
      if (err.getFieldError(field)) return translationKey;
    }
    if (err instanceof ApiError) {
      const code = err.code;
      if (code === 'VALIDATION_ERROR' || code === 'BUSINESS_ERROR') {
        const detail = [err.detail, err.path, err.message].filter(Boolean).join(' ');
        if (detail.includes(field)) return translationKey;
      }
    }
    return null;
  };

  const handleSave = async () => {
    setSaved(false);
    const raw = value.trim();

    if (raw === '' || !/^\d+$/.test(raw)) {
      setFieldError(t(DEFAULT_LESSONS_PER_TOPIC_INVALID_KEY));
      return;
    }
    const parsed = Number(raw);
    if (parsed < MIN_DEFAULT_LESSONS_PER_TOPIC || parsed > MAX_DEFAULT_LESSONS_PER_TOPIC) {
      setFieldError(t(DEFAULT_LESSONS_PER_TOPIC_INVALID_KEY));
      return;
    }

    setFieldError(null);
    try {
      const result = await updatePreferences.mutateAsync({ defaultLessonsPerTopic: parsed });
      setValue(String(result.defaultLessonsPerTopic));
      setSaved(true);
    } catch (err) {
      const localizedKey = mapBackendErrorToKey(
        err,
        'defaultLessonsPerTopic',
        DEFAULT_LESSONS_PER_TOPIC_INVALID_KEY,
      );
      if (localizedKey) {
        setFieldError(t(localizedKey));
      } else if (err instanceof Error) {
        // Fallback: localized generic validation error, then backend message as last resort.
        setFieldError(t('common.errors.validation') || err.message);
      } else {
        setFieldError(t('common.errors.validation'));
      }
    }
  };

  if (isLoading) {
    return (
      <Box sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Skeleton variant="text" width={260} height={40} />
        <Skeleton variant="rounded" height={180} />
      </Box>
    );
  }

  if (isError) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert
          severity="error"
          action={(
            <Button color="inherit" size="small" onClick={() => refetch()}>
              Повторить
            </Button>
          )}
        >
          {error instanceof Error ? error.message : 'Не удалось загрузить настройки обучения'}
        </Alert>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 2, maxWidth: 720 }}>
      <Box>
        <Typography variant="h5" sx={{ fontWeight: 700 }}>
          Настройки обучения
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Персональные параметры обучения для ваших тем и программ.
        </Typography>
      </Box>

      <Paper sx={{ p: 3, borderRadius: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Box>
          <Typography variant="h6" sx={{ fontWeight: 600 }}>
            Количество уроков по умолчанию
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            Используется для тем, у которых не задано собственное целевое количество уроков.
            Изменение значения влияет на план уроков и прогресс таких тем.
          </Typography>
        </Box>

        <Box sx={{ maxWidth: 360 }}>
          <TextField
            label="Количество уроков по умолчанию"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setFieldError(null);
              setSaved(false);
            }}
            type="text"
            inputMode="numeric"
            fullWidth
            error={!!fieldError}
            helperText={fieldError ?? t(DEFAULT_LESSONS_PER_TOPIC_INVALID_KEY)}
            inputProps={{ 'data-testid': 'default-lessons-per-topic-input' }}
          />
        </Box>

        {saved && (
          <Alert severity="success" sx={{ maxWidth: 360 }}>
            Настройки сохранены
          </Alert>
        )}

        <Box>
          <Button
            variant="contained"
            onClick={() => void handleSave()}
            disabled={updatePreferences.isPending}
          >
            {updatePreferences.isPending ? 'Сохранение…' : 'Сохранить'}
          </Button>
        </Box>
      </Paper>
    </Box>
  );
};

export default LearningSettingsPage;
