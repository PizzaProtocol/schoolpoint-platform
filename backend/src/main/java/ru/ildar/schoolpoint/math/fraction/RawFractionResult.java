package ru.ildar.schoolpoint.math.fraction;
import java.util.Optional;

import ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationErrorCode;

/**
 * Результат построения RawFraction (F1).
 * 
 * <p>Заменяет возврат null — содержит либо успешно построенный RawFraction,
 * либо EvaluationErrorCode причины отказа.
 * 
 * <p>F1: buildRawFraction возвращает результат с причиной, никакого повторного
 * Evaluator.evaluate в detectErrorCode. tryExtract использует эту причину напрямую.
 */
public sealed interface RawFractionResult permits RawFractionResult.Success, RawFractionResult.Failure {
    
    static RawFractionResult success(RawFraction rawFraction) {
        return new Success(rawFraction);
    }
    
    static RawFractionResult failure(EvaluationErrorCode errorCode) {
        return new Failure(errorCode);
    }
    
    boolean isSuccess();
    
    Optional<RawFraction> getRawFraction();
    
    Optional<EvaluationErrorCode> getErrorCode();
    
    record Success(RawFraction rawFraction) implements RawFractionResult {
        public Success { 
            if (rawFraction == null) throw new IllegalArgumentException("rawFraction must not be null");
        }
        @Override public boolean isSuccess() { return true; }
        @Override public Optional<RawFraction> getRawFraction() { return Optional.of(rawFraction); }
        @Override public Optional<EvaluationErrorCode> getErrorCode() { return Optional.empty(); }
    }
    
    record Failure(EvaluationErrorCode errorCode) implements RawFractionResult {
        public Failure { 
            if (errorCode == null) throw new IllegalArgumentException("errorCode must not be null");
        }
        @Override public boolean isSuccess() { return false; }
        @Override public Optional<RawFraction> getRawFraction() { return Optional.empty(); }
        @Override public Optional<EvaluationErrorCode> getErrorCode() { return Optional.of(errorCode); }
    }
}
