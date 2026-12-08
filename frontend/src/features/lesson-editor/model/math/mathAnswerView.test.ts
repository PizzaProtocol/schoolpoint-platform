import { describe, expect, it } from 'vitest';
import katex from 'katex';
import {
  advanceEvaluationStep,
  analyzeLatex,
  type MathAnalysis,
} from './mathEngine';
import {
  annotatedFractionLatex,
  buildDivisionSolutionLines,
  buildFractionSolutionLines,
  buildMultiplicationSolutionLines,
  buildStepsExplanationText,
  EXPLANATION_ACCENT_COLOR,
  getCalculationSteps,
  getMathFinalLatex,
  getMathFinalPayload,
  getMathFinalStep,
  getMathSteps,
  hasStepsFor,
} from './mathAnswerView';

/** Advances a fresh `ok` analysis to its final step (idempotent). */
function toFinal(analysis: MathAnalysis): MathAnalysis {
  let state = analysis.evaluationState!;
  while (state.currentStep < state.maxSteps - 1) {
    state = advanceEvaluationStep(state);
  }
  return analyzeLatex(`${state.originalLatex}=`, state);
}

describe('mathAnswerView — final result vs intermediate steps', () => {
  it('10/2 + 10/2: final is 10, steps keep (10+10)/2 and 20/2', () => {
    const analysis = analyzeLatex('10/2 + 10/2=');
    expect(analysis.status).toBe('ok');

    // Unsimplified compat fields still carry the intermediate value…
    expect(analysis.display).toBe('20/2');

    // …but the answer view uses the final step only.
    expect(getMathFinalPayload(analysis)).toBe('10');
    expect(getMathFinalLatex(analysis)).toBe('10');

    const latexes = getMathSteps(analysis).map((s) => s.latex);
    expect(latexes).toContain('\\frac{10+10}{2}');
    expect(latexes).toContain('\\frac{20}{2}');
    expect(latexes[latexes.length - 1]).toBe('10');
  });

  it('final does not depend on the current stepping position', () => {
    const fresh = analyzeLatex('10/2 + 10/2=');
    const stepped = toFinal(fresh);
    expect(stepped.isFinalStep).toBe(true);

    expect(getMathFinalPayload(fresh)).toBe('10');
    expect(getMathFinalPayload(stepped)).toBe('10');
    expect(getMathFinalStep(fresh)?.latex).toBe('10');
  });

  it('1/2 + 1/3: final payload stays exact 5/6', () => {
    const analysis = analyzeLatex('1/2 + 1/3=');
    expect(getMathFinalPayload(analysis)).toBe('5/6');
    expect(getMathFinalLatex(analysis)).toBe('\\frac{5}{6}');
    expect(getMathSteps(analysis).length).toBeGreaterThan(1);
  });

  it('2/3 × 3/4: final is the reduced 1/2', () => {
    const analysis = analyzeLatex('2/3 × 3/4=');
    expect(getMathFinalPayload(analysis)).toBe('1/2');
    expect(getMathFinalLatex(analysis)).toBe('\\frac{1}{2}');
  });

  it('3 × 2/9: school steps, and the answer payload is still 2/3', () => {
    for (const input of ['3 × 2/9=', '2/9 × 3=']) {
      const analysis = analyzeLatex(input);
      expect(analysis.status).toBe('ok');
      expect(getMathSteps(analysis).map((s) => s.latex)).toEqual([
        '\\frac{3}{1}',
        input.startsWith('3') ? '\\frac{3\\times2}{1\\times9}' : '\\frac{2\\times3}{9\\times1}',
        '\\frac{6}{9}',
        '\\frac{2}{3}',
      ]);
      // The rewrite changes the teaching only — never the answer.
      expect(getMathFinalPayload(analysis)).toBe('2/3');
      expect(getMathFinalLatex(analysis)).toBe('\\frac{2}{3}');
    }
  });

  it('10 × 1/2: integer final 5, still through the fraction algorithm', () => {
    const analysis = analyzeLatex('10 × 1/2=');
    expect(getMathSteps(analysis).map((s) => s.latex)).toEqual([
      '\\frac{10}{1}',
      '\\frac{10\\times1}{1\\times2}',
      '\\frac{10}{2}',
      '5',
    ]);
    expect(getMathFinalPayload(analysis)).toBe('5');
  });

  it('1/2 ÷ 3/4: final is the reduced 2/3', () => {
    const analysis = analyzeLatex('1/2 ÷ 3/4=');
    expect(getMathFinalPayload(analysis)).toBe('2/3');
  });

  it('10/2 + 11/2: mixed-number view, payload stays exact 21/2', () => {
    const analysis = analyzeLatex('10/2 + 11/2=');
    expect(getMathFinalPayload(analysis)).toBe('21/2');
    expect(getMathFinalLatex(analysis)).toContain('10');
  });

  it('2 + 3 × 4: single-step integer final 14', () => {
    const analysis = analyzeLatex('2 + 3 × 4=');
    expect(getMathFinalPayload(analysis)).toBe('14');
    expect(getMathFinalLatex(analysis)).toBe('14');
  });

  it('(2 + 3) × 4: final 20', () => {
    const analysis = analyzeLatex('(2 + 3) × 4=');
    expect(getMathFinalPayload(analysis)).toBe('20');
  });

  it('invalid expression exposes no final and no steps', () => {
    const analysis = analyzeLatex('1/0=');
    expect(analysis.status).toBe('invalid');
    expect(getMathSteps(analysis)).toEqual([]);
    expect(getMathFinalStep(analysis)).toBeNull();
    expect(getMathFinalLatex(analysis)).toBeNull();
    expect(getMathFinalPayload(analysis)).toBeNull();
  });

  it('awaiting-equals exposes no final and no steps', () => {
    const analysis = analyzeLatex('10/2 + 10/2');
    expect(analysis.status).toBe('awaiting-equals');
    expect(getMathSteps(analysis)).toEqual([]);
    expect(getMathFinalPayload(analysis)).toBeNull();
  });
});

