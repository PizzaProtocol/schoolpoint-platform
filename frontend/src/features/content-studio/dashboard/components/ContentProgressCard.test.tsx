import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ContentProgressCard } from './ContentProgressCard';

const mocks = vi.hoisted(() => ({
  useProgramLessonProgress: vi.fn(),
  useSubjectLessonProgress: vi.fn(),
}));

vi.mock('../hooks/useProgramLessonProgress', () => ({
  useProgramLessonProgress: mocks.useProgramLessonProgress,
}));

vi.mock('../hooks/useSubjectLessonProgress', () => ({
  useSubjectLessonProgress: mocks.useSubjectLessonProgress,
}));

vi.mock('@/shared/i18n/useTranslation', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, string | number>) => {
      const templates: Record<string, string> = {
        'contentDashboard.progress.title': 'Прогресс наполнения',
        'contentDashboard.progress.programLabel': 'Программа: {{name}}',
        'contentDashboard.progress.subjectLabel': 'Предмет: {{name}}',
        'contentDashboard.progress.lessons': '{{actual}} / {{planned}} уроков',
        'contentDashboard.progress.percent': '{{percent}}%',
        'contentDashboard.progress.loading': 'Загрузка прогресса…',
        'contentDashboard.progress.error': 'Не удалось загрузить прогресс',
        'contentDashboard.progress.errorWithDetails': 'Не удалось загрузить прогресс: {{message}}',
        'contentDashboard.progress.empty': 'Нет данных для отображения',
      };
      const template = templates[key] ?? key;
      if (!params) return template;
      return template.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(params[name]));
    },
  }),
}));

const emptyQuery = {
  data: undefined,
  isLoading: false,
  isError: false,
  error: null,
};

describe('ContentProgressCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.useProgramLessonProgress.mockReturnValue({
      data: {
        id: 1,
        title: 'Программа',
        lessonsActualTotal: 12,
        lessonsPlannedTotal: 25,
      },
      isLoading: false,
      isError: false,
      error: null,
    });
    mocks.useSubjectLessonProgress.mockReturnValue(emptyQuery);
  });

  it('uses selected subject aggregates instead of program aggregates', () => {
    mocks.useSubjectLessonProgress.mockReturnValue({
      data: {
        id: 42,
        subjectName: 'Математика',
        lessonsActualTotal: 3,
        lessonsPlannedTotal: 10,
      },
      isLoading: false,
      isError: false,
      error: null,
    });

    render(
      <ContentProgressCard
        programId={1}
        programName="Основная программа"
        programGradeSubjectId={42}
        subjectName="Математика"
      />,
    );

    expect(mocks.useSubjectLessonProgress).toHaveBeenCalledWith(42);
    expect(mocks.useProgramLessonProgress).toHaveBeenCalledWith(null);
    expect(screen.getByText('Прогресс наполнения')).toBeInTheDocument();
    expect(screen.getByText('Предмет: Математика')).toBeInTheDocument();
    expect(screen.getByText('3 / 10 уроков')).toBeInTheDocument();
    expect(screen.getByText('30%')).toBeInTheDocument();
    expect(screen.queryByText('12 / 25 уроков')).not.toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '30');
  });

  it('falls back to program aggregates when no subject is selected', () => {
    render(<ContentProgressCard programId={1} programName="Математика" />);

    expect(mocks.useSubjectLessonProgress).toHaveBeenCalledWith(null);
    expect(mocks.useProgramLessonProgress).toHaveBeenCalledWith(1);
    expect(screen.getByText('Прогресс наполнения')).toBeInTheDocument();
    expect(screen.getByText('Программа: Математика')).toBeInTheDocument();
    expect(screen.getByText('12 / 25 уроков')).toBeInTheDocument();
    expect(screen.getByText('48%')).toBeInTheDocument();
    const progress = screen.getByRole('progressbar');
    expect(progress).toHaveAttribute('aria-valuenow', '48');
  });

  it('falls back to the program name from response when programName is omitted', () => {
    render(<ContentProgressCard programId={1} />);

    expect(screen.getByText('Программа: Программа')).toBeInTheDocument();
    expect(screen.getByText('12 / 25 уроков')).toBeInTheDocument();
  });

  it('shows 0% when planned total is 0', () => {
    mocks.useProgramLessonProgress.mockReturnValue({
      data: { id: 1, title: 'Программа', lessonsActualTotal: 0, lessonsPlannedTotal: 0 },
      isLoading: false,
      isError: false,
      error: null,
    });
    render(<ContentProgressCard programId={1} />);

    expect(screen.getByText('0 / 0 уроков')).toBeInTheDocument();
    expect(screen.getByText('0%')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  });

  it('shows loading skeleton while subject resolution is pending', () => {
    render(<ContentProgressCard programId={1} subjectProgressLoading />);

    expect(mocks.useProgramLessonProgress).toHaveBeenCalledWith(null);
    expect(screen.getByTestId('content-progress-loading')).toBeInTheDocument();
  });

  it('shows loading skeleton', () => {
    mocks.useProgramLessonProgress.mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
      error: null,
    });
    render(<ContentProgressCard programId={1} />);

    expect(screen.getByTestId('content-progress-loading')).toBeInTheDocument();
  });

  it('shows localized error with backend message', () => {
    mocks.useProgramLessonProgress.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error('Backend is down'),
    });
    render(<ContentProgressCard programId={1} />);

    expect(screen.getByText('Не удалось загрузить прогресс: Backend is down')).toBeInTheDocument();
  });

  it('shows empty state when there is no data', () => {
    mocks.useProgramLessonProgress.mockReturnValue(emptyQuery);
    render(<ContentProgressCard programId={1} />);

    expect(screen.getByText('Нет данных для отображения')).toBeInTheDocument();
  });

  it('shows empty state when neither subject nor program is provided', () => {
    mocks.useProgramLessonProgress.mockReturnValue(emptyQuery);
    mocks.useSubjectLessonProgress.mockReturnValue(emptyQuery);
    render(<ContentProgressCard />);

    expect(mocks.useSubjectLessonProgress).toHaveBeenCalledWith(null);
    expect(mocks.useProgramLessonProgress).toHaveBeenCalledWith(null);
    expect(screen.getByText('Нет данных для отображения')).toBeInTheDocument();
  });
});
