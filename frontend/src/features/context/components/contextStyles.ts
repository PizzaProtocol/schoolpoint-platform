import type { Theme } from '@mui/material/styles';
import type { SystemStyleObject } from '@mui/system';

export const labelSx: SystemStyleObject<Theme> = {
  display: 'block',
  px: 1,
  pb: 0.25,
  color: 'text.secondary',
  fontWeight: 500,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  fontSize: '0.65rem',
};

export const selectSx: SystemStyleObject<Theme> = {
  '& .MuiSelect-select': { py: 0.5, display: 'flex', alignItems: 'center' },
  '& .MuiOutlinedInput-notchedOutline': { borderColor: 'divider' },
  '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: 'primary.main' },
};

export const collapsedCaptionSx: SystemStyleObject<Theme> = {
  color: 'text.secondary',
  fontSize: '0.6rem',
  display: 'block',
  textAlign: 'center',
};

export const menuItemBoxSx: SystemStyleObject<Theme> = {
  display: 'flex',
  alignItems: 'center',
  gap: 1,
};

export const iconSx: SystemStyleObject<Theme> = {
  fontSize: 16,
  color: 'primary.main',
};

export const selectedValueSx: SystemStyleObject<Theme> = {
  fontWeight: 600,
};

export const itemLabelSx: SystemStyleObject<Theme> = {
  fontWeight: 500,
};

export const collapsedBoxSx: SystemStyleObject<Theme> = {
  px: 1,
  pb: 0.5,
};

export const expandedBoxSx: SystemStyleObject<Theme> = {
  px: 1.5,
  pb: 1,
};

export const tenantCollapsedValueSx: SystemStyleObject<Theme> = {
  textAlign: 'center',
  fontWeight: 600,
  fontSize: '0.75rem',
  color: 'primary.main',
};

export const schoolCollapsedValueSx: SystemStyleObject<Theme> = {
  textAlign: 'center',
  fontWeight: 600,
  fontSize: '0.7rem',
};

export const headerContainerSx: SystemStyleObject<Theme> = {
  px: 1.5,
  py: 1,
};

export const headerDividerSx: SystemStyleObject<Theme> = {
  mb: 1,
};

export const headerCaptionSx: SystemStyleObject<Theme> = {
  color: 'text.secondary',
  fontWeight: 500,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  fontSize: '0.6rem',
  display: 'block',
};

export const headerSectionSx: SystemStyleObject<Theme> = {
  '&:not(:last-child)': { mb: 0.5 },
};

export const requireSchoolContainerSx: SystemStyleObject<Theme> = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  height: '100%',
  p: 4,
};
