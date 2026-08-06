import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Box, Typography, IconButton, Chip } from '@mui/material';
import { DragHandle as DragHandleIcon, Delete as DeleteIcon, School as SchoolIcon } from '@mui/icons-material';
import type { ProgramGradeStructure } from '../../types/Program';

interface SortableGradeCardProps {
  grade: ProgramGradeStructure;
  isSelected: boolean;
  canEdit: boolean;
  onSelect: () => void;
  onDelete: () => void;
}

export const SortableGradeCard: React.FC<SortableGradeCardProps> = ({
  grade, isSelected, canEdit, onSelect, onDelete,
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: grade.programGradeId,
  });

  return (
    <Box
      ref={setNodeRef}
      onClick={onSelect}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        px: 1.5,
        py: 1,
        borderRadius: 1.5,
        cursor: 'pointer',
        bgcolor: isSelected ? 'action.selected' : 'transparent',
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
        boxShadow: isDragging ? 4 : 'none',
        zIndex: isDragging ? 1 : 'auto',
        '&:hover': {
          bgcolor: isSelected ? 'action.selected' : 'action.hover',
        },
      }}
    >
      {canEdit && (
        <Box {...attributes} {...listeners} sx={{ cursor: 'grab', color: 'text.disabled', display: 'flex' }}>
          <DragHandleIcon fontSize="small" />
        </Box>
      )}
      <SchoolIcon fontSize="small" color={isSelected ? 'primary' : 'disabled'} />
      <Box sx={{ flex: 1 }}>
        <Typography variant="body2" sx={{ fontWeight: isSelected ? 600 : 400 }}>
          {grade.gradeLevel} класс
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {grade.gradeLevelName}
        </Typography>
      </Box>
      <Chip
        label={grade.subjects.length}
        size="small"
        variant="outlined"
        sx={{ minWidth: 24, height: 20, fontSize: 11 }}
      />
      {canEdit && (
        <IconButton
          size="small"
          onClick={(e) => { e.stopPropagation(); onDelete(); }}
          sx={{ p: 0.5 }}
        >
          <DeleteIcon fontSize="small" />
        </IconButton>
      )}
    </Box>
  );
};
