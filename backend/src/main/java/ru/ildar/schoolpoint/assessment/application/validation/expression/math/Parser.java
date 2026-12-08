package ru.ildar.schoolpoint.assessment.application.validation.expression.math;

import java.util.ArrayList;
import java.util.List;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionStudentErrorCode;

/**
 * Синтаксический анализатор для языка L_v1 и расширения L_ext (math-core-extension-v1).
 *
 * <p>Грамматика L_v1:
 * <pre>
 * expr   := term (("+" | "-") term)*
 * term   := factor (("*" | "×" | "/" | "÷") factor)*
 * factor := ("+" | "-") factor | "(" expr ")" | number
 * </pre>
 *
 * <p>Грамматика L_ext (дополнения для studentAnswer):
 * <pre>
 * expr       := term (("+" | "-") term)*
 * term       := power (("*" | "×" | "/" | "÷" | "\times" | "\cdot" | "\div") power)*
 * power      := factor ("^" factor)?
 * factor     := ("+" | "-") factor | primary
 * primary    := number
 *            | "(" expr ")"
 *            | "[" expr "]"
 *            | "{" expr "}"
 *            | "\left" ... "\right" ... (поддержка парных разделителей)
 *            | "\sqrt" "[" expr "]"? "{" expr "}"  // \sqrt[n]{radicand} или \sqrt{radicand}
 *            | "\frac" "{" expr "}" "{" expr "}"   // \frac, \dfrac, \tfrac, \cfrac
 *            | "\abs" "{" expr "}"
 *            | "|" expr "|"                        // модуль через pipes
 *            | primary "%"                         // постфиксный процент
 *            | primary "%" primary                 // бинарный процент p % q
 * </pre>
 *
 * <p>Приоритеты (от низкого к высокому):
 * 1. + - (приоритет 1)
 * 2. * / × ÷ \times \cdot \div (приоритет 2) — через ChainNode
 * 3. ^ (приоритет 3, правоассоциативный)
 * 4. унарные + - (приоритет 4)
 * 5. первичные выражения (числа, скобки, корни, дроби, модули, проценты) (приоритет 5)
 *
 * <p>Ограничения:
 * <ul>
 *   <li>Максимальная глубина AST: 64 (глубина >= 64 отклоняется)</li>
 *   <li>Максимальная длина входной строки: 1000 символов (проверяется в Lexer)</li>
 * </ul>
 *
 * <p>Parser сохраняет структуру исходного выражения, включая оригинальные
 * символы операторов (* / × ÷), и строит цепочки операций умножения и деления
 * через {@link ChainNode} без преждевременной группировки. Операции сложения
 * и вычитания представляются через {@link BinaryNode}. Вычислительная семантика
 * цепочек × ÷ / определяется утверждённым вариантом S1 (regroup Core) в
 * {@link Evaluator}.
 *
 * <p>R-ABS-ADJ (§1.1 спецификации): флаг prevEndedWithBareAbs отслеживается
 * для корректной обработки смежности модуля.
 *
 * <p>LaTeX-дроби (\frac, \dfrac, \tfrac, \cfrac) парсятся как {@link FracNode} —
 * атомарные узлы, изолированные от внешних цепочек умножения/деления.
 * Это обеспечивает корректную изоляцию для S1 regrouping и тарификации ресурсов.
 *
 * @see ChainNode
 * @see FracNode
 * @see Evaluator
 * @see <a href="file:../../../../../../../../../../docs/specifications/math-core-extension-v1.md">MATH CORE EXTENSION v1 Specification</a>
 * @see <a href="file:../../../../../../../../../../docs/specifications/expression-v1.md">EXPRESSION v1 Specification</a>
 */
public final class Parser {

    public static final int MAX_AST_DEPTH = 64;

    private final List<Token> tokens;
    private int position;

    // R-ABS-ADJ: флаг, указывающий, что предыдущий значимый фрагмент
    // закончился "голым" модулем (abs без постфиксных операций ^ или %)
    private boolean prevEndedWithBareAbs = false;

    public Parser(List<Token> tokens) {
        this.tokens = tokens;
        this.position = 0;
    }

