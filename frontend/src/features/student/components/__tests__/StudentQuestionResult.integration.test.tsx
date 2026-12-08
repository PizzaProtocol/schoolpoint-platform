import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { StudentQuestionResult } from '../StudentQuestionResult';
import type { StudentAnswerResult } from '../../types/StudentQuestion';

const theme = createTheme();

// Точные тексты из RecommendationTexts (Этап 4, backend-константы).
const TEXTS = {
  EXTRACT_WHOLE_PART: 'Эту дробь можно записать как смешанное число. Попробуй выделить целую часть.',
  REDUCE_FRACTION: 'Эту дробь можно сократить. Попробуй найти общий делитель числителя и знаменателя.',
  BOTH: 'Дробь можно сократить и выделить целую часть. Попробуй выполнить оба преобразования.',
};

function renderResult(result: StudentAnswerResult, props?: { feedbackVisibility?: any; explanation?: string | null }) {
  return render(
    <ThemeProvider theme={theme}>
      <StudentQuestionResult result={result} {...props} />
    </ThemeProvider>,
  );
}

const baseResult: StudentAnswerResult = {
  questionVersionId: 'qv-1',
  evaluationStatus: 'EVALUATED',
  inputStatuses: { 'input-1': 'CORRECT' },
  correct: true,
  earnedPoints: 1,
  maxPoints: 1,
};

