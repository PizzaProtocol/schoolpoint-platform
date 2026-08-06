import { Box, Typography, Alert, Button, Skeleton } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import { useHasAcademicContext, ContextRequirement } from '@/shared/context/academic/useAcademicContext';
import { useAcademicContext } from '@/shared/context/academic/useAcademicContext';
import { useAcademicContextUIStore } from '@/shared/context/academic/AcademicContextUIStore';
import { useProgramGradeId } from '../hooks/useProgramGradeId';
import { TopicSection } from '../../content-studio/topics/components/TopicSection';
import { ADMIN_ROUTES } from '@/app/router/routes';

export const ContentStudioTopicsPage: React.FC = () => {
  const ctx = useAcademicContext();
  const hasContext = useHasAcademicContext(ContextRequirement.PROGRAM_GRADE_SUBJECT);
  const { openDrawer } = useAcademicContextUIStore();
  const { data: programGradeId, isLoading: pgLoading } = useProgramGradeId(ctx.programId, ctx.gradeId);

  if (!hasContext) {
    return (
      <Box sx={{ p: 4, textAlign: 'center' }}>
        <Typography variant="h6" gutterBottom>Рабочий контекст не выбран</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Выберите образовательную систему, программу, класс и предмет.
        </Typography>
        <Button variant="contained" onClick={() => openDrawer('topics')}>Выбрать контекст</Button>
      </Box>
    );
  }

  if (pgLoading) {
    return <Skeleton variant="rounded" height={200} />;
  }

  if (!programGradeId) {
    return (
      <Alert severity="warning" sx={{ m: 3 }}>
        Не удалось определить структуру программы для выбранного класса.
      </Alert>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <TopicSection
        context={{ programId: ctx.programId!, programGradeId, subjectId: ctx.subjectId! }}
        title={ctx.subjectName ?? 'Темы'}
      />
    </Box>
  );
};

export default ContentStudioTopicsPage;