    /**
     * Возвращает текущее значение флага R-ABS-ADJ после парсинга.
     *
     * <p>Метод предназначен для тестов и диагностики: он позволяет явно проверить,
     * закончился ли последний значимый фрагмент выражения «голым» модулем
     * (abs без постфиксных операций ^ или %).
     *
     * @return {@code true}, если последний значимый фрагмент — bare abs
     */
    public boolean isPrevEndedWithBareAbs() {
        return prevEndedWithBareAbs;
    }

    /**
     * Парсит последовательность токенов в AST.
     *
     * @return корень AST
     * @throws ParserException если вход некорректен
     */
    public AstNode parse() throws ParserException {
        if (tokens.isEmpty() || tokens.get(0).getType() == Token.Type.EOF) {
            throw new ParserException("Empty expression", 0, ExpressionStudentErrorCode.EMPTY_ANSWER);
        }

        AstNode ast = parseExpression(1);

        // Проверка: все токены должны быть съедены (кроме EOF)
        if (currentToken().getType() != Token.Type.EOF) {
            throw new ParserException(
                    "Unexpected token: " + currentToken(),
                    currentToken().getStartPos(),
                    ExpressionStudentErrorCode.UNEXPECTED_TOKEN
            );
        }

        // Проверка глубины AST (глубина >= 64 отклоняется)
        if (ast.getDepth() >= MAX_AST_DEPTH) {
            throw new ParserException(
                    "AST depth reaches or exceeds maximum of " + MAX_AST_DEPTH,
                    0,
                    ExpressionStudentErrorCode.AST_DEPTH_EXCEEDED
            );
        }

        return ast;
    }

    private AstNode parseExpression(int depth) throws ParserException {
        AstNode left = parseTerm(depth);

        while (true) {
            Token.Type type = currentToken().getType();
            if (type == Token.Type.PLUS || type == Token.Type.MINUS) {
                advance();
                AstNode right = parseTerm(depth);
                BinaryOperator op = (type == Token.Type.PLUS) ? BinaryOperator.PLUS : BinaryOperator.MINUS;
                // Проверка глубины создаваемого узла BinaryNode
                int resultingDepth = Math.max(left.getDepth(), right.getDepth()) + 1;
                if (resultingDepth >= MAX_AST_DEPTH) {
                    throw new ParserException(
                            "AST depth reaches or exceeds maximum of " + MAX_AST_DEPTH,
                            currentToken().getStartPos(),
                            ExpressionStudentErrorCode.AST_DEPTH_EXCEEDED
                    );
                }
                left = new BinaryNode(op, null, left, right);
                // R-ABS-ADJ: флаг определяется ПОСЛЕДНИМ значимым фрагментом —
                // правым операндом бинарной операции. Если выражение заканчивается
                // на (возможно, унарно префиксированном) голом модуле, флаг сохраняется.
                updateBareAbsFlagFrom(right);
            } else {
                break;
            }
        }
        return left;
    }

    private AstNode parseTerm(int depth) throws ParserException {
        AstNode left = parsePower(depth);

        List<AstNode> operands = new ArrayList<>();
        List<ChainOperator> operators = new ArrayList<>();
        operands.add(left);

        while (true) {
            Token.Type type = currentToken().getType();
            if (type == Token.Type.MULTIPLY || type == Token.Type.DIVIDE) {
                Token opToken = advance();
                AstNode right = parsePower(depth);
                BinaryOperator op = (type == Token.Type.MULTIPLY) ? BinaryOperator.MULTIPLY : BinaryOperator.DIVIDE;
                // Используем getOriginalSymbol(), чтобы сохранить исходный символ (* / × ÷ \times \cdot \div)
                String originalSymbol = opToken.getOriginalSymbol();
                if (originalSymbol == null) {
                    throw new ParserException(
                            "Missing original symbol for operator at position " + opToken.getStartPos(),
                            opToken.getStartPos(),
                            ExpressionStudentErrorCode.UNEXPECTED_TOKEN
                    );
                }
                operators.add(new ChainOperator(op, originalSymbol));
                operands.add(right);
            } else {
                break;
            }
        }

        if (operators.isEmpty()) {
            return operands.get(0);
        }

        // Проверка глубины создаваемого узла ChainNode
        int resultingDepth = chainDepth(operands);
        if (resultingDepth >= MAX_AST_DEPTH) {
            throw new ParserException(
                    "AST depth reaches or exceeds maximum of " + MAX_AST_DEPTH,
                    currentToken().getStartPos(),
                    ExpressionStudentErrorCode.AST_DEPTH_EXCEEDED
            );
        }
        // R-ABS-ADJ: флаг определяется последним операндом цепочки.
        // Ведущие унарные + / - не разрывают смежность, поэтому вспомогательный
        // метод снимает и скобки, и унарные префиксы перед проверкой на AbsNode.
        updateBareAbsFlagFrom(operands.get(operands.size() - 1));
        return new ChainNode(operators, operands);
    }

