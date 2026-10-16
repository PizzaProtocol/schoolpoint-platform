import { useTheme } from '@mui/material/styles';
import {
  pdfThemePreference,
  resolvePdfThemeEffective,
  type PdfThemeEffective,
  type PdfThemePreference,
} from '../model/pdfTheme';
import { useLocalPreference } from './useLocalPreference';

export interface PdfTheme {
  /** Stored user choice. `system` = follow the SchoolPoint app theme. */
  preference: PdfThemePreference;
  /** Resolved shell appearance. Never `system`. */
  effective: PdfThemeEffective;
  setPreference: (next: PdfThemePreference) => void;
}

/**
 * Local PDF shell theme state.
 *
 * The app mode is read from the ambient MUI theme (`palette.mode`), so this
 * hook needs no `app/providers` import and works in every PDF embedding
 * (Lesson canvas node, docked panel, Exercise editor, fullscreen dialog).
 * Persistence is `localStorage`-only (display preference, never document
 * state); instances sync through the shared `useLocalPreference` mechanism.
 *
 * Switching only swaps the MUI theme context object — no remount, no reload,
 * no runtime state reset by construction (no `key` may ever depend on it).
 */
export function usePdfTheme(): PdfTheme {
  const muiTheme = useTheme();
  const appMode: PdfThemeEffective = muiTheme.palette.mode === 'dark' ? 'dark' : 'light';
  const [preference, setPreference] = useLocalPreference(pdfThemePreference);

  return { preference, effective: resolvePdfThemeEffective(preference, appMode), setPreference };
}
