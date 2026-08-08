import { useOutletContext } from 'react-router-dom';
import { Box } from '@mui/material';
import { TopicSection } from '../../../../features/content-studio/topics/components/TopicSection';
import { useProgram } from '../hooks/usePrograms';
import { useProgramEditState } from '@/shared/context/academic/useProgramEditState';

interface GradeSubjectContext {
  programId: number;
  gradeLevelId: number;
  subjectId: number;
  subject: { subjectName: string };
}

export const GradeSubjectTopicsTab: React.FC = () => {
  const { programId, gradeLevelId, subjectId, subject } = useOutletContext<GradeSubjectContext>();
  const { data: program } = useProgram(programId);
  const { readOnly } = useProgramEditState(program?.status);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <TopicSection
        context={{ programId, gradeId: gradeLevelId, subjectId }}
        title={subject.subjectName}
        readOnly={readOnly}
      />
    </Box>
  );
};

export default GradeSubjectTopicsTab;
