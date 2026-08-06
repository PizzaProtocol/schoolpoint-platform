import { useOutletContext } from 'react-router-dom';
import { Box } from '@mui/material';
import { TopicSection } from '../../../../features/content-studio/topics/components/TopicSection';

interface GradeSubjectContext {
  programId: number;
  gradeLevelId: number;
  subjectId: number;
  subject: { subjectName: string };
}

export const GradeSubjectTopicsTab: React.FC = () => {
  const { programId, gradeLevelId, subjectId, subject } = useOutletContext<GradeSubjectContext>();

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <TopicSection
        context={{ programId, programGradeId: gradeLevelId, subjectId }}
        title={subject.subjectName}
      />
    </Box>
  );
};

export default GradeSubjectTopicsTab;
