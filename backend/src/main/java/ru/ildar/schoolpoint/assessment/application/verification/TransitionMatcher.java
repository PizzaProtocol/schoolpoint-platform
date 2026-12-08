package ru.ildar.schoolpoint.assessment.application.verification;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.assessment.application.verification.model.ParsedStep;
import ru.ildar.schoolpoint.assessment.application.verification.model.TransitionRule;
import ru.ildar.schoolpoint.assessment.application.verification.rule.RuleMetadata;
import ru.ildar.schoolpoint.assessment.application.verification.rule.RuleSupportStatus;
import ru.ildar.schoolpoint.assessment.application.verification.rule.TransformationRuleRegistry;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.AstNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.BinaryNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.BinaryOperator;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.ChainNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.ChainOperator;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.FracNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.NumberNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.ParenthesesNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.UnaryNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.UnaryOperator;

import java.math.BigInteger;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.stream.Collectors;

/**
 * Структурный матчер педагогических переходов между двумя {@link ParsedStep}.
 *
 * <p>Сравнивает AST двух выражений и пытается идентифицировать применённое
 * педагогическое правило из каталога {@link TransitionRule} (через {@link TransformationRuleRegistry}).
 *
 * <p><b>Ограничения текущего AST (L_v1/L_ext, числовая часть):</b>
 * <ul>
 *   <li>AST не поддерживает переменные — только числовые литералы ({@link NumberNode}),
 *       знаки ({@link UnaryNode}), скобки и числовые дроби ({@link ChainNode}, {@link FracNode}).</li>
 *   <li>Правила {@link TransitionRule#DISTRIBUTIVE_EXPAND}, {@link TransitionRule#DISTRIBUTIVE_FACTOR}
 *       распознаются для числовых выражений
 *       (например, {@code 2*(3+4) → 2*3+2*4}, {@code 2*3+2*4 → 2*(3+4)}).</li>
 *   <li>Правило {@link TransitionRule#REORDER_TERMS} распознаётся для перестановки
 *       слагаемых в {@link BinaryNode} (PLUS/MINUS с сохранением знаков и структуры скобок)
 *       и множителей в {@link ChainNode} (только MULTIPLY, без DIVIDE).</li>
 *   <li>Правило {@link TransitionRule#COMBINE_LIKE_TERMS} <b>не распознаётся</b> на текущем AST:
 *       без переменных невозможно надёжно отличить объединение подобных слагаемых
 *       от вынесения общего множителя ({@link TransitionRule#DISTRIBUTIVE_FACTOR}).
 *       Статус правила в реестре — {@link RuleSupportStatus#MATHEMATICALLY_VALID},
 *       но матчер не реализован для данного AST.</li>
 *   <li>{@link TransitionRule#REDUCE_FRACTION} распознаётся как {@link MatchResult#limited()}
 *       для числовых дробей (включая унарные знаки и {@link FracNode}).</li>
 *   <li>Правила, требующие переменные, уравнения, неравенства, ОДЗ, тригонометрию,
 *       логарифмы или системы подстановок ({@link RuleSupportStatus#LIMITED}) —
 *       <b>не распознаются</b> и возвращают {@link MatchResult#noMatch()}.</li>
 * </ul>
 *
 * <p>Метод {@link #match(ParsedStep, ParsedStep)} возвращает {@link MatchResult} с правилом
 * и его типом. Если соответствие не найдено — возвращается {@link MatchResult#noMatch()}.
 * Если правило найдено структурно, но не активно поддерживается — возвращается
 * {@link MatchResult#limited()} (например, {@link TransitionRule#REDUCE_FRACTION}).
 * Тип {@code RESERVED} матчером не порождается: {@link TransitionRule#OTHER} не имеет
 * структурного шаблона и не назначается автоматически нераспознанным переходам.
 *
 * <p>Потокобезопасен (stateless).
 */
@Component
public final class TransitionMatcher {

    private final TransformationRuleRegistry ruleRegistry;

    public TransitionMatcher(TransformationRuleRegistry ruleRegistry) {
        this.ruleRegistry = Objects.requireNonNull(ruleRegistry, "ruleRegistry");
    }

