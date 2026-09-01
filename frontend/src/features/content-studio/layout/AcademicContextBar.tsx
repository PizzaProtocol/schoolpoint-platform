import React from 'react';
import { Box, Typography } from '@mui/material';
import {
  useAcademicEducationSystem,
  useAcademicProgram,
  useAcademicSubject,
  useAcademicGrade,
  useHasAcademicContext,
  ContextRequirement,
} from '@/shared/context/academic/useAcademicContext';
import { useAcademicContextUIStore } from '@/shared/context/academic/AcademicContextUIStore';
import { AcademicContextBreadcrumbs, type ContextBreadcrumbLevel } from './AcademicContextBreadcrumbs';
import { ContextDrawer } from './ContextDrawer';

export const AcademicContextBar: React.FC = () => {
  const { openDrawer } = useAcademicContextUIStore();

  const esys = useAcademicEducationSystem();
  const prog = useAcademicProgram();
  const subj = useAcademicSubject();
  const grade = useAcademicGrade();

  const hasContext = useHasAcademicContext(ContextRequirement.PROGRAM_GRADE_SUBJECT);

  const handleNavigateLevel = (level: ContextBreadcrumbLevel) => openDrawer(level);

  return (
    <>
      <Box
        sx={{
          px: 3,
          borderBottom: '1px solid',
          borderColor: 'divider',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          minHeight: 48,
        }}
      >
        {hasContext ? (
          <AcademicContextBreadcrumbs
            esys={esys}
            prog={prog}
            grade={grade}
            subj={subj}
            onEdit={() => openDrawer('bar')}
            onNavigate={handleNavigateLevel}
          />
        ) : (
          <Typography variant="body2" color="text.secondary">
            Рабочий контекст не выбран
          </Typography>
        )}
      </Box>
      <ContextDrawer />
    </>
  );
};
