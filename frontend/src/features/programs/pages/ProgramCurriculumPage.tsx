import { Box } from '@mui/material';
import { useProgramRoute } from '../context/ProgramRouteContext';
import { CurriculumTab } from '../components/CurriculumTab';

export const ProgramCurriculumPage: React.FC = () => {
  const { program, programId } = useProgramRoute();

  if (!program || programId == null) return null;

  return (
    <Box sx={{ width: '100%' }}>
      <CurriculumTab programId={programId} />
    </Box>
  );
};