    /**
     * Пытается идентифицировать педагогическое правило перехода от {@code fromStep} к {@code toStep}.
     *
     * @param fromStep предыдущий шаг (не null)
     * @param toStep следующий шаг (не null)
     * @return результат сопоставления с правилом и его статусом поддержки
     */
    public MatchResult match(ParsedStep fromStep, ParsedStep toStep) {
        Objects.requireNonNull(fromStep, "fromStep");
        Objects.requireNonNull(toStep, "toStep");

        if (!fromStep.hasAst() || !toStep.hasAst()) {
            return MatchResult.noMatch();
        }

        AstNode fromAst = fromStep.getAst();
        AstNode toAst = toStep.getAst();

        if (astStructuralEquals(fromAst, toAst)) {
            return MatchResult.noMatch(); // идентичные выражения — не переход
        }

        // Проверяем активно поддерживаемые правила
        if (isRuleSupported(TransitionRule.DISTRIBUTIVE_EXPAND)
                && matchesDistributiveExpand(fromAst, toAst)) {
            return MatchResult.active(TransitionRule.DISTRIBUTIVE_EXPAND);
        }
        if (isRuleSupported(TransitionRule.DISTRIBUTIVE_FACTOR)
                && matchesDistributiveFactor(fromAst, toAst)) {
            return MatchResult.active(TransitionRule.DISTRIBUTIVE_FACTOR);
        }
        if (isRuleSupported(TransitionRule.REORDER_TERMS)
                && matchesReorderTerms(fromAst, toAst)) {
            return MatchResult.active(TransitionRule.REORDER_TERMS);
        }

        // LIMITED: только REDUCE_FRACTION реализован для L_v1/L_ext AST (числовая часть)
        if (matchesLimitedRule(TransitionRule.REDUCE_FRACTION, fromAst, toAst)) {
            return MatchResult.limited(TransitionRule.REDUCE_FRACTION);
        }

        // Остальные LIMITED правила не реализованы на L_v1/L_ext AST.
        // RESERVED (OTHER) не присваивается автоматически: неизвестные преобразования — NO_MATCH.
        return MatchResult.noMatch();
    }

    private boolean isRuleSupported(TransitionRule rule) {
        RuleMetadata meta = ruleRegistry.getMetadata(rule);
        return meta != null && meta.isActivelySupported();
    }

    private boolean matchesLimitedRule(TransitionRule rule, AstNode from, AstNode to) {
        // Только REDUCE_FRACTION реализован для L_v1/L_ext AST (числовые выражения)
        if (rule == TransitionRule.REDUCE_FRACTION) {
            return matchesReduceFraction(from, to);
        }
        // Остальные LIMITED правила требуют переменные, уравнения, ОДЗ и т.д. — не реализованы на L_v1/L_ext
        return false;
    }

    // ==================== REDUCE_FRACTION — точная рациональная арифметика ====================

    /**
     * REDUCE_FRACTION: сокращение числовой дроби путём отмены общих множителей.
     *
     * <p>Алгоритм использует единый обход AST, который строит точное рациональное значение
     * как пару {@code (numeratorProduct, denominatorProduct)} без промежуточного сокращения.
     * Это гарантирует, что:
     * <ul>
     *   <li>левоассоциативные цепочки {@code a/b/c = (a/b)/c = a/(b*c)} обрабатываются корректно;</li>
     *   <li>смешанные цепочки {@code a/b*c = (a/b)*c = a*c/b} обрабатываются корректно;</li>
     *   <li>решение о том, что сокращение действительно имело место, принимается по
     *       {@code gcd(rawNumerator, rawDenominator) != 1};</li>
     *   <li>нулевой числитель не объявляется сокращением безусловно: {@code 0/2 → 0}
     *       сокращается (gcd(0,2)=2), а {@code 0/1} и {@code 0*2/1} — нет (gcd(0,1)=1);</li>
     *   <li>целевая дробь обязана быть несократимой (gcd(|n|, |d|) == 1), иначе переход
     *       не считается сокращением (например, {@code 2/4 → 4/8} — расширение дроби).</li>
     * </ul>
     *
     * <p>Поддерживаются числовые литералы, унарные знаки, скобки, цепочки умножения/деления
     * ({@link ChainNode}), бинарные MULTIPLY/DIVIDE ({@link BinaryNode}) и LaTeX-дроби
     * ({@link FracNode}). Сложение, вычитание, степени, корни, модули, проценты и прочие
     * операции возвращают {@code false} (NO_MATCH). Деление на ноль всегда отклоняется.
     */
    private boolean matchesReduceFraction(AstNode from, AstNode to) {
        // 1. Точное нередуцированное значение исходного выражения.
        Rational rawFrom = collectFraction(from);
        if (rawFrom == null) {
            return false; // не дробь или деление на ноль
        }

        // 2. Исходная дробь должна иметь общий множитель: НОД(|n|, |d|) > 1.
        //    gcd(0, n) == n, поэтому 0/2 считается сокращением, а 0/1 — нет.
        if (rawFrom.rawGcd().equals(BigInteger.ONE)) {
            return false; // нет общих множителей — сокращать нечего
        }

        // 3. Целевая дробь берётся как записана в AST (для NumberNode знаменатель = 1).
        //    Она должна быть несократимой: НОД(|n|, |d|) == 1.
        //    Иначе это не результат сокращения (например, 2/4 → 4/8 — расширение дроби).
        Rational rawTo;
        if (to instanceof NumberNode toNum) {
            rawTo = Rational.of(toNum.getValue());
        } else {
            rawTo = collectFraction(to);
            if (rawTo == null) {
                return false; // целевое выражение — не дробь или деление на ноль
            }
        }
        if (!rawTo.rawGcd().equals(BigInteger.ONE)) {
            return false; // целевая дробь сократима — не результат сокращения
        }

        // 4. Точное равенство рациональных значений после сокращения исходной дроби.
        return rawFrom.reduce().reducedEquals(rawTo);
    }