describe('buildStepsExplanationText — steps into the existing explanation format', () => {
  it('10/2 + 10/2: includes labeled same-denominator steps and final 10', () => {
    const analysis = analyzeLatex('10/2 + 10/2=');
    const text = buildStepsExplanationText([{ index: 1, analysis }]);
    expect(text).not.toBeNull();
    expect(text!).toMatch(/^Пошаговое решение:\n/);
    expect(text!).toContain('Знаменатели одинаковые, поэтому сразу складываем числители:');
    expect(text!).toContain('$\\frac{10 + 10}{2}$');
    expect(text!).toContain('$\\frac{20}{2}$');
    expect(text!).toContain('$10$');
    expect(text!).not.toContain('↓');
  });

  it('1/2 + 1/3: exact fraction steps, no intermediate as answer', () => {
    const analysis = analyzeLatex('1/2 + 1/3=');
    const text = buildStepsExplanationText([{ index: 1, analysis }]);
    expect(text).not.toBeNull();
    expect(text!).toContain('\\frac{5}{6}');
  });

  it('multiple blocks are labeled per example', () => {
    const first = analyzeLatex('10 / 10=');
    const second = analyzeLatex('10 / 2=');
    const text = buildStepsExplanationText([
      { index: 1, analysis: first },
      { index: 2, analysis: second },
    ]);
    expect(text).not.toBeNull();
    expect(text!).toContain('Пример 1:');
    expect(text!).toContain('Пример 2:');
  });

  it('invalid expression offers nothing (1/0)', () => {
    expect(buildStepsExplanationText([{ index: 1, analysis: analyzeLatex('1/0=') }])).toBeNull();
  });

  it('awaiting-equals offers nothing', () => {
    expect(buildStepsExplanationText([{ index: 1, analysis: analyzeLatex('10/2 + 10/2') }])).toBeNull();
  });

  it('empty input offers nothing', () => {
    expect(buildStepsExplanationText([])).toBeNull();
  });
});

