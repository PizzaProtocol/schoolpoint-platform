import type { MathNode } from './mathAst';
import type { Rational } from './evaluator';
import {
  buildCalculationSteps,
  describeFractionAddSub,
  evaluateNode,
  legacyToCore,
  toSafeNumbers,
  type CalculationRule,
  type CalculationStep,
} from '../math-engine';

export type EvaluationPhase =
  | 'input'
  | 'first_step'
  | 'reduced_fraction'
  | 'mixed_number'
  | 'integer'
  | 'final';

export interface StepRepresentation {
  latex: string;
  phase: EvaluationPhase;
  rational?: Rational;
  description?: string;
  /** Structural engine rule (present for engine-built steps). Lets the
   *  explanation generator address micro-steps (`COMMON_DENOMINATOR`,
   *  `ADD_FRACTIONS`, …) without matching display strings. */
  rule?: CalculationRule;
}

/**
 * Pedagogical values for the classic school add/subtract-fractions
 * algorithm (common denominator, additional multipliers, scaled
 * numerators), converted to safe numbers at the legacy boundary.
 * Present only for binary fraction add/subtract; every other shape keeps
 * the generic explanation path.
 */
export interface FractionAddSubDetail {
  /** True for `+`, false for `−`. */
  isAdd: boolean;
  /** Operand numerators (`2` and `1` — the annotation lives inside them). */
  leftNum: number;
  rightNum: number;
  /** Operand denominators (`3` and `2` for НОЗ display). */
  leftDen: number;
  rightDen: number;
  common: number;
  leftMult: number;
  rightMult: number;
  leftProduct: number;
  rightProduct: number;
}

export interface EvaluationState {
  originalLatex: string;
  originalAst: MathNode;
  currentStep: number;
  maxSteps: number;
  steps: StepRepresentation[];
  currentPhase: EvaluationPhase;
  finalRational: Rational;
  fractionAddSub?: FractionAddSubDetail;
}

/**
 * Structured rule → legacy display phase. The structured
 * {@link CalculationStep} sequence comes from the framework-agnostic core
 * Step Engine; this mapping only preserves the established UI contract
 * (`first_step` carries no rational, exactly like before).
 */
function ruleToPhase(rule: CalculationRule, isSingleInteger: boolean): EvaluationPhase {
  if (isSingleInteger) return 'integer';
  switch (rule) {
    case 'ADD_NUMERATORS':
    case 'SUBTRACT_NUMERATORS':
    case 'COMMON_DENOMINATOR':
    case 'MULTIPLY_FRACTIONS':
    case 'DIVIDE_FRACTIONS':
    case 'WRITE_AS_FRACTION':
      return 'first_step';
    case 'EXTRACT_WHOLE_PART':
      return 'mixed_number';
    case 'CONVERT_TO_MIXED_NUMBER':
      return 'mixed_number';
    case 'CONVERT_TO_INTEGER':
      return 'integer';
    default:
      return 'reduced_fraction';
  }
}

function hasStepDescription(rule: CalculationRule, phase: EvaluationPhase): boolean {
  if (phase === 'first_step') return true;
  return rule === 'REDUCE_FRACTION' ||
    rule === 'CONVERT_TO_INTEGER' ||
    rule === 'CONVERT_TO_MIXED_NUMBER' ||
    rule === 'EXTRACT_WHOLE_PART';
}

function toLegacyStep(step: CalculationStep, isSingleInteger: boolean): StepRepresentation {
  const phase = ruleToPhase(step.rule, isSingleInteger);
  let rational: Rational | undefined;
  if (phase !== 'first_step') {
    const evaluated = evaluateNode(step.after);
    if (evaluated.ok) rational = toSafeNumbers(evaluated.value) ?? undefined;
  }
  return {
    latex: step.latex,
    phase,
    rational,
    description: hasStepDescription(step.rule, phase) ? step.explanation.title : undefined,
    rule: step.rule,
  };
}

/**
 * Engine-exact fraction detail → safe numbers at the legacy boundary.
 * Returns `undefined` when any value exceeds the safe-integer range
 * (precision would be lost) — the caller then keeps the generic
 * explanation path.
 */
function toFractionDetail(coreAst: Parameters<typeof describeFractionAddSub>[0]): FractionAddSubDetail | undefined {
  const detail = describeFractionAddSub(coreAst);
  if (detail == null) return undefined;
  const nums = [detail.leftNum, detail.rightNum, detail.leftDen, detail.rightDen, detail.common, detail.leftMult, detail.rightMult, detail.leftProduct, detail.rightProduct].map(Number);
  if (!nums.every(Number.isSafeInteger)) return undefined;
  const [leftNum, rightNum, leftDen, rightDen, common, leftMult, rightMult, leftProduct, rightProduct] = nums as [number, number, number, number, number, number, number, number, number];
  return {
    isAdd: detail.isAdd,
    leftNum,
    rightNum,
    leftDen,
    rightDen,
    common,
    leftMult,
    rightMult,
    leftProduct,
    rightProduct,
  };
}

export function createEvaluationState(latex: string, ast: MathNode): EvaluationState {
  const coreAst = legacyToCore(ast);
  const evaluated = evaluateNode(coreAst);
  if (!evaluated.ok) {
    throw new Error(`Cannot create evaluation state: ${evaluated.error.message}`);
  }
  const finalSafe = toSafeNumbers(evaluated.value);
  if (finalSafe == null) {
    throw new Error('Cannot create evaluation state: result exceeds safe-integer range');
  }
  const coreSteps = buildCalculationSteps(coreAst);
  const singleInteger =
    coreSteps.length === 1 &&
    (() => {
      const only = evaluateNode(coreSteps[0]!.after);
      return only.ok && only.value.d === 1n;
    })();
  const steps = coreSteps.map((step) => toLegacyStep(step, singleInteger));

  return {
    originalLatex: latex,
    originalAst: ast,
    currentStep: -1,
    maxSteps: steps.length,
    steps,
    currentPhase: 'input',
    finalRational: finalSafe,
    fractionAddSub: toFractionDetail(coreAst),
  };
}

export function advanceStep(state: EvaluationState): EvaluationState {
  if (state.currentStep >= state.maxSteps - 1) {
    return state;
  }
  const nextStep = state.currentStep + 1;
  return {
    ...state,
    currentStep: nextStep,
    currentPhase: state.steps[nextStep].phase,
  };
}

export function resetEvaluation(state: EvaluationState): EvaluationState {
  return {
    ...state,
    currentStep: -1,
    currentPhase: 'input',
  };
}

export function getCurrentStep(state: EvaluationState): StepRepresentation | null {
  if (state.currentStep < 0 || state.currentStep >= state.steps.length) {
    return null;
  }
  return state.steps[state.currentStep];
}

export function isAtFinalStep(state: EvaluationState): boolean {
  return state.currentStep >= state.maxSteps - 1;
}

export function getStepDisplayLatex(state: EvaluationState): string | null {
  const step = getCurrentStep(state);
  if (!step) return null;
  return step.latex;
}

export function getStepRational(state: EvaluationState): Rational | null {
  const step = getCurrentStep(state);
  if (!step || !step.rational) return null;
  return step.rational;
}

export function getStepPhase(state: EvaluationState): EvaluationPhase {
  return state.currentPhase;
}

export function getFinalRational(state: EvaluationState): Rational {
  return state.finalRational;
}
