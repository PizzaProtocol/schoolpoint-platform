import React from 'react';
import { Box, Button, CircularProgress, Link, Stack } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import { Check } from 'lucide-react';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { ROUTES } from '../../../app/router/routes';

interface AuthActionsProps {
  loading?: boolean;
}

const Checkbox: React.FC<{ checked?: boolean; onChange?: (v: boolean) => void }> = ({ checked, onChange }) => {
  const [isChecked, setChecked] = React.useState(checked ?? false);
  const handleClick = () => {
    const next = !isChecked;
    setChecked(next);
    onChange?.(next);
  };

  return (
    <Box
      onClick={handleClick}
      role="checkbox"
      aria-checked={isChecked}
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleClick(); } }}
      sx={{
        width: 20,
        height: 20,
        borderRadius: '6px',
        border: '2px solid',
        borderColor: isChecked ? '#4ADE80' : 'rgba(255,255,255,0.2)',
        bgcolor: isChecked ? '#4ADE80' : 'transparent',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        transition: 'all 200ms ease',
        flexShrink: 0,
        '&:hover': {
          borderColor: isChecked ? '#4ADE80' : 'rgba(255,255,255,0.35)',
        },
      }}
    >
      {isChecked && <Check size={12} color="#0F172A" strokeWidth={3} />}
    </Box>
  );
};

export const AuthActions: React.FC<AuthActionsProps> = ({ loading }) => {
  const { t } = useTranslation();

  return (
    <Stack spacing={3}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Checkbox />
          <Box
            component="span"
            sx={{ fontSize: 14, fontWeight: 400, color: 'rgba(255,255,255,0.6)', userSelect: 'none' }}
          >
            {t('auth.rememberMe')}
          </Box>
        </Box>
        <Link
          component={RouterLink}
          to={ROUTES.forgotPassword}
          underline="none"
          sx={{
            fontWeight: 500,
            fontSize: 14,
            color: '#4ADE80',
            transition: 'opacity 200ms ease',
            '&:hover': { opacity: 0.7, textDecoration: 'none' },
          }}
        >
          {t('auth.forgotPassword')}
        </Link>
      </Box>

      <Button
        type="submit"
        fullWidth
        variant="contained"
        disableRipple
        disabled={loading}
        sx={{
          height: 52,
          borderRadius: '14px',
          fontSize: 16,
          fontWeight: 600,
          letterSpacing: '0.005em',
          bgcolor: '#4ADE80',
          color: '#0F172A',
          boxShadow: '0 2px 12px rgba(74,222,128,0.2)',
          transition: 'all 200ms ease',
          transform: 'translateY(0)',
          '&:hover': {
            bgcolor: '#4ADE80',
            filter: 'brightness(1.08)',
            transform: 'translateY(-1px)',
            boxShadow: '0 4px 16px rgba(74,222,128,0.25)',
          },
          '&:active': {
            transform: 'translateY(0) scale(0.99)',
            filter: 'brightness(1)',
          },
        }}
      >
        {loading ? (
          <CircularProgress size={18} sx={{ color: '#0F172A' }} />
        ) : (
          t('auth.signIn')
        )}
      </Button>
    </Stack>
  );
};