/* The clearing half of the lifecycle reads the SAME predicate, so «what can be
   inserted» and «what must be cleared» cannot disagree. */
describe('hasStepsFor — a stored step explanation is valid only while this holds', () => {
  it('accepts an evaluable expression with `=` (steps offerable AND keepable)', () => {
    expect(hasStepsFor(analyzeLatex('10/2 + 10/2='))).toBe(true);
  });

  it('rejects the same expression without `=` (awaiting-equals → must clear)', () => {
    expect(hasStepsFor(analyzeLatex('10/2 + 10/2'))).toBe(false);
  });

  it('rejects an emptied formula (empty)', () => {
    expect(hasStepsFor(analyzeLatex(''))).toBe(false);
  });

  it('rejects a broken formula even when `=` is present (invalid 1/0)', () => {
    expect(hasStepsFor(analyzeLatex('1/0='))).toBe(false);
  });

  it('rejects a variable equation (non-evaluable)', () => {
    expect(hasStepsFor(analyzeLatex('2x+5=17'))).toBe(false);
  });

  it('is stable for a fresh (never-stepped) analysis — reopening keeps the section', () => {
    // `analyzeLatex` builds the full step sequence on the first call, before
    // any `=` press advances it. That is why the load-time guard may use this
    // predicate instead of the `=`-anchor, which IS momentarily false on mount:
    // a reopened question with `=` must not have its valid section wiped.
    const fresh = analyzeLatex('10/2 + 10/2=');
    expect(getMathSteps(fresh).length).toBeGreaterThan(0);
    expect(hasStepsFor(fresh)).toBe(true);
  });

  it('agrees with buildStepsExplanationText for every status', () => {
    for (const latex of ['10/2 + 10/2=', '10/2 + 10/2', '', '1/0=', '2x+5=17']) {
      const analysis = analyzeLatex(latex);
      expect(hasStepsFor(analysis)).toBe(buildStepsExplanationText([{ index: 1, analysis }]) !== null);
    }
  });
});

