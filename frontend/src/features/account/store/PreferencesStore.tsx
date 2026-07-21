import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useReducer,
  type ReactNode,
} from 'react';
import { preferencesApi } from '../api/preferences-api';
import type { ProfilePreferences, PreferencesState } from '../types/preferences.types';

type Action =
  | { type: 'LOAD_START' }
  | { type: 'LOAD_SUCCESS'; payload: ProfilePreferences }
  | { type: 'LOAD_ERROR'; payload: string }
  | { type: 'SAVE_START' }
  | { type: 'SAVE_SUCCESS'; payload: ProfilePreferences }
  | { type: 'SAVE_ERROR'; payload: string }
  | { type: 'SET_DATA'; payload: ProfilePreferences };

const initialState: PreferencesState = {
  data: null,
  isLoading: false,
  isSaving: false,
  error: null,
};

function reducer(state: PreferencesState, action: Action): PreferencesState {
  switch (action.type) {
    case 'LOAD_START':
      return { ...state, isLoading: true, error: null };
    case 'LOAD_SUCCESS':
      return { ...state, isLoading: false, data: action.payload };
    case 'LOAD_ERROR':
      return { ...state, isLoading: false, error: action.payload };
    case 'SAVE_START':
      return { ...state, isSaving: true, error: null };
    case 'SAVE_SUCCESS':
      return { ...state, isSaving: false, data: action.payload };
    case 'SAVE_ERROR':
      return { ...state, isSaving: false, error: action.payload };
    case 'SET_DATA':
      return { ...state, data: action.payload };
    default:
      return state;
  }
}

interface PreferencesContextValue {
  state: PreferencesState;
  load: () => Promise<void>;
  save: (prefs: ProfilePreferences) => Promise<ProfilePreferences>;
}

const PreferencesContext = createContext<PreferencesContextValue | undefined>(undefined);

export const PreferencesProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [state, dispatch] = useReducer(reducer, initialState);

  const load = useCallback(async () => {
    dispatch({ type: 'LOAD_START' });
    try {
      const data = await preferencesApi.get();
      dispatch({ type: 'LOAD_SUCCESS', payload: data });
    } catch (err) {
      // Handle network errors gracefully
      const axiosError = err as { response?: { status?: number }; message?: string };
      const message = axiosError.response?.status
        ? `Server error: ${axiosError.response.status}`
        : axiosError.message || 'Network error - please check your connection';
      dispatch({ type: 'LOAD_ERROR', payload: message });
      throw err;
    }
  }, []);

  const save = useCallback(async (prefs: ProfilePreferences): Promise<ProfilePreferences> => {
    dispatch({ type: 'SAVE_START' });
    try {
      const saved = await preferencesApi.put(prefs);
      dispatch({ type: 'SAVE_SUCCESS', payload: saved });
      return saved;
    } catch (err) {
      const httpStatus = (err as { response?: { status?: number } })?.response?.status;
      const message =
        httpStatus === 409
          ? 'Settings were changed in another session.'
          : err instanceof Error
            ? err.message
            : 'Failed to save preferences';
      dispatch({ type: 'SAVE_ERROR', payload: message });
      throw err;
    }
  }, []);

  const value = useMemo<PreferencesContextValue>(
    () => ({ state, load, save }),
    [state, load, save],
  );

  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  );
};

export const usePreferencesStore = (): PreferencesContextValue => {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error('usePreferencesStore must be used within a PreferencesProvider');
  }
  return ctx;
};
