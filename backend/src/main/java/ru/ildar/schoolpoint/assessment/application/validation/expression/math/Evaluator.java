package ru.ildar.schoolpoint.assessment.application.validation.expression.math;

import java.math.BigInteger;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import ru.ildar.schoolpoint.assessment.application.validation.expression.ResourceGuard;

/**
 * Вычислитель точного рационального значения математического выражения.
 */
public final class Evaluator {

    private Evaluator() {
    }

    /**
     * Вычисляет точное рациональное значение узла AST с контролем ресурсов.
     *
     * @param node корневой узел AST (не {@code null})
     * @param guard ResourceGuard для отслеживания бюджета (может быть null для обратной совместимости)
     * @return точное рациональное значение
     * @throws EvaluationException если узел не поддерживает вычисление
     *                             или вычисление невозможно (деление на ноль, превышение ресурсов)
     */
    public static Rational evaluate(AstNode node, ResourceGuard guard) throws EvaluationException {
        if (node == null) {
            throw new EvaluationException(
                    EvaluationErrorCode.EVALUATION_ERROR,
                    "AST node must not be null");
        }
        
        // Вход в корневой узел тарифицируется в evaluateInternal() — единая точка списания
        return evaluateInternal(node, guard);
    }
    
    // Обратная совместимость
    public static Rational evaluate(AstNode node) throws EvaluationException {
        return evaluate(node, null);
    }

    private static Rational evaluateInternal(AstNode node, ResourceGuard guard) throws EvaluationException {
        // Вход в узел (1 unit) и все операции узла тарифицируются в одном try:
        // любое исчерпание бюджета маппируется в BUDGET_EXHAUSTED (§5.6).
        // evaluate*() методы НЕ списывают стоимость входа повторно.
        try {
            // Единая точка тарификации: 1 cost unit при входе в ЛЮБОЙ узел AST
            if (guard != null) {
                guard.consume(1);
            }
            return switch (node.getType()) {
                case NUMBER -> evaluateNumber((NumberNode) node, guard);
                case UNARY -> evaluateUnary((UnaryNode) node, guard);
                case BINARY -> evaluateBinary((BinaryNode) node, guard);
                case CHAIN -> evaluateChain((ChainNode) node, guard);
                case PARENTHESES -> evaluateParentheses((ParenthesesNode) node, guard);
                case POWER -> evaluatePower((PowerNode) node, guard);
                case ROOT -> evaluateRoot((RootNode) node, guard);
                case ABS -> evaluateAbs((AbsNode) node, guard);
                case PERCENT -> evaluatePercent((PercentNode) node, guard);
                case FRACTION -> evaluateFraction((FracNode) node, guard);
                case IMPLICIT_MULTIPLY -> throw new EvaluationException(
                        EvaluationErrorCode.UNSUPPORTED_OPERATION,
                        "Implicit multiplication is not supported in L_ext");
            };
        } catch (Rational.RationalLimitException e) {
            // §5.6: типизированная ошибка точной арифметики -> ошибка вычисления
            throw new EvaluationException(mapRationalError(e.getError()), e.getMessage(), e);
        } catch (ResourceGuard.ResourceExhaustedException e) {
            // §5.6: исчерпание единого бюджета -> COMPUTATION_LIMIT_EXCEEDED
            throw new EvaluationException(EvaluationErrorCode.BUDGET_EXHAUSTED, e.getMessage(), e);
        }
    }

    /** Преобразует категорию ошибки Rational в код EvaluationErrorCode (§5.6). */
    private static EvaluationErrorCode mapRationalError(Rational.RationalError error) {
        return switch (error) {
            case EXPONENT_OUT_OF_RANGE -> EvaluationErrorCode.EXPONENT_OUT_OF_RANGE;
            case ZERO_POWER_ZERO -> EvaluationErrorCode.ZERO_POWER_ZERO;
            case ZERO_NEGATIVE_POWER -> EvaluationErrorCode.ZERO_NEGATIVE_POWER;
            case RESULT_BITS_EXCEEDED -> EvaluationErrorCode.RESULT_BITS_EXCEEDED;
            case TEMP_BITS_EXCEEDED -> EvaluationErrorCode.TEMP_BITS_EXCEEDED;
            case DIVISION_BY_ZERO -> EvaluationErrorCode.DIVISION_BY_ZERO;
        };
    }

