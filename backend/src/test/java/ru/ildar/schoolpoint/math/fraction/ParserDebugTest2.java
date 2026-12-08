package ru.ildar.schoolpoint.math.fraction;

import ru.ildar.schoolpoint.assessment.application.validation.expression.math.*;
import org.junit.jupiter.api.Test;

class ParserDebugTest2 {
    
    @Test
    void debugParse2() throws Exception {
        String[] inputs = {
            "-12/10", 
            "-(12/10)", 
            "(-12)/10", 
            "12/(-10)",
            "(-12)/(-10)",
            "+12/10"
        };
        for (String input : inputs) {
            Lexer lexer = new Lexer(input, Lexer.Mode.L_EXT);
            Parser parser = new Parser(lexer.tokenize());
            AstNode node = parser.parse();
            System.out.println("Input: " + input);
            System.out.println("  AST: " + node.getClass().getSimpleName());
            if (node instanceof ChainNode chain) {
                System.out.println("  Operands: " + chain.getOperands().size() + ", Operators: " + chain.getOperators().size());
            } else if (node instanceof UnaryNode unary) {
                System.out.println("  Operator: " + unary.getOperator());
                System.out.println("  Operand: " + unary.getOperand().getClass().getSimpleName());
            }
        }
    }
}
