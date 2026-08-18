import React from 'react';
import { Box, Typography, Button } from '@mui/material';
import { Edit as EditIcon } from '@mui/icons-material';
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
        <Button
          size="small"
          variant="text"
          startIcon={<EditIcon sx={{ fontSize: 14 }} />}
          onClick={() => openDrawer('bar')}
          sx={{ flexShrink: 0, fontSize: '0.75rem', color: 'text.secondary' }}
        >
          {hasContext ? 'Изменить' : 'Выбрать'}
        </Button>
      </Box>
      <ContextDrawer />
    </>
  );
};
