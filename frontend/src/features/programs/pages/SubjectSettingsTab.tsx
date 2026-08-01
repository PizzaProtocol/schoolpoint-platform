import { useOutletContext } from 'react-router-dom';
import { Box, Paper, Typography } from '@mui/material';
import { Settings as SettingsIcon } from '@mui/icons-material';

interface SubjectContext {
  programId: number;
  subjectId: number;
  subject: { subjectName: string; gradeLevel: number; gradeLevelName: string };
}

export const SubjectSettingsTab: React.FC = () => {
  const { subject } = useOutletContext<SubjectContext>();

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Paper sx={{ p: 4, borderRadius: 2, textAlign: 'center' }}>
        <SettingsIcon sx={{ fontSize: 48, color: 'text.disabled', mb: 2 }} />
        <Typography variant="h6" sx={{ fontWeight: 600, mb: 1 }}>
          Настройки предмета
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {subject.subjectName} — {subject.gradeLevel} класс ({subject.gradeLevelName})
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Здесь будут располагаться настройки предмета в программе.
        </Typography>
      </Paper>
    </Box>
  );
};

export default SubjectSettingsTab;
