import { useOutletContext } from 'react-router-dom';
import { Box } from '@mui/material';
import { LessonSection } from '../../../../features/content-studio/lessons/components/LessonSection';

interface GradeSubjectContext {
  programId: number;
  gradeLevelId: number;
  subjectId: number;
}

export const GradeSubjectLessonsTab: React.FC = () => {
  const { programId, gradeLevelId, subjectId } = useOutletContext<GradeSubjectContext>();

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <LessonSection context={{ programId, programGradeId: gradeLevelId, subjectId }} />
    </Box>
  );
};

export default GradeSubjectLessonsTab;
