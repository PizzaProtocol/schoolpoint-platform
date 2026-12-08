package ru.ildar.schoolpoint.assessment.application.verification.model;

import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionStudentErrorCode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.AstNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationErrorCode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Lexer;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Rational;

import java.util.Objects;

/**
 * Носитель одного выражения, каждый разбор и каждое вычисление которого выполнены
 * не более одного раза.
 *
 * <p>Состояния:
 * <ul>
 *   <li>{@link State#PARSED_EVALUATED} — разбор и вычисление успешны; есть AST и точное значение;</li>
 *   <li>{@link State#PARSED_NOT_EVALUABLE} — разбор успешен, вычисление завершилось
 *       математической ошибкой; AST есть, значения нет;</li>
 *   <li>{@link State#PARSE_FAILED} — выражение не разобрано; AST и значения нет;</li>
 *   <li>{@link State#TECHNICAL_FAILURE} — технический сбой; AST и значения нет;
 *       математический вердикт не выносится.</li>
 * </ul>
 *
 * <p>Инварианты: AST существует только при успешном разборе; точное значение существует
 * только при успешном вычислении; отсутствие AST или значения в остальных состояниях
 * не является ошибкой реализации; технический сбой не сохраняет ни AST, ни значение.
 */
public final class ParsedStep {

    public enum State {
        PARSED_EVALUATED,
        PARSED_NOT_EVALUABLE,
        PARSE_FAILED,
        TECHNICAL_FAILURE;

        public boolean isError() {
            return this == PARSE_FAILED || this == PARSED_NOT_EVALUABLE || this == TECHNICAL_FAILURE;
        }
    }

    private final String sourceExpression;
    private final String normalizedExpression;
    private final Lexer.Mode lexerMode;
    private final VerificationInputRole inputRole;
    private final State state;
    private final AstNode ast;
    private final Rational value;
    private final ExpressionStudentErrorCode studentErrorCode;
    private final VerificationInputErrorCode referenceErrorCode;
    private final EvaluationErrorCode evaluationErrorCode;
    private final String diagnosticInfo;

    private ParsedStep(
            String sourceExpression,
            String normalizedExpression,
            Lexer.Mode lexerMode,
            VerificationInputRole inputRole,
            State state,
            AstNode ast,
            Rational value,
            ExpressionStudentErrorCode studentErrorCode,
            VerificationInputErrorCode referenceErrorCode,
            EvaluationErrorCode evaluationErrorCode,
            String diagnosticInfo) {
        this.sourceExpression = Objects.requireNonNull(sourceExpression, "sourceExpression");
        this.normalizedExpression = Objects.requireNonNull(normalizedExpression, "normalizedExpression");
        this.lexerMode = Objects.requireNonNull(lexerMode, "lexerMode");
        this.inputRole = Objects.requireNonNull(inputRole, "inputRole");
        this.inputRole.requireCompatibleMode(this.lexerMode);
        this.state = Objects.requireNonNull(state, "state");
        this.ast = ast;
        this.value = value;
        this.studentErrorCode = studentErrorCode;
        this.referenceErrorCode = referenceErrorCode;
        this.evaluationErrorCode = evaluationErrorCode;
        this.diagnosticInfo = diagnosticInfo == null ? "" : diagnosticInfo;

        if (state == State.PARSED_EVALUATED && (ast == null || value == null)) {
            throw new IllegalStateException("PARSED_EVALUATED requires AST and value");
        }
        if (state == State.PARSED_NOT_EVALUABLE && (ast == null || value != null)) {
            throw new IllegalStateException("PARSED_NOT_EVALUABLE requires AST and no value");
        }
        if (state == State.PARSE_FAILED && (ast != null || value != null)) {
            throw new IllegalStateException("PARSE_FAILED requires no AST and no value");
        }
        if (state == State.TECHNICAL_FAILURE && (ast != null || value != null)) {
            throw new IllegalStateException("TECHNICAL_FAILURE requires no AST and no value");
        }
        if (state == State.PARSE_FAILED && inputRole.isStudentAnswer()
                && (studentErrorCode == null || referenceErrorCode != null)) {
            throw new IllegalStateException("Student PARSE_FAILED requires only studentErrorCode");
        }
        if (state == State.PARSE_FAILED && inputRole.isReference()
                && (studentErrorCode != null || referenceErrorCode == null)) {
            throw new IllegalStateException("Reference PARSE_FAILED requires only referenceErrorCode");
        }
    }

