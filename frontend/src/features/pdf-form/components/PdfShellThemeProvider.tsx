import { useMemo, type ReactNode } from 'react';
import { ThemeProvider as MuiThemeProvider, useTheme } from '@mui/material/styles';
import { usePdfTheme } from '../hooks/usePdfTheme';
import { buildPdfShellTheme } from '../model/pdfShellTheme';

/**
 * Shared scoped PDF shell theme (Phase 2).
 *
 * Resolves `system/light/dark` through the existing `usePdfTheme` contract
 * (same `localStorage` preference, no second store) and applies the theme
 * built by `buildPdfShellTheme` to exactly the wrapped PDF subtree: the app
 * theme is never changed, and no theme switcher is rendered here — surfaces
 * without a toolbar (solver dialog, question-reference card, fullscreen
 * portal) follow the stored PDF preference silently.
 *
 * The provider element is stable across preference changes, so wrapping a
 * runtime never remounts it (no `key` may ever depend on the theme).
 */
export function PdfShellThemeProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const appTheme = useTheme();
  const pdfTheme = usePdfTheme();
  const theme = useMemo(
    () => buildPdfShellTheme(pdfTheme.preference, pdfTheme.effective, appTheme),
    [pdfTheme.preference, pdfTheme.effective, appTheme],
  );
  return <MuiThemeProvider theme={theme}>{children}</MuiThemeProvider>;
}
