package ru.ildar.schoolpoint.assessment.application.verification;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionStudentErrorCode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ResourceGuard;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.AstNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationErrorCode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationException;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Evaluator;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Lexer;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Parser;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Rational;
import ru.ildar.schoolpoint.assessment.application.verification.model.ParsedStep;
import ru.ildar.schoolpoint.assessment.application.verification.model.VerificationInputErrorCode;
import ru.ildar.schoolpoint.assessment.application.verification.model.VerificationInputRole;

import java.util.List;
import java.util.Objects;

/**
 * Нормализация одного выражения с однократным разбором и однократным вычислением.
 *
 * <p>Использует существующие {@link Lexer}, {@link Parser}, {@link Evaluator},
 * {@link Rational} и {@link ResourceGuard}. Собственный AST, парсер или арифметика
 * не создаются.
 */
@Component
public final class StepNormalizer {

    /**
     * Нормализует шаг ученика по расширенной грамматике L_ext.
     */
    public ParsedStep normalizeStudentStep(String expression) {
        return normalize(expression, Lexer.Mode.L_EXT, VerificationInputRole.STUDENT_ANSWER);
    }

    /**
     * Нормализует correctAnswer задания по грамматике L_v1.
     */
    public ParsedStep normalizeCorrectAnswer(String expression) {
        return normalize(expression, Lexer.Mode.L_V1, VerificationInputRole.CORRECT_ANSWER);
    }

    /**
     * Нормализует семантическое выражение задачи (SPE) по грамматике L_v1.
     */
    public ParsedStep normalizeProblemExpression(String expression) {
        return normalize(expression, Lexer.Mode.L_V1, VerificationInputRole.PROBLEM_EXPRESSION);
    }

    /**
     * Разбирает и вычисляет выражение один раз, сохраняя результат в {@link ParsedStep}.
     */
    public ParsedStep normalize(String expression, Lexer.Mode mode, VerificationInputRole inputRole) {
        requireCompatibleModeAndRole(mode, inputRole);
        Objects.requireNonNull(expression, "expression");

        String normalizedExpression = expression.trim();
        if (normalizedExpression.isEmpty()) {
            if (inputRole.isStudentAnswer()) {
                return ParsedStep.studentParseFailed(
                        expression,
                        normalizedExpression,
                        mode,
                        ExpressionStudentErrorCode.EMPTY_ANSWER,
                        "Expression is empty");
            }
            if (!inputRole.isReference()) {
                throw new IllegalArgumentException("Unsupported input role: " + inputRole);
            }
            return ParsedStep.referenceParseFailed(
                    expression,
                    normalizedExpression,
                    mode,
                    inputRole,
                    referenceErrorCode(inputRole),
                    "Expression is empty");
        }

        List<ru.ildar.schoolpoint.assessment.application.validation.expression.math.Token> tokens;
        try {
            tokens = new Lexer(normalizedExpression, mode).tokenize();
        } catch (Lexer.LexerException e) {
            return parseFailure(expression, normalizedExpression, mode, inputRole, e.getErrorCode(), e.getMessage());
        }

        AstNode ast;
        try {
            ast = new Parser(tokens).parse();
        } catch (Parser.ParserException e) {
            return parseFailure(expression, normalizedExpression, mode, inputRole, e.getErrorCode(), e.getMessage());
        }

        ResourceGuard guard = new ResourceGuard();
        Rational value;
        try {
            value = Evaluator.evaluate(ast, guard);
        } catch (EvaluationException e) {
            EvaluationErrorCode errorCode = e.getErrorCode();
            if (isTechnical(errorCode)) {
                return ParsedStep.technicalFailure(
                        expression,
                        normalizedExpression,
                        mode,
                        inputRole,
                        errorCode,
                        e.getMessage());
            }
            return ParsedStep.parsedNotEvaluable(
                    expression,
                    normalizedExpression,
                    mode,
                    inputRole,
                    ast,
                    errorCode,
                    e.getMessage());
        } catch (ResourceGuard.ResourceExhaustedException e) {
            return ParsedStep.technicalFailure(
                    expression,
                    normalizedExpression,
                    mode,
                    inputRole,
                    EvaluationErrorCode.BUDGET_EXHAUSTED,
                    e.getMessage());
        }

        return ParsedStep.parsedEvaluated(
                expression,
                normalizedExpression,
                mode,
                inputRole,
                ast,
                value);
    }

    private static ParsedStep parseFailure(
            String sourceExpression,
            String normalizedExpression,
            Lexer.Mode mode,
            VerificationInputRole inputRole,
            ExpressionStudentErrorCode studentErrorCode,
            String diagnosticInfo) {
        if (inputRole.isStudentAnswer()) {
            return ParsedStep.studentParseFailed(
                    sourceExpression,
                    normalizedExpression,
                    mode,
                    studentErrorCode,
                    diagnosticInfo);
        }
        if (!inputRole.isReference()) {
            throw new IllegalArgumentException("Unsupported input role: " + inputRole);
        }
        return ParsedStep.referenceParseFailed(
                sourceExpression,
                normalizedExpression,
                mode,
                inputRole,
                referenceErrorCode(inputRole),
                diagnosticInfo);
    }

    private static VerificationInputErrorCode referenceErrorCode(VerificationInputRole inputRole) {
        return switch (inputRole) {
            case CORRECT_ANSWER -> VerificationInputErrorCode.REFERENCE_NOT_EVALUABLE;
            case PROBLEM_EXPRESSION -> VerificationInputErrorCode.PROBLEM_PARSE_ERROR;
            default -> throw new IllegalArgumentException("Not a reference role: " + inputRole);
        };
    }

    private static void requireCompatibleModeAndRole(Lexer.Mode mode, VerificationInputRole inputRole) {
        if (inputRole == null) {
            throw new IllegalArgumentException("inputRole must not be null");
        }
        inputRole.requireCompatibleMode(mode);
    }

    private static boolean isTechnical(EvaluationErrorCode errorCode) {
        return errorCode == EvaluationErrorCode.BUDGET_EXHAUSTED
                || errorCode == EvaluationErrorCode.RESULT_BITS_EXCEEDED
                || errorCode == EvaluationErrorCode.TEMP_BITS_EXCEEDED;
    }
}
