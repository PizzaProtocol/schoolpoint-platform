import React, { useState } from 'react';
import { Box, Stack, Typography, Button, Switch, FormControlLabel, CircularProgress } from '@mui/material';
import { WarningAmber as WarningIcon } from '@mui/icons-material';
import { tokens } from '../../../../shared/design-system';
import { SettingsSection } from '../../components/SettingsLayout';
import { PreferencesProvider, usePreferencesStore } from '../../store/PreferencesStore';
import { useSettings } from '../../../../app/providers/SettingsProvider';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { useNotifier } from '../../../../app/providers/NotifierProvider';
import { applyAccentColor } from '../../managers/AccentColorManager';
import { AccentColorSelector } from '../../components/AccentColorSelector';
import { ThemeSelector } from '../../components/ThemeSelector';
import { TimezoneSelector } from '../../components/TimezoneSelector';
import { DateFormatSelector } from '../../components/DateFormatSelector';
import { SidebarModeSelector } from '../../components/SidebarModeSelector';
import { themeToUpper } from '../../../../shared/utils/theme-mapper';
import { mapProfilePreferencesToUserSettings } from '../../../../shared/utils/preferences-mapper';
import type { Language, ThemeMode as GlobalThemeMode } from '../../../../shared/types/settings';
import type { AccentColor, ProfilePreferences, DateFormat, ThemeMode as BackendThemeMode } from '../../types/preferences.types';
import { STORAGE_KEYS } from '../../../../shared/utils/storageKeys';
import type { TranslationKeys } from '../../../../shared/i18n/useTranslation';

const LANGUAGE_OPTIONS: { lang: Language; flag: string; nameKey: TranslationKeys; descKey: TranslationKeys }[] = [
  { lang: 'RU', flag: '🇷🇺', nameKey: 'profile.preferences.languageRu', descKey: 'profile.preferences.languageRuDescription' },
  { lang: 'EN', flag: '🇬🇧', nameKey: 'profile.preferences.languageEn', descKey: 'profile.preferences.languageEnDescription' },
  { lang: 'HE', flag: '🇮🇱', nameKey: 'profile.preferences.languageHe', descKey: 'profile.preferences.languageHeDescription' },
  { lang: 'DE', flag: '🇩🇪', nameKey: 'profile.preferences.languageDe', descKey: 'profile.preferences.languageDeDescription' },
  { lang: 'FR', flag: '🇫🇷', nameKey: 'profile.preferences.languageFr', descKey: 'profile.preferences.languageFrDescription' },
  { lang: 'ES', flag: '🇪🇸', nameKey: 'profile.preferences.languageEs', descKey: 'profile.preferences.languageEsDescription' },
];

