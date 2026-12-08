import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StepRow } from './StepRow';
import type { CalculationStep } from '../../../model/math-engine/types';

// Mock renderLatex to avoid KaTeX in tests
vi.mock('../renderLatex', () => ({
  renderLatex: vi.fn((latex: string) => `<span class="katex">${latex}</span>`),
}));

const createMockStep = (overrides: Partial<CalculationStep> = {}): CalculationStep => ({
  id: 'step-0-0',
  rule: 'REDUCE_FRACTION',
  ruleId: 'REDUCE_FRACTION',
  stepType: 'reduction',
  isIntermediate: true,
  before: { kind: 'fraction', numerator: { kind: 'number', value: 6n }, denominator: { kind: 'number', value: 18n } },
  after: { kind: 'fraction', numerator: { kind: 'number', value: 1n }, denominator: { kind: 'number', value: 3n } },
  latex: '\\frac{1}{3}',
  explanation: { title: 'Reduce fraction', description: 'Divide numerator and denominator by 6: 6/18 → 1/3' },
  gcd: '6',
  divisor: '6',
  numeratorOperation: 'divide_by_gcd',
  denominatorOperation: 'divide_by_gcd',
  ...overrides,
});

describe('StepRow', () => {
  it('renders the cancelled source fraction and result for a reduction step', () => {
    const step = createMockStep({ rule: 'REDUCE_FRACTION', stepType: 'reduction' });
    render(<StepRow step={step} index={0} isFinal={false} />);
    
    expect(screen.getByTestId('step-row-0')).toBeInTheDocument();
    const formula = screen.getByTestId('step-formula-0');
    expect(formula.textContent).toContain('\\frac{\\cancel{6}}{\\cancel{18}}');
    expect(formula.textContent).toContain('= \\frac{1}{3}');
    expect(screen.queryByText('Шаг 1')).not.toBeInTheDocument();
    expect(screen.queryByText('сокращение')).not.toBeInTheDocument();
    expect(screen.queryByText('÷ 6')).not.toBeInTheDocument();
    expect(screen.queryByText('(НОД = 6)')).not.toBeInTheDocument();
  });

  it('renders a transformation without a technical badge', () => {
    const step = createMockStep({ 
      rule: 'ADD_FRACTIONS', 
      stepType: 'transformation',
      gcd: undefined,
      divisor: undefined,
      numeratorOperation: undefined,
      denominatorOperation: undefined,
    });
    render(<StepRow step={step} index={0} isFinal={false} />);
    
    expect(screen.getByTestId('step-formula-0')).toBeInTheDocument();
    expect(screen.queryByText('трансформация')).not.toBeInTheDocument();
    expect(screen.queryByText('÷')).not.toBeInTheDocument();
    expect(screen.queryByText('НОД')).not.toBeInTheDocument();
  });

  it('renders a conversion without a technical badge', () => {
    const step = createMockStep({ 
      rule: 'CONVERT_TO_MIXED_NUMBER', 
      stepType: 'conversion',
      gcd: undefined,
      divisor: undefined,
      numeratorOperation: undefined,
      denominatorOperation: undefined,
    });
    render(<StepRow step={step} index={0} isFinal={false} />);
    
    expect(screen.getByTestId('step-formula-0')).toBeInTheDocument();
    expect(screen.queryByText('преобразование')).not.toBeInTheDocument();
  });

  it('renders final step with bold styling', () => {
    const step = createMockStep({ isIntermediate: false });
    render(<StepRow step={step} index={2} isFinal={true} />);
    
    const formula = screen.getByTestId('step-formula-2');
    expect(formula).toHaveStyle({ fontWeight: '600', fontSize: '1.75rem' });
  });

  it('uses a larger font for non-final formulas', () => {
    render(<StepRow step={createMockStep()} index={0} isFinal={false} />);

    expect(screen.getByTestId('step-formula-0')).toHaveStyle({ fontSize: '1.25rem' });
  });

  it('renders localized explanation when provided', () => {
    const step = createMockStep();
    render(<StepRow step={step} index={0} isFinal={false} localizedExplanation="Сократили на 6" />);
    
    expect(screen.getByText('Сократили на 6')).toHaveStyle({ fontSize: '0.75rem' });
  });

  it('does not render engine English title or description without localization', () => {
    const step = createMockStep();
    render(<StepRow step={step} index={0} isFinal={false} />);
    
    expect(screen.queryByText('Reduce fraction')).not.toBeInTheDocument();
    expect(screen.queryByText(/Divide numerator/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Divide by/)).not.toBeInTheDocument();
  });

  it('uses only a subtle left accent for reduction steps', () => {
    const step = createMockStep({ stepType: 'reduction' });
    render(<StepRow step={step} index={0} isFinal={false} />);
    
    const row = screen.getByTestId('step-row-0');
    expect(row).toHaveStyle({ borderLeftWidth: '3px' });
  });

  it('applies stronger green for final reduction step', () => {
    const step = createMockStep({ stepType: 'reduction', isIntermediate: false });
    render(<StepRow step={step} index={0} isFinal={true} />);
    
    const row = screen.getByTestId('step-row-0');
    expect(row).toHaveStyle({ borderLeftWidth: '3px' });
    expect(screen.getByTestId('step-formula-0')).toHaveStyle({ fontWeight: '600' });
  });
});