    // ==================== Точное рациональное значение (сырое, без сокращения) ====================

    /**
     * Пара {@code numerator/denominator} над {@link BigInteger} без автоматического сокращения.
     *
     * <p>Знаменатель никогда не равен нулю. Сокращение выполняется явно через {@link #reduce()}.
     * Знак хранится в числителе; знаменатель всегда положителен после {@link #reduce()}.
     * До сокращения знаменатель может быть отрицательным при построении из отрицательных
     * множителей/делителей: парсеры L_v1 и L_ext представляют отрицательные числа как
     * {@link UnaryNode}(MINUS, {@link NumberNode}), поэтому знак учитывается явно.
     */
    private static final class Rational {
        private final BigInteger numerator;
        private final BigInteger denominator;

        private Rational(BigInteger numerator, BigInteger denominator) {
            if (denominator.signum() == 0) {
                throw new ArithmeticException("Division by zero");
            }
            this.numerator = numerator;
            this.denominator = denominator;
        }

        static Rational of(ru.ildar.schoolpoint.assessment.application.validation.expression.math.Rational value) {
            return new Rational(value.getNumerator(), value.getDenominator());
        }

        BigInteger numerator() {
            return numerator;
        }

        BigInteger denominator() {
            return denominator;
        }

        boolean isZero() {
            return numerator.signum() == 0;
        }

        Rational multiply(Rational other) {
            return new Rational(
                    numerator.multiply(other.numerator),
                    denominator.multiply(other.denominator));
        }

        Rational divide(Rational other) {
            if (other.isZero()) {
                throw new ArithmeticException("Division by zero");
            }
            return new Rational(
                    numerator.multiply(other.denominator),
                    denominator.multiply(other.numerator));
        }

        /**
         * Меняет знак рационального значения, сохраняя знаменатель.
         */
        Rational negate() {
            return new Rational(numerator.negate(), denominator);
        }

        /**
         * НОД числителя и знаменателя без сокращения.
         * Для нулевого числителя gcd(0, d) == d, поэтому ненулевой знаменатель
         * означает наличие сократимого нуля (0/d → 0/1).
         */
        BigInteger rawGcd() {
            return numerator.gcd(denominator);
        }

        /**
         * Каноническая форма: gcd = 1, знаменатель положительный.
         */
        Rational reduce() {
            BigInteger n = numerator;
            BigInteger d = denominator;
            if (d.signum() < 0) {
                n = n.negate();
                d = d.negate();
            }
            BigInteger gcd = n.gcd(d);
            return new Rational(n.divide(gcd), d.divide(gcd));
        }

        /**
         * Сравнение математических значений через каноническую форму.
         */
        boolean reducedEquals(Rational other) {
            Rational a = this.reduce();
            Rational b = other.reduce();
            return a.numerator.equals(b.numerator) && a.denominator.equals(b.denominator);
        }
    }

    /**
     * Рекурсивно строит точное нередуцированное значение выражения.
     *
     * <p>Поддерживаются {@link NumberNode}, {@link UnaryNode} (унарный знак),
     * {@link ParenthesesNode}, {@link ChainNode} (MULTIPLY/DIVIDE),
     * {@link BinaryNode} (только MULTIPLY/DIVIDE) и {@link FracNode}.
     * Остальные операции возвращают {@code null} (NO_MATCH).
     */
    private Rational collectFraction(AstNode node) {
        if (node instanceof NumberNode n) {
            return Rational.of(n.getValue());
        }
        if (node instanceof UnaryNode u) {
            Rational operand = collectFraction(u.getOperand());
            if (operand == null) {
                return null;
            }
            return switch (u.getOperator()) {
                case PLUS -> operand;
                case MINUS -> operand.negate();
            };
        }
        if (node instanceof ParenthesesNode p) {
            return collectFraction(p.getInner());
        }
        if (node instanceof FracNode f) {
            Rational numerator = collectFraction(f.getNumerator());
            if (numerator == null) {
                return null;
            }
            Rational denominator = collectFraction(f.getDenominator());
            if (denominator == null || denominator.isZero()) {
                return null; // не дробь или деление на ноль
            }
            return numerator.divide(denominator);
        }
        if (node instanceof ChainNode c) {
            return collectChainFraction(c);
        }
        if (node instanceof BinaryNode b) {
            BinaryOperator op = b.getOperator();
            if (op == BinaryOperator.MULTIPLY) {
                Rational left = collectFraction(b.getLeft());
                if (left == null) {
                    return null;
                }
                Rational right = collectFraction(b.getRight());
                if (right == null) {
                    return null;
                }
                return left.multiply(right);
            }
            if (op == BinaryOperator.DIVIDE) {
                Rational left = collectFraction(b.getLeft());
                if (left == null) {
                    return null;
                }
                Rational right = collectFraction(b.getRight());
                if (right == null) {
                    return null;
                }
                if (right.isZero()) {
                    return null; // деление на ноль
                }
                return left.divide(right);
            }
            return null; // PLUS, MINUS и прочие не поддерживаются
        }
        return null;
    }

