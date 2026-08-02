import {
  Box, Paper, Typography,
} from '@mui/material';
import { History as HistoryIcon } from '@mui/icons-material';

export const ProgramHistoryTab: React.FC = () => {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Paper sx={{ p: 4, borderRadius: 2, textAlign: 'center' }}>
        <HistoryIcon sx={{ fontSize: 48, color: 'text.disabled', mb: 2 }} />
        <Typography variant="h6" sx={{ fontWeight: 600, mb: 1 }}>
          История изменений
        </Typography>
        <Typography variant="body2" color="text.secondary">
          История будет доступна после подключения журнала аудита программ.
        </Typography>
      </Paper>
    </Box>
  );
};

export default ProgramHistoryTab;