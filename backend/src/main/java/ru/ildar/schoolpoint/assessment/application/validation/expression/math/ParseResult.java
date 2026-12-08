package ru.ildar.schoolpoint.assessment.application.validation.expression.math;

/**
 * Результат парсинга выражения.
 */
public final class ParseResult {

    private final AstNode ast;
    private final Parser.ParserException error;

    private ParseResult(AstNode ast, Parser.ParserException error) {
        this.ast = ast;
        this.error = error;
    }

    public static ParseResult success(AstNode ast) {
        return new ParseResult(ast, null);
    }

    public static ParseResult failure(Parser.ParserException error) {
        return new ParseResult(null, error);
    }

    public boolean isSuccess() {
        return error == null;
    }

    public AstNode getAst() {
        if (!isSuccess()) {
            throw new IllegalStateException("ParseResult is not successful");
        }
        return ast;
    }

    public Parser.ParserException getError() {
        if (isSuccess()) {
            throw new IllegalStateException("ParseResult is not a failure");
        }
        return error;
    }
}
