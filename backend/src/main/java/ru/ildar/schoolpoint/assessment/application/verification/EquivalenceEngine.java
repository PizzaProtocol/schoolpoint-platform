package ru.ildar.schoolpoint.assessment.application.verification;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ResourceGuard;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationErrorCode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Rational;
import ru.ildar.schoolpoint.assessment.application.verification.model.ParsedStep;

import java.math.BigInteger;
import java.util.Objects;

/**
 * Engine for checking mathematical equivalence between two pre-parsed and evaluated steps.
 *
 * <p>Compares exact rational values using cross-multiplication and charges operation cost
 * against a single {@link ResourceGuard} supplied by the caller. Does not perform lexing,
 * parsing, evaluation, or pedagogical transition validation.
 */
@Component
public final class EquivalenceEngine {

    /**
     * Result status of an equivalence check under Stage 6.5.1.
     */
    public enum EquivalenceResult {
        /** Expressions evaluate to equal exact rational values. */
        EQUAL,
        /** Expressions evaluate to distinct exact rational values. */
        NOT_EQUAL,
        /** At least one expression is not mathematically evaluable. */
        NOT_EVALUABLE,
        /** Computation or bit-limit budget was exhausted. */
        BUDGET_EXHAUSTED,
        /** Technical failure unrelated to budget exhaustion. */
        TECHNICAL_FAILURE
    }

    /**
     * Checks mathematical equivalence of two {@link ParsedStep} instances using a single
     * caller-provided {@link ResourceGuard}.
     *
     * @param a     first parsed step
     * @param b     second parsed step
     * @param guard shared resource guard for the entire equivalence check
     * @return equivalence check result
     */
    public EquivalenceResult check(ParsedStep a, ParsedStep b, ResourceGuard guard) {
        Objects.requireNonNull(a, "a");
        Objects.requireNonNull(b, "b");
        Objects.requireNonNull(guard, "guard");

        try {
            if (hasBudgetExhaustion(a) || hasBudgetExhaustion(b)) {
                return EquivalenceResult.BUDGET_EXHAUSTED;
            }

            if (a.getState() == ParsedStep.State.TECHNICAL_FAILURE
                    || b.getState() == ParsedStep.State.TECHNICAL_FAILURE) {
                return EquivalenceResult.TECHNICAL_FAILURE;
            }

            if (a.getState() != ParsedStep.State.PARSED_EVALUATED
                    || b.getState() != ParsedStep.State.PARSED_EVALUATED) {
                return EquivalenceResult.NOT_EVALUABLE;
            }

            Rational firstValue = a.getValue();
            Rational secondValue = b.getValue();
            if (firstValue == null || secondValue == null) {
                throw new IllegalStateException("PARSED_EVALUATED must contain an evaluated Rational value");
            }

            boolean equal = compareByCrossMultiplication(firstValue, secondValue, guard);
            return equal ? EquivalenceResult.EQUAL : EquivalenceResult.NOT_EQUAL;
        } catch (ResourceGuard.ResourceExhaustedException e) {
            return EquivalenceResult.BUDGET_EXHAUSTED;
        }
    }

    // ==================== Internal Implementation ====================

    private static boolean compareByCrossMultiplication(Rational first, Rational second, ResourceGuard guard) {
        BigInteger n1 = first.getNumerator();
        BigInteger d1 = first.getDenominator();
        BigInteger n2 = second.getNumerator();
        BigInteger d2 = second.getDenominator();

        long cost = computeCEqBig(n1, d1, n2, d2);
        guard.consume(cost);

        BigInteger leftCross = n1.multiply(d2);
        BigInteger rightCross = n2.multiply(d1);
        return leftCross.equals(rightCross);
    }

    /**
     * Computes {@code C_EQ_BIG} from {@code maxBits} across the four rational operands.
     */
    private static long computeCEqBig(
            BigInteger n1,
            BigInteger d1,
            BigInteger n2,
            BigInteger d2) {
        int maxBits = maxOperandBitLength(n1, d1, n2, d2);
        long quotient = maxBits / 64L;
        long remainderAdjustment = (maxBits % 64) == 0 ? 0L : 1L;
        return 1L + quotient + remainderAdjustment;
    }

    private static int maxOperandBitLength(
            BigInteger n1,
            BigInteger d1,
            BigInteger n2,
            BigInteger d2) {
        int max = 0;
        if (n1 != null) {
            max = Math.max(max, n1.abs().bitLength());
        }
        if (d1 != null) {
            max = Math.max(max, d1.abs().bitLength());
        }
        if (n2 != null) {
            max = Math.max(max, n2.abs().bitLength());
        }
        if (d2 != null) {
            max = Math.max(max, d2.abs().bitLength());
        }
        return max;
    }

    private static boolean hasBudgetExhaustion(ParsedStep step) {
        return isBudgetExhaustion(step.getEvaluationErrorCode());
    }

    /**
     * Является ли код ошибки вычисления исчерпанием бюджета/лимитов бит.
     *
     * <p>Пакетный уровень доступа: используется {@link TransitionValidator}
     * для выбора диагностики технического сбоя шага.
     */
    static boolean isBudgetExhaustion(EvaluationErrorCode errorCode) {
        return errorCode == EvaluationErrorCode.BUDGET_EXHAUSTED
                || errorCode == EvaluationErrorCode.RESULT_BITS_EXCEEDED
                || errorCode == EvaluationErrorCode.TEMP_BITS_EXCEEDED;
    }
}