    private static Rational evaluateNumber(NumberNode node, ResourceGuard guard) {
        return node.getValue();
    }

    private static Rational evaluateUnary(UnaryNode node, ResourceGuard guard) throws EvaluationException {
        Rational value = evaluateInternal(node.getOperand(), guard);
        return switch (node.getOperator()) {
            case PLUS -> value;
            case MINUS -> value.negate();
        };
    }

    private static Rational evaluateBinary(BinaryNode node, ResourceGuard guard) throws EvaluationException {
        Rational left = evaluateInternal(node.getLeft(), guard);
        Rational right = evaluateInternal(node.getRight(), guard);

        return switch (node.getOperator()) {
            case PLUS -> left.add(right, guard);
            case MINUS -> left.subtract(right, guard);
            case MULTIPLY, DIVIDE -> throw new EvaluationException(
                    EvaluationErrorCode.UNSUPPORTED_OPERATION,
                    "Binary operator " + node.getOperator() +
                            " is not supported in BinaryNode; multiplication/division must use ChainNode");
        };
    }

    private static Rational evaluateChain(ChainNode node, ResourceGuard guard) throws EvaluationException {
        
        java.util.List<AstNode> operands = node.getOperands();
        java.util.List<ChainOperator> operators = node.getOperators();
        int operandCount = operands.size();

        if (operandCount < 2) {
            throw new EvaluationException(
                    EvaluationErrorCode.EVALUATION_ERROR,
                    "ChainNode requires at least 2 operands");
        }

        if (operandCount == 2) {
            return evaluateTwoOperands(operands, operators, guard);
        }

        // Попытка применить regroup S1 (tryEvaluateChain)
        Rational s1Result = tryS1Regroup(operands, operators, guard);
        if (s1Result != null) {
            return s1Result;
        }

        // Левоассоциативное вычисление
        return evaluateLeftAssociative(operands, operators, guard);
    }

    /**
     * Вычисляет цепочку из ровно двух операндов (одна операция).
     */
    private static Rational evaluateTwoOperands(
            java.util.List<AstNode> operands,
            java.util.List<ChainOperator> operators,
            ResourceGuard guard) throws EvaluationException {
        // Тариф операции списывается внутри Rational.multiply/divide (C_MUL / C_DIV),
        // здесь НЕТ дополнительного списания — иначе был бы двойной учёт.
        AstNode left = operands.get(0);
        AstNode right = operands.get(1);
        ChainOperator op = operators.get(0);

        Rational leftVal = evaluateInternal(left, guard);
        Rational rightVal = evaluateInternal(right, guard);

        return switch (op.operator()) {
            case MULTIPLY -> leftVal.multiply(rightVal, guard);
            case DIVIDE -> leftVal.divide(rightVal, guard);
            default -> throw new EvaluationException(
                    EvaluationErrorCode.UNSUPPORTED_OPERATION,
                    "Unexpected chain operator: " + op.operator());
        };
    }