    // parsePower: правоассоциативный оператор ^
    private AstNode parsePower(int depth) throws ParserException {
        AstNode left = parseFactor(depth);

        // Проверяем наличие оператора ^
        if (currentToken().getType() == Token.Type.POWER) {
            // Проверка рекурсивной глубины перед парсингом правой части
            if (depth >= MAX_AST_DEPTH) {
                throw new ParserException(
                        "AST depth reaches or exceeds maximum of " + MAX_AST_DEPTH,
                        currentToken().getStartPos(),
                        ExpressionStudentErrorCode.AST_DEPTH_EXCEEDED
                );
            }
            advance(); // consume '^'
            AstNode right = parsePower(depth + 1); // правоассоциативность: рекурсивный вызов с depth+1
            
            int resultingDepth = Math.max(left.getDepth(), right.getDepth()) + 1;
            if (resultingDepth >= MAX_AST_DEPTH) {
                throw new ParserException(
                        "AST depth reaches or exceeds maximum of " + MAX_AST_DEPTH,
                        currentToken().getStartPos(),
                        ExpressionStudentErrorCode.AST_DEPTH_EXCEEDED
                );
            }
            
            // После операции ^ флаг prevEndedWithBareAbs сбрасывается
            prevEndedWithBareAbs = false;
            return new PowerNode(left, right);
        }

        return left;
    }

    private AstNode parseFactor(int depth) throws ParserException {
        // Предварительная проверка рекурсивной глубины
        if (depth >= MAX_AST_DEPTH) {
            throw new ParserException(
                    "AST depth reaches or exceeds maximum of " + MAX_AST_DEPTH,
                    currentToken().getStartPos(),
                    ExpressionStudentErrorCode.AST_DEPTH_EXCEEDED
            );
        }

        Token.Type type = currentToken().getType();

        // Унарные операции
        if (type == Token.Type.PLUS || type == Token.Type.MINUS) {
            advance();
            AstNode operand = parseFactor(depth + 1);
            UnaryOperator op = (type == Token.Type.PLUS) ? UnaryOperator.PLUS : UnaryOperator.MINUS;
            // Проверка глубины создаваемого узла UnaryNode через getDepth()
            int resultingDepth = operand.getDepth() + 1;
            if (resultingDepth >= MAX_AST_DEPTH) {
                throw new ParserException(
                        "AST depth reaches or exceeds maximum of " + MAX_AST_DEPTH,
                        currentToken().getStartPos(),
                        ExpressionStudentErrorCode.AST_DEPTH_EXCEEDED
                );
            }

            // Унарный оператор не разрывает смежность для R-ABS-ADJ
            // флаг prevEndedWithBareAbs сохраняется
            return new UnaryNode(op, operand);
        }

        AstNode primary = parsePrimary(depth);
        // Обработка постфиксных операторов (%)
        return parsePostfix(depth, primary);
    }

