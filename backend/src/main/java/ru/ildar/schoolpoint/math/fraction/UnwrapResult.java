package ru.ildar.schoolpoint.math.fraction;

import ru.ildar.schoolpoint.assessment.application.validation.expression.math.AstNode;
import java.util.Objects;

/**
 * Результат unwrapOuterSigns (J1).
 * Содержит внутренний узел после снятия внешних UnaryNode/PARENTHESES
 * и накопленную SignInfo для Extractor.
 */
public record UnwrapResult(
    AstNode innerNode,
    SignInfo signInfo
) {
    public UnwrapResult {
        Objects.requireNonNull(innerNode, "innerNode must not be null");
        Objects.requireNonNull(signInfo, "signInfo must not be null");
    }
}
