package ru.ildar.schoolpoint.assessment.application.verification;

import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.AstNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Lexer;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Parser;

class DebugASTTest {

    @Test
    void printAST() {
        String[] exprs = {
            "2*(3+4*5)",
            "2*3+2*4*5",
            "2*(3*4+5)",
            "2*3*4+2*5",
            "2*(3+4)",
            "2*3+2*4"
        };
        
        for (String expr : exprs) {
            System.out.println("=== " + expr + " ===");
            try {
                var tokens = new Lexer(expr, Lexer.Mode.L_EXT).tokenize();
                var ast = new Parser(tokens).parse();
                printAST(ast, 0);
            } catch (Exception e) {
                System.out.println("ERROR: " + e.getMessage());
                e.printStackTrace();
            }
            System.out.println();
        }
    }
    
    void printAST(AstNode node, int indent) {
        String prefix = "  ".repeat(indent);
        System.out.println(prefix + node.getClass().getSimpleName() + " (" + node.getType() + "): " + node);
        if (node instanceof ru.ildar.schoolpoint.assessment.application.validation.expression.math.BinaryNode bin) {
            printAST(bin.getLeft(), indent + 1);
            printAST(bin.getRight(), indent + 1);
        } else if (node instanceof ru.ildar.schoolpoint.assessment.application.validation.expression.math.UnaryNode un) {
            printAST(un.getOperand(), indent + 1);
        } else if (node instanceof ru.ildar.schoolpoint.assessment.application.validation.expression.math.ChainNode ch) {
            for (AstNode op : ch.getOperands()) {
                printAST(op, indent + 1);
            }
        } else if (node instanceof ru.ildar.schoolpoint.assessment.application.validation.expression.math.ParenthesesNode par) {
            printAST(par.getInner(), indent + 1);
        }
    }
}
