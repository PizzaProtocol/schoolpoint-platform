import React from 'react';
import { Box, Typography } from '@mui/material';
import { motion } from 'framer-motion';
import { TrendingUp, Award, Users } from 'lucide-react';
import logoSrc from '../../../assets/Logo.png';
import { useTranslation } from '../../../shared/i18n/useTranslation';

const cardVariants = {
  hidden: { opacity: 0, y: 12 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.3, delay: 0.6 + i * 0.08, ease: 'easeOut' as const },
  }),
};

const benefits = [
  { icon: TrendingUp, titleKey: 'auth.benefit1Title' as const, descKey: 'auth.benefit1Desc' as const },
  { icon: Award, titleKey: 'auth.benefit2Title' as const, descKey: 'auth.benefit2Desc' as const },
  { icon: Users, titleKey: 'auth.benefit3Title' as const, descKey: 'auth.benefit3Desc' as const },
];

export const BrandPanel: React.FC = () => {
  const { t } = useTranslation();

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        height: '100vh',
        justifyContent: 'space-between',
        maxWidth: 500,
        mx: 'auto',
        py: { xs: 6, lg: 8 },
        px: { xs: 4, lg: 4 },
      }}
    >
      <Box>
        <motion.div
          initial={{ opacity: 0, x: -24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.45, ease: 'easeOut' }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 3, mb: 5 }}>
            <Box
              component="img"
              src={logoSrc}
              alt=""
              sx={{ width: 80, height: 80, objectFit: 'contain', flexShrink: 0 }}
            />
            <Typography sx={{ fontSize: 48, fontWeight: 700, lineHeight: 1, letterSpacing: '-0.02em' }}>
              <Box component="span" sx={{ color: '#FFFFFF' }}>School</Box>
              <Box component="span" sx={{ color: '#4ADE80' }}>Point</Box>
            </Typography>
          </Box>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.15, ease: 'easeOut' }}
        >
          <Typography
            sx={{
              fontSize: 64,
              fontWeight: 800,
              lineHeight: 1.1,
              letterSpacing: '-0.03em',
              color: '#FFFFFF',
            }}
          >
            Прогресс,
            <br />
            который{' '}
            <Box component="span" sx={{ color: '#4ADE80' }}>видно</Box>.
          </Typography>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.25, ease: 'easeOut' }}
        >
          <Typography
            sx={{
              mt: 4,
              fontSize: 18,
              fontWeight: 400,
              lineHeight: 1.7,
              color: '#A0AEC0',
              maxWidth: 420,
            }}
          >
            {t('auth.brandSubtext')}
          </Typography>
        </motion.div>
      </Box>

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3.5, mt: 8 }}>
        {benefits.map((benefit, i) => {
          const IconComponent = benefit.icon;
          return (
            <motion.div
              key={benefit.titleKey}
              custom={i}
              initial="hidden"
              animate="visible"
              variants={cardVariants}
            >
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 3,
                  transition: 'transform 0.2s ease',
                  cursor: 'default',
                  '&:hover': {
                    transform: 'translateY(-1px)',
                  },
                }}
              >
                <Box
                  sx={{
                    width: 44,
                    height: 44,
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    bgcolor: 'rgba(74,222,128,0.08)',
                    flexShrink: 0,
                  }}
                >
                  <IconComponent size={20} color="#4ADE80" />
                </Box>
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontSize: 16, fontWeight: 600, color: '#F1F5F9', lineHeight: 1.3 }}>
                    {t(benefit.titleKey)}
                  </Typography>
                  <Typography sx={{ fontSize: 14, fontWeight: 400, color: '#64748B', lineHeight: 1.4, mt: 0.25 }}>
                    {t(benefit.descKey)}
                  </Typography>
                </Box>
              </Box>
            </motion.div>
          );
        })}
      </Box>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.3, delay: 0.9, ease: 'easeOut' }}
      >
        <Typography
          sx={{
            mt: 6,
            fontSize: 12,
            fontWeight: 400,
            color: '#475569',
            letterSpacing: '0.02em',
          }}
        >
          {t('auth.brandPowered')}
        </Typography>
      </motion.div>
    </Box>
  );
};
