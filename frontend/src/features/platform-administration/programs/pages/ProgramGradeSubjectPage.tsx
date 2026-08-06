import { useMemo } from 'react';
import { useParams, useNavigate, Outlet, Link as RouterLink } from 'react-router-dom';
import {
  Box, Typography, Chip, Button, Alert, Skeleton, Breadcrumbs, Link,
} from '@mui/material';
import {
  ArrowBack as BackIcon, Home as HomeIcon,
} from '@mui/icons-material';
import { useProgramSubjects } from '../hooks/useProgramSubjects';
import { useActiveTab } from '../hooks/useActiveTab';
import { ProgramTabs } from '../components/ProgramTabs';
import { ADMIN_ROUTES } from '../../../../app/router/routes';
import type { ProgramGradeSubject } from '../types/Program';

const TABS = [
  { id: 'topics', label: 'Темы' },
  { id: 'lessons', label: 'Уроки' },
  { id: 'settings', label: 'Настройки' },
];

export const ProgramGradeSubjectPage: React.FC = () => {
  const {
    id: programIdParam,
    gradeLevelId: gradeLevelIdParam,
    subjectId: subjectIdParam,
  } = useParams<{
    id: string;
    gradeLevelId: string;
    subjectId: string;
  }>();
  const navigate = useNavigate();

  const programId = programIdParam ? Number(programIdParam) : null;
  const gradeLevelId = gradeLevelIdParam ? Number(gradeLevelIdParam) : null;
  const subjectId = subjectIdParam ? Number(subjectIdParam) : null;

  const { data: subjects, isLoading } = useProgramSubjects(programId);

  const subject = useMemo<ProgramGradeSubject | undefined>(
    () => subjects?.find((s) => s.id === subjectId),
    [subjects, subjectId],
  );

  const { activeTabId, handleTabChange } = useActiveTab(TABS);

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Skeleton variant="text" width={200} height={40} />
        <Skeleton variant="rounded" width="100%" height={60} />
        <Skeleton variant="rounded" width="100%" height={400} />
      </Box>
    );
  }

  if (!subject) {
    return (
      <Alert severity="error" sx={{ borderRadius: 1.5 }}>
        Предмет не найден
      </Alert>
    );
  }

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Breadcrumbs aria-label="breadcrumb" sx={{ mb: 1 }}>
        <Link
          component={RouterLink}
          underline="hover"
          color="inherit"
          to={ADMIN_ROUTES.programs}
          sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}
        >
          <HomeIcon fontSize="small" />
          Образовательные программы
        </Link>
        <Link
          component={RouterLink}
          underline="hover"
          color="inherit"
          to={`${ADMIN_ROUTES.programs}/${programId}`}
        >
          Программа
        </Link>
        <Link
          component={RouterLink}
          underline="hover"
          color="inherit"
          to={`${ADMIN_ROUTES.programs}/${programId}/structure`}
        >
          Структура
        </Link>
        <Typography color="text.primary">{subject.subjectName}</Typography>
      </Breadcrumbs>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        <Button
          startIcon={<BackIcon />}
          onClick={() => navigate(`${ADMIN_ROUTES.programs}/${programId}/structure`)}
          size="small"
        >
          Назад к структуре
        </Button>
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1 }}>
        <Typography variant="h4" sx={{ fontWeight: 700 }}>
          {subject.subjectName}
        </Typography>
        <Chip
          label={`${subject.gradeLevel} класс`}
          size="small"
          color="primary"
          variant="outlined"
        />
        <Chip
          label={subject.gradeLevelName}
          size="small"
          variant="outlined"
        />
      </Box>

      <ProgramTabs tabs={TABS} value={activeTabId} onChange={handleTabChange} mb={2} />

      <Outlet context={{ programId, gradeLevelId, subjectId, subject }} />
    </Box>
  );
};

export default ProgramGradeSubjectPage;