    /**
     * Пытается применить regroup S1 для цепочек multiply/divide/fraction.
     * Возвращает результат, если успешно, иначе null.
     *
     * <p>S1 применяется только к цепочкам, соответствующим шаблону regroup Core:
     * ((a/b) ⊕ c) ⊘ d, где c и d — числовые литералы,
     * ⊕ — MULTIPLY или DIVIDE, ⊘ — DIVIDE.
     *
     * <p>Формулы результата по оператору ⊕ (второму справа оператору цепочки):
     * <ul>
     *   <li>⊕ = MULTIPLY: (a·c) / (b·d) — числитель умножается на c, знаменатель на d.</li>
     *   <li>⊕ = DIVIDE:   (a·d) / (b·c) — числитель умножается на d, знаменатель на c.</li>
     * </ul>
     * Порядок проверки делителей: сначала d (правый операнд последнего деления),
     * затем c (если ⊕ = DIVIDE, так как c становится делителем знаменателя).
     * Проверки выполняются ДО вычисления a, b и любых умножений/тарификации.
     */
    private static Rational tryS1Regroup(
            java.util.List<AstNode> operands,
            java.util.List<ChainOperator> operators,
            ResourceGuard guard) throws EvaluationException {
        
        int n = operands.size();

        // Condition 1: последний оператор — деление
        if (operators.get(n - 2).operator() != BinaryOperator.DIVIDE) {
            return null;
        }

        // Condition 2: правый операнд — числовой литерал (после stripParentheses)
        if (!isNumberNode(operands.get(n - 1))) {
            return null;
        }

        // Condition 3: второй слева оператор — умножение или деление
        ChainOperator secondLastOp = operators.get(n - 3);
        if (secondLastOp.operator() != BinaryOperator.MULTIPLY
                && secondLastOp.operator() != BinaryOperator.DIVIDE) {
            return null;
        }

        // Condition 4: операнд перед вторым слева оператором — числовой литерал (после stripParentheses)
        if (!isNumberNode(operands.get(n - 2))) {
            return null;
        }

        // Condition 5: inner — fraction/divide после stripParentheses
        ChainNode innerChain;
        if (n == 3) {
            AstNode stripped = stripParentheses(operands.get(0));
            if (!(stripped instanceof ChainNode)) {
                return null;
            }
            innerChain = (ChainNode) stripped;
        } else {
            innerChain = new ChainNode(
                    operators.subList(0, n - 3),
                    operands.subList(0, n - 2)
            );
        }

        if (innerChain.getOperators().isEmpty()) {
            return null;
        }
        if (innerChain.getOperators().get(innerChain.getOperators().size() - 1).operator() != BinaryOperator.DIVIDE) {
            return null;
        }

        // Все условия шаблона выполнены — применяем regroup
        // Сначала извлекаем и проверяем правый делитель d
        Rational d = ((NumberNode) stripParentheses(operands.get(n - 1))).getValue();
        if (d.isZero()) {
            throw new EvaluationException(
                    EvaluationErrorCode.DIVISION_BY_ZERO,
                    "Division by zero");
        }

        Rational c = ((NumberNode) stripParentheses(operands.get(n - 2))).getValue();

        // Для варианта DIVIDE: c становится делителем в знаменателе (b·c),
        // проверяем c ДО вычисления a, b
        if (secondLastOp.operator() == BinaryOperator.DIVIDE && c.isZero()) {
            throw new EvaluationException(
                    EvaluationErrorCode.DIVISION_BY_ZERO,
                    "Division by zero");
        }

        // a = evaluate(fi.left), b = evaluate(fi.right) где fi = innerChain
        Rational a, b;
        if (n == 3) {
            int m = innerChain.getOperands().size();
            if (m == 2) {
                // innerChain — одно деление: a = левый операнд, b = правый операнд
                a = evaluateInternal(innerChain.getOperands().get(0), guard);
                b = evaluateInternal(innerChain.getOperands().get(1), guard);
            } else {
                // fi.left = левая часть последнего деления innerChain
                List<ChainOperator> aOperators = innerChain.getOperators().subList(0, m - 2);
                List<AstNode> aOperands = innerChain.getOperands().subList(0, m - 1);
                a = evaluateInternal(new ChainNode(aOperators, aOperands), guard);
                // fi.right = последний операнд innerChain
                b = evaluateInternal(innerChain.getOperands().get(m - 1), guard);
            }
        } else if (n == 4) {
            a = evaluateInternal(operands.get(0), guard);
            b = evaluateInternal(operands.get(1), guard);
        } else {
            List<ChainOperator> aOperators = operators.subList(0, n - 4);
            List<AstNode> aOperands = operands.subList(0, n - 3);
            a = evaluateInternal(new ChainNode(aOperators, aOperands), guard);
            b = evaluateInternal(operands.get(n - 3), guard);
        }

        Rational numerator;
        Rational denominator;
        if (secondLastOp.operator() == BinaryOperator.MULTIPLY) {
            // (a·c)/(b·d)
            numerator = a.multiply(c, guard);
            denominator = b.multiply(d, guard);
        } else {
            // (a·d)/(b·c) — деление на ноль уже проверено выше
            numerator = a.multiply(d, guard);
            denominator = b.multiply(c, guard);
        }

        return numerator.divide(denominator, guard).requireResultWithinLimit(guard);
    }

