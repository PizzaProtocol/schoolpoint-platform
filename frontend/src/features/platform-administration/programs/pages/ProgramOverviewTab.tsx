import { useState } from 'react';
import {
  Box, Paper, Typography, Grid, Chip, TextField, Button, Alert,
} from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { useProgramEditState } from '../../../../shared/context/academic/useProgramEditState';
import { useProgramWorkspaceContext } from '../context/programOutletContext';
import { useUpdateProgram, useProgram } from '../hooks/usePrograms';
import type { ProgramStatus } from '../types/Program';

const STATUS_LABELS: Record<ProgramStatus, string> = {
  DRAFT: 'Черновик',
  PUBLISHED: 'Опубликована',
  ARCHIVED: 'Архивирована',
};

export const ProgramOverviewTab: React.FC = () => {
  const { t } = useTranslation();
  const { programId, program } = useProgramWorkspaceContext();
  const updateProgram = useUpdateProgram();
  const { refetch } = useProgram(programId);
  const { canEditMetadata } = useProgramEditState(program.status);

  const [title, setTitle] = useState(program.title);
  const [code, setCode] = useState(program.code || '');
  const [description, setDescription] = useState(program.description || '');
  const [goals, setGoals] = useState(program.goals || '');
  const [isEditing, setIsEditing] = useState(false);

  const handleSave = () => {
    updateProgram.mutate(
      { id: programId, data: { title, code, description, goals } },
      { onSuccess: () => { setIsEditing(false); refetch(); } },
    );
  };

  const handleCancel = () => {
    setTitle(program.title);
    setCode(program.code || '');
    setDescription(program.description || '');
    setGoals(program.goals || '');
    setIsEditing(false);
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Paper sx={{ p: 3, borderRadius: 2 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
          <Typography variant="h6" sx={{ fontWeight: 600 }}>Общие сведения</Typography>
          {!isEditing && canEditMetadata && (
            <Button variant="outlined" size="small" onClick={() => setIsEditing(true)}>
              {t('common.edit')}
            </Button>
          )}
        </Box>

        {program.status === 'ARCHIVED' && (
          <Alert severity="info" sx={{ mb: 2 }}>
            {t('programs.archivedMetadataReadOnly')}
          </Alert>
        )}

        {isEditing ? (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <TextField
              label="Название"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              fullWidth
              required
            />
            <TextField
              label="Код"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              fullWidth
            />
            <TextField
              label="Описание"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              fullWidth
              multiline
              rows={3}
            />
            <TextField
              label="Цели"
              value={goals}
              onChange={(e) => setGoals(e.target.value)}
              fullWidth
              multiline
              rows={3}
            />
            <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
              <Button onClick={handleCancel}>Отмена</Button>
              <Button variant="contained" onClick={handleSave} disabled={updateProgram.isPending}>
                Сохранить
              </Button>
            </Box>
          </Box>
        ) : (
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <Typography variant="caption" color="text.secondary">Название</Typography>
              <Typography variant="body1">{program.title}</Typography>
            </Grid>
            <Grid item xs={12} sm={6}>
              <Typography variant="caption" color="text.secondary">Код</Typography>
              <Typography variant="body1">{program.code || '-'}</Typography>
            </Grid>
            <Grid item xs={12} sm={6}>
              <Typography variant="caption" color="text.secondary">Образовательная система</Typography>
              <Typography variant="body1">{program.educationSystemName || '-'}</Typography>
            </Grid>
            <Grid item xs={12} sm={6}>
              <Typography variant="caption" color="text.secondary">Статус</Typography>
              <Chip
                label={STATUS_LABELS[program.status]}
                size="small"
                color={program.status === 'DRAFT' ? 'warning' : program.status === 'PUBLISHED' ? 'success' : 'default'}
                variant="outlined"
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <Typography variant="caption" color="text.secondary">Текущая версия</Typography>
              <Typography variant="body1">{program.currentVersion}</Typography>
            </Grid>
            <Grid item xs={12} sm={6}>
              <Typography variant="caption" color="text.secondary">Опубликованная версия</Typography>
              <Typography variant="body1">{program.publishedVersion != null ? program.publishedVersion : '-'}</Typography>
            </Grid>
            <Grid item xs={12} sm={6}>
              <Typography variant="caption" color="text.secondary">Фактическое количество уроков</Typography>
              <Typography variant="body1">{program.lessonsActualTotal}</Typography>
            </Grid>
            <Grid item xs={12} sm={6}>
              <Typography variant="caption" color="text.secondary">Плановое количество уроков</Typography>
              <Typography variant="body1">{program.lessonsPlannedTotal}</Typography>
            </Grid>
            <Grid item xs={12}>
              <Typography variant="caption" color="text.secondary">Прогресс наполнения уроками</Typography>
              <Typography variant="body1">
                {program.lessonsActualTotal} / {program.lessonsPlannedTotal}
              </Typography>
            </Grid>
            <Grid item xs={12}>
              <Typography variant="caption" color="text.secondary">Описание</Typography>
              <Typography variant="body1">{program.description || 'Нет описания'}</Typography>
            </Grid>
            <Grid item xs={12}>
              <Typography variant="caption" color="text.secondary">Цели</Typography>
              <Typography variant="body1">{program.goals || 'Нет целей'}</Typography>
            </Grid>
          </Grid>
        )}
      </Paper>
    </Box>
  );
};

export default ProgramOverviewTab;
