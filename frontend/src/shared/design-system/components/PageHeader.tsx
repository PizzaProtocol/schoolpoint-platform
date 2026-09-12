import React, { type ReactNode } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { motion } from 'framer-motion';
import { tokens } from '../tokens';

interface PageHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  eyebrow?: ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  actions,
  eyebrow,
}) => {
  return (
    <Box
      component={motion.div}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: tokens.motion.base / 1000, delay: 0, ease: 'easeOut' }}
      sx={{
        mb: 0,
        display: 'flex',
        flexDirection: { xs: 'column', sm: 'row' },
        alignItems: { xs: 'flex-start', sm: 'flex-end' },
        justifyContent: 'space-between',
        gap: tokens.spacing.s3,
      }}
    >
      <Box sx={{ minWidth: { xs: 0, sm: 280 }, flex: '1 1 auto' }}>
        {eyebrow && (
          <Typography
            variant="overline"
            sx={{
              color: 'text.secondary',
              letterSpacing: '0.1em',
              fontWeight: 600,
              display: 'block',
              mb: tokens.spacing.s1,
              textTransform: 'uppercase',
              fontSize: { xs: 11, sm: 12 },
            }}
          >
            {eyebrow}
          </Typography>
        )}
        <Typography
          variant="h2"
          sx={{
            mb: subtitle ? tokens.spacing.s1 : 0,
            fontSize: {
              xs: tokens.font.h3,
              sm: tokens.font.h2,
              md: '32px',
            },
            fontWeight: 700,
            lineHeight: 1.15,
            wordBreak: 'normal',
            overflowWrap: 'break-word',
            letterSpacing: '-0.02em',
          }}
        >
          {title}
        </Typography>
        {subtitle && (
          <Typography
            variant="body1"
            color="text.secondary"
            sx={{
              mt: 1,
              fontSize: { xs: tokens.font.bodySmall, sm: tokens.font.bodyLarge },
              maxWidth: 600,
            }}
          >
            {subtitle}
          </Typography>
        )}
      </Box>
      {actions && (
        <Stack
          direction="row"
          spacing={tokens.spacing.s2}
          sx={{ flexShrink: 0, width: { xs: '100%', sm: 'auto' }, mt: { xs: 2, sm: 0 } }}
        >
          {actions}
        </Stack>
      )}
    </Box>
  );
};
