import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { RecommendationBlock } from '../RecommendationBlock';
import type { Recommendation } from '../../types/StudentQuestion';

const theme = createTheme();

// Точные тексты из RecommendationTexts (Этап 4, backend-константы).
// Frontend не импортирует RecommendationTexts напрямую — используем точные строки,
// которые отдаёт backend (из тестов Этапа 4).
const RECOMMENDATION_TEXTS = {
  EXTRACT_WHOLE_PART: 'Эту дробь можно записать как смешанное число. Попробуй выделить целую часть.',
  REDUCE_FRACTION: 'Эту дробь можно сократить. Попробуй найти общий делитель числителя и знаменателя.',
  BOTH: 'Дробь можно сократить и выделить целую часть. Попробуй выполнить оба преобразования.',
};

function renderRecommendations(recommendations?: Recommendation[]) {
  return render(
    <ThemeProvider theme={theme}>
      <RecommendationBlock recommendations={recommendations} />
    </ThemeProvider>,
  );
}

describe('RecommendationBlock', () => {
  const mockRecommendations: Recommendation[] = [
    {
      type: 'REDUCE_FRACTION',
      text: RECOMMENDATION_TEXTS.REDUCE_FRACTION,
      severity: 'INFO',
    },
    {
      type: 'EXTRACT_WHOLE_PART',
      text: RECOMMENDATION_TEXTS.EXTRACT_WHOLE_PART,
      severity: 'WARNING',
    },
  ];

  it('renders nothing when recommendations is undefined', () => {
    renderRecommendations(undefined);
    expect(screen.queryByText('Рекомендации')).not.toBeInTheDocument();
  });

  it('renders nothing when recommendations is empty array', () => {
    renderRecommendations([]);
    expect(screen.queryByText('Рекомендации')).not.toBeInTheDocument();
  });

  it('renders title and recommendations when provided', () => {
    renderRecommendations(mockRecommendations);
    expect(screen.getByText('Рекомендации')).toBeInTheDocument();
    expect(screen.getByText('Сократить дробь')).toBeInTheDocument();
    expect(screen.getByText('Выделить целую часть')).toBeInTheDocument();
  });

  it('renders recommendation texts exactly as provided by backend', () => {
    renderRecommendations(mockRecommendations);
    expect(screen.getByText(RECOMMENDATION_TEXTS.REDUCE_FRACTION)).toBeInTheDocument();
    expect(screen.getByText(RECOMMENDATION_TEXTS.EXTRACT_WHOLE_PART)).toBeInTheDocument();
  });

  it('uses INFO severity for REDUCE_FRACTION (neutral style - MUI info)', () => {
    renderRecommendations([mockRecommendations[0]]);
    const alert = screen.getByText(RECOMMENDATION_TEXTS.REDUCE_FRACTION).closest('[role="alert"]');
    // MUI Alert with severity="info" has class MuiAlert-standardInfo
    expect(alert).toHaveClass('MuiAlert-standardInfo');
  });

  it('uses WARNING severity for EXTRACT_WHOLE_PART (accent style - MUI warning)', () => {
    renderRecommendations([mockRecommendations[1]]);
    const alert = screen.getByText(RECOMMENDATION_TEXTS.EXTRACT_WHOLE_PART).closest('[role="alert"]');
    // MUI Alert with severity="warning" has class MuiAlert-standardWarning
    expect(alert).toHaveClass('MuiAlert-standardWarning');
  });

  it('does not contain transformation numbers (GCD, reduced fraction, whole part)', () => {
    renderRecommendations(mockRecommendations);
    const container = screen.getByText('Рекомендации').parentElement!;
    const text = container.textContent || '';

    // Should not contain specific transformation results
    // Backend guarantees this, but we verify at UI level too
    expect(text).not.toMatch(/\b\d+\/\d+\b/); // No fraction notation like 12/5
    expect(text).not.toMatch(/\bGCD\b/i); // No GCD mention
    expect(text).not.toMatch(/\bНОД\b/i); // No Russian GCD
    expect(text).not.toMatch(/gcd\s*=\s*\d+/i); // No gcd = N
    expect(text).not.toMatch(/\bцелая часть\s*[:=]?\s*\d+/i); // No "целая часть: N" or "целая часть = N"
    expect(text).not.toMatch(/\bсокращ\w*\s*[:=]?\s*\d+/i); // No "сокращённая: 6/5" etc.

    // Не ловить общие числа в тексте без преобразований:
    // «Попробуй найти общий делитель» — чисел нет, не должно ловиться
    expect(text).toContain('Попробуй найти общий делитель');
    expect(text).not.toMatch(/\d/); // в этом конкретном тексте чисел вообще не должно быть
  });

  it('displays whatever backend sends (UI trusts backend for filtering)', () => {
    // Фильтрация технических статусов — ответственность backend
    // (toRecommendationDtos, RecommendationEngine); UI не дублирует эту логику.
    // Тест проверяет, что UI не падает на любых данных и отображает то, что пришло.
    const techStatusRecommendations: Recommendation[] = [
      { type: 'REDUCE_FRACTION', text: 'NOT_EVALUABLE', severity: 'INFO' },
      { type: 'EXTRACT_WHOLE_PART', text: 'BUDGET_EXHAUSTED', severity: 'INFO' },
      { type: 'BOTH', text: 'TECHNICAL_FAILURE', severity: 'INFO' },
    ];
    renderRecommendations(techStatusRecommendations);
    // UI отображает то, что прислал backend — без фильтрации технических статусов
    expect(screen.getByText('NOT_EVALUABLE')).toBeInTheDocument();
    expect(screen.getByText('BUDGET_EXHAUSTED')).toBeInTheDocument();
    expect(screen.getByText('TECHNICAL_FAILURE')).toBeInTheDocument();
  });

  it('renders BOTH type with combined title', () => {
    const bothRec: Recommendation = {
      type: 'BOTH',
      text: RECOMMENDATION_TEXTS.BOTH,
      severity: 'WARNING',
    };
    renderRecommendations([bothRec]);
    expect(screen.getByText('Сократить и выделить целую часть')).toBeInTheDocument();
  });

  // ── 8 mock-тестов для 8 случаев (тексты из RecommendationTexts Этапа 4) ──
  describe('8 случаев рекомендаций (mock-DTO)', () => {
    const cases: Array<{
      label: string;
      fraction: string;
      recommendations: Recommendation[];
      expectBlock: boolean;
      expectTitle?: string;
      expectText?: string;
    }> = [
      {
        label: '3/5 — правильная дробь, рекомендаций нет',
        fraction: '3/5',
        recommendations: [],
        expectBlock: false,
      },
      {
        label: '12/5 — выделить целую часть',
        fraction: '12/5',
        recommendations: [
          {
            type: 'EXTRACT_WHOLE_PART',
            text: RECOMMENDATION_TEXTS.EXTRACT_WHOLE_PART,
            severity: 'INFO',
          },
        ],
        expectBlock: true,
        expectTitle: 'Выделить целую часть',
        expectText: RECOMMENDATION_TEXTS.EXTRACT_WHOLE_PART,
      },
      {
        label: '12/10 — сократить и выделить целую часть (BOTH, WARNING)',
        fraction: '12/10',
        recommendations: [
          {
            type: 'BOTH',
            text: RECOMMENDATION_TEXTS.BOTH,
            severity: 'WARNING',
          },
        ],
        expectBlock: true,
        expectTitle: 'Сократить и выделить целую часть',
        expectText: RECOMMENDATION_TEXTS.BOTH,
      },
      {
        label: '24/10 — сократить и выделить целую часть (BOTH, то же)',
        fraction: '24/10',
        recommendations: [
          {
            type: 'BOTH',
            text: RECOMMENDATION_TEXTS.BOTH,
            severity: 'WARNING',
          },
        ],
        expectBlock: true,
        expectTitle: 'Сократить и выделить целую часть',
        expectText: RECOMMENDATION_TEXTS.BOTH,
      },
      {
        label: '10/5 — сократить дробь (INFO)',
        fraction: '10/5',
        recommendations: [
          {
            type: 'REDUCE_FRACTION',
            text: RECOMMENDATION_TEXTS.REDUCE_FRACTION,
            severity: 'INFO',
          },
        ],
        expectBlock: true,
        expectTitle: 'Сократить дробь',
        expectText: RECOMMENDATION_TEXTS.REDUCE_FRACTION,
      },
      {
        label: '15/5 — сократить дробь (то же)',
        fraction: '15/5',
        recommendations: [
          {
            type: 'REDUCE_FRACTION',
            text: RECOMMENDATION_TEXTS.REDUCE_FRACTION,
            severity: 'INFO',
          },
        ],
        expectBlock: true,
        expectTitle: 'Сократить дробь',
        expectText: RECOMMENDATION_TEXTS.REDUCE_FRACTION,
      },
      {
        label: '-12/5 — выделить целую часть (отрицательная)',
        fraction: '-12/5',
        recommendations: [
          {
            type: 'EXTRACT_WHOLE_PART',
            text: RECOMMENDATION_TEXTS.EXTRACT_WHOLE_PART,
            severity: 'INFO',
          },
        ],
        expectBlock: true,
        expectTitle: 'Выделить целую часть',
        expectText: RECOMMENDATION_TEXTS.EXTRACT_WHOLE_PART,
      },
      {
        label: '0/5 — ноль, рекомендаций нет',
        fraction: '0/5',
        recommendations: [],
        expectBlock: false,
      },
    ];

    it.each(cases)('$label', ({ fraction, recommendations, expectBlock, expectTitle, expectText }) => {
      renderRecommendations(recommendations);

      if (expectBlock) {
        expect(screen.getByText('Рекомендации')).toBeInTheDocument();
        if (expectTitle) {
          expect(screen.getByText(expectTitle)).toBeInTheDocument();
        }
        if (expectText) {
          expect(screen.getByText(expectText)).toBeInTheDocument();
        }
      } else {
        expect(screen.queryByText('Рекомендации')).not.toBeInTheDocument();
      }
    });
  });
});
