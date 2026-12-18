import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { LessonReadinessBadge } from './LessonReadinessBadge';
import type { LessonReadinessSummary } from '../../lessons/types/LessonReadiness';

const theme = createTheme();

function renderBadge(summary: LessonReadinessSummary | null | undefined) {
  return render(
    <ThemeProvider theme={theme}>
      <LessonReadinessBadge summary={summary} />
    </ThemeProvider>,
  );
}

describe('LessonReadinessBadge dashboard semantics', () => {
  it('renders backend summary actual/required, never an activity or question count', () => {
    // Lesson with 1 linked activity holding a 5-question exercise:
    // the badge must show the backend summary (1 of 3), not 1 activity
    // and not 5 questions.
    renderBadge({ systemReady: false, authorReady: false, required: 3, actual: 1 });

    expect(screen.getByText(/Не готов/)).toBeInTheDocument();
    expect(screen.getByText(/1 из 3 упражнения/)).toBeInTheDocument();
    expect(screen.getByText('Прогресс: 1 / 3 · 33%')).toBeInTheDocument();
    expect(screen.queryByText(/5 вопросов/)).toBeNull();
  });

  it('renders progress without requirements when required=0 and LinearProgress value is 0', () => {
    renderBadge({ systemReady: true, authorReady: false, required: 0, actual: 4 });

    expect(screen.getByText(/Вопросы: 4 \/ — · требования не заданы/)).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  });

  it('renders the author-waiting state from backend flags only', () => {
    renderBadge({ systemReady: true, authorReady: false, required: 3, actual: 3 });

    expect(screen.getByText(/Ждёт подтверждения автора/)).toBeInTheDocument();
    expect(screen.getByText(/3 из 3 упражнения/)).toBeInTheDocument();
  });

  it('renders the ready state when both backend flags are set', () => {
    renderBadge({ systemReady: true, authorReady: true, required: 3, actual: 3 });

    expect(screen.getByText(/Готов/)).toBeInTheDocument();
  });

  it('renders nothing without a summary (no fake readiness)', () => {
    const { container } = renderBadge(null);

    expect(container.textContent).toBe('');
  });
});