    /**
     * Построение значения цепочки MULTIPLY/DIVIDE строго слева направо
     * (левоассоциативно): {@code a/b/c = (a/b)/c = a/(b*c)}.
     */
    private Rational collectChainFraction(ChainNode chain) {
        if (chain.getOperands().isEmpty()) {
            return null;
        }

        Rational result = collectFraction(chain.getOperands().get(0));
        if (result == null) {
            return null;
        }

        for (int i = 0; i < chain.getOperators().size(); i++) {
            ChainOperator chainOperator = chain.getOperators().get(i);
            BinaryOperator op = chainOperator.operator();
            Rational next = collectFraction(chain.getOperands().get(i + 1));
            if (next == null) {
                return null;
            }

            if (op == BinaryOperator.MULTIPLY) {
                result = result.multiply(next);
            } else if (op == BinaryOperator.DIVIDE) {
                if (next.isZero()) {
                    return null; // деление на ноль
                }
                result = result.divide(next);
            } else {
                return null; // PLUS/MINUS и прочие не поддерживаются в цепочке
            }
        }
        return result;
    }

    // ==================== DISTRIBUTIVE_EXPAND ====================
    // a * (b + c) → a*b + a*c
    // a * (b - c) → a*b - a*c
    // Исходное: ChainNode с MULTIPLY, где один операнд — ParenthesesNode с BinaryNode (PLUS/MINUS) внутри
    // Результат: BinaryNode (PLUS/MINUS с тем же оператором), где каждый операнд — ChainNode с MULTIPLY,
    // содержащий общий множитель и соответствующий слагаемый

    private boolean matchesDistributiveExpand(AstNode from, AstNode to) {
        if (!(from instanceof ChainNode fromChain)) {
            return false;
        }
        if (!isPureMultiplyChain(fromChain)) {
            return false;
        }

        Optional<ParenthesesNode> parenOperand = findParenWithSum(fromChain);
        if (parenOperand.isEmpty()) {
            return false;
        }

        ParenthesesNode paren = parenOperand.get();
        if (!(paren.getInner() instanceof BinaryNode sumNode)) {
            return false;
        }
        BinaryOperator sumOp = sumNode.getOperator();
        if (sumOp != BinaryOperator.PLUS && sumOp != BinaryOperator.MINUS) {
            return false;
        }

        List<AstNode> commonFactors = getOtherOperands(fromChain, paren);
        if (commonFactors.isEmpty()) {
            return false;
        }

        if (!(to instanceof BinaryNode toSum)) {
            return false;
        }
        if (toSum.getOperator() != sumOp) {
            return false;
        }

        return matchesDistributedTerm(toSum.getLeft(), commonFactors, sumNode.getLeft())
                && matchesDistributedTerm(toSum.getRight(), commonFactors, sumNode.getRight());
    }

    /** Проверяет, что цепочка состоит только из MULTIPLY (нет DIVIDE). */
    private boolean isPureMultiplyChain(ChainNode chain) {
        return chain.getOperators().stream()
                .allMatch(op -> op.operator() == BinaryOperator.MULTIPLY);
    }

    private Optional<ParenthesesNode> findParenWithSum(ChainNode chain) {
        for (AstNode operand : chain.getOperands()) {
            if (operand instanceof ParenthesesNode paren) {
                AstNode inner = paren.getInner();
                if (inner instanceof BinaryNode bin) {
                    if (bin.getOperator() == BinaryOperator.PLUS || bin.getOperator() == BinaryOperator.MINUS) {
                        return Optional.of(paren);
                    }
                }
            }
        }
        return Optional.empty();
    }

    private List<AstNode> getOtherOperands(ChainNode chain, ParenthesesNode exclude) {
        return chain.getOperands().stream()
                .filter(op -> op != exclude)
                .collect(Collectors.toList());
    }