const ProfilePreferencesForm: React.FC = () => {
  const { t } = useTranslation();
  const { settings, updateSettings, settingsVersion, updateSettingsVersion } = useSettings();
  const { notifySuccess, notifyError } = useNotifier();
  const { save } = usePreferencesStore();
  const [savedBaseline, setSavedBaseline] = useState(settings);
  const [isSaving, setIsSaving] = useState(false);

  const [theme, setTheme] = useState<GlobalThemeMode>(settings.theme);
  const [language, setLanguage] = useState<Language>(settings.language);
  const [accentColor, setAccentColor] = useState<AccentColor>(settings.accentColor);
  const [timezone, setTimezone] = useState(settings.timezone);
  const [dateFormat, setDateFormat] = useState<DateFormat>(settings.dateFormat);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(settings.sidebarCollapsed);
  const [emailNotifications, setEmailNotifications] = useState(settings.emailNotificationsEnabled);
  const [pushNotifications, setPushNotifications] = useState(settings.pushNotificationsEnabled);

  const hasChanges =
    savedBaseline.theme !== theme ||
    savedBaseline.language !== language ||
    savedBaseline.timezone !== timezone ||
    savedBaseline.dateFormat !== dateFormat ||
    savedBaseline.sidebarCollapsed !== sidebarCollapsed ||
    savedBaseline.emailNotificationsEnabled !== emailNotifications ||
    savedBaseline.pushNotificationsEnabled !== pushNotifications ||
    savedBaseline.accentColor !== accentColor;

  const handleThemeChange = (newTheme: GlobalThemeMode) => {
    setTheme(newTheme);
    updateSettings({ theme: newTheme });
  };

  const handleAccentColorChange = (newColor: AccentColor) => {
    setAccentColor(newColor);
    applyAccentColor(newColor);
    updateSettings({ accentColor: newColor });
  };

  const handleLanguageChange = (newLang: Language) => {
    setLanguage(newLang);
    updateSettings({ language: newLang });
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEYS.LANGUAGE_PREFERENCE, newLang);
    }
  };

  const handleTimezoneChange = (newTimezone: string) => {
    setTimezone(newTimezone);
    updateSettings({ timezone: newTimezone });
  };

  const handleDateFormatChange = (newFormat: DateFormat) => {
    setDateFormat(newFormat);
    updateSettings({ dateFormat: newFormat });
  };

  const handleSidebarCollapseChange = (collapsed: boolean) => {
    setSidebarCollapsed(collapsed);
    updateSettings({ sidebarCollapsed: collapsed });
  };

  const handleCancel = () => {
    const snap = savedBaseline;
    setTheme(snap.theme);
    setLanguage(snap.language);
    setAccentColor(snap.accentColor);
    setTimezone(snap.timezone);
    setDateFormat(snap.dateFormat);
    setSidebarCollapsed(snap.sidebarCollapsed);
    setEmailNotifications(snap.emailNotificationsEnabled);
    setPushNotifications(snap.pushNotificationsEnabled);

    updateSettings({
      theme: snap.theme,
      language: snap.language,
      accentColor: snap.accentColor,
      timezone: snap.timezone,
      dateFormat: snap.dateFormat,
      sidebarCollapsed: snap.sidebarCollapsed,
    });

    applyAccentColor(snap.accentColor);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEYS.LANGUAGE_PREFERENCE, snap.language);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);

    const prefs: ProfilePreferences = {
      language,
      theme: themeToUpper(theme),
      accentColor,
      timezone,
      dateFormat,
      sidebarCollapsed,
      timeFormat: 'FORMAT_24H',
      uiDensity: 'COMFORTABLE',
      landingPage: 'DASHBOARD',
      version: settingsVersion,
      emailNotificationsEnabled: emailNotifications,
      pushNotificationsEnabled: pushNotifications,
      selectedProgramId: null,
      selectedProgramName: null,
      selectedSubjectId: null,
      selectedSubjectName: null,
      selectedGradeId: null,
      selectedGradeName: null,
    };

    try {
      const saved = await save(prefs);
      updateSettingsVersion(saved.version);

      const baseline = mapProfilePreferencesToUserSettings(saved);
      setSavedBaseline({
        ...baseline,
        emailNotificationsEnabled: emailNotifications,
        pushNotificationsEnabled: pushNotifications,
      });

      setIsSaving(false);
      notifySuccess(t('common.saveChanges'));
    } catch (err) {
      setIsSaving(false);
      const httpStatus = (err as { response?: { status?: number } })?.response?.status;
      if (httpStatus === 409) {
        notifyError(t('preferences.conflictError'));
      } else {
        notifyError(t('preferences.saveError'));
      }
    }
  };

  return (
    <Stack spacing={4} sx={{ width: '100%', maxWidth: '1100px', mx: 'auto' }}>
      
      {/* SECTION: APPEARANCE */}
      <Box
        sx={{
          p: 3,
          borderRadius: '16px',
          backgroundColor: 'background.paper',
          border: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Typography variant="h6" sx={{ fontWeight: 600, fontSize: '1.1rem', mb: 3 }}>
          {t('profile.preferences.appearanceSectionTitle')}
        </Typography>

        <Box sx={{ mb: 4 }}>
          <Typography variant="caption" sx={{ fontWeight: 600, display: 'block', mb: 1.5, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            {t('profile.preferences.themeTitle')}
          </Typography>
          <ThemeSelector value={themeToUpper(theme) as BackendThemeMode} onChange={(v) => handleThemeChange(v.toLowerCase() as GlobalThemeMode)} />
        </Box>

        <Box sx={{ mb: 4 }}>
          <Typography variant="caption" sx={{ fontWeight: 600, display: 'block', mb: 1.5, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            {t('profile.preferences.accentColorTitle')}
          </Typography>
          <AccentColorSelector value={accentColor} onChange={handleAccentColorChange} />
        </Box>

        <Box>
          <Typography variant="caption" sx={{ fontWeight: 600, display: 'block', mb: 1.5, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            {t('profile.preferences.sidebarTitle')}
          </Typography>
          <SidebarModeSelector value={sidebarCollapsed} onChange={handleSidebarCollapseChange} />
        </Box>
      </Box>

      {/* SECTION: LANGUAGE & REGION */}
      <Box
        sx={{
          p: 3,
          borderRadius: '16px',
          backgroundColor: 'background.paper',
          border: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Typography variant="h6" sx={{ fontWeight: 600, fontSize: '1.1rem', mb: 3 }}>
          {t('profile.preferences.regionSectionTitle')}
        </Typography>

        <Box sx={{ mb: 4 }}>
          <Typography variant="caption" sx={{ fontWeight: 600, display: 'block', mb: 1.5, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            {t('profile.preferences.languageTitle')}
          </Typography>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' },
              gap: 2,
              maxWidth: 400,
            }}
          >
            {LANGUAGE_OPTIONS.map(({ lang, flag, nameKey, descKey }) => (
              <Box
                key={lang}
                component="button"
                onClick={() => handleLanguageChange(lang)}
                data-testid={`lang-${lang.toLowerCase()}`}
                role="radio"
                aria-checked={language === lang}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1.5,
                  p: 1.5,
                  borderRadius: '12px',
                  border: '1.5px solid',
                  borderColor: language === lang ? 'primary.main' : 'divider',
                  backgroundColor: language === lang ? tokens.brand.primarySoft : 'background.paper',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  fontSize: 'inherit',
                  textAlign: 'left',
                  transition: `all ${tokens.motion.base}ms ease`,
                  '&:hover': { borderColor: language === lang ? 'primary.main' : 'text.disabled' },
                }}
              >
                <Typography variant="body2">{flag}</Typography>
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>{t(nameKey)}</Typography>
                  <Typography variant="caption" color="text.secondary">{t(descKey)}</Typography>
                </Box>
              </Box>
            ))}
          </Box>
        </Box>

        <Box sx={{ mb: 4 }}>
          <Typography variant="caption" sx={{ fontWeight: 600, display: 'block', mb: 1.5, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            {t('profile.preferences.timezoneTitle')}
          </Typography>
          <TimezoneSelector value={timezone} onChange={handleTimezoneChange} />
        </Box>

        <Box>
          <Typography variant="caption" sx={{ fontWeight: 600, display: 'block', mb: 1.5, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            {t('profile.preferences.dateFormatTitle')}
          </Typography>
          <DateFormatSelector value={dateFormat} onChange={handleDateFormatChange} />
        </Box>
      </Box>

      {/* SECTION: NOTIFICATIONS */}
      <Box
        sx={{
          p: 3,
          borderRadius: '16px',
          backgroundColor: 'background.paper',
          border: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Typography variant="h6" sx={{ fontWeight: 600, fontSize: '1.1rem', mb: 3 }}>
          {t('profile.preferences.notificationsSectionTitle')}
        </Typography>

        <Stack spacing={2}>
          <FormControlLabel
            control={
              <Switch
                checked={emailNotifications}
                onChange={(e) => {
                  setEmailNotifications(e.target.checked);
                  updateSettings({ emailNotificationsEnabled: e.target.checked });
                }}
                color="primary"
              />
            }
            label={
              <Box>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>{t('profile.preferences.emailNotificationsTitle')}</Typography>
                <Typography variant="caption" color="text.secondary">{t('profile.preferences.emailNotificationsDescription')}</Typography>
              </Box>
            }
            sx={{ m: 0, gap: 1 }}
          />
          <FormControlLabel
            control={
              <Switch
                checked={pushNotifications}
                onChange={(e) => {
                  setPushNotifications(e.target.checked);
                  updateSettings({ pushNotificationsEnabled: e.target.checked });
                }}
                color="primary"
              />
            }
            label={
              <Box>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>{t('profile.preferences.pushNotificationsTitle')}</Typography>
                <Typography variant="caption" color="text.secondary">{t('profile.preferences.pushNotificationsDescription')}</Typography>
              </Box>
            }
            sx={{ m: 0, gap: 1 }}
          />
        </Stack>
      </Box>

      {/* ACTION PANEL */}
      <Box 
        sx={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center', 
          pt: 2, 
          pb: 4 
        }}
      >
        <Box sx={{ flex: 1 }}>
          {hasChanges && (
            <Stack direction="row" spacing={1} alignItems="center" sx={{ color: 'warning.main' }}>
              <WarningIcon fontSize="small" />
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {t('profile.preferences.unsavedChanges')}
              </Typography>
            </Stack>
          )}
        </Box>
        <Box sx={{ display: 'flex', gap: 2 }}>
          <Button
            variant="outlined"
            color="inherit"
            onClick={handleCancel}
            disabled={!hasChanges || isSaving}
            sx={{ minWidth: 120 }}
          >
            {t('common.cancel')}
          </Button>
          <Button
            variant="contained"
            color="primary"
            onClick={handleSave}
            disabled={!hasChanges || isSaving}
            startIcon={isSaving ? <CircularProgress size={16} color="inherit" /> : undefined}
            sx={{ minWidth: 160 }}
          >
            {isSaving ? t('preferences.saving') : t('common.saveChanges')}
          </Button>
        </Box>
      </Box>

    </Stack>
  );
};

export const ProfilePreferencesSection: React.FC = () => {
  return (
    <SettingsSection>
      <PreferencesProvider>
        <ProfilePreferencesForm />
      </PreferencesProvider>
    </SettingsSection>
  );
};
