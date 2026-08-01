import React from 'react';
import { Box, Typography, Breadcrumbs, Link, Button } from '@mui/material';
import { Edit as EditIcon, NavigateNext as Chevron } from '@mui/icons-material';

interface AcademicContextBreadcrumbsProps {
  esys: { id: number; name: string } | null;
  prog: { id: number; name: string } | null;
  grade: { id: number; name: string } | null;
  subj: { id: number; name: string } | null;
  onEdit: (e: React.MouseEvent<HTMLButtonElement>) => void;
}

const LEVEL_HEIGHT = 56;

export const AcademicContextBreadcrumbs: React.FC<AcademicContextBreadcrumbsProps> = ({
  esys, prog, grade, subj, onEdit,
}) => (
  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: LEVEL_HEIGHT }}>
    <Breadcrumbs separator={<Chevron sx={{ fontSize: 16, color: 'text.disabled' }} />} sx={{ '& .MuiBreadcrumbs-ol': { flexWrap: 'nowrap' } }}>
      {esys && <Link underline="hover" color="text.primary" sx={{ fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer' }}>{esys.name}</Link>}
      {prog && <Link underline="hover" color="text.secondary" sx={{ fontWeight: 500, fontSize: '0.85rem', cursor: 'pointer' }}>{prog.name}</Link>}
      {grade && <Link underline="hover" color="text.secondary" sx={{ fontWeight: 500, fontSize: '0.85rem', cursor: 'pointer' }}>{grade.name}</Link>}
      {subj && <Typography color="text.primary" sx={{ fontWeight: 600, fontSize: '0.85rem' }}>{subj.name}</Typography>}
    </Breadcrumbs>
    <Button size="small" variant="text" startIcon={<EditIcon sx={{ fontSize: 14 }} />} onClick={onEdit}
      sx={{ minWidth: 0, fontSize: '0.75rem', color: 'text.secondary', flexShrink: 0 }}>
      Изменить
    </Button>
  </Box>
);
