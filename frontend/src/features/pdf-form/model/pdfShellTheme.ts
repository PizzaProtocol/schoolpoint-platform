import { createTheme, type Theme } from '@mui/material/styles';
import { ruRU } from '@mui/material/locale';
import { lightTheme, darkTheme } from '../../../shared/design-system/themes';
import { readAppAccentPrimary, getAccentContrastText } from '../../../shared/design-system/appAccent';
import type { PdfThemeEffective, PdfThemePreference } from './pdfTheme';

/**
 * Build the scoped PDF shell theme (Phase 2: accent + locale preserved).
 *
 * - `system` returns the live app theme object untouched (mode, accent,
 *   locale and overrides follow the app automatically).
 * - Forced `light`/`dark` start from the matching base theme and re-apply
 *   exactly the two app-level augmentations from the app `ThemeProvider`:
 *   `palette.primary.main` from `--accent-primary` (same contrast text) and
 *   the `ruRU` MUI locale. Typography, component overrides and the remaining
 *   accent-driven `var()` styles are already baked into the base themes.
 *
 * Pure and side-effect free except reading the current accent CSS variable
 * (same source the app provider uses). Canvas rendering, coordinates and
 * document state are never involved — shell chrome only.
 */
export function buildPdfShellTheme(
  preference: PdfThemePreference,
  effective: PdfThemeEffective,
  appTheme: Theme,
): Theme {
  if (preference === 'system') return appTheme;
  const base = effective === 'dark' ? darkTheme : lightTheme;
  const accentPrimary = readAppAccentPrimary();
  return createTheme(
    base,
    {
      palette: {
        primary: {
          main: accentPrimary,
          contrastText: getAccentContrastText(accentPrimary),
        },
      },
    },
    ruRU,
  );
}
