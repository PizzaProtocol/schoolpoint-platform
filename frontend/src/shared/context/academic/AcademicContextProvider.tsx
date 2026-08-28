import { useCallback, useEffect, useRef, type ReactNode } from 'react';

import type { AcademicContext } from './academic-context.types';

import { academicContextToPreferences, preferencesToAcademicContext } from './academicContextMapper';
import { areAcademicContextsEqual } from './areAcademicContextsEqual';
import { useAcademicContextStore } from './AcademicContextStore';
import { useAcademicContextUIStore } from './AcademicContextUIStore';
import { AcademicContextStorage } from './AcademicContextStorage';
import { useActivePrograms } from './useActivePrograms';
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
  const { data: programs } = useActivePrograms({ enabled: isAuthenticated });
  const { notifySuccess, notifyError } = useNotifier();
  const initialLoadDone = useRef(false);
  const justInitialized = useRef(false);
  const lastPersistedRef = useRef<AcademicContext | null>(null);
  const recoveryAppliedRef = useRef(false);

  useEffect(() => {
    if (!isAuthenticated) {
      initialLoadDone.current = false;
      justInitialized.current = false;
      lastPersistedRef.current = null;
      recoveryAppliedRef.current = false;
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

  // Recovery: if the saved program is no longer present in the active program
  // list (e.g. it was archived), silently switch to the first available program.
  // If the program is present, hydrate its current status into the context.
  useEffect(() => {
    if (recoveryAppliedRef.current) return;
    if (!initialLoadDone.current) return;
    if (!programs || programs.length === 0) return;

    const { savedContext } = useAcademicContextStore.getState();
    if (savedContext.programId == null) {
      recoveryAppliedRef.current = true;
      return;
    }

    const activeProgram = programs.find((p) => p.id === savedContext.programId);
    if (activeProgram) {
      if (activeProgram.status != null && savedContext.programStatus !== activeProgram.status) {
        const hydrated: AcademicContext = {
          ...savedContext,
          programStatus: activeProgram.status,
        };
        AcademicContextStorage.save(hydrated);
        lastPersistedRef.current = hydrated;
        setSavedContext(hydrated);
      }
      recoveryAppliedRef.current = true;
      return;
    }

    const fallback = savedContext.educationSystemId != null
      ? programs.find((p) => p.educationSystemId === savedContext.educationSystemId) ?? programs[0]
      : programs[0];

    const recovered: AcademicContext = {
      ...savedContext,
      educationSystemId: fallback.educationSystemId ?? savedContext.educationSystemId,
      programId: fallback.id,
      programName: fallback.name,
      programStatus: fallback.status,
      gradeId: undefined,
      gradeName: undefined,
      subjectId: undefined,
      subjectName: undefined,
      programGradeId: undefined,
    };
    AcademicContextStorage.save(recovered);
    setSavedContext(recovered);
    recoveryAppliedRef.current = true;
  }, [programs, savedContext, setSavedContext]);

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
          const merged: AcademicContext = {
            ...serverCtx,
            programStatus: savedContext.programStatus,
          };
          setSavedContext(merged);
          lastPersistedRef.current = merged;
          AcademicContextStorage.save(merged);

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