    /**
     * Проверяет, является ли узел числовым литералом после снятия
     * внешних скобок (эквивалент Frontend {@code isNum}).
     */
    private static boolean isNumberNode(AstNode node) {
        return stripParentheses(node) instanceof NumberNode;
    }

    /**
     * Эквивалент Frontend {@code stripParentheses}: снимает внешние
     * {@link ParenthesesNode} до первого неповторяющегося узла.
     */
    private static AstNode stripParentheses(AstNode node) {
        while (node instanceof ParenthesesNode) {
            node = ((ParenthesesNode) node).getInner();
        }
        return node;
    }

    private static Rational evaluateLeftAssociative(
            java.util.List<AstNode> operands,
            java.util.List<ChainOperator> operators,
            ResourceGuard guard) throws EvaluationException {
        
        Rational acc = evaluateInternal(operands.get(0), guard);
        for (int i = 1; i < operands.size(); i++) {
            Rational next = evaluateInternal(operands.get(i), guard);
            ChainOperator op = operators.get(i - 1);
            acc = switch (op.operator()) {
                case MULTIPLY -> acc.multiply(next, guard);
                case DIVIDE -> acc.divide(next, guard);
                default -> throw new EvaluationException(
                        EvaluationErrorCode.UNSUPPORTED_OPERATION,
                        "Unexpected chain operator: " + op.operator());
            };
        }
        return acc;
    }

    private static Rational evaluatePower(PowerNode node, ResourceGuard guard) throws EvaluationException {
        
        Rational base = evaluateInternal(node.getBase(), guard);
        Rational exponent = evaluateInternal(node.getExponent(), guard);
        
        ResourceGuard.payCmp(guard); // проверка целочисленности показателя
        // Показатель должен быть целым числом
        if (!exponent.isInteger()) {
            throw new EvaluationException(
                    EvaluationErrorCode.EXPONENT_OUT_OF_RANGE,
                    "Exponent must be an integer");
        }
        
        // Безопасное сужение: граница |k| <= 4096 проверяется ДО longValue(),
        // скрытого переполнения при огромном показателе нет (§5.6).
        ResourceGuard.payCmp(guard);
        long k = Rational.requireExponent(exponent.toBigInteger());
        
        // Специальные случаи: 0^0 и 0^(-k) -> NON_EVALUABLE / INVALID_CONTRACT
        if (base.isZero()) {
            ResourceGuard.payCmp(guard);
            if (k == 0) {
                throw new EvaluationException(
                        EvaluationErrorCode.ZERO_POWER_ZERO,
                        "0^0 is undefined");
            }
            ResourceGuard.payCmp(guard);
            if (k < 0) {
                throw new EvaluationException(
                        EvaluationErrorCode.ZERO_NEGATIVE_POWER,
                        "0^negative exponent is undefined");
            }
            return Rational.of(BigInteger.ZERO);
        }
        
        // pow(..., guard) уже списала C_GUARD; повторная проверка БЕЗ guard
        // сохраняет контракт ResultBitsExceeded и не добавляет стоимость.
        return base.pow(exponent.toBigInteger(), guard).requireResultWithinLimit();
    }

