package ru.ildar.schoolpoint.math.fraction;

import ru.ildar.schoolpoint.assessment.application.validation.expression.math.AstNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.NodeType;

import java.util.logging.Logger;

/**
 * Visitor для обхода AST узлов (J1/J2).
 * 
 * <p>Реализован через instanceof/switch — иерархия AstNode не sealed,
 * compile-time полнота недоступна. Компенсируется тестом на полноту.
 * 
 * <p>D4: явный fallback для неизвестного типа — visitUnknown возвращает
 * явный результат «не анализируется» (Optional.empty() / специальный маркер),
 * а не null + продолжение. Диагностика — обязательна.
 * 
 * @param <R> Тип результата
 */
public interface AstNodeVisitor<R> {
    
    /**
     * Посещает узел, диспетчеризуя по типу.
     * Реализация должна вызывать соответствующий visit* метод.
     */
    R visit(AstNode node);
    
    // === 10 типов AST (L_v1 + L_ext) ===
    
    R visitNumberNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.NumberNode node);
    R visitFracNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.FracNode node);
    R visitChainNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.ChainNode node);
    R visitBinaryNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.BinaryNode node);
    R visitUnaryNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.UnaryNode node);
    R visitParenthesesNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.ParenthesesNode node);
    R visitPowerNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.PowerNode node);
    R visitRootNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.RootNode node);
    R visitAbsNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.AbsNode node);
    R visitPercentNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.PercentNode node);
    
    /**
     * D4: Fallback для неизвестного типа узла.
     * Вызывается если тип не из 11 известных (включая IMPLICIT_MULTIPLY).
     * Должен вернуть явный результат «не анализируется», не молча продолжать.
     */
    R visitUnknown(AstNode node);
    
    /**
     * Обработка IMPLICIT_MULTIPLY — известный тип узла (11-й тип).
     * По умолчанию делегирует к defaultResult().
     * Подклассы могут переопределить для специфической логики.
     */
    default R visitImplicitMultiply(AstNode node) {
        return defaultResult();
    }
    
    /**
     * Результат по умолчанию для известных типов, не переопределённых в этом visitor'е.
     * Для неизвестных типов используется visitUnknown.
     * Обычно пустой Optional, null или false.
     */
    R defaultResult();
}
