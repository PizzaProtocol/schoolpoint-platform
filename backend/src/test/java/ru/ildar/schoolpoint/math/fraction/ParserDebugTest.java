package ru.ildar.schoolpoint.math.fraction;

import ru.ildar.schoolpoint.assessment.application.validation.expression.math.*;
import org.junit.jupiter.api.Test;

class ParserDebugTest {
    
    @Test
    void debugParse() throws Exception {
        String[] inputs = {
            "12/10", 
            "12/10/2", 
            "(12)/10", 
            "12/(10)",
            "\\frac{12}{10}",
            "12÷10",
            "12×10",
            "12*10"
        };
        for (String input : inputs) {
            Lexer lexer = new Lexer(input, Lexer.Mode.L_EXT);
            Parser parser = new Parser(lexer.tokenize());
            AstNode ast = parser.parse();
            System.out.println("Input: " + input);
            System.out.println("  AST: " + ast.getClass().getSimpleName());
            if (ast instanceof ChainNode chain) {
                System.out.println("  Operands: " + chain.getOperands().size() + ", Operators: " + chain.getOperators().size());
            }
        }
    }
}