    private boolean matchesDistributedTerm(AstNode term, List<AstNode> commonFactors, AstNode expectedSummand) {
        if (!(term instanceof ChainNode termChain)) {
            return false;
        }
        if (!isPureMultiplyChain(termChain)) {
            return false;
        }

        List<AstNode> termOperands = new ArrayList<>(termChain.getOperands());

        // Удаляем commonFactors с учётом кратности (ровно одно вхождение на фактор)
        for (AstNode factor : commonFactors) {
            boolean removed = removeOne(termOperands, factor);
            if (!removed) {
                return false;
            }
        }

        if (termOperands.size() == 1) {
            return astStructuralEquals(termOperands.get(0), expectedSummand);
        } else if (termOperands.size() > 1) {
            List<ChainOperator> ops = new ArrayList<>();
            for (int i = 0; i < termOperands.size() - 1; i++) {
                ops.add(new ChainOperator(BinaryOperator.MULTIPLY, "*"));
            }
            ChainNode reconstructed = new ChainNode(ops, termOperands);
            return astStructuralEquals(reconstructed, expectedSummand);
        }
        return false;
    }

    // ==================== DISTRIBUTIVE_FACTOR ====================
    // a*b + a*c → a*(b+c)
    // a*b - a*c → a*(b-c)
    // Обратное к DISTRIBUTIVE_EXPAND: общий множитель выносится, знак суммы сохраняется

    private boolean matchesDistributiveFactor(AstNode from, AstNode to) {
        if (!(from instanceof BinaryNode fromSum)) {
            return false;
        }
        BinaryOperator sumOp = fromSum.getOperator();
        if (sumOp != BinaryOperator.PLUS && sumOp != BinaryOperator.MINUS) {
            return false;
        }

        AstNode left = fromSum.getLeft();
        AstNode right = fromSum.getRight();

        if (!(left instanceof ChainNode leftChain) || !(right instanceof ChainNode rightChain)) {
            return false;
        }
        if (!isPureMultiplyChain(leftChain) || !isPureMultiplyChain(rightChain)) {
            return false;
        }

        if (!(to instanceof ChainNode toChain)) {
            return false;
        }
        if (!isPureMultiplyChain(toChain)) {
            return false;
        }

        // Находим общие множители с учётом кратности
        List<AstNode> commonFactors = findCommonFactorsWithCounts(
                leftChain.getOperands(), rightChain.getOperands());
        if (commonFactors.isEmpty()) {
            return false;
        }

        // Оставшиеся операнды после удаления общих — это слагаемые для скобок
        List<AstNode> leftRemaining = removeFactorsWithCounts(
                new ArrayList<>(leftChain.getOperands()), commonFactors);
        List<AstNode> rightRemaining = removeFactorsWithCounts(
                new ArrayList<>(rightChain.getOperands()), commonFactors);

        if (leftRemaining.size() != 1 || rightRemaining.size() != 1) {
            return false;
        }

        AstNode leftSummand = leftRemaining.get(0);
        AstNode rightSummand = rightRemaining.get(0);

        Optional<ParenthesesNode> parenOperand = findParenWithSum(toChain);
        if (parenOperand.isEmpty()) {
            return false;
        }

        ParenthesesNode paren = parenOperand.get();
        if (!(paren.getInner() instanceof BinaryNode sumNode)) {
            return false;
        }
        if (sumNode.getOperator() != sumOp) {
            return false;
        }

        if (!astStructuralEquals(sumNode.getLeft(), leftSummand)) {
            return false;
        }
        if (!astStructuralEquals(sumNode.getRight(), rightSummand)) {
            return false;
        }

        List<AstNode> toOtherOperands = getOtherOperands(toChain, paren);
        return multisetsEqualWithCounts(toOtherOperands, commonFactors);
    }

    /** Находит общие множители двух списков с учётом кратности (min(countInLeft, countInRight)). */
    private List<AstNode> findCommonFactorsWithCounts(List<AstNode> left, List<AstNode> right) {
        List<AstNode> common = new ArrayList<>();
        List<AstNode> rightCopy = new ArrayList<>(right);

        for (AstNode l : left) {
            for (int i = 0; i < rightCopy.size(); i++) {
                if (astStructuralEquals(l, rightCopy.get(i))) {
                    common.add(l);
                    rightCopy.remove(i);
                    break;
                }
            }
        }
        return common;
    }

    /** Удаляет факторы из списка операндов с учётом кратности (по одному вхождению на фактор). */
    private List<AstNode> removeFactorsWithCounts(List<AstNode> operands, List<AstNode> factors) {
        List<AstNode> result = new ArrayList<>(operands);
        for (AstNode factor : factors) {
            boolean removed = removeOne(result, factor);
            if (!removed) {
                throw new IllegalStateException("Factor not found during removal: " + factor);
            }
        }
        return result;
    }

