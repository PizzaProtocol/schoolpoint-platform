package ru.ildar.schoolpoint.assessment.application.validation.expression.math;

/**
 * Оператор в цепочке умножения и деления.
 *
 * <p>Хранит нормализованный тип оператора ({@link BinaryOperator}) и
 * исходный символ из исходного выражения ({@code *}, {@code ×},
 * {@code /}, {@code ÷}).
 *
 * <p>Валидация гарантирует соответствие нормализованного типа исходному
 * символу:
 * <ul>
 *   <li>{@link BinaryOperator#MULTIPLY} допускает только {@code *} и {@code ×}.</li>
 *   <li>{@link BinaryOperator#DIVIDE} допускает только {@code /} и {@code ÷}.</li>
 *   <li>Остальные операторы ({@code PLUS}, {@code MINUS}) недопустимы.</li>
 * </ul>
 *
 * <p>Не вводит математической семантики — только фиксирует синтаксическую
 * информацию для будущего решения PO по F-04.
 */
public record ChainOperator(
        BinaryOperator operator,
        String originalSymbol
) {
    public ChainOperator {
        if (operator == null) {
            throw new NullPointerException("operator must not be null");
        }
        if (originalSymbol == null || originalSymbol.isBlank()) {
            throw new IllegalArgumentException("originalSymbol must not be blank");
        }

        // Проверка соответствия типа оператора исходному символу
        switch (operator) {
            case MULTIPLY -> {
                if (!"*".equals(originalSymbol) && !"×".equals(originalSymbol)) {
                    throw new IllegalArgumentException(
                            "MULTIPLY operator must use '*' or '×', but was: '" + originalSymbol + "'");
                }
            }
            case DIVIDE -> {
                if (!"/".equals(originalSymbol) && !"÷".equals(originalSymbol)) {
                    throw new IllegalArgumentException(
                            "DIVIDE operator must use '/' or '÷', but was: '" + originalSymbol + "'");
                }
            }
            case PLUS, MINUS -> {
                throw new IllegalArgumentException(
                        "Operator " + operator + " is not allowed in a multiplication/division chain");
            }
        }
    }
}
