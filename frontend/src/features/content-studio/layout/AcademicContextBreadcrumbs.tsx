import React from 'react';
import { Box, Typography, Breadcrumbs, Button, Link } from '@mui/material';
import { Edit as EditIcon, NavigateNext as Chevron } from '@mui/icons-material';

export type ContextBreadcrumbLevel = 'education-system' | 'program' | 'grade' | 'subject';

interface AcademicContextBreadcrumbsProps {
  esys: { id: number; name: string } | null;
  prog: { id: number; name: string } | null;
  grade: { id: number; name: string } | null;
  subj: { id: number; name: string } | null;
  onEdit: (e: React.MouseEvent<HTMLButtonElement>) => void;
  /** Переход на уровень контекста: открывает drawer выбора этого уровня. */
  onNavigate: (level: ContextBreadcrumbLevel) => void;
}

const LEVEL_HEIGHT = 56;

const levelLinkSx = {
  fontWeight: 600,
  fontSize: '0.85rem',
  cursor: 'pointer',
} as const;

const currentLevelSx = {
  fontWeight: 600,
  fontSize: '0.85rem',
} as const;

/**
 * Хлебная крошка академического контекста: Образовательная система →
 * Программа → Класс → Предмет. Каждый предыдущий уровень кликабелен и ведёт
 * на выбор соответствующего уровня контекста (drawer). Последний (предмет) —
 * текущее местоположение, ссылкой не является.
 */
export const AcademicContextBreadcrumbs: React.FC<AcademicContextBreadcrumbsProps> = ({
  esys, prog, grade, subj, onEdit, onNavigate,
}) => (
  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: LEVEL_HEIGHT }}>
    <Breadcrumbs separator={<Chevron sx={{ fontSize: 16, color: 'text.disabled' }} />} sx={{ '& .MuiBreadcrumbs-ol': { flexWrap: 'nowrap' } }}>
      {esys && (
        <Link
          underline="hover"
          color="text.primary"
          sx={levelLinkSx}
          onClick={(e: React.MouseEvent<HTMLAnchorElement>) => { e.preventDefault(); onNavigate('education-system'); }}
          aria-label={`Сменить образовательную систему: ${esys.name}`}
        >
          {esys.name}
        </Link>
      )}
      {prog && (
        <Link
          underline="hover"
          color="text.secondary"
          sx={levelLinkSx}
          onClick={(e: React.MouseEvent<HTMLAnchorElement>) => { e.preventDefault(); onNavigate('program'); }}
          aria-label={`Сменить программу: ${prog.name}`}
        >
          {prog.name}
        </Link>
      )}
      {grade && (
        <Link
          underline="hover"
          color="text.secondary"
          sx={levelLinkSx}
          onClick={(e: React.MouseEvent<HTMLAnchorElement>) => { e.preventDefault(); onNavigate('grade'); }}
          aria-label={`Сменить класс: ${grade.name}`}
        >
          {grade.name}
        </Link>
      )}
      {subj && (
        <Typography color="text.primary" sx={currentLevelSx}>
          {subj.name}
        </Typography>
      )}
    </Breadcrumbs>
    <Button size="small" variant="text" startIcon={<EditIcon sx={{ fontSize: 14 }} />} onClick={onEdit}
      sx={{ minWidth: 0, fontSize: '0.75rem', color: 'text.secondary', flexShrink: 0 }}>
      Изменить
    </Button>
  </Box>
);

export default AcademicContextBreadcrumbs;