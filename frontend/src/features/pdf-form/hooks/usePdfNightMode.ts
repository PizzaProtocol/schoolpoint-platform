import { useCallback } from 'react';
import { useTheme } from '@mui/material/styles';
import { pdfNightPreference, resolvePdfNightEnabled, type PdfNightModePreference } from '../model/pdfNightMode';
import { useLocalPreference } from './useLocalPreference';

export interface PdfNightMode {
  /** Resolved PDF-only presentation. `auto` stays off (original colours). */
  enabled: boolean;
  /** Stored choice. `auto` = original colours (default, until overridden). */
  mode: PdfNightModePreference;
  /** Manual explicit toggle — pins `on`/`off` (never follows the UI theme). */
  setEnabled: (next: boolean) => void;
}

/**
 * Local PDF page night-mode state (PDF layer only).
 *
 * The app theme is read from the ambient MUI theme (`palette.mode`) only to
 * satisfy the resolver signature; `auto` ignores it so switching the shell
 * theme never changes PDF presentation. Same shared `useLocalPreference`
 * mechanism as the shell theme (own storage key and event, no second store
 * design): instances across Lesson, Exercise, fullscreen, solver and card
 * converge on the stored value. Toggling only flips a DOM data-attribute
 * consumed by a canvas-scoped CSS rule — no re-render of the page raster, no
 * runtime state reset by construction (no `key` may ever depend on it).
 */
export function usePdfNightMode(): PdfNightMode {
  const muiTheme = useTheme();
  const appDark = muiTheme.palette.mode === 'dark';
  const [preference, setPreference] = useLocalPreference(pdfNightPreference);

  const setEnabled = useCallback(
    (next: boolean) => {
      setPreference(next ? 'on' : 'off');
    },
    [setPreference],
  );

  return { enabled: resolvePdfNightEnabled(preference, appDark), mode: preference, setEnabled };
}
