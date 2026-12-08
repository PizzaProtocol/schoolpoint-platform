import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StepRow } from './StepRow';
import { CalculationChain } from './CalculationChain';
import { getLocalizedExplanation } from './stepLocalization';
import type { CalculationStep } from '../../../model/math-engine/types';

vi.mock('../renderLatex', () => ({
  renderLatex: vi.fn((latex: string) => `<span class="katex">${latex}</span>`),
}));

// Spy on rational.ts functions to ensure they're NOT called from UI
import * as rational from '../../../model/math-engine/rational';
import * as evaluator from '../../../model/math-engine/evaluator';

describe('6.8 UI does not compute — no math engine calls from components', () => {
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

  it('StepRow does not call reduce, gcd, or evaluateNode', () => {
    const reduceSpy = vi.spyOn(rational, 'reduce');
    const gcdSpy = vi.spyOn(rational, 'gcd');
    const evaluateNodeSpy = vi.spyOn(evaluator, 'evaluateNode');
    
    const step = createMockStep();
    render(<StepRow step={step} index={0} isFinal={false} />);
    
    expect(reduceSpy).not.toHaveBeenCalled();
    expect(gcdSpy).not.toHaveBeenCalled();
    expect(evaluateNodeSpy).not.toHaveBeenCalled();
    
    reduceSpy.mockRestore();
    gcdSpy.mockRestore();
    evaluateNodeSpy.mockRestore();
  });

  it('CalculationChain does not call reduce, gcd, or evaluateNode', () => {
    const reduceSpy = vi.spyOn(rational, 'reduce');
    const gcdSpy = vi.spyOn(rational, 'gcd');
    const evaluateNodeSpy = vi.spyOn(evaluator, 'evaluateNode');
    
    const steps = [createMockStep(), createMockStep({ rule: 'ADD_FRACTIONS', stepType: 'transformation' })];
    render(<CalculationChain steps={steps} />);
    
    expect(reduceSpy).not.toHaveBeenCalled();
    expect(gcdSpy).not.toHaveBeenCalled();
    expect(evaluateNodeSpy).not.toHaveBeenCalled();
    
    reduceSpy.mockRestore();
    gcdSpy.mockRestore();
    evaluateNodeSpy.mockRestore();
  });

  it('stepLocalization.getLocalizedExplanation does not compute gcd', () => {
    const gcdSpy = vi.spyOn(rational, 'gcd');
    
    const step = createMockStep({ divisor: '6', gcd: '6' });
    const result = getLocalizedExplanation(step);
    
    expect(result).toBe('Сократили на 6');
    expect(gcdSpy).not.toHaveBeenCalled();
    
    gcdSpy.mockRestore();
  });

  it('StepRow renders cancelled factors using step data without computing', () => {
    const gcdSpy = vi.spyOn(rational, 'gcd');
    
    const step = createMockStep({ gcd: '6', divisor: '6' });
    render(<StepRow step={step} index={0} isFinal={false} />);
    
    const formula = screen.getByTestId('step-formula-0');
    expect(formula.textContent).toContain('\\frac{\\cancel{6}}{\\cancel{18}}');
    expect(formula.textContent).toContain('= \\frac{1}{3}');
    expect(gcdSpy).not.toHaveBeenCalled();
    
    gcdSpy.mockRestore();
  });

  it('StepRow does not render the engine English description', () => {
    const step = createMockStep({ 
      explanation: { title: 'Reduce fraction', description: 'Divide by 6: 6/18 → 1/3' } 
    });
    render(<StepRow step={step} index={0} isFinal={false} />);
    
    expect(screen.queryByText('Divide by 6: 6/18 → 1/3')).not.toBeInTheDocument();
  });
});
