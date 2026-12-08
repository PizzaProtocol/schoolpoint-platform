package ru.ildar.schoolpoint.assessment.application.validation.expression.math;

/**
 * Базовый интерфейс узла AST.
 *
 * <p>Все узлы AST неизменяемы и не содержат вычислительной логики.
 * Вычисления выполняются в Evaluator.
 */
public interface AstNode {

    /**
     * Тип узла для диагностики и отладки.
     */
    NodeType getType();

    /**
     * Глубина поддерева (максимальная длина пути от этого узла до листа).
     * Используется для проверки ограничения MAX_AST_DEPTH = 64.
     */
    int getDepth();
}
