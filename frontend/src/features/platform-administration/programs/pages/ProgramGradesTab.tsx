import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { type DragEndEvent } from '@dnd-kit/core';
import { arrayMove } from '@dnd-kit/sortable';
import { Box, Skeleton, Alert, Button, Typography } from '@mui/material';
import { Add as AddIcon, School as SchoolIcon } from '@mui/icons-material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { useProgramWorkspaceContext } from '../context/programOutletContext';
import { ADMIN_ROUTES } from '../../../../app/router/routes';
import {
  useProgramStructure, useAddProgramGrade, useDeleteProgramGrade,
  useAddGradeSubject, useRemoveGradeSubject, useReorderGradeSubjects,
  useReorderGrades, useCopyGradeSubjects,
} from '../hooks/useProgramStructure';
import { useCreateProgramDraft } from '../hooks/usePrograms';
import { useProgramStructurePermissions } from '../hooks/useProgramStructurePermissions';
import { useGradeLevels } from '../../../reference/grade-levels/hooks/useGradeLevels';
import { useAllSubjects } from '../hooks/useAllSubjects';
import { StructureWizardDialog } from '../components/StructureWizardDialog';
import { ProgramStatusBanner } from '../components/ProgramStatusBanner';
import { ProgramStructureToolbar } from '../components/ProgramStructureToolbar';
import { GradesSidebar } from './structure/GradesSidebar';
import { SubjectsPanel } from './structure/SubjectsPanel';
import { AddGradeDialog } from './structure/dialogs/AddGradeDialog';
import { AddSubjectDialog } from './structure/dialogs/AddSubjectDialog';
import { CopySubjectsDialog } from './structure/dialogs/CopySubjectsDialog';
import { DeleteGradeDialog } from './structure/dialogs/DeleteGradeDialog';
import { DeleteSubjectDialog } from './structure/dialogs/DeleteSubjectDialog';
import { useSelectedGrade } from './structure/hooks/useSelectedGrade';
import { useAvailableGradeLevels } from './structure/hooks/useAvailableGradeLevels';
import type { ProgramGradeStructure, ProgramGradeSubject } from '../types/Program';