describe('buildStepsExplanationText — fraction micro-step cycle', () => {
  it('annotatedFractionLatex: backslash tick strictly above the numerator, denominator clean', () => {
    expect(EXPLANATION_ACCENT_COLOR).toBe('#4ADE80');
    expect(annotatedFractionLatex(2, 2, 3)).toBe(
      '\\frac{\\overset{{\\color{#4ADE80}\\overset{2}{\\backslash}}}{2}}{3}',
    );
    // Never a superscript: a `^` digit would read as a math power.
    expect(annotatedFractionLatex(2, 2, 3)).not.toContain('^');
  });

  it('annotatedFractionLatex: KaTeX stacks the mark above the numerator (mover), not beside it', () => {
    const html = katex.renderToString(annotatedFractionLatex(2, 2, 3), {
      throwOnError: true,
      displayMode: false,
    });
    // Numerator is the BASE of an outer mover (`<mfrac><mi><mover><mo><mn>2…`):
    // the accent mark floats above it. The old beside-the-digit layout
    // rendered `<mfrac><mrow><mn>2</mn><mstyle…` (power-like) — forbidden.
    expect(html).toContain('<mfrac><mi><mover><mo><mn>2</mn></mo>');
    expect(html).not.toContain('<mfrac><mrow><mn>2</mn>');
  });

  it('2/3 + 1/2: full 7-micro-step textbook cycle in order', () => {
    const analysis = analyzeLatex('2/3 + 1/2=');
    expect(analysis.status).toBe('ok');
    const text = buildStepsExplanationText([{ index: 1, analysis }]);
    expect(text).not.toBeNull();
    const annotation = `$${annotatedFractionLatex(2, 2, 3)} + ${annotatedFractionLatex(1, 3, 2)}$`;
    const order = [
      'Исходное выражение:',
      '$\\frac{2}{3} + \\frac{1}{2}$',
      'Находим наименьший общий знаменатель:',
      '$\\text{НОЗ}(3, 2) = 6$',
      'Дополнительные множители:',
      annotation,
      'Приводим к общему знаменателю:',
      '$\\frac{2\\times2+1\\times3}{6}$',
      'Вычисляем числители:',
      '$\\frac{4}{6} + \\frac{3}{6}$',
      'Складываем числители:',
      '$\\frac{4+3}{6}$',
      '$\\frac{7}{6}$',
    ];
    let from = -1;
    for (const line of order) {
      const at = text!.indexOf(line, from + 1);
      expect(at, `expected in order: ${line}`).toBeGreaterThan(from);
      from = at;
    }
    // School tick above the numerator: digit over a backslash stacked over
    // the numerator digit, brand color. The traditional school slant is the
    // mirror of `/` — a forward slash here is forbidden.
    expect(text!).toContain(
      '\\frac{\\overset{{\\color{#4ADE80}\\overset{2}{\\backslash}}}{2}}{3}',
    );
    expect(text!).toContain('\\overset{2}{\\backslash}');
    expect(text!).toContain(`\\color{${EXPLANATION_ACCENT_COLOR}}`);
    expect(text!).toContain('\\backslash');
    expect(text!).not.toContain('\\scriptscriptstyle/');
    expect(annotation).not.toContain('^');
    // Clean flow storage: no legacy ↓ separators in the enriched branch.
    expect(text!).not.toContain('↓');
    // Reduction tail (mixed number) still closes the cycle.
    expect(text!).toContain('$1\\frac{1}{6}$');
  });

  it('uses stacked fractions and a marked divisor for reduction in the unequal-denominator cycle', () => {
    const analysis = analyzeLatex('1/6 + 1/3=');
    const text = buildStepsExplanationText([{ index: 1, analysis }]);
    expect(text).not.toBeNull();
    expect(text!).toContain('$\\frac{1}{6} + \\frac{1}{3}$');
    expect(text!).toContain('Сокращаем дробь на 3:');
    expect(text!).toContain('$\\frac{\\cancel{3}}{\\cancel{6}} = \\frac{1}{2}$');
    const reductionFormula = text!.split('\n').find((line) => line.includes('\\cancel'));
    expect(reductionFormula).toBeDefined();
    expect(() => katex.renderToString(reductionFormula!.slice(1, -1), { throwOnError: true })).not.toThrow();
  });

  it('3/4 - 1/6: subtraction captions and single-bar difference', () => {
    const analysis = analyzeLatex('3/4 - 1/6=');
    const text = buildStepsExplanationText([{ index: 1, analysis }]);
    expect(text).not.toBeNull();
    expect(text!).toContain('Находим наименьший общий знаменатель:');
    expect(text!).toContain('$\\text{НОЗ}(4, 6) = 12$');
    expect(text!).toContain('Вычитаем числители:');
    expect(text!).toContain(`$${annotatedFractionLatex(3, 3, 4)} - ${annotatedFractionLatex(1, 2, 6)}$`);
    expect(text!).toContain('$\\frac{9}{12} - \\frac{2}{12}$');
    expect(text!).toContain('$\\frac{9-2}{12}$');
    expect(text!).toContain('$\\frac{7}{12}$');
    expect(text!).not.toContain('Складываем числители:');
  });

  it('equal denominators use a textbook addition explanation (no multiplier cycle)', () => {
    const analysis = analyzeLatex('10/2 + 10/2=');
    const text = buildStepsExplanationText([{ index: 1, analysis }]);
    expect(text).not.toBeNull();
    expect(text!).not.toContain('Дополнительные множители:');
    expect(text!).not.toContain('↓');
    expect(text!).toContain('Знаменатели одинаковые, поэтому сразу складываем числители:');
    expect(text!).toContain('$\\frac{10}{2} + \\frac{10}{2}$');
    expect(text!).toContain('Складываем числители:');
    expect(text!).toContain('$\\frac{10 + 10}{2}$');
    expect(text!).toContain('$\\frac{20}{2}$');
    expect(text!).toContain('$10$');
  });

  it('1/10 + 1/10 shows the same-denominator addition and reduction as separate lines', () => {
    const analysis = analyzeLatex('1/10 + 1/10=');
    const text = buildStepsExplanationText([{ index: 1, analysis }]);
    expect(text).not.toBeNull();
    expect(text!).toBe([
      'Пошаговое решение:',
      'Знаменатели одинаковые, поэтому сразу складываем числители:',
      '$\\frac{1}{10} + \\frac{1}{10}$',
      'Складываем числители:',
      '$\\frac{1 + 1}{10}$',
      'Получаем:',
      '$\\frac{2}{10}$',
      'Сокращаем дробь на 2:',
      '$\\frac{\\cancel{2}}{\\cancel{10}} = \\frac{1}{5}$',
    ].join('\n'));
    expect(text!).not.toContain('↓');
    for (const line of text!.split('\n').filter((value) => value.startsWith('$') && value.endsWith('$'))) {
      expect(() => katex.renderToString(line.slice(1, -1), { throwOnError: true })).not.toThrow();
    }
  });

  it('uses subtraction captions for equal denominators', () => {
    const analysis = analyzeLatex('3/10 - 1/10=');
    const text = buildStepsExplanationText([{ index: 1, analysis }]);
    expect(text).not.toBeNull();
    expect(text!).toContain('Знаменатели одинаковые, поэтому сразу вычитаем числители:');
    expect(text!).toContain('Вычитаем числители:');
    expect(text!).toContain('$\\frac{3 - 1}{10}$');
    expect(text!).toContain('Сокращаем дробь на 2:');
    expect(text!).toContain('$\\frac{\\cancel{2}}{\\cancel{10}} = \\frac{1}{5}$');
  });

  it('non-fractions keep the generic path', () => {
    const analysis = analyzeLatex('2 + 3=');
    const text = buildStepsExplanationText([{ index: 1, analysis }]);
    expect(text).not.toBeNull();
    expect(text!).not.toContain('Дополнительные множители:');
  });

  it('multiple fraction examples keep per-example headers', () => {
    const first = analyzeLatex('2/3 + 1/2=');
    const second = analyzeLatex('1/2 + 1/3=');
    const text = buildStepsExplanationText([
      { index: 1, analysis: first },
      { index: 2, analysis: second },
    ]);
    expect(text).not.toBeNull();
    expect(text!).toContain('Пример 1:');
    expect(text!).toContain('Пример 2:');
    expect(text!.indexOf('Пример 1:')).toBeLessThan(text!.indexOf('Пример 2:'));
    expect(text!).toContain(`$${annotatedFractionLatex(1, 3, 2)} + ${annotatedFractionLatex(1, 2, 3)}$`);
  });

  it('every generated formula of the cycle renders through KaTeX', () => {
    const analysis = analyzeLatex('2/3 + 1/2=');
    const detail = analysis.evaluationState!.fractionAddSub!;
    const lines = buildFractionSolutionLines(detail, getCalculationSteps(analysis))!;
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      if (!line.startsWith('$') || !line.endsWith('$')) continue;
      const latex = line.slice(1, -1);
      expect(
        () => katex.renderToString(latex, { throwOnError: true, displayMode: false }),
        `cycle latex must render: ${latex}`,
      ).not.toThrow();
    }
  });

  it('buildFractionSolutionLines returns null without common-denominator work', () => {
    const analysis = analyzeLatex('10/2 + 10/2=');
    const detail = analysis.evaluationState!.fractionAddSub!;
    expect(detail.leftMult).toBe(1);
    expect(buildFractionSolutionLines(detail, getCalculationSteps(analysis))).toBeNull();
  });

  it('buildFractionSolutionLines returns null when engine steps are missing', () => {
    const analysis = analyzeLatex('2/3 + 1/2=');
    const detail = analysis.evaluationState!.fractionAddSub!;
    expect(buildFractionSolutionLines(detail, [])).toBeNull();
  });

  it('1/2 - 3/4: negative single-bar difference and signed result', () => {
    const analysis = analyzeLatex('1/2 - 3/4=');
    const text = buildStepsExplanationText([{ index: 1, analysis }]);
    expect(text).not.toBeNull();
    expect(text!).toContain('$\\frac{2}{4} - \\frac{3}{4}$');
    expect(text!).toContain('$\\frac{2-3}{4}$');
    expect(text!).toContain('$-\\frac{1}{4}$');
  });

  describe('buildMultiplicationSolutionLines — fraction multiplication micro-steps', () => {
    it('4/5 × 5/5: full multiplication cycle with reduction', () => {
      const analysis = analyzeLatex('4/5 × 5/5=');
      expect(analysis.status).toBe('ok');
      const calculationSteps = getCalculationSteps(analysis);
      
      // Verify steps contain MULTIPLY_FRACTIONS and MULTIPLY
      const hasMultiplyFractions = calculationSteps.some(s => s.rule === 'MULTIPLY_FRACTIONS');
      const hasMultiply = calculationSteps.some(s => s.rule === 'MULTIPLY');
      expect(hasMultiplyFractions).toBe(true);
      expect(hasMultiply).toBe(true);
      
      const lines = buildMultiplicationSolutionLines(calculationSteps);
      expect(lines).not.toBeNull();
      expect(lines!.length).toBeGreaterThan(0);
      
      // Check for expected text lines
      expect(lines).toContain('Умножаем числители и знаменатели:');
      expect(lines).toContain('Вычисляем числители и знаменатели:');
      expect(lines).toContain('Сокращаем дробь на 5:');
      
      // Check for LaTeX formulas (note: no spaces in generated LaTeX)
      expect(lines!.some(l => l.includes('\\frac{4\\times5}{5\\times5}'))).toBe(true);
      expect(lines!.some(l => l.includes('\\frac{20}{25}'))).toBe(true);
      expect(lines!.some(l => l.includes('\\cancel{20}') && l.includes('\\cancel{25}') && l.includes('\\frac{4}{5}'))).toBe(true);
      
      // All formulas should render through KaTeX
      for (const line of lines!) {
        if (!line.startsWith('$') || !line.endsWith('$')) continue;
        const latex = line.slice(1, -1);
        expect(
          () => katex.renderToString(latex, { throwOnError: true, displayMode: false }),
          `multiplication latex must render: ${latex}`,
        ).not.toThrow();
      }
    });

    it('3 × 2/9: integer times fraction multiplication with rewrite', () => {
      for (const input of ['3 × 2/9=', '2/9 × 3=']) {
        const analysis = analyzeLatex(input);
        expect(analysis.status).toBe('ok');
        const calculationSteps = getCalculationSteps(analysis);
        
        const lines = buildMultiplicationSolutionLines(calculationSteps);
        expect(lines).not.toBeNull();
        
        // Check for expected text lines
        expect(lines).toContain('Умножаем числители и знаменатели:');
        expect(lines).toContain('Вычисляем числители и знаменатели:');
        // Should have reduction (6/9 -> 2/3)
        expect(lines).toContain('Сокращаем дробь на 3:');
        
        // All formulas should render through KaTeX
        for (const line of lines!) {
          if (!line.startsWith('$') || !line.endsWith('$')) continue;
          const latex = line.slice(1, -1);
          expect(
            () => katex.renderToString(latex, { throwOnError: true, displayMode: false }),
            `multiplication latex must render: ${latex}`,
          ).not.toThrow();
        }
      }
    });

    it('10 × 1/2: integer result through multiplication', () => {
      const analysis = analyzeLatex('10 × 1/2=');
      expect(analysis.status).toBe('ok');
      const calculationSteps = getCalculationSteps(analysis);
      
      const lines = buildMultiplicationSolutionLines(calculationSteps);
      expect(lines).not.toBeNull();
      
      expect(lines).toContain('Умножаем числители и знаменатели:');
      expect(lines).toContain('Вычисляем числители и знаменатели:');
      // 10/2 = 5, no reduction needed
      
      // All formulas should render through KaTeX
      for (const line of lines!) {
        if (!line.startsWith('$') || !line.endsWith('$')) continue;
        const latex = line.slice(1, -1);
        expect(
          () => katex.renderToString(latex, { throwOnError: true, displayMode: false }),
          `multiplication latex must render: ${latex}`,
        ).not.toThrow();
      }
    });

    it('returns null for non-multiplication expressions', () => {
      const analysis = analyzeLatex('2/3 + 1/2=');
      const calculationSteps = getCalculationSteps(analysis);
      expect(buildMultiplicationSolutionLines(calculationSteps)).toBeNull();
    });

    it('returns null for empty steps', () => {
      expect(buildMultiplicationSolutionLines([])).toBeNull();
    });
  });

  describe('buildStepsExplanationText — multiplication integration', () => {
    it('4/5 × 5/5: uses multiplication micro-steps in explanation', () => {
      const analysis = analyzeLatex('4/5 × 5/5=');
      const text = buildStepsExplanationText([{ index: 1, analysis }]);
      expect(text).not.toBeNull();
      expect(text!).toContain('Умножаем числители и знаменатели:');
      expect(text!).toContain('Вычисляем числители и знаменатели:');
      expect(text!).toContain('Сокращаем дробь на 5:');
      expect(text!).toContain('\\frac{4\\times5}{5\\times5}');
      expect(text!).toContain('\\frac{20}{25}');
      expect(text!).toContain('\\cancel{20}');
      expect(text!).toContain('\\cancel{25}');
      expect(text!).toContain('\\frac{4}{5}');
      expect(text!).not.toContain('↓');
    });

    it('3 × 2/9: uses multiplication micro-steps with rewrite', () => {
      const analysis = analyzeLatex('3 × 2/9=');
      const text = buildStepsExplanationText([{ index: 1, analysis }]);
      expect(text).not.toBeNull();
      expect(text!).toContain('Умножаем числители и знаменатели:');
      expect(text!).toContain('Вычисляем числители и знаменатели:');
      expect(text!).toContain('Сокращаем дробь на 3:');
      expect(text!).not.toContain('↓');
    });
  });

  describe('buildDivisionSolutionLines — fraction division micro-steps', () => {
    it('2/3 ÷ 4/5: full division cycle with reduction', () => {
      const analysis = analyzeLatex('2/3 ÷ 4/5=');
      expect(analysis.status).toBe('ok');
      const calculationSteps = getCalculationSteps(analysis);
      
      // Verify steps contain DIVIDE_FRACTIONS and DIVIDE
      const hasDivideFractions = calculationSteps.some(s => s.rule === 'DIVIDE_FRACTIONS');
      const hasDivide = calculationSteps.some(s => s.rule === 'DIVIDE');
      expect(hasDivideFractions).toBe(true);
      expect(hasDivide).toBe(true);
      
      const lines = buildDivisionSolutionLines(calculationSteps);
      expect(lines).not.toBeNull();
      expect(lines!.length).toBeGreaterThan(0);
      
      // Check for expected text lines
      expect(lines).toContain('Заменяем деление умножением на обратную дробь:');
      expect(lines).toContain('Умножаем числители и знаменатели:');
      expect(lines).toContain('Вычисляем числители и знаменатели:');
      expect(lines).toContain('Сокращаем дробь на 2:');
      
      // Check for LaTeX formulas
      expect(lines!.some(l => l.includes('\\frac{2}{3}\\times\\frac{5}{4}'))).toBe(true);
      expect(lines!.some(l => l.includes('\\frac{2\\times5}{3\\times4}'))).toBe(true);
      expect(lines!.some(l => l.includes('\\frac{10}{12}'))).toBe(true);
      expect(lines!.some(l => l.includes('\\cancel{10}') && l.includes('\\cancel{12}') && l.includes('\\frac{5}{6}'))).toBe(true);
      
      // All formulas should render through KaTeX
      for (const line of lines!) {
        if (!line.startsWith('$') || !line.endsWith('$')) continue;
        const latex = line.slice(1, -1);
        expect(
          () => katex.renderToString(latex, { throwOnError: true, displayMode: false }),
          `division latex must render: ${latex}`,
        ).not.toThrow();
      }
    });

    it('1/2 ÷ 3/4: division with reduction', () => {
      const analysis = analyzeLatex('1/2 ÷ 3/4=');
      expect(analysis.status).toBe('ok');
      const calculationSteps = getCalculationSteps(analysis);
      
      const lines = buildDivisionSolutionLines(calculationSteps);
      expect(lines).not.toBeNull();
      expect(lines!.length).toBeGreaterThan(0);
      
      expect(lines).toContain('Заменяем деление умножением на обратную дробь:');
      expect(lines).toContain('Умножаем числители и знаменатели:');
      expect(lines).toContain('Вычисляем числители и знаменатели:');
      // 1/2 ÷ 3/4 = 1/2 × 4/3 = 4/6 = 2/3
      expect(lines).toContain('Сокращаем дробь на 2:');
      
      // All formulas should render through KaTeX
      for (const line of lines!) {
        if (!line.startsWith('$') || !line.endsWith('$')) continue;
        const latex = line.slice(1, -1);
        expect(
          () => katex.renderToString(latex, { throwOnError: true, displayMode: false }),
          `division latex must render: ${latex}`,
        ).not.toThrow();
      }
    });

    it('returns null for non-division expressions', () => {
      const analysis = analyzeLatex('2/3 + 1/2=');
      const calculationSteps = getCalculationSteps(analysis);
      expect(buildDivisionSolutionLines(calculationSteps)).toBeNull();
    });

    it('returns null for empty steps', () => {
      expect(buildDivisionSolutionLines([])).toBeNull();
    });
  });

  describe('buildStepsExplanationText — division integration', () => {
    it('2/3 ÷ 4/5: uses division micro-steps in explanation', () => {
      const analysis = analyzeLatex('2/3 ÷ 4/5=');
      const text = buildStepsExplanationText([{ index: 1, analysis }]);
      expect(text).not.toBeNull();
      expect(text!).toContain('Заменяем деление умножением на обратную дробь:');
      expect(text!).toContain('Умножаем числители и знаменатели:');
      expect(text!).toContain('Вычисляем числители и знаменатели:');
      expect(text!).toContain('Сокращаем дробь на 2:');
      expect(text!).toContain('\\frac{2}{3}\\times\\frac{5}{4}');
      expect(text!).toContain('\\frac{2\\times5}{3\\times4}');
      expect(text!).toContain('\\frac{10}{12}');
      expect(text!).toContain('\\cancel{10}');
      expect(text!).toContain('\\cancel{12}');
      expect(text!).toContain('\\frac{5}{6}');
      expect(text!).not.toContain('↓');
    });

    it('1/2 ÷ 3/4: uses division micro-steps in explanation', () => {
      const analysis = analyzeLatex('1/2 ÷ 3/4=');
      const text = buildStepsExplanationText([{ index: 1, analysis }]);
      expect(text).not.toBeNull();
      expect(text!).toContain('Заменяем деление умножением на обратную дробь:');
      expect(text!).toContain('Умножаем числители и знаменатели:');
      expect(text!).toContain('Вычисляем числители и знаменатели:');
      expect(text!).toContain('Сокращаем дробь на 2:');
      expect(text!).not.toContain('↓');
    });
  });
});
