import React, { useState } from 'react';
import { Box, Typography, ToggleButton, ToggleButtonGroup, Skeleton } from '@mui/material';
import { motion } from 'framer-motion';
import { MaterialSymbol } from '../../../../shared/design-system/components/MaterialSymbol';
import type { MaterialSymbolName } from '../../../../shared/design-system/components/MaterialSymbol';
import type { AdminAction } from '../types/dashboard.types';

const R = { inner: 2, chip: '6px' };

type Filter = 'All' | 'Security' | 'Users' | 'Configuration';

const FILTERS: Filter[] = ['All', 'Security', 'Users', 'Configuration'];

const GROUP_LABELS = ['Today', 'Yesterday', 'Earlier'];

function getGroupKey(timestamp: string): number {
  const now = new Date();
  const d = new Date(timestamp);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (d >= today) return 0;
  if (d >= yesterday) return 1;
  return 2;
}

function formatTime(timestamp: string): string {
  const d = new Date(timestamp);
  return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

function getActionIcon(action: string): MaterialSymbolName {
  const lower = action.toLowerCase();
  if (lower.includes('block') || lower.includes('delete') || lower.includes('lock')) return 'block';
  if (lower.includes('approv') || lower.includes('assign') || lower.includes('create')) return 'check_circle';
  if (lower.includes('change') || lower.includes('update') || lower.includes('config')) return 'edit';
  if (lower.includes('export')) return 'download';
  return 'history';
}

interface AuditTimelineProps {
  data?: AdminAction[];
  isLoading: boolean;
  isError: boolean;
  onRetry?: () => void;
}

export const AuditTimeline: React.FC<AuditTimelineProps> = ({ data, isLoading }) => {
  const [filter, setFilter] = useState<Filter>('All');

  const filtered = data?.filter((a) => {
    if (filter === 'All') return true;
    if (filter === 'Security') {
      const lower = a.action.toLowerCase();
      return lower.includes('block') || lower.includes('lock') || lower.includes('delete');
    }
    if (filter === 'Users') {
      const lower = a.action.toLowerCase();
      return lower.includes('approv') || lower.includes('assign') || lower.includes('role');
    }
    if (filter === 'Configuration') {
      const lower = a.action.toLowerCase();
      return lower.includes('config') || lower.includes('change') || lower.includes('update') || lower.includes('export');
    }
    return true;
  }) ?? [];

  const hasData = data && data.length > 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
      style={{ width: '100%', height: '100%' }}
    >
      <Box
        sx={{
          height: '100%',
          borderRadius: 2,
          bgcolor: 'transparent',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: { xs: 'flex-start', sm: 'center' },
            justifyContent: 'space-between',
            flexDirection: { xs: 'column', sm: 'row' },
            gap: 1.5,
            pb: 1.5,
            borderBottom: '1px solid',
            borderColor: 'divider',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <Box
              sx={{
                width: 28,
                height: 28,
                borderRadius: '6px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                bgcolor: 'action.selected',
              }}
            >
              <MaterialSymbol name="history" size={16} />
            </Box>
            <Box>
              <Typography sx={{ fontWeight: 600, fontSize: '14px', lineHeight: 1.2 }}>
                Recent Audit
              </Typography>
              <Typography variant="caption" sx={{ color: 'text.disabled', fontSize: 10, display: 'block' }}>
                Activity log
              </Typography>
            </Box>
          </Box>
          <ToggleButtonGroup
            value={filter}
            exclusive
            onChange={(_, val) => val && setFilter(val as Filter)}
            size="small"
            sx={{
              gap: 0.5,
              '& .MuiToggleButton-root': {
                px: 1,
                py: 0.2,
                fontSize: 10,
                textTransform: 'none',
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: `${R.chip} !important`,
                fontWeight: 500,
                '&.Mui-selected': {
                  bgcolor: 'action.selected',
                  borderColor: 'text.primary',
                },
              },
            }}
          >
            {FILTERS.map((f) => (
              <ToggleButton value={f} key={f}>
                {f}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        </Box>

        <Box sx={{ flex: 1, overflow: 'auto', maxHeight: 340, pt: 2 }}>
          {isLoading ? (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {Array.from({ length: 5 }).map((_, i) => (
                <Box key={i} sx={{ display: 'flex', gap: 1.5 }}>
                  <Skeleton variant="circular" width={24} height={24} />
                  <Box sx={{ flex: 1 }}>
                    <Skeleton variant="text" width={70} height={12} />
                    <Skeleton variant="text" width={120} height={10} sx={{ mt: 0.25 }} />
                  </Box>
                </Box>
              ))}
            </Box>
          ) : hasData ? (
            [0, 1, 2].map((groupIdx) => {
              const group = filtered.filter((a) => getGroupKey(a.timestamp) === groupIdx);
              if (group.length === 0) return null;
              return (
                <Box key={groupIdx} sx={{ mb: groupIdx < 2 ? 2 : 0 }}>
                  <Typography
                    variant="caption"
                    sx={{
                      color: 'text.disabled',
                      fontWeight: 600,
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                      fontSize: 9,
                      display: 'block',
                      mb: 1,
                    }}
                  >
                    {GROUP_LABELS[groupIdx]}
                  </Typography>
                  <Box sx={{ position: 'relative', ml: 0.5 }}>
                    {group.map((action, index) => (
                      <Box
                        key={action.id}
                        sx={{
                          display: 'flex',
                          gap: 1.25,
                          pb: index < group.length - 1 ? 1.5 : 0,
                          position: 'relative',
                        }}
                      >
                        <Box
                          sx={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            width: 24,
                            flexShrink: 0,
                          }}
                        >
                          <Box
                            sx={{
                              width: 24,
                              height: 24,
                              borderRadius: '50%',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              bgcolor: 'action.hover',
                              color: 'text.disabled',
                              fontSize: 11,
                            }}
                          >
                            <MaterialSymbol name={getActionIcon(action.action)} size={12} />
                          </Box>
                          {index < group.length - 1 && (
                            <Box
                              sx={{
                                width: 1,
                                flex: 1,
                                minHeight: 10,
                                bgcolor: 'divider',
                                mt: 0.25,
                              }}
                            />
                          )}
                        </Box>
                        <Box sx={{ flex: 1, minWidth: 0, pt: 0.15 }}>
                          <Typography variant="body2" sx={{ fontWeight: 600, fontSize: 12, lineHeight: 1.3 }}>
                            {action.adminName}
                          </Typography>
                          <Typography
                            variant="caption"
                            sx={{ color: 'text.secondary', display: 'block', fontSize: 10, mt: 0.15, lineHeight: 1.3 }}
                          >
                            {action.action}
                            {action.target && (
                              <Typography
                                component="span"
                                variant="caption"
                                sx={{ color: 'text.disabled', fontSize: 10 }}
                              >
                                {' — '}{action.target}
                              </Typography>
                            )}
                          </Typography>
                          <Typography
                            variant="caption"
                            sx={{ color: 'text.disabled', display: 'block', mt: 0.15, fontSize: 9 }}
                          >
                            {formatTime(action.timestamp)}
                          </Typography>
                        </Box>
                      </Box>
                    ))}
                  </Box>
                </Box>
              );
            })
          ) : (
            <Box
              sx={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                height: 200,
                gap: 1,
              }}
            >
              <MaterialSymbol name="history" size={22} />
              <Typography variant="body2" color="text.disabled" sx={{ fontSize: 12 }}>
                No audit records yet
              </Typography>
            </Box>
          )}
        </Box>
      </Box>
    </motion.div>
  );
};
