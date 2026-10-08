import React from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { useTranslation, type TranslationKeys } from '../../shared/i18n/useTranslation';

interface AppCrashScreenProps {
  error: Error;
}

/**
 * Fallback shown when a React subtree could not be rendered.
 *
 * Deliberately provider-independent: it may be rendered by the boundary at the
 * app root, i.e. ABOVE the theme, language and router providers, so it must not
 * depend on any of their contexts. `useTranslation` degrades safely here (the
 * language context falls back to EN when its provider is missing), which is why
 * the copy is still localized.
 */
export const AppCrashScreen: React.FC<AppCrashScreenProps> = ({ error }) => {
  const { t } = useTranslation();

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '100vh',
        gap: 2,
        px: 3,
        textAlign: 'center',
        bgcolor: 'background.default',
        color: 'text.primary',
      }}
    >
      <Typography variant="h4">{t('appError.title' as TranslationKeys)}</Typography>
      <Typography variant="body1" color="text.secondary" sx={{ maxWidth: 520 }}>
        {t('appError.description' as TranslationKeys)}
      </Typography>
      {import.meta.env.DEV && (
        <Typography variant="caption" color="text.disabled" sx={{ maxWidth: 640, wordBreak: 'break-word' }}>
          {error.name}: {error.message}
        </Typography>
      )}
      <Button variant="contained" onClick={() => window.location.reload()}>
        {t('appError.reload' as TranslationKeys)}
      </Button>
    </Box>
  );
};