    private AstNode parsePrimary(int depth) throws ParserException {
        // Предварительная проверка рекурсивной глубины
        if (depth >= MAX_AST_DEPTH) {
            throw new ParserException(
                    "AST depth reaches or exceeds maximum of " + MAX_AST_DEPTH,
                    currentToken().getStartPos(),
                    ExpressionStudentErrorCode.AST_DEPTH_EXCEEDED
            );
        }

        Token.Type type = currentToken().getType();

        // Число
        if (type == Token.Type.NUMBER) {
            Token numberToken = advance();
            // Числовой литерал не устанавливает флаг prevEndedWithBareAbs
            prevEndedWithBareAbs = false;
            return new NumberNode(numberToken.getNumberValue(), numberToken.getText());
        }

        // Скобки ( ) - обычные скобки
        if (type == Token.Type.LPAREN) {
            advance(); // consume '('
            AstNode inner = parseExpression(depth + 1);
            if (currentToken().getType() != Token.Type.RPAREN) {
                throw new ParserException("Missing closing parenthesis", currentToken().getStartPos(), ExpressionStudentErrorCode.MISSING_PARENTHESIS);
            }
            advance(); // consume ')'
            // Проверка глубины создаваемого узла ParenthesesNode через getDepth()
            int resultingDepth = inner.getDepth() + 1;
            if (resultingDepth >= MAX_AST_DEPTH) {
                throw new ParserException(
                        "AST depth reaches or exceeds maximum of " + MAX_AST_DEPTH,
                        currentToken().getStartPos(),
                        ExpressionStudentErrorCode.AST_DEPTH_EXCEEDED
                );
            }
            // Скобки сохраняют флаг prevEndedWithBareAbs от внутреннего выражения
            return new ParenthesesNode(inner);
        }

        // Скобки [ ] - квадратные скобки (для индекса корня \sqrt[n]{...})
        if (type == Token.Type.LBRACKET) {
            advance(); // consume '['
            AstNode inner = parseExpression(depth + 1);
            if (currentToken().getType() != Token.Type.RBRACKET) {
                throw new ParserException("Missing closing bracket", currentToken().getStartPos(), ExpressionStudentErrorCode.MISSING_PARENTHESIS);
            }
            advance(); // consume ']'
            int resultingDepth = inner.getDepth() + 1;
            if (resultingDepth >= MAX_AST_DEPTH) {
                throw new ParserException(
                        "AST depth reaches or exceeds maximum of " + MAX_AST_DEPTH,
                        currentToken().getStartPos(),
                        ExpressionStudentErrorCode.AST_DEPTH_EXCEEDED
                );
            }
            // Скобки сохраняют флаг prevEndedWithBareAbs
            return new ParenthesesNode(inner);
        }

        // Скобки { } - фигурные скобки (для LaTeX аргументов)
        if (type == Token.Type.LBRACE) {
            advance(); // consume '{'
            AstNode inner = parseExpression(depth + 1);
            if (currentToken().getType() != Token.Type.RBRACE) {
                throw new ParserException("Missing closing brace", currentToken().getStartPos(), ExpressionStudentErrorCode.MISSING_PARENTHESIS);
            }
            advance(); // consume '}'
            int resultingDepth = inner.getDepth() + 1;
            if (resultingDepth >= MAX_AST_DEPTH) {
                throw new ParserException(
                        "AST depth reaches or exceeds maximum of " + MAX_AST_DEPTH,
                        currentToken().getStartPos(),
                        ExpressionStudentErrorCode.AST_DEPTH_EXCEEDED
                );
            }
            // Фигурные скобки сохраняют флаг prevEndedWithBareAbs
            return new ParenthesesNode(inner);
        }

        // \left ... \right парные разделители
        if (type == Token.Type.LEFT) {
            advance(); // consume \left
            // После \left должен идти разделитель: ( [ { |
            Token delimToken = currentToken();
            if (delimToken.getType() != Token.Type.LPAREN &&
                delimToken.getType() != Token.Type.LBRACKET &&
                delimToken.getType() != Token.Type.LBRACE &&
                delimToken.getType() != Token.Type.PIPE) {
                throw new ParserException("Expected delimiter after \\left", delimToken.getStartPos(), ExpressionStudentErrorCode.UNEXPECTED_TOKEN);
            }
            // Запоминаем тип левого разделителя для проверки пары
            Token.Type leftDelim = delimToken.getType();
            advance(); // consume delimiter
            
            AstNode inner = parseExpression(depth + 1);
            
            // Ожидаем \right
            if (currentToken().getType() != Token.Type.RIGHT) {
                throw new ParserException("Expected \\right after \\left ...", currentToken().getStartPos(), ExpressionStudentErrorCode.UNEXPECTED_TOKEN);
            }
            advance(); // consume \right
            
            // После \right должен идти соответствующий правый разделитель
            Token rightDelimToken = currentToken();
            Token.Type expectedRightDelim = getMatchingRightDelimiter(leftDelim);
            if (rightDelimToken.getType() != expectedRightDelim) {
                throw new ParserException("Mismatched \\left/\\right delimiters", rightDelimToken.getStartPos(), ExpressionStudentErrorCode.MISSING_PARENTHESIS);
            }
            advance(); // consume right delimiter
            
            int resultingDepth = inner.getDepth() + 1;
            if (resultingDepth >= MAX_AST_DEPTH) {
                throw new ParserException(
                        "AST depth reaches or exceeds maximum of " + MAX_AST_DEPTH,
                        currentToken().getStartPos(),
                        ExpressionStudentErrorCode.AST_DEPTH_EXCEEDED
                );
            }
            // \left...\right сохраняет флаг prevEndedWithBareAbs
            return new ParenthesesNode(inner);
        }

        // \sqrt[n]{radicand} или \sqrt{radicand}
        if (type == Token.Type.SQRT) {
            advance(); // consume \sqrt
            
            AstNode index = null; // индекс корня (n), null означает квадратный корень (n=2)
            
            // Опциональный индекс в квадратных скобках: \sqrt[n]{...}
            if (currentToken().getType() == Token.Type.LBRACKET) {
                advance(); // consume '['
                index = parseExpression(depth + 1);
                if (currentToken().getType() != Token.Type.RBRACKET) {
                    throw new ParserException("Missing closing bracket for root index", currentToken().getStartPos(), ExpressionStudentErrorCode.MISSING_PARENTHESIS);
                }
                advance(); // consume ']'
            }
            
            // Радиканд в фигурных скобках: \sqrt{...} или \sqrt[n]{...}
            if (currentToken().getType() != Token.Type.LBRACE) {
                throw new ParserException("Expected { for radicand after \\sqrt", currentToken().getStartPos(), ExpressionStudentErrorCode.UNEXPECTED_TOKEN);
            }
            advance(); // consume '{'
            AstNode radicand = parseExpression(depth + 1);
            if (currentToken().getType() != Token.Type.RBRACE) {
                throw new ParserException("Missing closing brace for radicand", currentToken().getStartPos(), ExpressionStudentErrorCode.MISSING_PARENTHESIS);
            }
            advance(); // consume '}'
            
            int resultingDepth = radicand.getDepth() + 1;
            if (index != null) {
                resultingDepth = Math.max(resultingDepth, index.getDepth() + 1);
            }
            if (resultingDepth >= MAX_AST_DEPTH) {
                throw new ParserException(
                        "AST depth reaches or exceeds maximum of " + MAX_AST_DEPTH,
                        currentToken().getStartPos(),
                        ExpressionStudentErrorCode.AST_DEPTH_EXCEEDED
                );
            }
            
            // Корень устанавливает флаг prevEndedWithBareAbs = false
            // (корень не является "голым" модулем)
            prevEndedWithBareAbs = false;
            return new RootNode(radicand, index);
        }

        // \frac, \dfrac, \tfrac, \cfrac: \frac{num}{den}
        if (type == Token.Type.FRAC) {
            advance(); // consume \frac/\dfrac/\tfrac/\cfrac
            
            // Числитель в фигурных скобках
            if (currentToken().getType() != Token.Type.LBRACE) {
                throw new ParserException("Expected { for numerator after \\frac", currentToken().getStartPos(), ExpressionStudentErrorCode.UNEXPECTED_TOKEN);
            }
            advance(); // consume '{'
            AstNode numerator = parseExpression(depth + 1);
            if (currentToken().getType() != Token.Type.RBRACE) {
                throw new ParserException("Missing closing brace for numerator", currentToken().getStartPos(), ExpressionStudentErrorCode.MISSING_PARENTHESIS);
            }
            advance(); // consume '}'
            
            // Знаменатель в фигурных скобках
            if (currentToken().getType() != Token.Type.LBRACE) {
                throw new ParserException("Expected { for denominator after numerator", currentToken().getStartPos(), ExpressionStudentErrorCode.UNEXPECTED_TOKEN);
            }
            advance(); // consume '{'
            AstNode denominator = parseExpression(depth + 1);
            if (currentToken().getType() != Token.Type.RBRACE) {
                throw new ParserException("Missing closing brace for denominator", currentToken().getStartPos(), ExpressionStudentErrorCode.MISSING_PARENTHESIS);
            }
            advance(); // consume '}'
            
            // \frac{a}{b} парсится как FracNode — атомарная дробь,
            // изолированная от внешних ChainNode для корректного S1 и тарификации
            FracNode frac = new FracNode(numerator, denominator);
            
            // \frac НЕ устанавливает prevEndedWithBareAbs
            prevEndedWithBareAbs = false;
            return frac;
        }

        // \abs{expr} — модуль
        if (type == Token.Type.ABS) {
            advance(); // consume \abs
            
            if (currentToken().getType() != Token.Type.LBRACE) {
                throw new ParserException("Expected { after \\abs", currentToken().getStartPos(), ExpressionStudentErrorCode.UNEXPECTED_TOKEN);
            }
            advance(); // consume '{'
            AstNode operand = parseExpression(depth + 1);
            if (currentToken().getType() != Token.Type.RBRACE) {
                throw new ParserException("Missing closing brace for \\abs", currentToken().getStartPos(), ExpressionStudentErrorCode.MISSING_PARENTHESIS);
            }
            advance(); // consume '}'
            
            int resultingDepth = operand.getDepth() + 1;
            if (resultingDepth >= MAX_AST_DEPTH) {
                throw new ParserException(
                        "AST depth reaches or exceeds maximum of " + MAX_AST_DEPTH,
                        currentToken().getStartPos(),
                        ExpressionStudentErrorCode.AST_DEPTH_EXCEEDED
                );
            }
            
            AbsNode abs = new AbsNode(operand);
            // \abs устанавливает флаг prevEndedWithBareAbs = true
            // (если после него не последуют ^ или %)
            // Но мы не знаем здесь, будет ли постфиксный оператор,
            // поэтому устанавливаем временно, и сбросим в parsePostfix если нужно
            prevEndedWithBareAbs = true;
            return abs;
        }

        // |expr| — модуль через pipes
        if (type == Token.Type.PIPE) {
            advance(); // consume '|'
            AstNode operand = parseExpression(depth + 1);
            if (currentToken().getType() != Token.Type.PIPE) {
                throw new ParserException("Missing closing | for absolute value", currentToken().getStartPos(), ExpressionStudentErrorCode.MISSING_PARENTHESIS);
            }
            advance(); // consume '|'
            
            int resultingDepth = operand.getDepth() + 1;
            if (resultingDepth >= MAX_AST_DEPTH) {
                throw new ParserException(
                        "AST depth reaches or exceeds maximum of " + MAX_AST_DEPTH,
                        currentToken().getStartPos(),
                        ExpressionStudentErrorCode.AST_DEPTH_EXCEEDED
                );
            }
            
            AbsNode abs = new AbsNode(operand);
            // |...| устанавливает флаг prevEndedWithBareAbs = true
            prevEndedWithBareAbs = true;
            return abs;
        }

        // Неявное умножение: число/закрывающая скобка/модуль/корень/дробь, за которым сразу следует
        // первичное выражение (без оператора). В L_ext это ЯВНО ЗАПРЕЩЕНО.
        // Мы проверяем это в parseTerm/parsePower, но здесь можем дать более точную ошибку.
        throw new ParserException("Unexpected token: " + currentToken(), currentToken().getStartPos(), ExpressionStudentErrorCode.UNEXPECTED_TOKEN);
    }

