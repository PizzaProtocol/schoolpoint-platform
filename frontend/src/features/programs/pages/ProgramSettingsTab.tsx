import { useState } from 'react';
import {
  Box, Paper, Typography, Switch, FormControlLabel, Divider, Button,
} from '@mui/material';
import {
  Settings as SettingsIcon, Delete as DeleteIcon,
} from '@mui/icons-material';
import { useProgramRouteResolved } from '../context/ProgramRouteContext';
import { useDeleteProgram } from '../hooks/usePrograms';
import { useNavigate } from 'react-router-dom';
import { PermissionCode, PermissionGuard } from '../../../shared/rbac';
import { ConfirmDialog } from '../../../shared/design-system/components/ConfirmDialog';

export const ProgramSettingsTab: React.FC = () => {
  const navigate = useNavigate();
  const { programId, program } = useProgramRouteResolved();
  const deleteProgram = useDeleteProgram();
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const handleDelete = () => {
    deleteProgram.mutate(programId, {
      onSuccess: () => navigate('/content/programs', { replace: true }),
    });
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Paper sx={{ p: 3, borderRadius: 2 }}>
        <Typography variant="h6" sx={{ fontWeight: 600, mb: 2 }}>
          Настройки программы
        </Typography>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Box>
            <Typography variant="subtitle2">Название</Typography>
            <Typography variant="body2" color="text.secondary">{program.title}</Typography>
          </Box>
          <Box>
            <Typography variant="subtitle2">Код</Typography>
            <Typography variant="body2" color="text.secondary">{program.code || '-'}</Typography>
          </Box>
          <Box>
            <Typography variant="subtitle2">Образовательная система</Typography>
            <Typography variant="body2" color="text.secondary">{program.educationSystemName || '-'}</Typography>
          </Box>
          <Box>
            <Typography variant="subtitle2">Текущая версия</Typography>
            <Typography variant="body2" color="text.secondary">{program.currentVersion}</Typography>
          </Box>
          <Box>
            <Typography variant="subtitle2">Опубликованная версия</Typography>
            <Typography variant="body2" color="text.secondary">{program.publishedVersion ?? 'Не опубликована'}</Typography>
          </Box>
          {program.status === 'PUBLISHED' && (
            <Box>
              <Typography variant="subtitle2">Дата публикации</Typography>
              <Typography variant="body2" color="text.secondary">
                {new Date(program.updatedAt).toLocaleString('ru-RU')}
              </Typography>
            </Box>
          )}
        </Box>
      </Paper>

      <Paper sx={{ p: 3, borderRadius: 2 }}>
        <Typography variant="h6" sx={{ fontWeight: 600, mb: 2, color: 'error.main' }}>
          Опасная зона
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          После удаления программу можно восстановить. Действие необратимо только после окончательного удаления администратором.
        </Typography>
        <PermissionGuard permission={PermissionCode.PROGRAM_DELETE}>
          <Button
            variant="outlined"
            color="error"
            startIcon={<DeleteIcon />}
            onClick={() => setDeleteConfirmOpen(true)}
          >
            Удалить программу
          </Button>
        </PermissionGuard>
      </Paper>

      <ConfirmDialog
        open={deleteConfirmOpen}
        title="Удаление программы"
        message={`Вы уверены, что хотите удалить программу "${program.title}"?`}
        confirmLabel="Удалить"
        confirmColor="error"
        isPending={deleteProgram.isPending}
        onConfirm={handleDelete}
        onCancel={() => setDeleteConfirmOpen(false)}
      />
    </Box>
  );
};

export default ProgramSettingsTab;
