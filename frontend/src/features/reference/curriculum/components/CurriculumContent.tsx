import React, { useState, useCallback } from 'react';
import {
  Alert, Box, Button, FormControl, InputLabel, MenuItem, Paper, Select, Snackbar, Stack, TextField, Typography,
} from '@mui/material';
import { Add as AddIcon, AddCircleOutline as AddCircleIcon, InfoOutlined } from '@mui/icons-material';
import { AxiosError } from 'axios';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { EmptyState } from '../../../../shared/design-system/components/States';
import { ConfirmDialog } from '../../../../shared/design-system/components/ConfirmDialog';
import { PermissionGuard } from '../../../../auth/permissions/PermissionGuard';
import { useProgramsList } from '../../../reference/programs/hooks/usePrograms';
import { useCurricula } from '../../../assessment/hooks/useCurricula';
import { useCurriculumGrades } from '../../../assessment/hooks/useCurriculumGrades';
import { useCreateCurriculumEntity } from '../hooks/useCreateCurriculumEntity';
import type { CurriculumGradeSubject } from '../types/curriculum';
import {
  useCurriculumGradeSubjects,
  useAddCurriculumSubject,
  useUpdateCurriculumSubject,
  useRemoveCurriculumSubject,
  useReorderCurriculumSubjects,
} from '../hooks/useCurriculumGradeSubjects';
import { CurriculumGradeSubjectTable } from './CurriculumGradeSubjectTable';
import { AddSubjectDialog } from './AddSubjectDialog';
import { CreateCurriculumDialog } from './CreateCurriculumDialog';

interface CurriculumContentProps {
  programId: number | null;
  curriculumId: number | null;
  curriculumGradeId: number | null;
  onParamsChange: (params: Record<string, string>) => void;
}