    public static ParsedStep parsedEvaluated(
            String sourceExpression,
            String normalizedExpression,
            Lexer.Mode lexerMode,
            VerificationInputRole inputRole,
            AstNode ast,
            Rational value) {
        return new ParsedStep(
                sourceExpression,
                normalizedExpression,
                lexerMode,
                Objects.requireNonNull(inputRole, "inputRole"),
                State.PARSED_EVALUATED,
                Objects.requireNonNull(ast, "ast"),
                Objects.requireNonNull(value, "value"),
                null,
                null,
                null,
                "");
    }

    public static ParsedStep parsedNotEvaluable(
            String sourceExpression,
            String normalizedExpression,
            Lexer.Mode lexerMode,
            VerificationInputRole inputRole,
            AstNode ast,
            EvaluationErrorCode errorCode,
            String diagnosticInfo) {
        return new ParsedStep(
                sourceExpression,
                normalizedExpression,
                lexerMode,
                Objects.requireNonNull(inputRole, "inputRole"),
                State.PARSED_NOT_EVALUABLE,
                Objects.requireNonNull(ast, "ast"),
                null,
                null,
                null,
                Objects.requireNonNull(errorCode, "errorCode"),
                diagnosticInfo);
    }

    public static ParsedStep studentParseFailed(
            String sourceExpression,
            String normalizedExpression,
            Lexer.Mode lexerMode,
            ExpressionStudentErrorCode errorCode,
            String diagnosticInfo) {
        return new ParsedStep(
                sourceExpression,
                normalizedExpression,
                lexerMode,
                VerificationInputRole.STUDENT_ANSWER,
                State.PARSE_FAILED,
                null,
                null,
                Objects.requireNonNull(errorCode, "errorCode"),
                null,
                null,
                diagnosticInfo);
    }

    public static ParsedStep referenceParseFailed(
            String sourceExpression,
            String normalizedExpression,
            Lexer.Mode lexerMode,
            VerificationInputRole inputRole,
            VerificationInputErrorCode errorCode,
            String diagnosticInfo) {
        Objects.requireNonNull(inputRole, "inputRole");
        if (!inputRole.isReference()) {
            throw new IllegalArgumentException("inputRole must be a reference role");
        }
        return new ParsedStep(
                sourceExpression,
                normalizedExpression,
                lexerMode,
                inputRole,
                State.PARSE_FAILED,
                null,
                null,
                null,
                Objects.requireNonNull(errorCode, "errorCode"),
                null,
                diagnosticInfo);
    }

    public static ParsedStep technicalFailure(
            String sourceExpression,
            String normalizedExpression,
            Lexer.Mode lexerMode,
            VerificationInputRole inputRole,
            EvaluationErrorCode errorCode,
            String diagnosticInfo) {
        return new ParsedStep(
                sourceExpression,
                normalizedExpression,
                lexerMode,
                Objects.requireNonNull(inputRole, "inputRole"),
                State.TECHNICAL_FAILURE,
                null,
                null,
                null,
                null,
                Objects.requireNonNull(errorCode, "errorCode"),
                diagnosticInfo);
    }

    public String getSourceExpression() {
        return sourceExpression;
    }

    public String getNormalizedExpression() {
        return normalizedExpression;
    }

    public Lexer.Mode getLexerMode() {
        return lexerMode;
    }

    public VerificationInputRole getInputRole() {
        return inputRole;
    }

    public State getState() {
        return state;
    }

    public AstNode getAst() {
        return ast;
    }

    public Rational getValue() {
        return value;
    }

    public ExpressionStudentErrorCode getStudentErrorCode() {
        return studentErrorCode;
    }

    public VerificationInputErrorCode getReferenceErrorCode() {
        return referenceErrorCode;
    }

    public EvaluationErrorCode getEvaluationErrorCode() {
        return evaluationErrorCode;
    }

    public String getDiagnosticInfo() {
        return diagnosticInfo;
    }

    public boolean hasAst() {
        return ast != null;
    }

    public boolean hasValue() {
        return value != null;
    }

    public boolean isTechnicalFailure() {
        return state == State.TECHNICAL_FAILURE;
    }
}
