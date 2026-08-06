import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Box, Typography, IconButton } from '@mui/material';
import { DragHandle as DragHandleIcon, Delete as DeleteIcon, MenuBook as MenuBookIcon } from '@mui/icons-material';
import type { ProgramGradeSubject } from '../../types/Program';

interface SortableSubjectCardProps {
  subject: ProgramGradeSubject;
  canEdit: boolean;
  programId: number;
  onDelete: (subject: ProgramGradeSubject) => void;
  onNavigate: (programId: number, gradeLevelId: number, subjectId: number) => void;
}

export const SortableSubjectCard: React.FC<SortableSubjectCardProps> = ({ subject, canEdit, programId, onDelete, onNavigate }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: subject.id,
  });

  return (
    <Box
      ref={setNodeRef}
      onClick={() => onNavigate(programId, subject.gradeLevelId, subject.id)}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1.5,
        px: 2,
        py: 1.5,
        borderRadius: 2,
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: 'background.paper',
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
        boxShadow: isDragging ? 4 : 'none',
        zIndex: isDragging ? 1 : 'auto',
        cursor: 'pointer',
        '&:hover': { bgcolor: 'action.hover' },
      }}
    >
      {canEdit && (
        <Box {...attributes} {...listeners} sx={{ cursor: 'grab', color: 'text.disabled' }} onClick={(e) => e.stopPropagation()}>
          <DragHandleIcon fontSize="small" />
        </Box>
      )}
      <MenuBookIcon fontSize="small" color="primary" />
      <Typography variant="body2" sx={{ flex: 1, fontWeight: 500 }}>
        {subject.subjectName}
      </Typography>
      {canEdit && (
        <IconButton size="small" onClick={(e) => { e.stopPropagation(); onDelete(subject); }} title="Удалить предмет">
          <DeleteIcon fontSize="small" />
        </IconButton>
      )}
    </Box>
  );
};
