import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { ActiveEducationSystem } from '../types/educationSystem';
import { STORAGE_KEYS } from '../../../shared/utils/storageKeys';
import { educationSystemStorage } from '../../../shared/services/educationSystemStorage';

// ─── Split contexts ───────────────────────────────────────────────

interface EducationSystemState {
  current: ActiveEducationSystem | null;
  isSet: boolean;
}

interface EducationSystemActions {
  setCurrent: (system: ActiveEducationSystem) => void;
  clear: () => void;
}

const StateContext = createContext<EducationSystemState | undefined>(undefined);
const ActionsContext = createContext<EducationSystemActions | undefined>(undefined);

// ─── Provider ─────────────────────────────────────────────────────

export const EducationSystemProvider = ({ children }: { children: ReactNode }) => {
  const [current, setCurrentState] = useState<ActiveEducationSystem | null>(() => educationSystemStorage.load());

  const setCurrent = useCallback((system: ActiveEducationSystem) => {
    setCurrentState(system);
    educationSystemStorage.save(system);
  }, []);

  const clear = useCallback(() => {
    setCurrentState(null);
    educationSystemStorage.clear();
  }, []);

  // Sync across tabs via storage event
  useEffect(() => {
    const handler = (e: StorageEvent) => {
      if (e.key === STORAGE_KEYS.EDUCATION_SYSTEM) {
        setCurrentState(educationSystemStorage.load());
      }
    };
    window.addEventListener('storage', handler);
    return () => window.removeEventListener('storage', handler);
  }, []);

  const stateValue = useMemo<EducationSystemState>(
    () => ({ current, isSet: current !== null }),
    [current],
  );

  const actionsValue = useMemo<EducationSystemActions>(
    () => ({ setCurrent, clear }),
    [setCurrent, clear],
  );

  return (
    <StateContext.Provider value={stateValue}>
      <ActionsContext.Provider value={actionsValue}>
        {children}
      </ActionsContext.Provider>
    </StateContext.Provider>
  );
};

// ─── Hooks ────────────────────────────────────────────────────────

export const useEducationSystemState = (): EducationSystemState => {
  const ctx = useContext(StateContext);
  if (!ctx) throw new Error('useEducationSystemState requires EducationSystemProvider');
  return ctx;
};

export const useEducationSystemActions = (): EducationSystemActions => {
  const ctx = useContext(ActionsContext);
  if (!ctx) throw new Error('useEducationSystemActions requires EducationSystemProvider');
  return ctx;
};

export const useEducationSystem = (): EducationSystemState & EducationSystemActions => {
  const state = useEducationSystemState();
  const actions = useEducationSystemActions();
  return useMemo(() => ({ ...state, ...actions }), [state, actions]);
};
