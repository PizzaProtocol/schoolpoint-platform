import { Box, Paper, Typography, Button, Chip, Stack } from '@mui/material';
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Add as AddIcon, MenuBook as MenuBookIcon } from '@mui/icons-material';
import { SortableSubjectCard } from './SortableSubjectCard';
import type { ProgramGradeStructure, ProgramGradeSubject } from '../../types/Program';

interface SubjectsPanelProps {
  grade: ProgramGradeStructure | null;
  programId: number;
  canEdit: boolean;
  onAddSubject: () => void;
  onDeleteSubject: (subject: ProgramGradeSubject) => void;
  onDragEnd: (event: DragEndEvent) => void;
  onNavigateSubject: (programId: number, gradeLevelId: number, subjectId: number) => void;
}

export const SubjectsPanel: React.FC<SubjectsPanelProps> = ({
  grade,
  programId,
  canEdit,
  onAddSubject,
  onDeleteSubject,
  onDragEnd,
  onNavigateSubject,
}) => {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  if (!grade) {
    return (
      <Paper sx={{ flex: 1, p: 2, borderRadius: 2, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Typography variant="body2" color="text.secondary">
          Выберите класс для просмотра предметов
        </Typography>
      </Paper>
    );
  }

  return (
    <Paper sx={{ flex: 1, p: 2, borderRadius: 2, display: 'flex', flexDirection: 'column' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
        <Typography variant="h6" sx={{ fontWeight: 600, flex: 1 }}>
          {grade.gradeLevel} класс — {grade.gradeLevelName}
        </Typography>
        <Chip
          label={`${grade.subjects.length} предметов`}
          size="small"
          variant="outlined"
          color={grade.subjects.length > 0 ? 'primary' : 'default'}
        />
      </Box>

      {grade.subjects.length === 0 ? (
        <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, py: 6 }}>
          <MenuBookIcon sx={{ fontSize: 48, color: 'text.disabled' }} />
          <Typography variant="body1" color="text.secondary" sx={{ textAlign: 'center' }}>
            Для выбранного класса предметы не назначены
          </Typography>
          {canEdit && (
            <Button variant="contained" startIcon={<AddIcon />} onClick={onAddSubject}>
              Добавить предмет
            </Button>
          )}
        </Box>
      ) : (
        <>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={grade.subjects.map((s) => s.id)} strategy={verticalListSortingStrategy}>
              <Stack spacing={0.5} sx={{ flex: 1, overflow: 'auto' }}>
                {grade.subjects.map((s) => (
                  <SortableSubjectCard
                    key={s.id}
                    subject={s}
                    canEdit={canEdit}
                    programId={programId}
                    onDelete={onDeleteSubject}
                    onNavigate={onNavigateSubject}
                  />
                ))}
              </Stack>
            </SortableContext>
          </DndContext>

          {canEdit && (
            <Button size="small" startIcon={<AddIcon />} sx={{ mt: 2 }} onClick={onAddSubject}>
              Добавить предмет
            </Button>
          )}
        </>
      )}
    </Paper>
  );
};