    /** Удаляет ровно одно вхождение элемента, структурно равного {@code target}. */
    private boolean removeOne(List<AstNode> list, AstNode target) {
        for (int i = 0; i < list.size(); i++) {
            if (astStructuralEquals(list.get(i), target)) {
                list.remove(i);
                return true;
            }
        }
        return false;
    }

    // ==================== REORDER_TERMS ====================

    // Перестановка слагаемых в сумме с сохранением знаков И структуры скобок:
    // a + b + c → c + a + b          (OK)
    // a - b + c → c + a - b          (OK)
    // a - (b - c) → (a - b) + c      (OK: специальный случай — раскрытие вложенного вычитания)
    // (a + b) + c → a + (b + c)      (NOT OK: изменение ассоциативности/группировки)

    private boolean matchesReorderTerms(AstNode from, AstNode to) {
        // Сначала проверяем специальный случай: раскрытие вложенного вычитания a - (b - c) → (a - b) + c
        if (matchesNestedSubtractionExpansion(from, to)) {
            return true;
        }

        // Общая логика перестановки с сохранением знаков И глубины скобок
        if (from instanceof BinaryNode fromSum && to instanceof BinaryNode toSum) {
            List<SignedTerm> fromTerms = collectSignedTerms(fromSum);
            List<SignedTerm> toTerms = collectSignedTerms(toSum);
            if (signedTermMultisetsEqual(fromTerms, toTerms)) {
                return true;
            }
        }

        // Случай 2: ChainNode (только MULTIPLY) — перестановка множителей
        if (from instanceof ChainNode fromChain && to instanceof ChainNode toChain) {
            if (isPureMultiplyChain(fromChain) && isPureMultiplyChain(toChain)
                    && multisetsEqualDeep(fromChain.getOperands(), toChain.getOperands())) {
                return true;
            }
        }

        // Случай 3: перестановка внутри вложенного выражения с сохранением
        // структуры скобок и ассоциативности (например, 2*(3*4) → 2*(4*3)).
        return matchesNestedReorder(from, to);
    }

    /**
     * Рекурсивная проверка перестановки только на одном уровне AST:
     * commutative-операнды сравниваются как мультимножества, а структура
     * скобок и тип операций должны совпадать. Это не допускает
     * переассоциации вида (a + b) + c → a + (b + c).
     */
    private boolean matchesNestedReorder(AstNode from, AstNode to) {
        if (from == null || to == null) {
            return false;
        }
        if (astStructuralEquals(from, to)) {
            return true;
        }
        if (from instanceof ParenthesesNode fromParen && to instanceof ParenthesesNode toParen) {
            return matchesNestedReorder(fromParen.getInner(), toParen.getInner());
        }
        if (from instanceof UnaryNode fromUnary && to instanceof UnaryNode toUnary) {
            return fromUnary.getOperator() == toUnary.getOperator()
                    && matchesNestedReorder(fromUnary.getOperand(), toUnary.getOperand());
        }
        if (from instanceof ChainNode fromChain && to instanceof ChainNode toChain) {
            if (!isPureMultiplyChain(fromChain) || !isPureMultiplyChain(toChain)) {
                return false;
            }
            return unorderedAstMatch(fromChain.getOperands(), toChain.getOperands());
        }
        if (from instanceof BinaryNode fromBin && to instanceof BinaryNode toBin) {
            if (fromBin.getOperator() != toBin.getOperator()) {
                return false;
            }
            boolean ordered = matchesNestedReorder(fromBin.getLeft(), toBin.getLeft())
                    && matchesNestedReorder(fromBin.getRight(), toBin.getRight());
            if (ordered) {
                return true;
            }
            if (fromBin.getOperator() == BinaryOperator.PLUS
                    || fromBin.getOperator() == BinaryOperator.MULTIPLY) {
                return matchesNestedReorder(fromBin.getLeft(), toBin.getRight())
                        && matchesNestedReorder(fromBin.getRight(), toBin.getLeft());
            }
            return false;
        }
        return false;
    }

    /** Сравнивает операнды как мультимножество с рекурсивным reorder-совпадением. */
    private boolean unorderedAstMatch(List<AstNode> left, List<AstNode> right) {
        if (left.size() != right.size()) {
            return false;
        }
        List<AstNode> rightCopy = new ArrayList<>(right);
        for (AstNode l : left) {
            boolean found = false;
            for (int i = 0; i < rightCopy.size(); i++) {
                if (matchesNestedReorder(l, rightCopy.get(i))) {
                    rightCopy.remove(i);
                    found = true;
                    break;
                }
            }
            if (!found) {
                return false;
            }
        }
        return true;
    }