export const CurriculumContent: React.FC<CurriculumContentProps> = ({
  programId, curriculumId, curriculumGradeId, onParamsChange,
}) => {
  const { t } = useTranslation();

  const [search, setSearch] = useState('');
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [createCurriculumOpen, setCreateCurriculumOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<CurriculumGradeSubject | null>(null);
  const [removeTargetId, setRemoveTargetId] = useState<number | null>(null);
  const [removeDialogOpen, setRemoveDialogOpen] = useState(false);
  const [snackbar, setSnackbar] = useState<{
    open: boolean; message: string; severity: 'success' | 'error';
  }>({ open: false, message: '', severity: 'success' });

  const { data: programsData } = useProgramsList({ page: 0, size: 100 });
  const programs = programsData?.content ?? [];
  const { data: curricula = [], isLoading: curriculaLoading } = useCurricula(programId);
  const { data: grades = [] } = useCurriculumGrades(curriculumId);

  const createCurriculumMutation = useCreateCurriculumEntity();

  const { data: subjects = [], isLoading, isError, refetch } = useCurriculumGradeSubjects(curriculumGradeId);
  const { mutate: addCurriculumSubject, isPending: addPending } = useAddCurriculumSubject(curriculumGradeId ?? 0);
  const { mutate: updateCurriculumSubject, isPending: updatePending } = useUpdateCurriculumSubject(curriculumGradeId ?? 0);
  const { mutate: removeCurriculumSubject, isPending: removePending } = useRemoveCurriculumSubject(curriculumGradeId ?? 0);
  const { mutate: reorderCurriculumSubjects, isPending: reorderPending } = useReorderCurriculumSubjects(curriculumGradeId ?? 0);

  const filteredSubjects = search
    ? subjects.filter((s) =>
        s.subjectName.toLowerCase().includes(search.toLowerCase()),
      )
    : subjects;

  const showSnackbar = useCallback((message: string, severity: 'success' | 'error') => {
    setSnackbar({ open: true, message, severity });
  }, []);

  const getErrorMessage = (error: unknown): string => {
    const axiosError = error as AxiosError<{ message?: string }>;
    return axiosError?.response?.data?.message ?? t('curriculum.errorGeneric');
  };

  const handleCreateCurriculum = (data: { name: string; code?: string; description?: string }) => {
    if (!programId) return;
    createCurriculumMutation.mutate(
      { programId, name: data.name, code: data.code, description: data.description },
      {
        onSuccess: (newCurriculum) => {
          setCreateCurriculumOpen(false);
          showSnackbar(t('curriculum.createCurriculumSuccess'), 'success');
          onParamsChange({
            programId: String(programId),
            curriculumId: String(newCurriculum.id),
            curriculumGradeId: '',
          });
        },
        onError: (error) => showSnackbar(getErrorMessage(error), 'error'),
      },
    );
  };

  const isPending = addPending || updatePending || removePending || reorderPending;

  const handleAddSubmit = (data: { subjectId: number; sortOrder: number }) => {
    if (!curriculumGradeId) return;
    if (editingSubject) {
      updateCurriculumSubject(
        { id: editingSubject.id, data: { sortOrder: data.sortOrder } },
        {
          onSuccess: () => {
            setAddDialogOpen(false);
            setEditingSubject(null);
            showSnackbar(t('curriculum.updateSubjectSuccess'), 'success');
          },
          onError: (error) => showSnackbar(getErrorMessage(error), 'error'),
        },
      );
    } else {
      addCurriculumSubject(data, {
        onSuccess: () => {
          setAddDialogOpen(false);
          showSnackbar(t('curriculum.addSubjectSuccess'), 'success');
        },
        onError: (error) => showSnackbar(getErrorMessage(error), 'error'),
      });
    }
  };

  const handleRemoveClick = (id: number) => {
    setRemoveTargetId(id);
    setRemoveDialogOpen(true);
  };

  const handleRemoveConfirm = () => {
    if (removeTargetId == null || !curriculumGradeId) return;
    removeCurriculumSubject(removeTargetId, {
      onSuccess: () => {
        setRemoveDialogOpen(false);
        setRemoveTargetId(null);
        showSnackbar(t('curriculum.removeSubjectSuccess'), 'success');
      },
      onError: (error) => showSnackbar(getErrorMessage(error), 'error'),
    });
  };

  const handleReorder = (updatedSubjects: typeof subjects) => {
    const items = updatedSubjects
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((s, i) => ({ id: s.id, sortOrder: i + 1 }));
    reorderCurriculumSubjects(items, {
      onSuccess: () => showSnackbar(t('curriculum.updateSubjectSuccess'), 'success'),
      onError: (error) => showSnackbar(getErrorMessage(error), 'error'),
    });
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {/* Cascade selectors */}
      <Paper sx={{ p: 2, borderRadius: 2 }}>
        <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap">
          {/* Program */}
          <FormControl size="small" sx={{ minWidth: 180 }}>
            <InputLabel>{t('curriculum.selectProgram')}</InputLabel>
            <Select
              value={programId ?? ''}
              label={t('curriculum.selectProgram')}
              onChange={(e) => {
                const v = e.target.value ? String(e.target.value) : '';
                onParamsChange({ programId: v, curriculumId: '', curriculumGradeId: '' });
              }}
            >
              {programs.map((p) => (
                <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>
              ))}
            </Select>
          </FormControl>

          {/* Curriculum */}
          <FormControl size="small" sx={{ minWidth: 180 }} disabled={!programId}>
            <InputLabel>{t('curriculum.selectCurriculum')}</InputLabel>
            <Select
              value={curriculumId ?? ''}
              label={t('curriculum.selectCurriculum')}
              onChange={(e) => {
                const v = e.target.value ? String(e.target.value) : '';
                onParamsChange({ programId: String(programId), curriculumId: v, curriculumGradeId: '' });
              }}
            >
              {curricula.length === 0 && programId && !curriculaLoading && (
                <MenuItem value="" disabled>{t('curriculum.noCurricula')}</MenuItem>
              )}
              {curricula.map((c) => (
                <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>
              ))}
            </Select>
          </FormControl>

          {!curriculumId && programId && curricula.length === 0 && !curriculaLoading && (
            <Button
              size="small"
              variant="outlined"
              startIcon={<AddCircleIcon />}
              onClick={() => setCreateCurriculumOpen(true)}
            >
              {t('curriculum.createCurriculumButton')}
            </Button>
          )}

          {/* Grade */}
          <FormControl size="small" sx={{ minWidth: 180 }} disabled={!curriculumId}>
            <InputLabel>{t('curriculum.selectGrade')}</InputLabel>
            <Select
              value={curriculumGradeId ?? ''}
              label={t('curriculum.selectGrade')}
              onChange={(e) => {
                const v = e.target.value ? String(e.target.value) : '';
                onParamsChange({ programId: String(programId), curriculumId: String(curriculumId), curriculumGradeId: v });
              }}
            >
              {grades.length === 0 && curriculumId && (
                <MenuItem value="" disabled>{t('curriculum.noGrades')}</MenuItem>
              )}
              {grades.map((g) => (
                <MenuItem key={g.id} value={g.id}>{g.gradeLevelName}</MenuItem>
              ))}
            </Select>
          </FormControl>
        </Stack>
      </Paper>

      {/* Empty state: program selected but no curricula */}
      {programId && !curriculumId && curricula.length === 0 && !curriculaLoading && (
        <Paper sx={{ p: 4, borderRadius: 2, textAlign: 'center' }}>
          <EmptyState
            title={t('curriculum.noCurriculaForProgram')}
            action={
              <Button variant="contained" startIcon={<AddIcon />} onClick={() => setCreateCurriculumOpen(true)}>
                {t('curriculum.noCurriculaForProgramAction')}
              </Button>
            }
          />
        </Paper>
      )}

      {/* Subjects section (only when curriculumGradeId is selected) */}
      {curriculumGradeId && (() => {
        const selectedProgram = programs.find(p => p.id === programId);
        const selectedCurriculum = curricula.find(c => c.id === curriculumId);
        const selectedGrade = grades.find(g => g.id === curriculumGradeId);

        return (
          <>
            {selectedProgram && selectedCurriculum && selectedGrade && (
              <Alert
                severity="info"
                icon={<InfoOutlined />}
                sx={{ borderRadius: 2 }}
              >
                {t('curriculum.configuringCurriculum')}: «{selectedCurriculum.name}» • {selectedGrade.gradeLevelName} • «{selectedProgram.name}»
              </Alert>
            )}

            <Stack direction="row" spacing={1.5} alignItems="center" justifyContent="space-between">
              <Typography variant="h6" sx={{ fontWeight: 600 }}>
                {t('curriculum.subjectsForGrade')} {selectedGrade?.gradeLevelName ?? ''} ({filteredSubjects.length})
              </Typography>
              <PermissionGuard permission={'CURRICULUM_CREATE'}>
                <Button variant="contained" startIcon={<AddIcon />} onClick={() => setAddDialogOpen(true)}>
                  {t('curriculum.addSubjectButton')}
                </Button>
              </PermissionGuard>
            </Stack>

            <Paper sx={{ p: 2, borderRadius: 2 }}>
              <TextField
                size="small"
                placeholder={t('curriculum.searchSubjects')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                sx={{ minWidth: 260, width: '100%' }}
              />
            </Paper>

            {isError && (
              <Alert severity="error" sx={{ borderRadius: 1.5 }} action={
                <Button color="inherit" size="small" onClick={() => refetch()}>{t('common.retry')}</Button>
              }>
                {t('curriculum.errorLoad')}
              </Alert>
            )}

            {isLoading ? (
              <CurriculumGradeSubjectTable items={undefined} isLoading={true} onRemove={() => {}} onReorder={() => {}} />
            ) : filteredSubjects.length === 0 && !isLoading ? (
              <Paper sx={{ textAlign: 'center', py: 8, px: 2, borderRadius: 2 }}>
                <Typography variant="h5" sx={{ fontWeight: 600, mb: 1 }}>
                  {search ? t('curriculum.noResultsTitle') : t('curriculum.emptyNoSubjects')}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                  {search ? t('curriculum.noResultsDesc') : t('curriculum.emptyNoSubjectsDesc')}
                </Typography>
                {!search && (
                  <>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                      {t('curriculum.nextStepHint')}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                      {t('curriculum.emptyAfterAdd')}
                    </Typography>
                    <PermissionGuard permission={'CURRICULUM_CREATE'}>
                      <Button variant="contained" startIcon={<AddIcon />} onClick={() => setAddDialogOpen(true)}>
                        {t('curriculum.addSubjectButton')}
                      </Button>
                    </PermissionGuard>
                  </>
                )}
              </Paper>
            ) : (
              <CurriculumGradeSubjectTable
                items={filteredSubjects}
                isLoading={false}
                onRemove={handleRemoveClick}
                onReorder={handleReorder}
              />
            )}

            <AddSubjectDialog
              open={addDialogOpen}
              isPending={isPending}
              existingSubjects={subjects}
              editingSubject={editingSubject}
              onClose={() => { setAddDialogOpen(false); setEditingSubject(null); }}
              onSubmit={handleAddSubmit}
            />

            <ConfirmDialog
              open={removeDialogOpen}
              title={t('curriculum.confirmRemoveTitle')}
              message={t('curriculum.confirmRemoveMessage')}
              confirmLabel={t('curriculum.confirmRemoveButton')}
              confirmColor="error"
              isPending={removePending}
              onConfirm={handleRemoveConfirm}
              onCancel={() => { setRemoveDialogOpen(false); setRemoveTargetId(null); }}
            />
          </>
        );
      })()}

      <CreateCurriculumDialog
        open={createCurriculumOpen}
        isPending={createCurriculumMutation.isPending}
        onClose={() => setCreateCurriculumOpen(false)}
        onSubmit={handleCreateCurriculum}
      />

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
