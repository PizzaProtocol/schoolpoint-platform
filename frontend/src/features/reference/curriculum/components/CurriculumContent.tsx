import React, { useState, useCallback } from 'react';
import {
  Alert, Box, Button, FormControl, InputLabel, MenuItem, Paper, Select, Snackbar, Stack, TextField, Typography,
} from '@mui/material';
import { Add as AddIcon, InfoOutlined } from '@mui/icons-material';
import type { AxiosError } from 'axios';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { ConfirmDialog } from '../../../../shared/design-system/components/ConfirmDialog';
import { PermissionGuard } from '../../../../auth/permissions/PermissionGuard';
import { useProgramsList } from '../../../reference/programs/hooks/usePrograms';
import { useGradeSubjectsByProgram } from '../hooks/useGradeSubjects';
import { useTopicsByGradeSubject, useCreateTopic, useUpdateTopic, useDeleteTopic } from '../../../reference/topics/hooks/useTopics';
import type { TopicResponse } from '../../../reference/topics/types/topics.types';
import { TopicsTable } from '../../../reference/topics/components/TopicsTable';
import { TopicDialog } from '../../../reference/topics/components/TopicDialog';

interface CurriculumContentProps {
  programId: number | null;
  gradeSubjectId: number | null;
  onParamsChange: (params: Record<string, string>) => void;
}

