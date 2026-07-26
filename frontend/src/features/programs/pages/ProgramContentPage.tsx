import { Box } from '@mui/material';
import { useProgramRoute } from '../context/ProgramRouteContext';
import { useSubjects } from '../hooks/useSubjects';
import { useGradeLevels } from '../hooks/useGradeLevels';
import { ProgramTree } from '../components/ProgramTree';

export const ProgramContentPage: React.FC = () => {
  const { program } = useProgramRoute();
  const { data: subjects = [] } = useSubjects();
  const { data: grades = [] } = useGradeLevels();

  if (!program) return null;

  return (
    <Box sx={{ width: '100%' }}>
      <ProgramTree
        program={program}
        subjects={subjects}
        grades={grades}
      />
    </Box>
  );
};