    private static Rational evaluateRoot(RootNode node, ResourceGuard guard) throws EvaluationException {
        // Порядок T6/§2: 1) индекс n и его проверка, 2) радиканд,
        // 3) знак радиканда и чётность n, 4) поиск точного корня.
        ResourceGuard.payCmp(guard);
        Rational indexValue = node.getIndex() == null
                ? Rational.of(java.math.BigInteger.valueOf(2))
                : evaluateInternal(node.getIndex(), guard);
        ResourceGuard.payCmp(guard);
        if (!indexValue.isInteger()) {
            throw new EvaluationException(
                    EvaluationErrorCode.ROOT_INDEX_NOT_INTEGER,
                    "Root index must be an integer");
        }
        java.math.BigInteger indexBig = indexValue.toBigInteger();
        if (indexBig.compareTo(java.math.BigInteger.valueOf(ResourceGuard.MIN_ROOT_INDEX)) < 0
                || indexBig.compareTo(java.math.BigInteger.valueOf(ResourceGuard.MAX_ROOT_INDEX)) > 0) {
            throw new EvaluationException(
                    EvaluationErrorCode.ROOT_INDEX_OUT_OF_RANGE,
                    "Root index n must be in [" + ResourceGuard.MIN_ROOT_INDEX + ", " + ResourceGuard.MAX_ROOT_INDEX + "]");
        }
        int n = indexBig.intValue();

        Rational radicand = evaluateInternal(node.getRadicand(), guard);

        if (radicand.isZero()) {
            return Rational.of(BigInteger.ZERO);
        }

        // §2: чётный корень из отрицательного числа не существует в ℝ
        boolean isNegative = radicand.getNumerator().signum() < 0;
        if (isNegative && n % 2 == 0) {
            throw new EvaluationException(
                    EvaluationErrorCode.EVEN_ROOT_OF_NEGATIVE,
                    "Even root of negative number");
        }

        // §5.5: √ⁿ(a/b) = √ⁿ(a) / √ⁿ(b) — корень извлекается из обоих компонентов дроби.
        // Если denominator == 1, корень из знаменателя не вычисляется (не тратя бюджет).
        BigInteger absNumerator = radicand.getNumerator().abs();
        BigInteger denominator = radicand.getDenominator();

        BigInteger rootDenominator = denominator.equals(BigInteger.ONE)
                ? BigInteger.ONE
                : Rational.exactIntRoot(denominator, n, guard).orElseThrow(
                        () -> new EvaluationException(
                                EvaluationErrorCode.EXACT_ROOT_NOT_EXISTS,
                                "Exact root does not exist"));

        Optional<BigInteger> numRootOpt = Rational.exactIntRoot(absNumerator, n, guard);
        if (numRootOpt.isEmpty()) {
            throw new EvaluationException(
                    EvaluationErrorCode.EXACT_ROOT_NOT_EXISTS,
                    "Exact root does not exist");
        }

        BigInteger resultNumerator = numRootOpt.get();
        if (isNegative) {
            // Для нечётного n: ⁿ√(-x) = -ⁿ√(x)
            resultNumerator = resultNumerator.negate();
        }

        return Rational.of(resultNumerator, rootDenominator);
    }

    private static Rational evaluateAbs(AbsNode node, ResourceGuard guard) throws EvaluationException {
        Rational value = evaluateInternal(node.getOperand(), guard);
        return value.abs();
    }

    private static Rational evaluateParentheses(ParenthesesNode node, ResourceGuard guard) throws EvaluationException {
        return evaluateInternal(node.getInner(), guard);
    }

    private static Rational evaluatePercent(PercentNode node, ResourceGuard guard) throws EvaluationException {
        // PercentNode can be postfix (value %) or infix (p % q)
        // For postfix: left is the value, right is null
        // For infix: p % q = p * q / 100
        Rational value;
        if (node.isPostfix()) {
            value = evaluateInternal(node.getLeft(), guard);
            return Rational.of(value.getNumerator(), value.getDenominator().multiply(BigInteger.valueOf(100)));
        } else {
            Rational left = evaluateInternal(node.getLeft(), guard);
            Rational right = evaluateInternal(node.getRight(), guard);
            // p % q = p * q / 100
            return left.multiply(right, guard).divide(Rational.of(BigInteger.valueOf(100)), guard);
        }
    }

    private static Rational evaluateFraction(FracNode node, ResourceGuard guard) throws EvaluationException {
        Rational num = evaluateInternal(node.getNumerator(), guard);
        Rational den = evaluateInternal(node.getDenominator(), guard);
        if (den.isZero()) {
            throw new EvaluationException(
                    EvaluationErrorCode.DIVISION_BY_ZERO,
                    "Fraction denominator is zero");
        }
        return num.divide(den, guard);
    }

    @Override
    public String toString() {
        return "Evaluator{}";
    }
}