    /**
     * Специальная проверка: раскрытие вложенного вычитания
     * a - (b - c) → (a - b) + c
     * <p>
     * Исходное: корневой MINUS, левый операнд a, правый — ParenthesesNode с BinaryNode(b MINUS c).
     * Результат: корневой PLUS, левый операнд BinaryNode(a MINUS b), правый — c.
     * a, b, c должны структурно совпадать.
     */
    private boolean matchesNestedSubtractionExpansion(AstNode from, AstNode to) {
        // Исходное должно быть BinaryNode с MINUS
        if (!(from instanceof BinaryNode fromSum)) {
            return false;
        }
        if (fromSum.getOperator() != BinaryOperator.MINUS) {
            return false;
        }

        // Правый операнд должен быть ParenthesesNode с BinaryNode внутри
        AstNode right = fromSum.getRight();
        if (!(right instanceof ParenthesesNode paren)) {
            return false;
        }
        AstNode inner = paren.getInner();
        if (!(inner instanceof BinaryNode innerBin)) {
            return false;
        }
        if (innerBin.getOperator() != BinaryOperator.MINUS) {
            return false;
        }

        // Результат должен быть BinaryNode с PLUS
        if (!(to instanceof BinaryNode toSum)) {
            return false;
        }
        if (toSum.getOperator() != BinaryOperator.PLUS) {
            return false;
        }

        // Левый операнд результата должен быть BinaryNode(a MINUS b)
        AstNode toLeft = toSum.getLeft();
        if (!(toLeft instanceof BinaryNode toLeftBin)) {
            return false;
        }
        if (toLeftBin.getOperator() != BinaryOperator.MINUS) {
            return false;
        }

        // Правый операнд результата должен быть c
        AstNode toRight = toSum.getRight();

        // a: fromSum.getLeft()
        // b: innerBin.getLeft()
        // c: innerBin.getRight() == toRight
        return astStructuralEquals(fromSum.getLeft(), toLeftBin.getLeft())
                && astStructuralEquals(innerBin.getLeft(), toLeftBin.getRight())
                && astStructuralEquals(innerBin.getRight(), toRight);
    }

    // ==================== UTILS ====================

    private boolean multisetsEqualDeep(List<AstNode> left, List<AstNode> right) {
        return multisetsEqual(left, right);
    }

    private boolean multisetsEqualWithCounts(List<AstNode> left, List<AstNode> right) {
        return multisetsEqual(left, right);
    }

    private boolean multisetsEqual(List<AstNode> left, List<AstNode> right) {
        if (left.size() != right.size()) {
            return false;
        }
        List<AstNode> rightCopy = new ArrayList<>(right);
        for (AstNode l : left) {
            boolean found = false;
            for (int i = 0; i < rightCopy.size(); i++) {
                if (astStructuralEquals(l, rightCopy.get(i))) {
                    rightCopy.remove(i);
                    found = true;
                    break;
                }
            }
            if (!found) {
                return false;
            }
        }
        return true;
    }

    private List<SignedTerm> collectSignedTerms(BinaryNode sumNode) {
        List<SignedTerm> terms = new ArrayList<>();
        collectSignedTermsRecursive(sumNode, terms, true);
        return terms;
    }

    private void collectSignedTermsRecursive(AstNode node, List<SignedTerm> terms, boolean positive) {
        if (node instanceof BinaryNode bin) {
            BinaryOperator op = bin.getOperator();
            if (op == BinaryOperator.PLUS) {
                collectSignedTermsRecursive(bin.getLeft(), terms, positive);
                collectSignedTermsRecursive(bin.getRight(), terms, positive);
            } else if (op == BinaryOperator.MINUS) {
                collectSignedTermsRecursive(bin.getLeft(), terms, positive);
                collectSignedTermsRecursive(bin.getRight(), terms, !positive);
            } else {
                terms.add(new SignedTerm(node, positive));
            }
        } else if (node instanceof ParenthesesNode paren) {
            // Сохраняем ParenthesesNode как единый терм
            terms.add(new SignedTerm(paren, positive));
        } else {
            terms.add(new SignedTerm(node, positive));
        }
    }

    private boolean signedTermMultisetsEqual(List<SignedTerm> left, List<SignedTerm> right) {
        if (left.size() != right.size()) {
            return false;
        }
        List<SignedTerm> rightCopy = new ArrayList<>(right);
        for (SignedTerm l : left) {
            boolean found = false;
            for (int i = 0; i < rightCopy.size(); i++) {
                if (l.equals(rightCopy.get(i))) {
                    rightCopy.remove(i);
                    found = true;
                    break;
                }
            }
            if (!found) {
                return false;
            }
        }
        return true;
    }

    /**
     * Слагаемое со знаком. Нестатический вложенный класс, чтобы иметь доступ
     * к экземплярному структурному сравнению AST и согласованному структурному хешу.
     */
    private final class SignedTerm {
        final AstNode node;
        final boolean positive;

        SignedTerm(AstNode node, boolean positive) {
            this.node = node;
            this.positive = positive;
        }

