package ru.ildar.schoolpoint.math.fraction;

import ru.ildar.schoolpoint.assessment.application.validation.expression.math.AstNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.NumberNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.UnaryNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.UnaryOperator;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.ParenthesesNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.FracNode;

/**
 * Visitor для проверки isSimpleOperand (J2/K2).
 * 
 * <p>Простой операнд = число (NumberNode) ИЛИ UnaryNode(PLUS/MINUS) над числом
 * ИЛИ ParenthesesNode над простым операндом.
 * НЕ содержит: бинарные операции, функции, FracNode, составные выражения.
 * 
 * <p>FracNode НЕ является простым операндом (составная форма).
 * <p>J2: -(12+4) — не простой операнд, так как операнд UnaryNode — BinaryNode.
 */
public class IsSimpleOperandVisitor extends AstNodeVisitorImpl<Boolean> {
    
    @Override
    public Boolean visit(AstNode node) {
        if (node == null) return false;
        return super.visit(node);
    }
    
    @Override
    public Boolean visitNumberNode(NumberNode node) {
        return true;
    }
    
    @Override
    public Boolean visitUnaryNode(UnaryNode node) {
        // J2: UnaryNode(PLUS/MINUS) над простым операндом — рекурсивно проверяем операнд
        if (node.getOperator() == UnaryOperator.PLUS || 
            node.getOperator() == UnaryOperator.MINUS) {
            return visit(node.getOperand());
        }
        return false;
    }
    
    @Override
    public Boolean visitParenthesesNode(ParenthesesNode node) {
        // Скобки над простым операндом
        return visit(node.getInner());
    }
    
    @Override
    public Boolean visitFracNode(FracNode node) {
        // FracNode — составная форма, не простой операнд
        return false;
    }
    
    @Override
    public Boolean visitChainNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.ChainNode node) {
        return false;
    }
    
    @Override
    public Boolean visitBinaryNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.BinaryNode node) {
        return false;
    }
    
    @Override
    public Boolean visitPowerNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.PowerNode node) {
        return false;
    }
    
    @Override
    public Boolean visitRootNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.RootNode node) {
        return false;
    }
    
    @Override
    public Boolean visitAbsNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.AbsNode node) {
        return false;
    }
    
    @Override
    public Boolean visitPercentNode(ru.ildar.schoolpoint.assessment.application.validation.expression.math.PercentNode node) {
        return false;
    }
    
    @Override
    public Boolean visitUnknown(AstNode node) {
        // Неизвестный тип — считаем не простым
        return false;
    }
    
    @Override
    public Boolean defaultResult() {
        return false;
    }
}
