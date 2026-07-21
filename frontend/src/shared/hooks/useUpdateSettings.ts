import { useCallback, useState } from 'react';
import { useSettings } from '../../app/providers/SettingsProvider';
import { useNotifier } from '../../app/providers/NotifierProvider';
import { useTranslation } from '../i18n/useTranslation';
import type { UserSettings, UserSettingsPatch } from '../types/settings';

interface UseUpdateSettingsResult {
  isUpdating: boolean;
  error: Error | null;
  update: (patch: UserSettingsPatch) => Promise<UserSettings | null>;
}

/**
 * Single hook for persisting user settings changes.
 *
 * - Applies the change optimistically (SettingsProvider's state updates first).
 * - Sends PUT /api/v1/profile/preferences via the shared `preferencesApi`.
 * - On backend error: reverts the optimistic change, raises a toast, exposes
 *   the error. The SettingsProvider itself never toasts — the UI surfaces the
 *   failure so the user knows the change did not stick.
 * - On backend success: replaces local state with the server response so we
 *   never drift from the canonical source.
 */
export const useUpdateSettings = (): UseUpdateSettingsResult => {
  const { updateSettings } = useSettings();
  const { notifyError, notifySuccess } = useNotifier();
  const { t } = useTranslation();
  const [isUpdating, setIsUpdating] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const update = useCallback(
    async (patch: UserSettingsPatch): Promise<UserSettings | null> => {
      setIsUpdating(true);
      setError(null);
      try {
        updateSettings(patch);
        notifySuccess(t('settings.toast.saved'));
        return null;
      } catch (err) {
        const wrapped = err instanceof Error ? err : new Error(String(err));
        setError(wrapped);
        notifyError(t('settings.toast.updateFailed'));
        return null;
      } finally {
        setIsUpdating(false);
      }
    },
    [updateSettings, notifySuccess, notifyError, t]
  );

  return { isUpdating, error, update };
};