    // parsePostfix: обработка постфиксных операторов % для R-ABS-ADJ
    // Вызывается после parsePrimary для проверки постфиксных операторов
    private AstNode parsePostfix(int depth, AstNode primary) throws ParserException {
        while (true) {
            Token.Type type = currentToken().getType();
            
            // Постфиксный процент: primary %
            if (type == Token.Type.PERCENT) {
                advance(); // consume '%'
                
                // Проверяем, есть ли следующий операнд для бинарного процента p % q.
                // ВАЖНО: правый операнд разбирается через parseFactor(), а не parsePrimary(),
                // иначе унарные + / - (например, "50 % -20") отвергались бы как
                // синтаксическая ошибка, хотя isStartOfPrimary() их допускает.
                // Это устраняет конфликт с грамматикой L_ext (p и q — выражения L_ext).
                if (isStartOfPrimary(currentToken().getType())) {
                    AstNode right = parseFactor(depth);
                    PercentNode percent = new PercentNode(primary, right);
                    // Постфиксный % разрывает смежность: сбрасываем флаг
                    prevEndedWithBareAbs = false;
                    primary = percent;
                    continue;
                } else {
                    // Постфиксный процент: value %
                    PercentNode percent = new PercentNode(primary, null);
                    prevEndedWithBareAbs = false;
                    primary = percent;
                    continue;
                }
            }
            
            // Оператор ^ обрабатывается в parsePower (правоассоциативный)
            // Если мы дошли до parsePostfix, значит ^ уже обработан или это не ^
            
            break;
        }
        
        return primary;
    }