        @Override
        public boolean equals(Object o) {
            if (this == o) return true;
            if (!(o instanceof SignedTerm that)) return false;
            return positive == that.positive
                    && TransitionMatcher.this.astStructuralEquals(node, that.node);
        }

        @Override
        public int hashCode() {
            return Objects.hash(astNodeStructuralHash(node), positive);
        }
    }

    // ==================== AST STRUCTURAL EQUALS ====================

    /**
     * Публичный статический структурный критерий равенства AST.
     * Единый источник правды для {@link TransitionMatcher} и {@link TransitionValidator}.
     */
    public static boolean astStructuralEquals(AstNode a, AstNode b) {
        if (a == b) return true;
        if (a == null || b == null) return false;
        if (a.getClass() != b.getClass()) return false;

        return switch (a) {
            case NumberNode n1 -> {
                NumberNode n2 = (NumberNode) b;
                yield n1.getValue().equals(n2.getValue());
            }
            case BinaryNode b1 -> {
                BinaryNode b2 = (BinaryNode) b;
                yield b1.getOperator() == b2.getOperator()
                        && astStructuralEquals(b1.getLeft(), b2.getLeft())
                        && astStructuralEquals(b1.getRight(), b2.getRight());
            }
            case UnaryNode u1 -> {
                UnaryNode u2 = (UnaryNode) b;
                yield u1.getOperator() == u2.getOperator()
                        && astStructuralEquals(u1.getOperand(), u2.getOperand());
            }
            case ChainNode c1 -> {
                ChainNode c2 = (ChainNode) b;
                if (c1.getOperands().size() != c2.getOperands().size()) yield false;
                if (!c1.getOperators().equals(c2.getOperators())) yield false;
                for (int i = 0; i < c1.getOperands().size(); i++) {
                    if (!astStructuralEquals(c1.getOperands().get(i), c2.getOperands().get(i))) yield false;
                }
                yield true;
            }
            case ParenthesesNode p1 -> {
                ParenthesesNode p2 = (ParenthesesNode) b;
                yield astStructuralEquals(p1.getInner(), p2.getInner());
            }
            default -> false;
        };
    }

    /** Структурный хеш, согласованный с {@link #astStructuralEquals(AstNode, AstNode)}. */
    private int astNodeStructuralHash(AstNode n) {
        if (n == null) return 0;
        return switch (n) {
            case NumberNode nn -> nn.getValue().hashCode();
            case BinaryNode bn -> Objects.hash(
                    bn.getOperator(),
                    astNodeStructuralHash(bn.getLeft()),
                    astNodeStructuralHash(bn.getRight()));
            case UnaryNode un -> Objects.hash(
                    un.getOperator(),
                    astNodeStructuralHash(un.getOperand()));
            case ChainNode cn -> {
                int h = cn.getOperators().hashCode();
                for (AstNode op : cn.getOperands()) {
                    h = 31 * h + astNodeStructuralHash(op);
                }
                yield h;
            }
            case ParenthesesNode pn -> astNodeStructuralHash(pn.getInner());
            default -> n.hashCode();
        };
    }

    // ==================== MATCH RESULT ====================

    /**
     * Результат структурного сопоставления перехода.
     */
    public static final class MatchResult {
        private final TransitionRule rule;
        private final MatchType type;

        private MatchResult(TransitionRule rule, MatchType type) {
            this.rule = rule;
            this.type = type;
        }

        public static MatchResult active(TransitionRule rule) {
            return new MatchResult(rule, MatchType.ACTIVE);
        }

        public static MatchResult limited(TransitionRule rule) {
            return new MatchResult(rule, MatchType.LIMITED);
        }

        public static MatchResult noMatch() {
            return new MatchResult(null, MatchType.NO_MATCH);
        }

        public boolean hasRule() {
            return rule != null;
        }

        public Optional<TransitionRule> getRule() {
            return Optional.ofNullable(rule);
        }

        public MatchType getType() {
            return type;
        }

        public boolean isActive() {
            return type == MatchType.ACTIVE;
        }

        public boolean isLimited() {
            return type == MatchType.LIMITED;
        }

        public boolean isNoMatch() {
            return type == MatchType.NO_MATCH;
        }

        @Override
        public String toString() {
            return "MatchResult{" + type + (rule != null ? ", rule=" + rule : "") + "}";
        }
    }

    /**
     * Тип результата структурного сопоставления.
     *
     * <p>Тип {@code RESERVED} отсутствует намеренно: {@link TransitionRule#OTHER}
     * не имеет структурного шаблона, поэтому матчер не может вернуть резервное правило.
     * Резервный статус обрабатывается на уровне реестра в {@link TransitionValidator}.
     */
    public enum MatchType {
        ACTIVE,
        LIMITED,
        NO_MATCH
    }
}
