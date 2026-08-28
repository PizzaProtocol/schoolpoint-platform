import { Paper, Button, Typography } from '@mui/material';
import { MergeType as MergeIcon } from '@mui/icons-material';
import { useTaskEditorStore } from '../model/editorStore';

export function SelectionActionToolbar() {
  const selectedNodeIds = useTaskEditorStore((s) => s.selectedNodeIds);
  const mergeSelectedTextNodes = useTaskEditorStore((s) => s.mergeSelectedTextNodes);

  if (!selectedNodeIds || selectedNodeIds.length < 2) {
    return null;
  }

  return (
    <Paper
      elevation={6}
      sx={{
        position: 'absolute',
        top: 20,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 1000,
        display: 'flex',
        alignItems: 'center',
        gap: 2,
        px: 2.5,
        py: 1,
        borderRadius: '12px',
        bgcolor: 'background.paper',
        border: '1px solid',
        borderColor: '#4ade80',
        boxShadow: '0 4px 20px rgba(0,0,0,0.5)',
      }}
    >
      <Typography variant="body2" sx={{ color: 'text.secondary', fontWeight: 500 }}>
        Выделено объектов: {selectedNodeIds.length}
      </Typography>

      <Button
        variant="contained"
        size="small"
        onClick={mergeSelectedTextNodes}
        startIcon={<MergeIcon />}
        sx={{
          bgcolor: '#4ade80',
          color: '#000000',
          fontWeight: 600,
          borderRadius: '8px',
          textTransform: 'none',
          '&:hover': { bgcolor: '#22c55e' },
        }}
      >
        Объединить в один текст
      </Button>
    </Paper>
  );
}