    // Вспомогательный метод: проверка, может ли токен начинать первичное выражение
    private boolean isStartOfPrimary(Token.Type type) {
        return type == Token.Type.NUMBER ||
               type == Token.Type.LPAREN ||
               type == Token.Type.LBRACKET ||
               type == Token.Type.LBRACE ||
               type == Token.Type.LEFT ||
               type == Token.Type.SQRT ||
               type == Token.Type.FRAC ||
               type == Token.Type.ABS ||
               type == Token.Type.PIPE ||
               type == Token.Type.PLUS ||  // унарный плюс
               type == Token.Type.MINUS;   // унарный минус
    }

    // Возвращает соответствующий правый разделитель для \left
    private Token.Type getMatchingRightDelimiter(Token.Type leftDelim) {
        return switch (leftDelim) {
            case LPAREN -> Token.Type.RPAREN;
            case LBRACKET -> Token.Type.RBRACKET;
            case LBRACE -> Token.Type.RBRACE;
            case PIPE -> Token.Type.PIPE;
            default -> null;
        };
    }

    private int chainDepth(List<AstNode> operands) {
        int maxChildDepth = 0;
        for (AstNode operand : operands) {
            maxChildDepth = Math.max(maxChildDepth, operand.getDepth());
        }
        return 1 + maxChildDepth;
    }

