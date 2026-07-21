import React from 'react';
import { Box, Button, Menu, MenuItem } from '@mui/material';
import { useLanguage, type Language } from '../../app/providers/LanguageProvider';
import { useThemeMode } from '../../app/providers/ThemeProvider';

const LANGUAGE_LABELS: Record<Language, string> = {
  EN: 'English (EN)',
  RU: 'Русский (RU)',
  HE: 'עברית (HE)',
  DE: 'Deutsch (DE)',
  FR: 'Français (FR)',
  ES: 'Español (ES)',
};

const LANGUAGE_CODES: Record<Language, string> = {
  EN: 'EN',
  RU: 'RU',
  HE: 'HE',
  DE: 'DE',
  FR: 'FR',
  ES: 'ES',
};

export const AuthPreferencesBar: React.FC = () => {
  const { language, setLanguage } = useLanguage();
  const { preference, setPreference } = useThemeMode();

  const [langAnchorEl, setLangAnchorEl] = React.useState<null | HTMLElement>(null);
  const [themeAnchorEl, setThemeAnchorEl] = React.useState<null | HTMLElement>(null);

  const handleLangMenuOpen = (event: React.MouseEvent<HTMLElement>) => {
    setLangAnchorEl(event.currentTarget);
  };

  const handleThemeMenuOpen = (event: React.MouseEvent<HTMLElement>) => {
    setThemeAnchorEl(event.currentTarget);
  };

  const handleLangSelect = (lang: Language) => {
    setLanguage(lang);
    setLangAnchorEl(null);
  };

  const handleThemeSelect = (mode: 'light' | 'dark' | 'system') => {
    setPreference(mode);
    setThemeAnchorEl(null);
  };

  const langLabel = LANGUAGE_CODES[language] ?? 'EN';
  const themeLabel =
    preference === 'light' ? 'Light' : preference === 'dark' ? 'Dark' : 'System';

  return (
    <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
      <Button
        color="inherit"
        onClick={handleLangMenuOpen}
        sx={{ minWidth: 0, px: 1, textTransform: 'none', fontWeight: 600, color: 'text.secondary' }}
      >
        {langLabel} ▼
      </Button>
      <Menu
        anchorEl={langAnchorEl}
        open={Boolean(langAnchorEl)}
        onClose={() => setLangAnchorEl(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        {(Object.keys(LANGUAGE_LABELS) as Language[]).map((lang) => (
          <MenuItem key={lang} onClick={() => handleLangSelect(lang)}>
            {LANGUAGE_LABELS[lang]}
          </MenuItem>
        ))}
      </Menu>

      <Button
        color="inherit"
        onClick={handleThemeMenuOpen}
        sx={{ minWidth: 0, px: 1, textTransform: 'none', fontWeight: 600, color: 'text.secondary' }}
      >
        {themeLabel} ▼
      </Button>
      <Menu
        anchorEl={themeAnchorEl}
        open={Boolean(themeAnchorEl)}
        onClose={() => setThemeAnchorEl(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <MenuItem onClick={() => handleThemeSelect('light')}>Light</MenuItem>
        <MenuItem onClick={() => handleThemeSelect('dark')}>Dark</MenuItem>
        <MenuItem onClick={() => handleThemeSelect('system')}>System</MenuItem>
      </Menu>
    </Box>
  );
};