describe('StudentQuestionResult with Recommendations (Integration)', () => {
  it('renders recommendations block when result has recommendations and is revealed', () => {
    const resultWithRecs: StudentAnswerResult = {
      ...baseResult,
      recommendations: [
        {
          type: 'REDUCE_FRACTION',
          text: TEXTS.REDUCE_FRACTION,
          severity: 'INFO',
        },
      ],
    };
    renderResult(resultWithRecs);
    expect(screen.getByText('Рекомендации')).toBeInTheDocument();
    expect(screen.getByText('Сократить дробь')).toBeInTheDocument();
    expect(screen.getByText(TEXTS.REDUCE_FRACTION)).toBeInTheDocument();
  });

  it('does NOT render recommendations block when result has no recommendations', () => {
    const resultWithoutRecs: StudentAnswerResult = {
      ...baseResult,
      recommendations: [],
    };
    renderResult(resultWithoutRecs);
    expect(screen.queryByText('Рекомендации')).not.toBeInTheDocument();
  });

  it('does NOT render recommendations block when result has undefined recommendations', () => {
    const resultWithoutRecs: StudentAnswerResult = {
      ...baseResult,
      recommendations: undefined,
    };
    renderResult(resultWithoutRecs);
    expect(screen.queryByText('Рекомендации')).not.toBeInTheDocument();
  });

  it('does NOT render recommendations block when not revealed (evaluationStatus !== EVALUATED)', () => {
    const resultWithRecs: StudentAnswerResult = {
      ...baseResult,
      evaluationStatus: 'PENDING',
      correct: null,
      earnedPoints: null,
      recommendations: [
        {
          type: 'REDUCE_FRACTION',
          text: 'Эту дробь можно сократить.',
          severity: 'INFO',
        },
      ],
    };
    renderResult(resultWithRecs);
    expect(screen.queryByText('Рекомендации')).not.toBeInTheDocument();
  });

  it('does NOT render recommendations block when not evaluated', () => {
    const resultWithRecs: StudentAnswerResult = {
      ...baseResult,
      evaluationStatus: 'NOT_EVALUATED',
      correct: null,
      earnedPoints: null,
      recommendations: [
        {
          type: 'REDUCE_FRACTION',
          text: 'Эту дробь можно сократить.',
          severity: 'INFO',
        },
      ],
    };
    renderResult(resultWithRecs);
    expect(screen.queryByText('Рекомендации')).not.toBeInTheDocument();
  });

  it('shows WARNING severity for EXTRACT_WHOLE_PART', () => {
    const resultWithRecs: StudentAnswerResult = {
      ...baseResult,
      recommendations: [
        {
          type: 'EXTRACT_WHOLE_PART',
          text: TEXTS.EXTRACT_WHOLE_PART,
          severity: 'WARNING',
        },
      ],
    };
    renderResult(resultWithRecs);
    const alert = screen.getByText(TEXTS.EXTRACT_WHOLE_PART).closest('[role="alert"]');
    expect(alert).toHaveClass('MuiAlert-standardWarning');
  });

  it('shows INFO severity for REDUCE_FRACTION', () => {
    const resultWithRecs: StudentAnswerResult = {
      ...baseResult,
      recommendations: [
        {
          type: 'REDUCE_FRACTION',
          text: TEXTS.REDUCE_FRACTION,
          severity: 'INFO',
        },
      ],
    };
    renderResult(resultWithRecs);
    const alert = screen.getByText(TEXTS.REDUCE_FRACTION).closest('[role="alert"]');
    expect(alert).toHaveClass('MuiAlert-standardInfo');
  });

  it('recommendations block is visually separated from verdict (different containers)', () => {
    const resultWithRecs: StudentAnswerResult = {
      ...baseResult,
      recommendations: [
        {
          type: 'REDUCE_FRACTION',
          text: TEXTS.REDUCE_FRACTION,
          severity: 'INFO',
        },
      ],
    };
    renderResult(resultWithRecs);
    const verdictText = screen.getByText('Ответ верный');
    expect(verdictText).toBeInTheDocument();
    const recommendationsTitle = screen.getByText('Рекомендации');
    expect(recommendationsTitle).toBeInTheDocument();
    const verdictBox = verdictText.closest('div[style*="display: flex"]') ?? verdictText.parentElement;
    const recsBox = recommendationsTitle.parentElement;
    expect(verdictBox).not.toBe(recsBox);
  });

  // ── 8 mock-тестов на уровне StudentQuestionResult ──
  describe('8 случаев рекомендаций на уровне StudentQuestionResult (mock-DTO)', () => {
    const cases = [
      // Рекомендации — side-channel от backend, не зависящий от mathematical correct.
      // correct отражает совпадение с эталоном ответа; рекомендации может прислать
      // backend даже для верного ответа (например, 12/5 — верно, но можно выделить целую часть).
      //
      // correct=true для 3/5 и 0/5 — правильная/целая дробь, рекомендаций нет.
      // correct=false для дробей с рекомендациями — ответ не совпал с эталоном,
      // но это не влияет на отображение блока рекомендаций.

      {
        label: '3/5 — правильная дробь, рекомендаций нет, блок не отображается',
        correct: true,
        recommendations: [],
        expectBlock: false,
      },
      {
        label: '12/5 — выделить целую часть, блок отображается',
        correct: false,
        recommendations: [
          {
            type: 'EXTRACT_WHOLE_PART',
            text: TEXTS.EXTRACT_WHOLE_PART,
            severity: 'WARNING',
          },
        ],
        expectBlock: true,
        expectTitle: 'Выделить целую часть',
        expectText: TEXTS.EXTRACT_WHOLE_PART,
      },
      {
        label: '12/10 — сократить и выделить целую часть (BOTH, WARNING)',
        correct: false,
        recommendations: [
          {
            type: 'BOTH',
            text: TEXTS.BOTH,
            severity: 'WARNING',
          },
        ],
        expectBlock: true,
        expectTitle: 'Сократить и выделить целую часть',
        expectText: TEXTS.BOTH,
      },
      {
        label: '24/10 — сократить и выделить целую часть (BOTH, то же)',
        correct: false,
        recommendations: [
          {
            type: 'BOTH',
            text: TEXTS.BOTH,
            severity: 'WARNING',
          },
        ],
        expectBlock: true,
        expectTitle: 'Сократить и выделить целую часть',
        expectText: TEXTS.BOTH,
      },
      {
        label: '10/5 — сократить дробь (INFO)',
        correct: false,
        recommendations: [
          {
            type: 'REDUCE_FRACTION',
            text: TEXTS.REDUCE_FRACTION,
            severity: 'INFO',
          },
        ],
        expectBlock: true,
        expectTitle: 'Сократить дробь',
        expectText: TEXTS.REDUCE_FRACTION,
      },
      {
        label: '15/5 — сократить дробь (то же)',
        correct: false,
        recommendations: [
          {
            type: 'REDUCE_FRACTION',
            text: TEXTS.REDUCE_FRACTION,
            severity: 'INFO',
          },
        ],
        expectBlock: true,
        expectTitle: 'Сократить дробь',
        expectText: TEXTS.REDUCE_FRACTION,
      },
      {
        label: '-12/5 — выделить целую часть (отрицательная)',
        correct: false,
        recommendations: [
          {
            type: 'EXTRACT_WHOLE_PART',
            text: TEXTS.EXTRACT_WHOLE_PART,
            severity: 'WARNING',
          },
        ],
        expectBlock: true,
        expectTitle: 'Выделить целую часть',
        expectText: TEXTS.EXTRACT_WHOLE_PART,
      },
      {
        label: '0/5 — ноль, рекомендаций нет, блок не отображается',
        correct: true,
        recommendations: [],
        expectBlock: false,
      },
    ];

    it.each(cases)('$label', ({ correct, recommendations, expectBlock, expectTitle, expectText }) => {
      const result: StudentAnswerResult = {
        ...baseResult,
        correct,
        recommendations,
      };
      renderResult(result);

      // Визуальное отделение от вердикта: блок рекомендаций — отдельный контейнер
      const verdictText = screen.getByText(correct ? 'Ответ верный' : 'Ответ неверный');
      expect(verdictText).toBeInTheDocument();

      if (expectBlock) {
        expect(screen.getByText('Рекомендации')).toBeInTheDocument();
        if (expectTitle) {
          expect(screen.getByText(expectTitle)).toBeInTheDocument();
        }
        if (expectText) {
          expect(screen.getByText(expectText)).toBeInTheDocument();
        }
        // Блок рекомендаций в отдельном контейнере, не смешивается с вердиктом
        const recommendationsTitle = screen.getByText('Рекомендации');
        const verdictBox = verdictText.parentElement;
        const recsBox = recommendationsTitle.parentElement;
        expect(verdictBox).not.toBe(recsBox);
      } else {
        expect(screen.queryByText('Рекомендации')).not.toBeInTheDocument();
      }
    });
  });
});
