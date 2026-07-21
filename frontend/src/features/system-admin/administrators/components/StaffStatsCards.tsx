import React from 'react';
import { Box, Grid, Skeleton, Typography, useTheme, alpha } from '@mui/material';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { getRoleMetadata } from '../../../../shared/rbac/utils/getRoleMetadata';
import type { Role } from '../../../../shared/types/rbac';
import type { StaffStats } from '../types/staff.types';

type RoleFilter = 'ALL' | 'SYSTEM_ADMIN' | 'ADMINISTRATOR' | 'CONTENT_MANAGER';

interface RoleFilterCardData {
  key: RoleFilter;
  value: number;
}

interface StaffStatsCardsProps {
  stats: StaffStats | undefined;
  listTotal: number;
  isLoading: boolean;
  selectedRole: RoleFilter;
  onRoleChange: (role: RoleFilter) => void;
}

export type { RoleFilter };

const SPRING = { type: 'spring' as const, stiffness: 90, damping: 26, mass: 1.6 };

const RoleCard: React.FC<{
  card: RoleFilterCardData;
  isActive: boolean;
  onSelect: () => void;
  label: string;
}> = React.memo(({ card, isActive, onSelect, label }) => {
  const theme = useTheme();
  const accent = theme.palette.primary.main;

  return (
    <motion.div
      layout="position"
      initial={false}
      animate={{ scale: isActive ? 1.008 : 1 }}
      whileHover={{ translateY: -2 }}
      whileTap={{ scale: 0.985 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      style={{ height: '100%' }}
    >
      <Box
        onClick={onSelect}
        sx={{
          position: 'relative',
          overflow: 'hidden',
          p: 2,
          borderRadius: 2,
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          cursor: 'pointer',
          transition: 'box-shadow 350ms ease, color 350ms ease, opacity 350ms ease',
          border: 1,
          borderColor: isActive ? alpha(accent, 0.2) : 'divider',
          background: isActive
            ? `linear-gradient(135deg, ${alpha(accent, 0.10)}, ${alpha(accent, 0.03)})`
            : 'background.paper',
          bgcolor: isActive ? undefined : 'background.paper',
          boxShadow: isActive
            ? `0 0 0 1px ${alpha(accent, 0.18)}, 0 0 10px ${alpha(accent, 0.08)}, 0 0 24px ${alpha(accent, 0.04)}`
            : 'none',
          '&:hover': {
            boxShadow: '0px 10px 30px rgba(0,0,0,0.25)',
          },
        }}
      >
        {isActive && (
          <motion.div
            layoutId="role-filter-highlight"
            transition={SPRING}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: 2,
              backgroundColor: alpha(accent, 0.75),
              borderRadius: '2px 2px 0 0',
              filter: 'blur(.5px)',
            }}
          />
        )}

        <Typography
          variant="caption"
          color="text.secondary"
          sx={{
            fontWeight: 600,
            fontSize: '0.65rem',
            textTransform: 'uppercase',
            letterSpacing: '0.04em',
            display: 'block',
            mb: 0.5,
          }}
        >
          {label}
        </Typography>

        <AnimatePresence mode="wait">
          <motion.span
            key={card.value}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            style={{
              fontSize: '2.125rem',
              fontWeight: 700,
              lineHeight: 1,
              display: 'inline-block',
            }}
          >
            {card.value}
          </motion.span>
        </AnimatePresence>
      </Box>
    </motion.div>
  );
});

export const StaffStatsCards: React.FC<StaffStatsCardsProps> = ({
  stats, listTotal, isLoading, selectedRole, onRoleChange,
}) => {
  const { t } = useTranslation();

  if (isLoading) {
    return (
      <Grid container spacing={1.5}>
        {[1, 2, 3, 4].map((i) => (
          <Grid item xs={6} sm={3} md={3} key={i}>
            <Skeleton variant="rounded" height={100} sx={{ borderRadius: 2 }} />
          </Grid>
        ))}
      </Grid>
    );
  }

  const cards: RoleFilterCardData[] = [
    { key: 'ALL', value: stats?.total ?? listTotal },
    { key: 'SYSTEM_ADMIN', value: stats?.systemAdmins ?? 0 },
    { key: 'ADMINISTRATOR', value: stats?.administrators ?? 0 },
    { key: 'CONTENT_MANAGER', value: stats?.contentManagers ?? 0 },
  ];

  return (
    <Grid container spacing={1.5}>
      {cards.map((card) => {
        const isActive = selectedRole === card.key;
        const label = card.key === 'ALL'
          ? t('staff.filterAll')
          : t(getRoleMetadata(card.key as Role).translationKey);

        return (
          <Grid item xs={6} sm={3} md={3} key={card.key}>
            <RoleCard
              card={card}
              isActive={isActive}
              onSelect={() => onRoleChange(card.key)}
              label={label}
            />
          </Grid>
        );
      })}
    </Grid>
  );
};
