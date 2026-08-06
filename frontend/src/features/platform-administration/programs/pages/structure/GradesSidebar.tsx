import { Box, Paper, Typography, Button } from '@mui/material';
import { Add as AddIcon, ContentCopy as CopyIcon } from '@mui/icons-material';
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import type { ProgramGradeStructure } from '../../types/Program';
import { SortableGradeCard } from './SortableGradeCard';

interface GradesSidebarProps {
  grades: ProgramGradeStructure[];
  selectedGradeId: number | null;
  canEdit: boolean;
  onSelectGrade: (gradeLevelId: number) => void;
  onAddGrade: () => void;
  onCopySubjects: () => void;
  onDeleteGrade: (grade: ProgramGradeStructure) => void;
  onDragEnd: (event: DragEndEvent) => void;
}

export const GradesSidebar: React.FC<GradesSidebarProps> = ({
  grades,
  selectedGradeId,
  canEdit,
  onSelectGrade,
  onAddGrade,
  onCopySubjects,
  onDeleteGrade,
  onDragEnd,
}) => {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  return (
    <Paper sx={{ width: 260, p: 2, borderRadius: 2, display: 'flex', flexDirection: 'column' }}>
      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1.5, fontWeight: 600 }}>
        Классы программы
      </Typography>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={grades.map((g) => g.programGradeId)} strategy={verticalListSortingStrategy}>
          <Box sx={{ flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 0.5 }}>
            {grades.map((grade) => (
              <SortableGradeCard
                key={grade.gradeLevelId}
                grade={grade}
                isSelected={selectedGradeId === grade.gradeLevelId}
                canEdit={canEdit}
                onSelect={() => onSelectGrade(grade.gradeLevelId)}
                onDelete={() => onDeleteGrade(grade)}
              />
            ))}
          </Box>
        </SortableContext>
      </DndContext>

      {canEdit && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mt: 2, pt: 2, borderTop: '1px solid', borderColor: 'divider' }}>
          <Button size="small" startIcon={<AddIcon />} onClick={onAddGrade} fullWidth>
            Добавить класс
          </Button>
          <Button size="small" startIcon={<CopyIcon />} onClick={onCopySubjects} fullWidth>
            Копировать предметы
          </Button>
        </Box>
      )}
    </Paper>
  );
};
