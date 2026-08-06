import { useOutletContext } from 'react-router-dom';
import { Box, Paper, Typography, Chip } from '@mui/material';
import { Settings as SettingsIcon } from '@mui/icons-material';

interface GradeSubjectContext {
  programId: number;
  gradeLevelId: number;
  subjectId: number;
  subject: { subjectName: string; gradeLevel: number; gradeLevelName: string };
}

export const GradeSubjectSettingsTab: React.FC = () => {
  const { subject } = useOutletContext<GradeSubjectContext>();

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Paper sx={{ p: 4, borderRadius: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 3 }}>
          <SettingsIcon sx={{ fontSize: 32, color: 'text.secondary' }} />
          <Typography variant="h6" sx={{ fontWeight: 600 }}>
            Настройки предмета
          </Typography>
        </Box>

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <Typography variant="body2" color="text.secondary" sx={{ minWidth: 120 }}>
              Предмет:
            </Typography>
            <Typography variant="body1" sx={{ fontWeight: 500 }}>
              {subject.subjectName}
            </Typography>
          </Box>

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <Typography variant="body2" color="text.secondary" sx={{ minWidth: 120 }}>
              Класс:
            </Typography>
            <Chip
              label={`${subject.gradeLevel} класс`}
              size="small"
              color="primary"
              variant="outlined"
            />
          </Box>

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <Typography variant="body2" color="text.secondary" sx={{ minWidth: 120 }}>
              Уровень:
            </Typography>
            <Chip
              label={subject.gradeLevelName}
              size="small"
              variant="outlined"
            />
          </Box>
        </Box>
      </Paper>
    </Box>
  );
};

export default GradeSubjectSettingsTab;
