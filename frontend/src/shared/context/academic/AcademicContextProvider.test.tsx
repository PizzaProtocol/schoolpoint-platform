import { render, waitFor, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { AcademicContextProvider } from './AcademicContextProvider';
import {
  useAcademicContext,
  useEditingContext,
  useApplyEditing,
  useUpdateContextSelection,
  useStartEditing,
} from './useAcademicContext';
import { preferencesApi } from '../../../features/account/api/preferences-api';
import type { ProfilePreferences } from '../../../features/account/types/preferences.types';
import { AuthProvider } from '../../../app/providers/AuthProvider';
import { STORAGE_KEYS } from '../../utils/storageKeys';

const basePrefs: ProfilePreferences = {
  theme: 'LIGHT',
  language: 'EN',
  timezone: 'UTC',
  accentColor: 'GREEN',
  dateFormat: 'DD_MM_YYYY',
  timeFormat: 'FORMAT_24H',
  uiDensity: 'COMFORTABLE',
  landingPage: 'DASHBOARD',
  sidebarCollapsed: false,
  emailNotificationsEnabled: false,
  pushNotificationsEnabled: false,
  version: 1,
};

vi.mock('../../../features/account/api/preferences-api', () => ({
  preferencesApi: {
    get: vi.fn(async () => basePrefs),
    put: vi.fn(async (data: ProfilePreferences) => data),
  },
}));

vi.mock('../../../shared/services/auth', () => ({
  authStorageService: {
    getAccessToken: () => 'mock-token',
    clear: vi.fn(),
    saveAccessToken: vi.fn(),
    saveUser: vi.fn(),
    clearToken: vi.fn(),
    clearUser: vi.fn(),
    getUser: () => null,
  },
  authEventBus: {
    emit: () => {},
    subscribe: () => () => {},
  },
}));

vi.mock('../../../app/providers/AuthProvider', () => ({
  useAuth: () => ({
    user: null,
    accessToken: 'mock-token',
    isLoading: false,
    isSystemAdmin: false,
    login: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
    reloadIdentity: vi.fn(),
    isAuthenticated: true,
    isPasswordChangeRequired: false,
  }),
  useAuthState: () => ({
    user: null,
    isAuthenticated: true,
    isLoading: false,
  }),
  AuthProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock('../../../app/providers/NotifierProvider', () => ({
  useNotifier: () => ({
    notify: vi.fn(),
    notifySuccess: vi.fn(),
    notifyError: vi.fn(),
  }),
}));

vi.mock('./useActivePrograms', () => ({
  useActivePrograms: () => ({
    data: [
      { id: 1, name: 'First Active Program', educationSystemId: 1, isArchived: false, status: 'DRAFT' },
    ],
    isLoading: false,
    isError: false,
  }),
}));

function TestHarness() {
  const ctx = useAcademicContext();
  const editing = useEditingContext();
  const startEditing = useStartEditing();
  const updateSelection = useUpdateContextSelection();
  const applyEditing = useApplyEditing();

  return (
    <div>
      <pre data-testid="saved-context">{JSON.stringify(ctx)}</pre>
      <pre data-testid="editing-context">{JSON.stringify(editing)}</pre>
      <button
        data-testid="start-editing"
        onClick={() => {
          startEditing();
        }}
      >
        Start Editing
      </button>
      <button
        data-testid="select-program"
        onClick={() => {
          updateSelection('programId', { id: 42, name: 'Test Program' });
        }}
      >
        Select Program
      </button>
      <button
        data-testid="select-grade"
        onClick={() => {
          updateSelection('gradeId', { id: 7, name: 'Test Grade' });
        }}
      >
        Select Grade
      </button>
      <button
        data-testid="select-subject"
        onClick={() => {
          updateSelection('subjectId', { id: 99, name: 'Test Subject' });
        }}
      >
        Select Subject
      </button>
      <button
        data-testid="apply"
        onClick={() => {
          applyEditing();
        }}
      >
        Apply
      </button>
    </div>
  );
}

const buildWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <AcademicContextProvider>{children}</AcademicContextProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
};

describe('AcademicContextProvider persistence', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('calls preferencesApi.put after Apply with selected academic context', async () => {
    const putSpy = preferencesApi.put as ReturnType<typeof vi.fn>;
    const user = userEvent.setup();

    render(<TestHarness />, { wrapper: buildWrapper() });

    // Wait for initial load to finish
    await waitFor(() => expect(preferencesApi.get).toHaveBeenCalled());

    await user.click(screen.getByTestId('start-editing'));
    await user.click(screen.getByTestId('select-program'));
    await user.click(screen.getByTestId('select-grade'));
    await user.click(screen.getByTestId('select-subject'));
    await user.click(screen.getByTestId('apply'));

    await waitFor(() => expect(putSpy).toHaveBeenCalledTimes(1));

    expect(putSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        selectedProgramId: 42,
        selectedProgramName: 'Test Program',
        selectedGradeId: 7,
        selectedGradeName: 'Test Grade',
        selectedSubjectId: 99,
        selectedSubjectName: 'Test Subject',
      }),
    );
  });

  it('recovers from a stale archived program saved in localStorage silently', async () => {
    const getSpy = preferencesApi.get as ReturnType<typeof vi.fn>;
    getSpy.mockRejectedValueOnce(new Error('preferences unavailable'));

    localStorage.setItem(
      STORAGE_KEYS.ACADEMIC_CONTEXT,
      JSON.stringify({
        educationSystemId: 1,
        educationSystemName: 'ES',
        programId: 99,
        programName: 'Archived Program',
        gradeId: 5,
        gradeName: '5',
        subjectId: 7,
        subjectName: 'Math',
      }),
    );

    render(<TestHarness />, { wrapper: buildWrapper() });

    await waitFor(() => {
      const parsed = JSON.parse(screen.getByTestId('saved-context').textContent ?? '');
      expect(parsed).toMatchObject({
        programId: 1,
        programName: 'First Active Program',
        educationSystemId: 1,
      });
      expect(parsed.gradeId).toBeUndefined();
      expect(parsed.subjectId).toBeUndefined();
    });

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.ACADEMIC_CONTEXT) ?? '{}');
    expect(stored).toMatchObject({
      programId: 1,
      programName: 'First Active Program',
      educationSystemId: 1,
    });
  });

  it('hydrates the program status into the saved context from the active programs list', async () => {
    localStorage.setItem(
      STORAGE_KEYS.ACADEMIC_CONTEXT,
      JSON.stringify({
        educationSystemId: 1,
        educationSystemName: 'ES',
        programId: 1,
        programName: 'First Active Program',
        gradeId: 5,
        gradeName: '5',
        subjectId: 7,
        subjectName: 'Math',
      }),
    );

    render(<TestHarness />, { wrapper: buildWrapper() });

    await waitFor(() => {
      const parsed = JSON.parse(screen.getByTestId('saved-context').textContent ?? '');
      expect(parsed.programStatus).toBe('DRAFT');
    });
  });
});
