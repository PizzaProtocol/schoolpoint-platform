import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { ThemeProvider, createTheme } from '@mui/material/styles';

import { StudentQuestionResult } from '../StudentQuestionResult';

const UUID = '11111111-1111-4111-8111-111111111111';

const result = {
  questionVersionId: 'qv-1',
  evaluationStatus: 'EVALUATED' as const,
  inputStatuses: { [UUID]: 'CORRECT' as const },
  correct: true,
  earnedPoints: 1,
  maxPoints: 1,
};

function renderResult(props: { inputLabels?: Record<string, string> }) {
  return render(
    <ThemeProvider theme={createTheme()}>
      <StudentQuestionResult result={result} {...props} />
    </ThemeProvider>,
  );
}

describe('StudentQuestionResult', () => {
  it('uses human-readable labels instead of placeholder ids', () => {
    renderResult({ inputLabels: { [UUID]: 'Пропуск 1' } });

    expect(screen.getByText('Пропуск 1: верно')).toBeDefined();
    expect(screen.queryByText(new RegExp(UUID))).toBeNull();
  });

  it('falls back to ordinal labels (never raw ids) without label mapping', () => {
    renderResult({});

    expect(screen.getByText('Поле 1: верно')).toBeDefined();
    expect(screen.queryByText(new RegExp(UUID))).toBeNull();
  });
});
