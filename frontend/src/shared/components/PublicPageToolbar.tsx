import React from 'react';
import { Stack, Typography, Menu, MenuItem, Box, ListItemIcon, Switch } from '@mui/material';
import { Check as CheckIcon, LightMode as LightModeIcon, DarkMode as DarkModeIcon } from '@mui/icons-material';
import { useLanguage, type Language } from '../../app/providers/LanguageProvider';
import { useThemeMode } from '../../app/providers/ThemeProvider';
import { tokens } from '../design-system';

const LANGUAGE_LABELS: Record<Language, { flag: string; name: string; code: string }> = {
  EN: { flag: '🇬🇧', name: 'English', code: 'EN' },
  RU: { flag: '🇷🇺', name: 'Русский', code: 'RU' },
  HE: { flag: '🇮🇱', name: 'עברית', code: 'HE' },
  DE: { flag: '🇩🇪', name: 'Deutsch', code: 'DE' },
  FR: { flag: '🇫🇷', name: 'Français', code: 'FR' },
  ES: { flag: '🇪🇸', name: 'Español', code: 'ES' },
};

const LanguageSwitcher: React.FC = () => {
  const { language, setLanguage } = useLanguage();
  const [anchorEl, setAnchorEl] = React.useState<null | HTMLElement>(null);

  const handleMenuOpen = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleSelect = (lang: Language) => {
    setLanguage(lang);
    setAnchorEl(null);
  };

  const label = LANGUAGE_LABELS[language]?.code ?? 'EN';

  return (
    <>
      <Typography
        variant="body2"
        onClick={handleMenuOpen}
        sx={{
          color: 'text.secondary',
          fontWeight: 600,
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: 0.5,
          transition: `color ${tokens.motion.fast}ms ease`,
          '&:hover': { color: 'text.primary' },
        }}
      >
        {label} ▾
      </Typography>
      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        {(Object.keys(LANGUAGE_LABELS) as Language[]).map((lang) => (
          <MenuItem key={lang} onClick={() => handleSelect(lang)}>
            <ListItemIcon>{language === lang ? <CheckIcon color="primary" fontSize="small" /> : null}</ListItemIcon>
            <Stack direction="row" spacing={1} alignItems="center">
              <Box component="span" sx={{ lineHeight: 1 }}>{LANGUAGE_LABELS[lang].flag}</Box>
              <Typography
                variant="body2"
                sx={{
                  fontWeight: language === lang ? 600 : 400,
                  color: language === lang ? 'primary.main' : 'text.primary',
                }}
              >
                {LANGUAGE_LABELS[lang].name}
              </Typography>
            </Stack>
          </MenuItem>
        ))}
      </Menu>
    </>
  );
};

const ThemeToggle: React.FC = () => {
  const { mode, setPreference } = useThemeMode();
  
  const isDark = mode === 'dark';

  const handleToggle = () => {
    setPreference(isDark ? 'light' : 'dark');
  };

  return (
    <Stack direction="row" spacing={1} alignItems="center">
      <LightModeIcon 
        fontSize="small" 
        sx={{ 
          color: !isDark ? 'warning.main' : 'text.disabled',
          transition: `color ${tokens.motion.base}ms ease`
        }} 
      />
      <Switch 
        checked={isDark} 
        onChange={handleToggle}
        inputProps={{ 'aria-label': 'Toggle theme' }}
        size="small"
      />
      <DarkModeIcon 
        fontSize="small" 
        sx={{ 
          color: isDark ? 'primary.main' : 'text.disabled',
          transition: `color ${tokens.motion.base}ms ease`
        }} 
      />
    </Stack>
  );
};

export const PublicPageToolbar: React.FC = () => {
  return (
    <Stack direction="row" spacing={2.5} alignItems="center">
      <LanguageSwitcher />
      <ThemeToggle />
    </Stack>
  );
};
