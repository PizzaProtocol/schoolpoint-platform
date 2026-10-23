import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { LessonReadinessPanel } from '../components/LessonReadinessPanel';
import type { LessonReadinessResponse } from '../types/LessonReadiness';

const readinessHarness = vi.hoisted(() => ({
  readiness: null as LessonReadinessResponse | null,
  navigate: vi.fn(),
}));

vi.mock('../hooks/useLessonReadiness', () => ({
  useLessonReadiness: () => ({
    data: readinessHarness.readiness,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useUpdateLessonReadinessRequirements: () => ({ mutate: vi.fn(), isPending: false }),
  useConfirmLessonAuthorReadiness: () => ({ mutate: vi.fn(), isPending: false }),
  useUnconfirmLessonAuthorReadiness: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock('@/shared/rbac', async () => {
  const actual = await vi.importActual('@/shared/rbac');
  return {
    ...actual,
    usePermissions: () => ({ hasPermission: () => false }),
  };
});

vi.mock('../../../../app/providers/NotifierProvider', () => ({
  useNotifier: () => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => readinessHarness.navigate,
}));

const theme = createTheme();

function makeReadiness(overrides: {
  actual: number;
  required: number;
  systemReady: boolean;
  authorReady: boolean;
}): LessonReadinessResponse {
  const { actual, required, systemReady, authorReady } = overrides;
  return {
    requirements: { minExercises: required },
    progress: { exercises: { required, actual, satisfied: actual >= required } },
    systemReady,
    authorReady,
    authorConfirmedBy: null,
    authorConfirmedAt: null,
  };
}

function renderPanel() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}>
        <LessonReadinessPanel topicId={1} lessonId={10} readOnly />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  readinessHarness.readiness = null;
});

describe('LessonReadinessPanel question counter labels', () => {
  it('actual=1/required=3 renders question placements in lesson content', () => {
    readinessHarness.readiness = makeReadiness({
      actual: 1,
      required: 3,
      systemReady: false,
      authorReady: false,
    });

    renderPanel();

    expect(screen.getByText('Вопросы в содержимом урока:')).toBeInTheDocument();
    expect(screen.getByText('1 из 3')).toBeInTheDocument();
    expect(screen.getByText('Добавьте ещё 2 вопросов в редактор урока')).toBeInTheDocument();
    // Legacy bound-exercise explanation is gone.
    expect(
      screen.queryByText(
        'Учитываются привязанные упражнения. Количество вопросов внутри упражнения не увеличивает этот счётчик.',
      ),
    ).toBeNull();
    expect(screen.getByText('Минимум упражнений: 3')).toBeInTheDocument();
    expect(screen.getByText('Не выполнено')).toBeInTheDocument();
  });

  it('required=0 keeps the no-requirements state', () => {
    readinessHarness.readiness = makeReadiness({
      actual: 0,
      required: 0,
      systemReady: true,
      authorReady: false,
    });

    renderPanel();

    expect(screen.getByText('Требований к количеству вопросов нет')).toBeInTheDocument();
    expect(screen.queryByText('1 из 3')).toBeNull();
  });

  it('actual above required keeps the satisfied state without question-count wording', () => {
    readinessHarness.readiness = makeReadiness({
      actual: 5,
      required: 3,
      systemReady: true,
      authorReady: false,
    });

    renderPanel();

    expect(screen.getByText('5 из 3')).toBeInTheDocument();
    expect(
      screen.getByText('Требование выполнено — дополнительные вопросы допустимы'),
    ).toBeInTheDocument();
    expect(screen.getByText('Выполнено')).toBeInTheDocument();
  });

  it('authorReady stays independent of systemReady', () => {
    readinessHarness.readiness = makeReadiness({
      actual: 1,
      required: 3,
      systemReady: false,
      authorReady: true,
    });

    renderPanel();

    expect(screen.getByText('Не выполнено')).toBeInTheDocument();
    expect(screen.getByText('Подтверждено')).toBeInTheDocument();
  });
});
