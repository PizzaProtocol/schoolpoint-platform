import React, { useState } from 'react';
import {
  Avatar,
  Box,
  Divider,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Stack,
  Typography,
} from '@mui/material';
import {
  Person as PersonIcon,
  Logout as LogoutIcon,
  Language as LanguageIcon,
  Palette as PaletteIcon,
  Check as CheckIcon,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../app/providers/AuthProvider';
import { useLanguage, type Language } from '../../../app/providers/LanguageProvider';
import { useThemeMode, type ThemePreference } from '../../../app/providers/ThemeProvider';
import { useUpdateSettings } from '../../../shared/hooks/useUpdateSettings';
import { RoleBadge, tokens } from '../../../shared/design-system';
import { Role } from '../../../shared/types/rbac';
import { getRoleMetadata } from '../../../shared/rbac/utils/getRoleMetadata';
import { ROUTES } from '../../../app/router/routes';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { getUserDisplayName, getUserInitials } from '../../../shared/utils/userHelpers';

const LANGUAGE_OPTIONS: { lang: Language; flag: string; name: string }[] = [
  { lang: 'EN', flag: '🇬🇧', name: 'English' },
  { lang: 'RU', flag: '🇷🇺', name: 'Русский' },
  { lang: 'HE', flag: '🇮🇱', name: 'עברית' },
  { lang: 'DE', flag: '🇩🇪', name: 'Deutsch' },
  { lang: 'FR', flag: '🇫🇷', name: 'Français' },
  { lang: 'ES', flag: '🇪🇸', name: 'Español' },
];

export const UserMenu: React.FC = () => {
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [langAnchorEl, setLangAnchorEl] = useState<null | HTMLElement>(null);
  const [themeAnchorEl, setThemeAnchorEl] = useState<null | HTMLElement>(null);

  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { t } = useTranslation();

  const { language } = useLanguage();
  const { preference } = useThemeMode();
  const { update: persistSetting } = useUpdateSettings();

  const handleMenuOpen = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleMenuClose = () => {
    setAnchorEl(null);
    setLangAnchorEl(null);
    setThemeAnchorEl(null);
  };

  const go = (path: string) => () => {
    handleMenuClose();
    navigate(path);
  };

  const handleLanguageChange = async (lang: Language) => {
    setLangAnchorEl(null);
    if (lang === language) return;
    await persistSetting({ language: lang });
  };

  const handleThemeChange = async (mode: ThemePreference) => {
    setThemeAnchorEl(null);
    if (mode === preference) return;
    await persistSetting({ theme: mode });
  };

  const initials = user ? getUserInitials(user) || '?' : '?';

  const userRoles: Role[] = user?.roles ?? [];
  const primaryRole: Role | null = userRoles.reduce<Role | null>((highest, r) => {
    if (!highest) return r;
    return getRoleMetadata(r).order > getRoleMetadata(highest).order ? r : highest;
  }, null);

  const displayUserName = (() => {
    if (!user) return '';
    const name = getUserDisplayName(user);
    if (name === 'System Administrator') return t('profileMenu.systemAdministrator');
    return name;
  })();

  const currentLangLabel = LANGUAGE_OPTIONS.find((l) => l.lang === language)?.name ?? 'EN';
  const currentLangFlag = LANGUAGE_OPTIONS.find((l) => l.lang === language)?.flag ?? '';

  return (
    <>
      <IconButton
        onClick={handleMenuOpen}
        aria-label="User menu"
        sx={{
          p: 0,
          borderRadius: '50%',
          '&:hover': { backgroundColor: 'action.hover' },
        }}
      >
        <Avatar
          sx={{
            width: 40,
            height: 40,
            fontSize: tokens.font.bodySmall,
            fontWeight: tokens.font.weightSection,
            background: `linear-gradient(135deg, ${tokens.brand.primary} 0%, ${tokens.semantic.success} 100%)`,
            color: '#0F172A',
            cursor: 'pointer',
          }}
        >
          {initials}
        </Avatar>
      </IconButton>

      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={handleMenuClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { minWidth: 260, py: tokens.spacing.s1 } } }}
      >
        <Box sx={{ px: tokens.spacing.s2, py: tokens.spacing.s2 }}>
          <Typography
            variant="body2"
            sx={{
              fontWeight: tokens.font.weightSection,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {displayUserName}
          </Typography>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{
              display: 'block',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {user?.email}
          </Typography>
          <Box sx={{ mt: tokens.spacing.s1 }}>
            {primaryRole ? (
              <RoleBadge role={primaryRole} />
            ) : (
              <Typography
                variant="caption"
                sx={{
                  display: 'inline-block',
                  px: 1,
                  py: 0.25,
                  borderRadius: 1,
                  backgroundColor: 'action.hover',
                  color: 'text.secondary',
                  fontWeight: tokens.font.weightLabel,
                  border: '1px solid',
                  borderColor: 'divider',
                }}
              >
                {t('roles.UNASSIGNED')}
              </Typography>
            )}
          </Box>
        </Box>
        <Divider sx={{ my: tokens.spacing.s1 }} />

        <MenuItem onClick={(e) => setLangAnchorEl(e.currentTarget)}>
          <ListItemIcon>
            <LanguageIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>{t('profileMenu.language')}</ListItemText>
          <Typography variant="body2" color="text.secondary">
            {currentLangFlag} {currentLangLabel}
          </Typography>
        </MenuItem>

        <MenuItem onClick={(e) => setThemeAnchorEl(e.currentTarget)}>
          <ListItemIcon>
            <PaletteIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>{t('profileMenu.appearance')}</ListItemText>
          <Typography variant="body2" color="text.secondary">
            {preference === 'light'
              ? t('profileMenu.light')
              : preference === 'dark'
                ? t('profileMenu.dark')
                : t('profileMenu.system')}
          </Typography>
        </MenuItem>

        <Divider sx={{ my: tokens.spacing.s1 }} />

        <MenuItem onClick={go(ROUTES.profile)}>
          <ListItemIcon>
            <PersonIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>{t('profileMenu.myProfile')}</ListItemText>
        </MenuItem>

        <Divider sx={{ my: tokens.spacing.s1 }} />

        <MenuItem onClick={logout} sx={{ color: 'error.main' }}>
          <ListItemIcon sx={{ color: 'error.main' }}>
            <LogoutIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>{t('common.logout')}</ListItemText>
        </MenuItem>
      </Menu>

      {/* Language Submenu */}
      <Menu
        anchorEl={langAnchorEl}
        open={Boolean(langAnchorEl)}
        onClose={() => setLangAnchorEl(null)}
        anchorOrigin={{ vertical: 'top', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { minWidth: 160 } } }}
      >
        {LANGUAGE_OPTIONS.map(({ lang, flag, name }) => (
          <MenuItem key={lang} onClick={() => handleLanguageChange(lang)}>
            <ListItemIcon>
              {language === lang ? <CheckIcon color="primary" fontSize="small" /> : null}
            </ListItemIcon>
            <Stack direction="row" spacing={1} alignItems="center">
              <Box component="span" sx={{ lineHeight: 1 }}>
                {flag}
              </Box>
              <Typography
                variant="body2"
                sx={{
                  fontWeight: language === lang ? 600 : 400,
                  color: language === lang ? 'primary.main' : 'text.primary',
                }}
              >
                {name}
              </Typography>
            </Stack>
          </MenuItem>
        ))}
      </Menu>

      {/* Appearance Submenu */}
      <Menu
        anchorEl={themeAnchorEl}
        open={Boolean(themeAnchorEl)}
        onClose={() => setThemeAnchorEl(null)}
        anchorOrigin={{ vertical: 'top', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { minWidth: 160 } } }}
      >
        <MenuItem onClick={() => handleThemeChange('dark')}>
          <ListItemIcon>
            {preference === 'dark' ? <CheckIcon color="primary" fontSize="small" /> : null}
          </ListItemIcon>
          <Typography
            variant="body2"
            sx={{
              fontWeight: preference === 'dark' ? 600 : 400,
              color: preference === 'dark' ? 'primary.main' : 'text.primary',
            }}
          >
            {t('profileMenu.dark')}
          </Typography>
        </MenuItem>
        <MenuItem onClick={() => handleThemeChange('light')}>
          <ListItemIcon>
            {preference === 'light' ? <CheckIcon color="primary" fontSize="small" /> : null}
          </ListItemIcon>
          <Typography
            variant="body2"
            sx={{
              fontWeight: preference === 'light' ? 600 : 400,
              color: preference === 'light' ? 'primary.main' : 'text.primary',
            }}
          >
            {t('profileMenu.light')}
          </Typography>
        </MenuItem>
        <MenuItem onClick={() => handleThemeChange('system')}>
          <ListItemIcon>
            {preference === 'system' ? <CheckIcon color="primary" fontSize="small" /> : null}
          </ListItemIcon>
          <Typography
            variant="body2"
            sx={{
              fontWeight: preference === 'system' ? 600 : 400,
              color: preference === 'system' ? 'primary.main' : 'text.primary',
            }}
          >
            {t('profileMenu.system')}
          </Typography>
        </MenuItem>
      </Menu>
    </>
  );
};
