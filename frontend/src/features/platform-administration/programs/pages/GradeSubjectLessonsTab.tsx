import { useOutletContext } from 'react-router-dom';
import { Box } from '@mui/material';
import { LessonSection } from '../../../../features/content-studio/lessons/components/LessonSection';
import { useProgram } from '../hooks/usePrograms';
import { useProgramEditState } from '@/shared/context/academic/useProgramEditState';

interface GradeSubjectContext {
  programId: number;
  gradeLevelId: number;
  subjectId: number;
}

export const GradeSubjectLessonsTab: React.FC = () => {
  const { programId, gradeLevelId, subjectId } = useOutletContext<GradeSubjectContext>();
  const { data: program } = useProgram(programId);
  const { readOnly } = useProgramEditState(program?.status);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <LessonSection
        context={{ programId, gradeId: gradeLevelId, subjectId }}
        readOnly={readOnly}
      />
    </Box>
  );
};

export default GradeSubjectLessonsTab;