export const CurriculumContent: React.FC<CurriculumContentProps> = ({
  programId, gradeSubjectId, onParamsChange,
}) => {
  const { t } = useTranslation();

  const [topicDialogOpen, setTopicDialogOpen] = useState(false);
  const [editingTopic, setEditingTopic] = useState<TopicResponse | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TopicResponse | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [snackbar, setSnackbar] = useState<{
    open: boolean; message: string; severity: 'success' | 'error';
  }>({ open: false, message: '', severity: 'success' });

  const { data: programsData } = useProgramsList({ page: 0, size: 100 });
  const programs = programsData?.content ?? [];
  const { data: gradeSubjectsPage } = useGradeSubjectsByProgram(programId);
  const gradeSubjects = gradeSubjectsPage?.content ?? [];

  const { data: topicsPage, isLoading: topicsLoading, isError: topicsError, refetch: refetchTopics } = useTopicsByGradeSubject(gradeSubjectId);
  const topics = topicsPage?.content ?? [];
  const createTopic = useCreateTopic();
  const updateTopic = useUpdateTopic();
  const deleteTopic = useDeleteTopic();

  const showSnackbar = useCallback((message: string, severity: 'success' | 'error') => {
    setSnackbar({ open: true, message, severity });
  }, []);

  const getErrorMessage = (error: unknown): string => {
    const axiosError = error as AxiosError<{ message?: string }>;
    return axiosError?.response?.data?.message ?? t('curriculum.errorGeneric');
  };

  const handleCreateTopic = (data: { title: string; code: string; description?: string; sortOrder: number }) => {
    if (!gradeSubjectId) return;
    createTopic.mutate(
      { gradeSubjectId, ...data },
      {
        onSuccess: () => {
          setTopicDialogOpen(false);
          showSnackbar(t('topics.createSuccess'), 'success');
        },
        onError: (error) => showSnackbar(getErrorMessage(error), 'error'),
      },
    );
  };

  const handleUpdateTopic = (data: { title: string; code: string; description?: string; sortOrder: number }) => {
    if (!editingTopic || !gradeSubjectId) return;
    updateTopic.mutate(
      { id: editingTopic.id, data, gradeSubjectId },
      {
        onSuccess: () => {
          setTopicDialogOpen(false);
          setEditingTopic(null);
          showSnackbar(t('topics.updateSuccess'), 'success');
        },
        onError: (error) => showSnackbar(getErrorMessage(error), 'error'),
      },
    );
  };

  const handleDeleteConfirm = () => {
    if (!deleteTarget || !gradeSubjectId) return;
    deleteTopic.mutate(
      { id: deleteTarget.id, gradeSubjectId },
      {
        onSuccess: () => {
          setDeleteDialogOpen(false);
          setDeleteTarget(null);
          showSnackbar(t('topics.deleteSuccess'), 'success');
        },
        onError: (error) => showSnackbar(getErrorMessage(error), 'error'),
      },
    );
  };

  const handleTopicEdit = (topic: TopicResponse) => {
    setEditingTopic(topic);
    setTopicDialogOpen(true);
  };

  const isPending = createTopic.isPending || updateTopic.isPending || deleteTopic.isPending;

  const selectedGradeSubject = gradeSubjects.find(gs => gs.id === gradeSubjectId);
  const selectedProgram = programs.find(p => p.id === programId);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Paper sx={{ p: 2, borderRadius: 2 }}>
        <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap">
          <FormControl size="small" sx={{ minWidth: 180 }}>
            <InputLabel>{t('curriculum.selectProgram')}</InputLabel>
            <Select
              value={programId ?? ''}
              label={t('curriculum.selectProgram')}
              onChange={(e) => {
                const v = e.target.value ? String(e.target.value) : '';
                onParamsChange({ programId: v, gradeSubjectId: '' });
              }}
            >
              {programs.map((p) => (
                <MenuItem key={p.id} value={p.id}>{p.title}</MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl size="small" sx={{ minWidth: 220 }} disabled={!programId}>
            <InputLabel>{t('curriculum.selectGrade')}</InputLabel>
            <Select
              value={gradeSubjectId ?? ''}
              label={t('curriculum.selectGrade')}
              onChange={(e) => {
                const v = e.target.value ? String(e.target.value) : '';
                onParamsChange({ programId: String(programId), gradeSubjectId: v });
              }}
            >
              {gradeSubjects.map((gs) => (
                <MenuItem key={gs.id} value={gs.id}>
                  {gs.gradeName} — {gs.subjectName}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Stack>
      </Paper>

      {gradeSubjectId && selectedGradeSubject && (
        <>
          <Alert severity="info" icon={<InfoOutlined />} sx={{ borderRadius: 2 }}>
            {selectedProgram?.title} / {selectedGradeSubject.gradeName} - {selectedGradeSubject.subjectName}
          </Alert>

          <Stack direction="row" spacing={1.5} alignItems="center" justifyContent="space-between">
            <Typography variant="h6" sx={{ fontWeight: 600 }}>
              {t('topics.title')} ({topics.length})
            </Typography>
            <PermissionGuard permission={'CURRICULUM_CREATE'}>
              <Button variant="contained" startIcon={<AddIcon />} onClick={() => { setEditingTopic(null); setTopicDialogOpen(true); }}>
                {t('topics.createButton')}
              </Button>
            </PermissionGuard>
          </Stack>

          {topicsError && (
            <Alert severity="error" sx={{ borderRadius: 1.5 }} action={
              <Button color="inherit" size="small" onClick={() => refetchTopics()}>{t('common.retry')}</Button>
            }>
              {t('curriculum.errorLoad')}
            </Alert>
          )}

          <TopicsTable
            topics={topics}
            loading={topicsLoading}
            onEdit={handleTopicEdit}
            onDelete={(topic) => { setDeleteTarget(topic); setDeleteDialogOpen(true); }}
          />

          <TopicDialog
            mode={editingTopic ? 'edit' : 'create'}
            gradeSubjectId={gradeSubjectId}
            topic={editingTopic}
            open={topicDialogOpen}
            isPending={isPending}
            onClose={() => { setTopicDialogOpen(false); setEditingTopic(null); }}
            onSubmit={editingTopic ? handleUpdateTopic : handleCreateTopic}
          />

          <ConfirmDialog
            open={deleteDialogOpen}
            title={t('topics.deleteTitle')}
            message={t('topics.deleteConfirm', { name: deleteTarget?.title ?? '' })}
            confirmLabel={t('common.delete')}
            confirmColor="error"
            isPending={deleteTopic.isPending}
            onConfirm={handleDeleteConfirm}
            onCancel={() => { setDeleteDialogOpen(false); setDeleteTarget(null); }}
          />
        </>
      )}

      {!gradeSubjectId && programId && gradeSubjects.length === 0 && (
        <Paper sx={{ textAlign: 'center', py: 8, px: 2, borderRadius: 2 }}>
          <Typography variant="h5" sx={{ fontWeight: 600, mb: 1 }}>
            {t('curriculum.noCurriculaForProgram')}
          </Typography>
        </Paper>
      )}

      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar((s) => ({ ...s, open: false }))}
      >
        <Alert severity={snackbar.severity} variant="filled" sx={{ borderRadius: 2 }}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};
