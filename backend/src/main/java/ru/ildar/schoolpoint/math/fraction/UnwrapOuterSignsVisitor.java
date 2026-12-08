package ru.ildar.schoolpoint.math.fraction;

import ru.ildar.schoolpoint.assessment.application.validation.expression.math.AstNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.UnaryNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.UnaryOperator;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.ParenthesesNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.FracNode;

/**
 * Visitor для unwrapOuterSigns (J1/K2).
 * 
 * <p>Рекурсивно снимает внешние UnaryNode(PLUS/MINUS) и ParenthesesNode.
 * FracNode — атомарный: не раскрывается (K2).
 * 
 * <p>Пары минусов: unaryMinusCount % 2 — итоговый внешний знак.
 */
public class UnwrapOuterSignsVisitor extends AstNodeVisitorImpl<UnwrapResult> {
    
    private int unaryMinusCount = 0;
    private boolean hasOuterPlus = false;
    private boolean hadParentheses = false;
    
    @Override
    public UnwrapResult visit(AstNode node) {
        // Сброс состояния на каждый новый вызов
        unaryMinusCount = 0;
        hasOuterPlus = false;
        hadParentheses = false;
        
        AstNode current = node;
        while (true) {
            if (current instanceof UnaryNode unary) {
                if (unary.getOperator() == UnaryOperator.MINUS) {
                    unaryMinusCount++;
                } else {
                    hasOuterPlus = true;
                }
                current = unary.getOperand();
                continue;
            }
            if (current instanceof ParenthesesNode paren) {
                hadParentheses = true;
                current = paren.getInner();
                continue;
            }
            // FracNode и любые другие типы — стоп (K2: FracNode атомарный)
            break;
        }
        
        SignInfo signInfo = new SignInfo(unaryMinusCount, hasOuterPlus, hadParentheses);
        return new UnwrapResult(current, signInfo);
    }
    
    @Override
    public UnwrapResult defaultResult() {
        // visit() обрабатывает все типы через while loop — defaultResult не должен вызываться
        throw new IllegalStateException("UnwrapOuterSignsVisitor.defaultResult() must not be called");
    }
    
    @Override
    public UnwrapResult visitUnknown(AstNode node) {
        // Неизвестный тип — не должен случаться для 10 типов AST
        return defaultResult();
    }
}
