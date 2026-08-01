import { useMemo, useState } from 'react';
import { useParams, useNavigate, useLocation, Outlet, Link as RouterLink } from 'react-router-dom';
import {
  Box, Typography, Chip, Button, Tabs, Tab, Alert, Skeleton, Breadcrumbs, Link,
} from '@mui/material';
import {
  ArrowBack as BackIcon, Edit as EditIcon,
  Delete as DeleteIcon, Home as HomeIcon,
} from '@mui/icons-material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { useProgramSubjects } from '../hooks/useProgramSubjects';
import type { ProgramGradeSubject } from '../types/Program';

const STATUS_COLORS: Record<string, 'default' | 'primary' | 'warning' | 'success'> = {
  DRAFT: 'warning',
  PUBLISHED: 'success',
  ARCHIVED: 'default',
};

const TABS = [
  { id: 'topics', label: 'Темы' },
  { id: 'lessons', label: 'Уроки' },
  { id: 'settings', label: 'Настройки' },
];

export const ProgramSubjectDetailPage: React.FC = () => {
  const { programId: programIdParam, subjectId: subjectIdParam } = useParams<{
    programId: string;
    subjectId: string;
  }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();

  const programId = programIdParam ? Number(programIdParam) : null;
  const subjectId = subjectIdParam ? Number(subjectIdParam) : null;

  const { data: subjects, isLoading } = useProgramSubjects(programId);

  const subject = useMemo<ProgramGradeSubject | undefined>(
    () => subjects?.find((s) => s.id === subjectId),
    [subjects, subjectId],
  );

  const activeTabId = useMemo(() => {
    const path = location.pathname;
    const match = TABS.find((tab) => path.endsWith(tab.id));
    return match ? match.id : TABS[0].id;
  }, [location.pathname]);

  const handleTabChange = (_: React.SyntheticEvent, newValue: string) => {
    navigate(newValue, { relative: 'path' });
  };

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

  const tabBasePath = `/content/programs/${programId}/subjects/${subjectId}`;

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Breadcrumbs aria-label="breadcrumb" sx={{ mb: 1 }}>
        <Link
          component={RouterLink}
          underline="hover"
          color="inherit"
          to="/content/programs"
          sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}
        >
          <HomeIcon fontSize="small" />
          Образовательные программы
        </Link>
        <Link
          component={RouterLink}
          underline="hover"
          color="inherit"
          to={`/content/programs/${programId}`}
        >
          {programId ? 'Программа' : '...'}
        </Link>
        <Typography color="text.primary">{subject.subjectName}</Typography>
      </Breadcrumbs>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        <Button
          startIcon={<BackIcon />}
          onClick={() => navigate(`/content/programs/${programId}/subjects`)}
          size="small"
        >
          Назад к предметам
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

      <Box sx={{ borderBottom: '1px solid', borderColor: 'divider', mb: 2 }}>
        <Tabs
          value={activeTabId}
          onChange={handleTabChange}
          textColor="inherit"
          variant="scrollable"
          scrollButtons="auto"
          sx={{
            minHeight: 36,
            '& .MuiTabs-indicator': { backgroundColor: 'primary.main', height: 2 },
            '& .MuiTab-root': {
              minHeight: 36,
              textTransform: 'none',
              fontWeight: 500,
              fontSize: '0.875rem',
              color: 'text.secondary',
              px: 2,
              pb: 1,
              '&.Mui-selected': { color: 'text.primary', fontWeight: 600 },
            },
          }}
        >
          {TABS.map((tab) => (
            <Tab key={tab.id} value={tab.id} label={tab.label} />
          ))}
        </Tabs>
      </Box>

      <Outlet context={{ programId, subjectId, subject }} />
    </Box>
  );
};

export default ProgramSubjectDetailPage;
