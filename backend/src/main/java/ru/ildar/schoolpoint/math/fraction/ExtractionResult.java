package ru.ildar.schoolpoint.math.fraction;

import ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationErrorCode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.AstNode;

import java.util.Optional;

/**
 * Результат попытки извлечения дроби (D5).
 * 
 * <p>Заменяет голый Optional — содержит причину отказа для COMPOUND.
 * 
 * <p>D5: tryExtract возвращает причину (status + extracted или errorCode),
 * а не просто Optional.empty().
 * 
 * <p>Для SIMPLE при ошибке: status = FAILED, extracted = empty.
 * Для COMPOUND при ошибке: status = FAILED, errorCode заполнен (BUDGET_EXHAUSTED, DIVISION_BY_ZERO и т.д.)
 */
public sealed interface ExtractionResult permits ExtractionResult.Success, ExtractionResult.Failed {
    
    static ExtractionResult success(ExtractedFraction extracted) {
        return new Success(extracted);
    }
    
    static ExtractionResult failed(EvaluationErrorCode errorCode, AstNode sourceNode) {
        return new Failed(errorCode, sourceNode);
    }
    
    static ExtractionResult failedSimple(AstNode sourceNode) {
        return new Failed(null, sourceNode);
    }
    
    boolean isSuccess();
    
    Optional<ExtractedFraction> getExtracted();
    
    Optional<EvaluationErrorCode> getErrorCode();
    
    AstNode getSourceNode();
    
    record Success(ExtractedFraction extracted) implements ExtractionResult {
        public Success { 
            if (extracted == null) throw new IllegalArgumentException("extracted must not be null");
        }
        @Override public boolean isSuccess() { return true; }
        @Override public Optional<ExtractedFraction> getExtracted() { return Optional.of(extracted); }
        @Override public Optional<EvaluationErrorCode> getErrorCode() { return Optional.empty(); }
        @Override public AstNode getSourceNode() { return extracted.divisionNode(); }
    }
    
    record Failed(EvaluationErrorCode errorCode, AstNode sourceNode) implements ExtractionResult {
        @Override public boolean isSuccess() { return false; }
        @Override public Optional<ExtractedFraction> getExtracted() { return Optional.empty(); }
        @Override public Optional<EvaluationErrorCode> getErrorCode() { return Optional.ofNullable(errorCode); }
        @Override public AstNode getSourceNode() { return sourceNode; }
    }
}
