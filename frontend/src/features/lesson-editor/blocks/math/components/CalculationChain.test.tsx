import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CalculationChain } from './CalculationChain';
import type { CalculationRule, CalculationStep } from '../../../model/math-engine/types';

vi.mock('../renderLatex', () => ({
  renderLatex: vi.fn((latex: string) => `<span class="katex">${latex}</span>`),
}));

vi.mock('./stepLocalization', () => ({
  getLocalizedExplanation: vi.fn((step: CalculationStep) => {
    if (step.rule === 'REDUCE_FRACTION') return `Сократили на ${step.divisor}`;
    return 'RU explanation';
  }),
}));

const createSteps = (count: number, rule: CalculationRule = 'ADD_FRACTIONS'): CalculationStep[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `step-0-${i}`,
    rule,
    ruleId: rule,
    stepType: rule === 'REDUCE_FRACTION' ? 'reduction' : 'transformation',
    isIntermediate: i < count - 1,
    before: rule === 'REDUCE_FRACTION'
      ? {
          kind: 'fraction',
          numerator: { kind: 'number', value: 2n },
          denominator: { kind: 'number', value: 10n },
        }
      : { kind: 'number', value: BigInt(i + 1) },
    after: rule === 'REDUCE_FRACTION'
      ? {
          kind: 'fraction',
          numerator: { kind: 'number', value: 1n },
          denominator: { kind: 'number', value: 5n },
        }
      : { kind: 'number', value: BigInt(i + 2) },
    latex: rule === 'REDUCE_FRACTION' ? '\\frac{1}{5}' : String(i + 2),
    explanation: { title: 'Test' },
    gcd: rule === 'REDUCE_FRACTION' ? '2' : undefined,
    divisor: rule === 'REDUCE_FRACTION' ? '2' : undefined,
    numeratorOperation: rule === 'REDUCE_FRACTION' ? 'divide_by_gcd' : undefined,
    denominatorOperation: rule === 'REDUCE_FRACTION' ? 'divide_by_gcd' : undefined,
  }));

describe('CalculationChain', () => {
  it('renders all steps in sequence', () => {
    const steps = createSteps(3, 'ADD_FRACTIONS');
    render(<CalculationChain steps={steps} />);
    
    expect(screen.getByTestId('calculation-chain')).toBeInTheDocument();
    expect(screen.getAllByTestId(/step-formula-/)).toHaveLength(3);
    expect(screen.queryByText(/Шаг \d+/)).not.toBeInTheDocument();
  });

  it('renders reduction steps with a school-style cancelled fraction', () => {
    const steps = createSteps(2, 'REDUCE_FRACTION');
    render(<CalculationChain steps={steps} />);
    
    const formulas = screen.getAllByTestId(/step-formula-/);
    expect(formulas).toHaveLength(2);
    for (const formula of formulas) {
      expect(formula.textContent).toContain('\\frac{\\cancel{2}}{\\cancel{10}}');
      expect(formula.textContent).toContain('= \\frac{1}{5}');
    }
  });

  it('applies maxHeight and overflow scroll', () => {
    const steps = createSteps(10);
    render(<CalculationChain steps={steps} maxHeight={200} />);
    
    const container = screen.getByTestId('calculation-chain');
    expect(container).toHaveStyle({ maxHeight: '200px', overflowY: 'auto' });
  });

  it('returns null for empty steps', () => {
    render(<CalculationChain steps={[]} />);
    expect(screen.queryByTestId('calculation-chain')).not.toBeInTheDocument();
  });
});
