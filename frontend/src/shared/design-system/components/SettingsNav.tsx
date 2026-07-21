import React from 'react';
import { NavLink } from 'react-router-dom';
import { Box, Stack, Typography } from '@mui/material';
import { motion } from 'framer-motion';
import {
  MaterialSymbol,
  type MaterialSymbolName,
} from '../../../shared/design-system';

export interface SettingsNavItem {
  id: string;
  label: string;
  icon: MaterialSymbolName;
  available?: boolean;
  description?: string;
}

export interface SettingsNavSection {
  heading: string;
  items: SettingsNavItem[];
}

interface SettingsNavListProps {
  sections: SettingsNavSection[];
  activeId?: string;
}

const SettingsNavList: React.FC<SettingsNavListProps> = ({ sections, activeId }) => {
  return (
    <Stack component="nav" spacing={2}>
      {sections.map((section) => (
        <Box key={section.heading}>
          <Typography
            variant="overline"
            sx={{
              display: 'block',
              px: 1,
              pb: 1,
              color: 'text.secondary',
              fontWeight: 600,
              letterSpacing: '0.05em',
              fontSize: 11,
              lineHeight: 1.5,
            }}
          >
            {section.heading}
          </Typography>
          <Stack spacing={0.5}>
            {section.items.map((item) => {
              const isActive = activeId === item.id;
              const isAvailable = item.available !== false;
              return (
                <Box
                  key={item.id}
                  component={NavLink}
                  to={item.id}
                  onClick={(e: React.MouseEvent) => {
                    if (!isAvailable) {
                      e.preventDefault();
                      return;
                    }
                  }}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 2,
                    width: '100%',
                    px: 2,
                    py: 1.5,
                    borderRadius: 2,
                    textDecoration: 'none',
                    color: isActive ? 'text.primary' : 'text.secondary',
                    backgroundColor: isActive
                      ? 'action.selected'
                      : 'transparent',
                    fontSize: '0.875rem',
                    fontWeight: isActive ? 600 : 500,
                    opacity: isAvailable ? 1 : 0.55,
                    cursor: isAvailable ? 'pointer' : 'not-allowed',
                    transition: 'background-color 150ms ease, color 150ms ease',
                    '&:hover': isAvailable
                      ? {
                          backgroundColor: isActive
                            ? 'action.selected'
                            : 'action.hover',
                        }
                      : {},
                  }}
                >
                  <MaterialSymbol
                    name={item.icon}
                    size={20}
                    filled={isActive}
                    style={{
                      color: isActive
                        ? 'var(--mui-palette-primary-main)'
                        : 'inherit',
                      flexShrink: 0,
                    }}
                  />
                  <Typography
                    component="span"
                    sx={{
                      fontSize: 'inherit',
                      fontWeight: 'inherit',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {item.label}
                  </Typography>
                </Box>
              );
            })}
          </Stack>
        </Box>
      ))}
    </Stack>
  );
};

export const SettingsNavInline: React.FC<{ sections: SettingsNavSection[]; activeId?: string }> = ({
  sections,
  activeId,
}) => {
  return (
    <Box
      component={motion.aside}
      initial={{ opacity: 0, x: -4 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      sx={{
        width: '100%',
        boxSizing: 'border-box',
        // Flat SaaS shell — no card chrome, no rounded "dome" border,
        // no shadow halo. Sits flush with the page background so the
        // visual baseline matches the rest of the workspace.
        backgroundColor: 'transparent',
        border: 'none',
        boxShadow: 'none',
      }}
    >
      <SettingsNavList sections={sections} activeId={activeId} />
    </Box>
  );
};

export const SettingsNavDrawerContent: React.FC<{
  sections: SettingsNavSection[];
  activeId?: string;
  onClose: () => void;
}> = ({ sections, activeId, onClose }) => {
  return (
    <Box sx={{ p: 2, width: '100%' }} onClick={onClose}>
      <SettingsNavList sections={sections} activeId={activeId} />
    </Box>
  );
};