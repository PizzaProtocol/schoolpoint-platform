package ru.ildar.schoolpoint.math.fraction;

import ru.ildar.schoolpoint.assessment.application.validation.expression.math.AstNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.NodeType;

/**
 * Базовая реализация AstNodeVisitor через instanceof/switch.
 * Конкретные visitor'ы наследуются и переопределяют нужные методы.
 * 
 * <p>F2: visitUnknown сделан abstract — забыть переопределить станет невозможно.
 * FindFractionsVisitor уже переопределяет — продолжит работать.
 * 
 * @param <R> Тип результата
 */
public abstract class AstNodeVisitorImpl<R> implements AstNodeVisitor<R> {
    
    @Override
    public R visit(AstNode node) {
        if (node == null) {
            return defaultResult();
        }
        
        return switch (node.getType()) {
            case NUMBER -> visitNumberNode((ru.ildar.schoolpoint.assessment.application.validation.expression.math.NumberNode) node);
            case FRACTION -> visitFracNode((ru.ildar.schoolpoint.assessment.application.validation.expression.math.FracNode) node);
            case CHAIN -> visitChainNode((ru.ildar.schoolpoint.assessment.application.validation.expression.math.ChainNode) node);
            case BINARY -> visitBinaryNode((ru.ildar.schoolpoint.assessment.application.validation.expression.math.BinaryNode) node);
            case UNARY -> visitUnaryNode((ru.ildar.schoolpoint.assessment.application.validation.expression.math.UnaryNode) node);
            case PARENTHESES -> visitParenthesesNode((ru.ildar.schoolpoint.assessment.application.validation.expression.math.ParenthesesNode) node);
            case POWER -> visitPowerNode((ru.ildar.schoolpoint.assessment.application.validation.expression.math.PowerNode) node);
            case ROOT -> visitRootNode((ru.ildar.schoolpoint.assessment.application.validation.expression.math.RootNode) node);
            case ABS -> visitAbsNode((ru.ildar.schoolpoint.assessment.application.validation.expression.math.AbsNode) node);
            case PERCENT -> visitPercentNode((ru.ildar.schoolpoint.assessment.application.validation.expression.math.PercentNode) node);
            case IMPLICIT_MULTIPLY -> visitImplicitMultiply(node);
            default -> visitUnknown(node);
        };
    }
    
    // Default implementations — подклассы переопределяют нужные
    
    @Override
    public R visitNumberNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.NumberNode node) {
        return defaultResult();
    }
    
    @Override
    public R visitFracNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.FracNode node) {
        return defaultResult();
    }
    
    @Override
    public R visitChainNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.ChainNode node) {
        return defaultResult();
    }
    
    @Override
    public R visitBinaryNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.BinaryNode node) {
        return defaultResult();
    }
    
    @Override
    public R visitUnaryNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.UnaryNode node) {
        return defaultResult();
    }
    
    @Override
    public R visitParenthesesNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.ParenthesesNode node) {
        return defaultResult();
    }
    
    @Override
    public R visitPowerNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.PowerNode node) {
        return defaultResult();
    }
    
    @Override
    public R visitRootNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.RootNode node) {
        return defaultResult();
    }
    
    @Override
    public R visitAbsNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.AbsNode node) {
        return defaultResult();
    }
    
    @Override
    public R visitPercentNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.PercentNode node) {
        return defaultResult();
    }
    
    @Override
    public R visitImplicitMultiply(AstNode node) {
        return defaultResult();
    }
    
    @Override
    public abstract R visitUnknown(AstNode node);
}
