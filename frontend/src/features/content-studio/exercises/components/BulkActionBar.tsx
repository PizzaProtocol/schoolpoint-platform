import { Button, Chip, Paper, Slide } from '@mui/material';
import { Delete as DeleteIcon, Close as CloseIcon } from '@mui/icons-material';

interface BulkActionBarProps {
  selectedCount: number;
  isPending: boolean;
  onDelete: () => void;
  onClear: () => void;
}

export const BulkActionBar: React.FC<BulkActionBarProps> = ({
  selectedCount,
  isPending,
  onDelete,
  onClear,
}) => {
  return (
    <Slide direction="up" in={selectedCount > 0} mountOnEnter unmountOnExit>
      <Paper
        elevation={8}
        sx={{
          position: 'fixed',
          bottom: 24,
          left: '50%',
          transform: 'translateX(-50%)',
          display: 'flex',
          alignItems: 'center',
          gap: 2,
          px: 3,
          py: 1.5,
          borderRadius: 2,
          zIndex: (theme) => theme.zIndex.modal - 1,
        }}
      >
        <Chip
          label={`Выбрано: ${selectedCount}`}
          color="primary"
          variant="outlined"
          sx={{ fontWeight: 600 }}
        />
        <Button
          size="small"
          startIcon={<CloseIcon />}
          onClick={onClear}
          disabled={isPending}
        >
          Отменить
        </Button>
        <Button
          size="small"
          variant="contained"
          color="error"
          startIcon={<DeleteIcon />}
          onClick={onDelete}
          disabled={isPending}
        >
          Удалить выбранные
        </Button>
      </Paper>
    </Slide>
  );
};
