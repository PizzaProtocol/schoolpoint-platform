import React, { useState } from 'react';
import {
  Box, Button, Typography, Divider, IconButton, Menu, MenuItem, ListItemIcon, ListItemText,
  useTheme, alpha,
} from '@mui/material';
import {
  OpenInNew as OpenIcon, MoreVert as MoreVertIcon, Settings as SettingsIcon,
  BarChart as StatsIcon, History as HistoryIcon, School as SchoolIcon,
} from '@mui/icons-material';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import type { EducationSystem, EducationSystemReadiness } from '../types/educationSystem';
import { computeReadiness } from '../utils/readiness';
import { ADMIN_ROUTES } from '../../../../app/router/routes';

interface EducationSystemCardProps {
  system: EducationSystem;
  index: number;
  onOpen?: (system: EducationSystem) => void;
}

const readinessConfig: Record<EducationSystemReadiness, { label: string; color: string; bg: string }> = {
  ready: { label: 'Готова', color: '#22C55E', bg: 'rgba(34, 197, 94, 0.12)' },
  needs_config: { label: 'Требует настройки', color: '#F59E0B', bg: 'rgba(245, 158, 11, 0.12)' },
  not_configured: { label: 'Не настроена', color: '#EF4444', bg: 'rgba(239, 68, 68, 0.12)' },
};

const statItems = [
  { key: 'learningAreas' as const, label: 'Учебные области' },
  { key: 'subjects' as const, label: 'Предметы' },
  { key: 'curricula' as const, label: 'Учебные планы' },
  { key: 'gradeScales' as const, label: 'Шкалы оценивания' },
  { key: 'schoolsCount' as const, label: 'Школ используют' },
];

export const EducationSystemCard: React.FC<EducationSystemCardProps> = ({ system, index, onOpen }) => {
  const theme = useTheme();
  const navigate = useNavigate();
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);

  const readiness = computeReadiness(system);
  const rc = readinessConfig[readiness];
  const stats = system.stats;

  const handleOpen = () => {
    if (onOpen) {
      onOpen(system);
    } else {
      navigate(`${ADMIN_ROUTES.educationSystems}/${system.id}`);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: index * 0.05, ease: 'easeOut' }}
      whileHover={{ translateY: -4 }}
      style={{ height: '100%' }}
    >
      <Box
        sx={{
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          borderRadius: 3,
          border: '1px solid',
          borderColor: theme.palette.divider,
          bgcolor: theme.palette.background.paper,
          overflow: 'hidden',
          transition: 'border-color 250ms ease, box-shadow 250ms ease',
          '&:hover': {
            borderColor: alpha(theme.palette.primary.main, 0.25),
            boxShadow: `0 0 0 1px ${alpha(theme.palette.primary.main, 0.08)}, 0 8px 24px rgba(0,0,0,0.2)`,
          },
        }}
      >
        {/* Header */}
        <Box sx={{ p: 2.5, pb: 1.5, display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 1 }}>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography variant="h6" sx={{ fontWeight: 600, fontSize: '1.05rem', mb: 0.25 }}>
              {system.name}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{
              display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}>
              {system.description || '—'}
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexShrink: 0 }}>
            <Box
              sx={{
                display: 'inline-flex', alignItems: 'center', gap: 0.5,
                px: 1.25, py: 0.35, borderRadius: 1.5,
                bgcolor: rc.bg, color: rc.color,
                fontSize: '0.72rem', fontWeight: 600, letterSpacing: '0.01em',
              }}
            >
              <Box sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: rc.color, flexShrink: 0 }} />
              {rc.label}
            </Box>
            <IconButton size="small" onClick={(e) => setMenuAnchor(e.currentTarget)} sx={{ opacity: 0.6, '&:hover': { opacity: 1 } }}>
              <MoreVertIcon sx={{ fontSize: 18 }} />
            </IconButton>
          </Box>
        </Box>

        <Divider sx={{ mx: 2.5 }} />

        {/* Stats Grid */}
        <Box sx={{ px: 2.5, py: 2 }}>
          <Typography variant="caption" sx={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'text.secondary', mb: 1.25, display: 'block', fontSize: '0.65rem' }}>
            Статистика наполнения
          </Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1.5 }}>
            {statItems.map((item) => {
              const val = stats?.[item.key];
              const displayVal = val !== undefined ? val : '—';
              const isPlaceholder = val === undefined;
              return (
                <Box key={item.key}>
                  <Typography sx={{ fontSize: '1.15rem', fontWeight: 700, lineHeight: 1.2, color: isPlaceholder ? 'text.disabled' : 'text.primary' }}>
                    {displayVal}
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: '0.65rem', lineHeight: 1.2, display: 'block', mt: 0.25 }}>
                    {item.label}
                  </Typography>
                </Box>
              );
            })}
          </Box>
        </Box>

        {/* Usage */}
        <Box sx={{ px: 2.5, py: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 0.75 }}>
            <SchoolIcon sx={{ fontSize: 14, color: 'text.secondary' }} />
            <Typography variant="caption" sx={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'text.secondary', fontSize: '0.65rem' }}>
              Используется
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 3 }}>
            <Box>
              <Typography sx={{ fontSize: '1rem', fontWeight: 700, lineHeight: 1.2 }}>
                {stats?.schoolsCount ?? '—'}
              </Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: '0.65rem' }}>
                Школы
              </Typography>
            </Box>
            <Box>
              <Typography sx={{ fontSize: '1rem', fontWeight: 700, lineHeight: 1.2 }}>
                {stats?.classesWithOverride ?? '—'}
              </Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: '0.65rem' }}>
                Классы с override
              </Typography>
            </Box>
          </Box>
        </Box>

        {/* Actions */}
        <Box sx={{ px: 2.5, pb: 2.5, mt: 'auto' }}>
          <Button
            variant="outlined"
            size="small"
            fullWidth
            endIcon={<OpenIcon />}
            onClick={handleOpen}
          >
            Открыть
          </Button>
        </Box>

        {/* Menu */}
        <Menu
          anchorEl={menuAnchor}
          open={Boolean(menuAnchor)}
          onClose={() => setMenuAnchor(null)}
          transformOrigin={{ horizontal: 'right', vertical: 'top' }}
          anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
          slotProps={{ paper: { sx: { minWidth: 200, mt: 0.5 } } }}
        >
          <MenuItem onClick={() => { setMenuAnchor(null); handleOpen(); }} dense>
            <ListItemIcon><OpenIcon sx={{ fontSize: 18 }} /></ListItemIcon>
            <ListItemText>Открыть</ListItemText>
          </MenuItem>
          <MenuItem onClick={() => { setMenuAnchor(null); }} dense>
            <ListItemIcon><SettingsIcon sx={{ fontSize: 18 }} /></ListItemIcon>
            <ListItemText>Настройки</ListItemText>
          </MenuItem>
          <MenuItem onClick={() => { setMenuAnchor(null); }} dense>
            <ListItemIcon><StatsIcon sx={{ fontSize: 18 }} /></ListItemIcon>
            <ListItemText>Статистика</ListItemText>
          </MenuItem>
          <Divider />
          <MenuItem onClick={() => { setMenuAnchor(null); }} dense>
            <ListItemIcon><HistoryIcon sx={{ fontSize: 18 }} /></ListItemIcon>
            <ListItemText>Журнал изменений</ListItemText>
          </MenuItem>
        </Menu>
      </Box>
    </motion.div>
  );
};
