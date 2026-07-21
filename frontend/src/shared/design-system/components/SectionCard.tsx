import React, { type ReactNode } from 'react';
import { Box, Stack, Typography, type SxProps, type Theme } from '@mui/material';
import { motion } from 'framer-motion';

interface SectionCardProps {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  variant?: 'default' | 'elevated' | 'soft';
  index?: number;
  sx?: SxProps<Theme>;
}

const variantStyles: Record<NonNullable<SectionCardProps['variant']>, object> = {
  default: {
    backgroundColor: 'background.paper',
    border: '1px solid',
    borderColor: 'divider',
  },
  elevated: {
    backgroundColor: 'background.paper',
    border: '1px solid',
    borderColor: 'divider',
    boxShadow: '0px 4px 12px rgba(0, 0, 0, 0.1)',
  },
  soft: {
    backgroundColor: 'background.default',
    border: '1px solid',
    borderColor: 'divider',
  },
};

/**
 * Плоский контейнер-карточка.
 *
 * Ключевые свойства, которые гарантируют корректный layout:
 *   - width: 100%            → заполняет родительскую колонку
 *   - height: auto           → растёт по контенту, без фиксированной высоты
 *   - minWidth: 0            → разрешает flex-сжатие
 *   - boxSizing: border-box  → padding/border не ломают ширину
 *   - overflow: hidden       → скрываем вылезающее содержимое
 *   - position: relative     → карточка всегда в потоке (никаких absolute)
 *   - borderRadius: 12px     → SaaS-радиус
 */
export const SectionCard: React.FC<SectionCardProps> = ({
  title,
  description,
  actions,
  children,
  variant = 'default',
  index = 0,
  sx,
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.25,
        delay: (index * 60) / 1000,
        ease: 'easeOut',
      }}
      style={{ width: '100%' }}
    >
      <Box
        sx={{
          width: '100%',
          height: 'auto',
          minWidth: 0,
          borderRadius: '12px',
          boxSizing: 'border-box',
          overflow: 'hidden',
          position: 'relative',
          ...variantStyles[variant],
          ...sx,
        }}
      >
        {(title || actions) && (
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            alignItems={{ xs: 'flex-start', sm: 'flex-start' }}
            justifyContent="space-between"
            spacing={2}
            sx={{
              px: { xs: 3, sm: 4 },
              pt: { xs: 3, sm: 4 },
              pb: title || description ? 2 : 0,
            }}
          >
            <Box sx={{ flex: 1, minWidth: 0 }}>
              {title && (
                <Typography
                  variant="h6"
                  sx={{
                    color: 'text.primary',
                    fontSize: '1.1rem',
                    fontWeight: 600,
                  }}
                >
                  {title}
                </Typography>
              )}
              {description && (
                <Typography
                  variant="body2"
                  sx={{
                    color: 'text.secondary',
                    mt: 0.5,
                  }}
                >
                  {description}
                </Typography>
              )}
            </Box>
            {actions && <Box sx={{ flexShrink: 0 }}>{actions}</Box>}
          </Stack>
        )}

        <Box
          sx={{
            width: '100%',
            boxSizing: 'border-box',
            pt: title || description ? 0 : 3,
            pb: 3,
            px: 3,
          }}
        >
          {children}
        </Box>
      </Box>
    </motion.div>
  );
};

interface InfoRowProps {
  label: string;
  value: ReactNode;
}

/**
 * Горизонтальная строка «label : value».
 *
 * - row-direction через flexbox (никогда column)
 * - label всегда сжимается, value занимает остаток
 * - border-bottom разделяет строки; у последней убирается
 * - текст value: nowrap + ellipsis — текст не бьётся по одной букве
 */
export const InfoRow: React.FC<InfoRowProps> = ({ label, value }) => (
  <Box
    sx={{
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: { xs: 1, sm: 2 },
      width: '100%',
      boxSizing: 'border-box',
      py: 1.75,
      borderBottom: '1px solid',
      borderColor: 'divider',
      '&:last-of-type': {
        borderBottom: 'none',
      },
    }}
  >
    <Typography
      variant="caption"
      sx={{
        color: 'text.secondary',
        fontWeight: 600,
        textTransform: 'uppercase',
        letterSpacing: '0.05em',
        flexShrink: 0,
      }}
    >
      {label}
    </Typography>

    <Box
      sx={{
        minWidth: 0,
        maxWidth: { xs: '100%', sm: 0 },
        flex: 1,
        color: 'text.primary',
        fontSize: '0.875rem',
        textAlign: { xs: 'left', sm: 'right' },
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      }}
    >
      {value}
    </Box>
  </Box>
);