export const ProgramGradesTab: React.FC = () => {
  const { t } = useTranslation();
  const { programId, program } = useProgramWorkspaceContext();
  const navigate = useNavigate();
  const { data: structure, isLoading, isError, refetch } = useProgramStructure(programId);
  const { data: gradeLevels = [] } = useGradeLevels();
  const { data: allSubjects = [] } = useAllSubjects();
  const permissions = useProgramStructurePermissions(program);
  const canEdit = permissions.canEditStructure;

  const createProgramDraft = useCreateProgramDraft();

  const addGrade = useAddProgramGrade();
  const deleteGrade = useDeleteProgramGrade();
  const addSubject = useAddGradeSubject();
  const removeSubject = useRemoveGradeSubject();
  const reorderSubjects = useReorderGradeSubjects();
  const reorderGrades = useReorderGrades();
  const copySubjects = useCopyGradeSubjects();

  const grades = structure?.grades ?? [];
  const { sortedGrades, selectedGradeLevelId, selectedGrade, setSelectedGradeLevelId } = useSelectedGrade(grades);
  const availableGradeLevels = useAvailableGradeLevels(gradeLevels, grades);

  const [wizardOpen, setWizardOpen] = useState(false);
  const [addGradeOpen, setAddGradeOpen] = useState(false);
  const [addSubjectOpen, setAddSubjectOpen] = useState(false);
  const [copyDialogOpen, setCopyDialogOpen] = useState(false);
  const [deleteGradeTarget, setDeleteGradeTarget] = useState<ProgramGradeStructure | null>(null);
  const [deleteSubjectTarget, setDeleteSubjectTarget] = useState<ProgramGradeSubject | null>(null);
  const [toast, setToast] = useState<{ open: boolean; message: string }>({ open: false, message: '' });

  const handleDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id || !programId || !selectedGrade) return;
    const oldIndex = selectedGrade.subjects.findIndex((s: ProgramGradeSubject) => s.id === Number(active.id));
    const newIndex = selectedGrade.subjects.findIndex((s: ProgramGradeSubject) => s.id === Number(over.id));
    if (oldIndex < 0 || newIndex < 0) return;
    const next = arrayMove(selectedGrade.subjects, oldIndex, newIndex) as ProgramGradeSubject[];
    reorderSubjects.mutate({
      programId,
      gradeLevelId: selectedGrade.gradeLevelId,
      data: { items: next.map((s, idx) => ({ id: s.id, sortOrder: idx + 1 })) },
    });
  }, [programId, selectedGrade, reorderSubjects]);

  const handleGradeDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id || !programId) return;
    const oldIndex = sortedGrades.findIndex((g) => g.programGradeId === Number(active.id));
    const newIndex = sortedGrades.findIndex((g) => g.programGradeId === Number(over.id));
    if (oldIndex < 0 || newIndex < 0) return;
    const next = arrayMove(sortedGrades, oldIndex, newIndex);
    reorderGrades.mutate({
      programId,
      data: { items: next.map((g, idx) => ({ id: g.programGradeId, sortOrder: idx + 1 })) },
    });
  }, [programId, sortedGrades, reorderGrades]);

  const handleNavigateSubject = useCallback((pId: number, gradeLevelId: number, subjectId: number) => {
    navigate(`${ADMIN_ROUTES.programs}/${pId}/structure/grades/${gradeLevelId}/subjects/${subjectId}`);
  }, [navigate]);

  const handleAddGrade = (gradeLevelId: number) => {
    if (!programId) return;
    addGrade.mutate({ programId, gradeLevelId }, { onSuccess: () => setAddGradeOpen(false) });
  };

  const handleAddSubject = (subjectId: number) => {
    if (!programId || !selectedGrade) return;
    addSubject.mutate(
      { programId, gradeLevelId: selectedGrade.gradeLevelId, subjectId },
      { onSuccess: () => setAddSubjectOpen(false) },
    );
  };

  const handleOpenAddSubject = () => {
    console.group('[ProgramGradesTab] open AddSubjectDialog');
    console.log({
      selectedGradeId: selectedGradeLevelId,
      selectedGrade,
      grades: grades.map((g) => ({
        gradeLevelId: g.gradeLevelId,
        gradeLevel: g.gradeLevel,
        subjectsCount: g.subjects.length,
      })),
    });
    console.groupEnd();
    setAddSubjectOpen(true);
  };

  const handleCopySubjects = (sourceGradeLevelId: number, targetGradeLevelIds: number[]) => {
    if (!programId) return;
    copySubjects.mutate(
      { programId, data: { sourceGradeLevelId, targetGradeLevelIds } },
      { onSuccess: () => setCopyDialogOpen(false) },
    );
  };

  const handleCreateDraft = () => {
    if (!programId) return;
    createProgramDraft.mutate(programId, {
      onSuccess: (draft) => {
        navigate(`${ADMIN_ROUTES.programs}/${draft.id}/structure`);
      },
    });
  };

  const handleDeleteGrade = () => {
    if (!programId || !deleteGradeTarget) return;
    deleteGrade.mutate(
      { programId, programGradeId: deleteGradeTarget.programGradeId },
      { onSuccess: () => setDeleteGradeTarget(null) },
    );
  };

  const handleDeleteSubject = () => {
    if (!programId || !deleteSubjectTarget) return;
    const grade = sortedGrades.find((g) =>
      g.subjects.some((s: ProgramGradeSubject) => s.id === deleteSubjectTarget.id),
    );
    removeSubject.mutate(
      {
        programId,
        gradeLevelId: grade?.gradeLevelId ?? deleteSubjectTarget.gradeLevelId,
        subjectId: deleteSubjectTarget.subjectId,
      },
      { onSuccess: () => setDeleteSubjectTarget(null) },
    );
  };

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} variant="rounded" height={96} />
        ))}
      </Box>
    );
  }

  if (isError || !structure) {
    return (
      <Alert severity="error" sx={{ borderRadius: 2 }} action={
        <Button color="inherit" size="small" onClick={() => refetch()}>{t('common.retry')}</Button>
      }>
        {t('programs.structureLoadError')}
      </Alert>
    );
  }

  const mutationError =
    addGrade.isError || deleteGrade.isError || addSubject.isError ||
    removeSubject.isError || reorderSubjects.isError || reorderGrades.isError ||
    copySubjects.isError || createProgramDraft.isError;

  if (sortedGrades.length === 0) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <ProgramStatusBanner
          program={program}
          isCreatingDraft={createProgramDraft.isPending}
          onCreateDraft={handleCreateDraft}
        />
        {program.status === 'DRAFT' && (
          <ProgramStructureToolbar
            status={program.status}
            permissions={permissions}
            onOpenWizard={() => setWizardOpen(true)}
          />
        )}
      {mutationError && (
        <Alert severity="error" sx={{ borderRadius: 2 }}>
          {t('programs.structureError')}
        </Alert>
      )}
      <Box sx={{ p: 6, borderRadius: 3, border: '1px dashed', borderColor: 'divider', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
          <SchoolIcon sx={{ fontSize: 48, color: 'text.disabled' }} />
          <Typography variant="h6" sx={{ fontWeight: 600 }}>
            {t('programs.structureEmptyTitle')}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 420, textAlign: 'center' }}>
            {t('programs.structureEmptyDescription')}
          </Typography>
          {canEdit && (
            <Box sx={{ display: 'flex', gap: 1 }}>
              <Button variant="contained" startIcon={<AddIcon />} onClick={() => setAddGradeOpen(true)}>
                {t('programs.structureAddClass')}
              </Button>
              <Button variant="outlined" startIcon={<SchoolIcon />} onClick={() => setWizardOpen(true)}>
                {t('programs.createStructureButton')}
              </Button>
            </Box>
          )}
        </Box>

        <StructureWizardDialog
          open={wizardOpen}
          programId={programId}
          programTitle={program.title}
          onClose={() => setWizardOpen(false)}
        />

        <AddGradeDialog
          open={addGradeOpen}
          availableGrades={availableGradeLevels}
          isPending={addGrade.isPending}
          onAdd={handleAddGrade}
          onClose={() => setAddGradeOpen(false)}
        />
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <ProgramStatusBanner
        program={program}
        isCreatingDraft={createProgramDraft.isPending}
        onCreateDraft={handleCreateDraft}
      />
      {program.status === 'DRAFT' && (
        <ProgramStructureToolbar
          status={program.status}
          permissions={permissions}
          onOpenWizard={() => setWizardOpen(true)}
        />
      )}
      {mutationError && (
        <Alert severity="error" sx={{ borderRadius: 2 }}>
          {t('programs.structureError')}
        </Alert>
      )}

      <Box sx={{ display: 'flex', gap: 2, minHeight: 480 }}>
        <GradesSidebar
          grades={sortedGrades}
          selectedGradeId={selectedGradeLevelId}
          canEdit={canEdit}
          onSelectGrade={setSelectedGradeLevelId}
          onAddGrade={() => setAddGradeOpen(true)}
          onCopySubjects={() => setCopyDialogOpen(true)}
          onDeleteGrade={setDeleteGradeTarget}
          onDragEnd={handleGradeDragEnd}
        />

        <SubjectsPanel
          grade={selectedGrade}
          programId={programId}
          canEdit={canEdit}
          onAddSubject={handleOpenAddSubject}
          onDeleteSubject={setDeleteSubjectTarget}
          onDragEnd={handleDragEnd}
          onNavigateSubject={handleNavigateSubject}
        />
      </Box>

      <StructureWizardDialog
        open={wizardOpen}
        programId={programId}
        programTitle={program.title}
        onClose={() => setWizardOpen(false)}
      />

      <AddGradeDialog
        open={addGradeOpen}
        availableGrades={availableGradeLevels}
        isPending={addGrade.isPending}
        onAdd={handleAddGrade}
        onClose={() => setAddGradeOpen(false)}
      />

      <AddSubjectDialog
        open={addSubjectOpen}
        grade={selectedGrade}
        allSubjects={allSubjects}
        isPending={addSubject.isPending}
        onAdd={handleAddSubject}
        onClose={() => setAddSubjectOpen(false)}
      />

      <CopySubjectsDialog
        open={copyDialogOpen}
        grades={sortedGrades}
        isPending={copySubjects.isPending}
        onCopy={handleCopySubjects}
        onClose={() => setCopyDialogOpen(false)}
      />

      <DeleteGradeDialog
        grade={deleteGradeTarget}
        isPending={deleteGrade.isPending}
        onConfirm={handleDeleteGrade}
        onCancel={() => setDeleteGradeTarget(null)}
      />

      <DeleteSubjectDialog
        subject={deleteSubjectTarget}
        isPending={removeSubject.isPending}
        onConfirm={handleDeleteSubject}
        onCancel={() => setDeleteSubjectTarget(null)}
      />
    </Box>
  );
};

export default ProgramGradesTab;