    private Token currentToken() {
        return tokens.get(position);
    }

    private Token advance() {
        Token current = tokens.get(position);
        position++;
        return current;
    }

    private AstNode stripParentheses(AstNode node) {
        while (node instanceof ParenthesesNode) {
            node = ((ParenthesesNode) node).getInner();
        }
        return node;
    }

    /**
     * Снимает с узла «прозрачные» для R-ABS-ADJ обёртки: скобки и ведущие
     * унарные {@code +} / {@code -}. Согласно §1.1 спецификации, ведущие унарные
     * операторы не разрывают смежность и не меняют факт окончания фрагмента
     * на «голом» модуле.
     */
    private AstNode stripTransparentWrappers(AstNode node) {
        while (true) {
            if (node instanceof ParenthesesNode paren) {
                node = paren.getInner();
                continue;
            }
            if (node instanceof UnaryNode unary) {
                node = unary.getOperand();
                continue;
            }
            return node;
        }
    }

    /**
     * Обновляет флаг prevEndedWithBareAbs по последнему значимому фрагменту.
     * Положительное значение устанавливается только если после снятия
     * «прозрачных» обёрток остаётся AbsNode (голый модуль без постфиксных ^ и %).
     */
    private void updateBareAbsFlagFrom(AstNode node) {
        prevEndedWithBareAbs = stripTransparentWrappers(node) instanceof AbsNode;
    }

    /**
     * Исключение синтаксического анализа с указанием позиции и типизированным кодом ошибки.
     */
    public static class ParserException extends Exception {
        private final int position;
        private final ExpressionStudentErrorCode errorCode;

        public ParserException(String message, int position, ExpressionStudentErrorCode errorCode) {
            super(message + " at position " + position);
            this.position = position;
            this.errorCode = errorCode;
        }

        public int getPosition() {
            return position;
        }

        /**
         * Возвращает типизированный код ошибки ученика.
         */
        public ExpressionStudentErrorCode getErrorCode() {
            return errorCode;
        }
    }
}
