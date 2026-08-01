import { useCallback, useEffect, useRef, type ReactNode } from 'react';

import type { AcademicContext } from './academic-context.types';

import { academicContextToPreferences, preferencesToAcademicContext } from './academicContextMapper';
import { areAcademicContextsEqual } from './areAcademicContextsEqual';
import { useAcademicContextStore } from './AcademicContextStore';
import { useAcademicContextUIStore } from './AcademicContextUIStore';
import { AcademicContextStorage } from './AcademicContextStorage';
import { usePreferences, useUpdatePreferences } from '../../../features/account/hooks/usePreferences';
import { useAuthState } from '../../../app/providers/AuthProvider';
import { useNotifier } from '../../../app/providers/NotifierProvider';

interface AcademicContextProviderProps {
  children: ReactNode;
}

export const AcademicContextProvider = ({ children }: AcademicContextProviderProps) => {
  const savedContext = useAcademicContextStore((s) => s.savedContext);
  const setSavedContext = useAcademicContextStore((s) => s.setSavedContext);
  const { isAuthenticated } = useAuthState();
  const { data: prefs, isError } = usePreferences({ enabled: isAuthenticated });
  const updatePrefs = useUpdatePreferences();
  const { notifySuccess, notifyError } = useNotifier();
  const initialLoadDone = useRef(false);
  const justInitialized = useRef(false);
  const lastPersistedRef = useRef<AcademicContext | null>(null);

  useEffect(() => {
    if (!isAuthenticated) {
      initialLoadDone.current = false;
      justInitialized.current = false;
      lastPersistedRef.current = null;
    }
  }, [isAuthenticated]);

  const seedContext = useCallback((context: AcademicContext) => {
    setSavedContext(context);
    lastPersistedRef.current = context;
    justInitialized.current = true;
  }, [setSavedContext]);

  // Initial load: server prefs -> localStorage fallback
  useEffect(() => {
    if (initialLoadDone.current) return;

    if (prefs) {
      const ctx = preferencesToAcademicContext(prefs);
      seedContext(ctx);
      AcademicContextStorage.save(ctx);
      initialLoadDone.current = true;
    } else if (isError) {
      const cached = AcademicContextStorage.load();
      if (cached) {
        seedContext(cached);
      }
      initialLoadDone.current = true;
    }
  }, [prefs, isError, seedContext]);

  // Persist savedContext changes to localStorage + Preferences API
  useEffect(() => {
    if (!initialLoadDone.current) return;
    if (prefs == null) return;
    if (justInitialized.current) {
      justInitialized.current = false;
      return;
    }
    if (lastPersistedRef.current && areAcademicContextsEqual(lastPersistedRef.current, savedContext)) return;

    const isEmpty = savedContext.educationSystemId == null
      && savedContext.programId == null
      && savedContext.gradeId == null
      && savedContext.subjectId == null;

    useAcademicContextUIStore.getState().setSaveStatus('saving');

    AcademicContextStorage.save(savedContext);
    lastPersistedRef.current = savedContext;

    updatePrefs.mutate(
      academicContextToPreferences(savedContext, prefs),
      {
        onSuccess: (result) => {
          const serverCtx = preferencesToAcademicContext(result);
          setSavedContext(serverCtx);
          lastPersistedRef.current = serverCtx;
          AcademicContextStorage.save(serverCtx);

          useAcademicContextUIStore.getState().setSaveStatus('success');
          notifySuccess(
            isEmpty
              ? 'Рабочий контекст очищен'
              : 'Рабочий контекст обновлён',
          );
        },
        onError: (error) => {
          const message = error instanceof Error
            ? error.message
            : 'Не удалось сохранить контекст';

          const uiStore = useAcademicContextUIStore.getState();
          uiStore.setSaveStatus('error');
          uiStore.setError(message);
          notifyError(message);
        },
      },
    );
  }, [savedContext, prefs, updatePrefs, setSavedContext, notifySuccess, notifyError]);

  return <>{children}</>;
};
