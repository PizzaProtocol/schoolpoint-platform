package ru.ildar.schoolpoint.assessment.application.verification;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import ru.ildar.schoolpoint.assessment.application.verification.model.ParsedStep;
import ru.ildar.schoolpoint.assessment.application.verification.model.TransitionRule;
import ru.ildar.schoolpoint.assessment.application.verification.rule.TransformationRuleRegistry;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Lexer;

import java.util.Optional;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Тесты {@link TransitionMatcher} — структурного сопоставления переходов.
 *
 * <p>Покрывает три поддерживаемых правила:
 * <ul>
 *   <li>{@link TransitionRule#DISTRIBUTIVE_EXPAND} — раскрытие скобок с сохранением знаков</li>
 *   <li>{@link TransitionRule#DISTRIBUTIVE_FACTOR} — вынесение общего множителя с сохранением знаков</li>
 *   <li>{@link TransitionRule#REORDER_TERMS} — перестановка слагаемых/множителей с сохранением знаков/глубины скобок</li>
 * </ul>
 * <p>Правило {@link TransitionRule#COMBINE_LIKE_TERMS} не распознаётся на текущем AST
 * (статус MATHEMATICALLY_VALID, но активная поддержка отсутствует).
 */
class TransitionMatcherTest {

    private TransitionMatcher matcher;
    private StepNormalizer normalizer;

    @BeforeEach
    void setUp() {
        matcher = new TransitionMatcher(new TransformationRuleRegistry());
        normalizer = new StepNormalizer();
    }

    private ParsedStep parse(String expr) {
        return normalizer.normalizeStudentStep(expr);
    }

    private TransitionMatcher.MatchResult match(String from, String to) {
        return matcher.match(parse(from), parse(to));
    }

    // ==================== DISTRIBUTIVE_EXPAND (positive) ====================

    @ParameterizedTest
    @MethodSource("distributiveExpandValidCases")
    void match_distributiveExpand_valid(String from, String to) {
        TransitionMatcher.MatchResult result = match(from, to);
        assertTrue(result.isActive(), "Expected ACTIVE DISTRIBUTIVE_EXPAND for: " + from + " → " + to);
        assertTrue(result.getRule().isPresent());
        assertEquals(TransitionRule.DISTRIBUTIVE_EXPAND, result.getRule().get());
    }

    static Stream<Arguments> distributiveExpandValidCases() {
        return Stream.of(
                // Базовые: число * (сумма)
                Arguments.of("2*(3+4)", "2*3+2*4"),
                Arguments.of("5*(2+3)", "5*2+5*3"),
                // Разность: число * (a - b) -> a*b - a*c
                Arguments.of("2*(3-4)", "2*3-2*4"),
                Arguments.of("3*(4-1)", "3*4-3*1"),
                // Множественные множители снаружи
                Arguments.of("2*3*(4+5)", "2*3*4+2*3*5"),
                Arguments.of("2*3*(4-5)", "2*3*4-2*3*5"),
                // Скобки не на первом месте
                Arguments.of("(3+4)*2", "3*2+4*2"),
                Arguments.of("(3-4)*2", "3*2-4*2"),
                Arguments.of("(3+4)*2*5", "3*2*5+4*2*5"),
                // Вложенные структуры внутри скобок
                Arguments.of("2*(3+4*5)", "2*3+2*4*5"),
                Arguments.of("2*(3*4-5)", "2*3*4-2*5"),
                // Сохранение кратности повторяющихся множителей
                Arguments.of("2*2*(3+4)", "2*2*3+2*2*4"),
                Arguments.of("3*3*(5-2)", "3*3*5-3*3*2")
        );
    }

    // ==================== DISTRIBUTIVE_EXPAND (negative) ====================

    @ParameterizedTest
    @MethodSource("distributiveExpandInvalidCases")
    void match_distributiveExpand_invalid(String from, String to) {
        TransitionMatcher.MatchResult result = match(from, to);
        assertFalse(result.isActive(), "Should NOT match ACTIVE DISTRIBUTIVE_EXPAND: " + from + " → " + to);
    }

    static Stream<Arguments> distributiveExpandInvalidCases() {
        return Stream.of(
                // Неверный знак при раскрытии (плюс вместо минуса)
                Arguments.of("2*(3-4)", "2*3+2*4"),
                Arguments.of("3*(5-1)", "3*5+3*1"),
                // Неверный знак при раскрытии (минус вместо плюса)
                Arguments.of("2*(3+4)", "2*3-2*4"),
                // Не умножение снаружи (деление)
                Arguments.of("2/(3+4)", "2/3+2/4"),
                Arguments.of("6/(2+1)", "6/2+6/1"),
                // Отсутствие скобок / не распределительная форма
                Arguments.of("2*3+4", "6+4"),
                Arguments.of("2+3*4", "2+12"),
                // Неполное распределение (пропущен один множитель)
                Arguments.of("2*3*(4+5)", "2*3*4+5")
        );
    }

    // ==================== DISTRIBUTIVE_FACTOR (positive) ====================

    @ParameterizedTest
    @MethodSource("distributiveFactorValidCases")
    void match_distributiveFactor_valid(String from, String to) {
        TransitionMatcher.MatchResult result = match(from, to);
        assertTrue(result.isActive(), "Expected ACTIVE DISTRIBUTIVE_FACTOR for: " + from + " → " + to);
        assertTrue(result.getRule().isPresent());
        assertEquals(TransitionRule.DISTRIBUTIVE_FACTOR, result.getRule().get());
    }

    static Stream<Arguments> distributiveFactorValidCases() {
        return Stream.of(
                // Базовые: общий множитель слева, сумма
                Arguments.of("2*3+2*4", "2*(3+4)"),
                Arguments.of("5*2+5*3", "5*(2+3)"),
                // Разность: общий множитель слева, разность
                Arguments.of("2*3-2*4", "2*(3-4)"),
                Arguments.of("3*4-3*1", "3*(4-1)"),
                // Множественные общие множители
                Arguments.of("2*3*4+2*3*5", "2*3*(4+5)"),
                Arguments.of("2*3*4-2*3*5", "2*3*(4-5)"),
                // Общий множитель справа (коммутативность в цепочке)
                Arguments.of("3*2+4*2", "(3+4)*2"),
                // Общий множитель 2*3 выносится
                Arguments.of("5*2*3+4*2*3", "(5+4)*2*3"),
                // Сохранение кратности
                Arguments.of("2*2*3+2*2*4", "2*2*(3+4)"),
                Arguments.of("3*3*5-3*3*2", "3*3*(5-2)")
        );
    }

    // ==================== DISTRIBUTIVE_FACTOR (negative) ====================

    @ParameterizedTest
    @MethodSource("distributiveFactorInvalidCases")
    void match_distributiveFactor_invalid(String from, String to) {
        TransitionMatcher.MatchResult result = match(from, to);
        assertFalse(result.isActive(), "Should NOT match ACTIVE DISTRIBUTIVE_FACTOR: " + from + " → " + to);
    }

    static Stream<Arguments> distributiveFactorInvalidCases() {
        return Stream.of(
                // Неверный знак в скобках (плюс вместо минуса)
                Arguments.of("2*3-2*4", "2*(3+4)"),
                Arguments.of("5*7-5*2", "5*(7+2)"),
                // Неверный знак в скобках (минус вместо плюса)
                Arguments.of("2*3+2*4", "2*(3-4)"),
                // Нет общего множителя
                Arguments.of("2*3+4*5", "2*3+4*5"),
                Arguments.of("2*3+4*5", "1*(2*3+4*5)"),
                // Смешанные * и / в цепочках
                Arguments.of("2/3+2/4", "2*(1/3+1/4)"),
                Arguments.of("6/2+6/3", "6*(1/2+1/3)"),
                // Отсутствует ParenthesesNode с суммой в результате
                Arguments.of("2*3+2*4", "2*3+2*4")
        );
    }

    // ==================== REORDER_TERMS (positive) ====================

    @ParameterizedTest
    @MethodSource("reorderTermsValidCases")
    void match_reorderTerms_valid(String from, String to) {
        TransitionMatcher.MatchResult result = match(from, to);
        assertTrue(result.isActive(), "Expected ACTIVE REORDER_TERMS for: " + from + " → " + to);
        assertTrue(result.getRule().isPresent());
        assertEquals(TransitionRule.REORDER_TERMS, result.getRule().get());
    }

    static Stream<Arguments> reorderTermsValidCases() {
        return Stream.of(
                // Перестановка слагаемых в сумме (только плюсы)
                Arguments.of("2+3+4", "4+2+3"),
                Arguments.of("1+2+3+4", "4+3+2+1"),
                Arguments.of("5+10+15", "15+5+10"),
                // Перестановка слагаемых с минусами (знаки сохраняются)
                Arguments.of("10-3+2", "2+10-3"),
                Arguments.of("5-2+8-1", "8-1+5-2"),
                // Перестановка с сохранением структуры скобок: (2+3)+4 → 4+(2+3)
                Arguments.of("(2+3)+4", "4+(2+3)"),
                // Перестановка множителей в чистом произведении
                Arguments.of("2*3*4", "4*2*3"),
                Arguments.of("2*3*4*5", "5*3*2*4"),
                Arguments.of("2*3", "3*2"),
                // Вложенные структуры: ParenthesesNode с ChainNode/BinaryNode внутри
                Arguments.of("2*(3*4)", "2*(4*3)"),
                Arguments.of("2*(3+4)", "2*(4+3)"),
                // Сохранение кратности
                Arguments.of("2*2*3", "3*2*2"),
                Arguments.of("5+5+10", "10+5+5"),
                // Вложенное вычитание: a - (b - c) → a - b + c
                Arguments.of("10-(3-2)", "10-3+2"),
                Arguments.of("20-(5-3)", "20-5+3"),
                Arguments.of("100-(20-5)", "100-20+5")
        );
    }

    // ==================== REORDER_TERMS (negative) ====================

    @ParameterizedTest
    @MethodSource("reorderTermsInvalidCases")
    void match_reorderTerms_invalid(String from, String to) {
        TransitionMatcher.MatchResult result = match(from, to);
        assertFalse(result.isActive(), "Should NOT match ACTIVE REORDER_TERMS: " + from + " → " + to);
    }

    static Stream<Arguments> reorderTermsInvalidCases() {
        return Stream.of(
                // Смена знаков (не перестановка, а математическое изменение)
                Arguments.of("2+3", "2-3"),
                Arguments.of("10-3", "10+3"),
                Arguments.of("5-2+1", "5+2-1"),
                // Изменение ассоциативности (не перестановка): (2+3)+4 → 2+(3+4)
                Arguments.of("(2+3)+4", "2+(3+4)"),
                Arguments.of("(10-3)+2", "10-(3+2)"),
                Arguments.of("(5+5)+10", "5+(5+10)"),
                // Смешанные * и / в перестановке
                Arguments.of("8/4/2", "2/4/8"),
                Arguments.of("6*2/3", "3/2*6"),
                Arguments.of("12/3*2", "2*12/3"),
                // Идентичные выражения (не переход)
                Arguments.of("2+3+4", "2+3+4"),
                Arguments.of("2*3*4", "2*3*4"),
                // Вложенное вычитание: недопустимые преобразования
                Arguments.of("10-(3+2)", "10-3-2"),
                Arguments.of("10-(3-2)", "10-3-2"),
                Arguments.of("10-(3-2)", "10-2+3")
        );
    }

    // ==================== EDGE CASES & UNSUPPORTED ====================

    @Test
    void match_returnsNoMatch_whenNoAst() {
        ParsedStep from = ParsedStep.studentParseFailed("x", "x", Lexer.Mode.L_EXT,
                ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionStudentErrorCode.UNEXPECTED_TOKEN, "");
        ParsedStep to = normalizer.normalizeStudentStep("2+2");

        TransitionMatcher.MatchResult result = matcher.match(from, to);
        assertTrue(result.isNoMatch());
    }

    @Test
    void match_returnsNoMatch_whenTechnicalFailure() {
        ParsedStep from = ParsedStep.technicalFailure("2+2", "2+2", Lexer.Mode.L_EXT,
                ru.ildar.schoolpoint.assessment.application.verification.model.VerificationInputRole.STUDENT_ANSWER,
                ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationErrorCode.BUDGET_EXHAUSTED, "");
        ParsedStep to = normalizer.normalizeStudentStep("2+2");

        TransitionMatcher.MatchResult result = matcher.match(from, to);
        assertTrue(result.isNoMatch());
    }

    @Test
    void match_returnsNoMatch_forIdenticalAst() {
        TransitionMatcher.MatchResult result = match("2+3", "2+3");
        assertTrue(result.isNoMatch(), "Identical AST should not be a transition");
    }

    @Test
    void match_returnsNoMatch_forCombineLikeTerms() {
        // COMBINE_LIKE_TERMS имеет статус MATHEMATICALLY_VALID, не должен матчиться как ACTIVE
        TransitionMatcher.MatchResult result = match("2*3+4*3", "(2+4)*3");
        // Оно структурно совпадает с DISTRIBUTIVE_FACTOR, поэтому может вернуть ACTIVE FACTOR
        // но НЕ должно вернуть COMBINE_LIKE_TERMS
        if (result.isActive()) {
            assertNotEquals(TransitionRule.COMBINE_LIKE_TERMS, result.getRule().get(),
                    "COMBINE_LIKE_TERMS must not be matched as ACTIVE (LIMITED status)");
        }
    }

    @Test
    void match_returnsNoMatch_forLimitedRules_viaRegistry() {
        // Проверяем через реестр, что LIMITED правила не считаются активными
        TransformationRuleRegistry registry = new TransformationRuleRegistry();
        assertFalse(registry.getMetadata(TransitionRule.ADD_SUBTRACT_SAME_EXPRESSION).isActivelySupported());
        assertFalse(registry.getMetadata(TransitionRule.MULTIPLY_DIVIDE_SAME_EXPRESSION).isActivelySupported());
        assertFalse(registry.getMetadata(TransitionRule.REDUCE_FRACTION).isActivelySupported());
        assertFalse(registry.getMetadata(TransitionRule.MULTIPLY_DIVIDE_FRACTION).isActivelySupported());
        assertFalse(registry.getMetadata(TransitionRule.TRANSPOSE_TERM).isActivelySupported());
        assertFalse(registry.getMetadata(TransitionRule.POWER_ROOT).isActivelySupported());
        assertFalse(registry.getMetadata(TransitionRule.LOG_EXP).isActivelySupported());
        assertFalse(registry.getMetadata(TransitionRule.TRIG_IDENTITY).isActivelySupported());
        assertFalse(registry.getMetadata(TransitionRule.SUBSTITUTION).isActivelySupported());
    }

    @Test
    void match_returnsNoMatch_forReservedOther_viaRegistry() {
        // OTHER имеет статус RESERVED
        TransformationRuleRegistry registry = new TransformationRuleRegistry();
        assertFalse(registry.getMetadata(TransitionRule.OTHER).isActivelySupported());
        assertTrue(registry.getMetadata(TransitionRule.OTHER).isReserved());
    }

    @Test
    void match_activatesOnlyImplementedRules() {
        TransformationRuleRegistry registry = new TransformationRuleRegistry();
        // IMPLEMENTED правила активны
        assertTrue(registry.getMetadata(TransitionRule.DISTRIBUTIVE_EXPAND).isActivelySupported());
        assertTrue(registry.getMetadata(TransitionRule.DISTRIBUTIVE_FACTOR).isActivelySupported());
        assertTrue(registry.getMetadata(TransitionRule.REORDER_TERMS).isActivelySupported());
        // MATHEMATICALLY_VALID не активен: COMBINE_LIKE_TERMS не распознаётся матчером
        assertFalse(registry.getMetadata(TransitionRule.COMBINE_LIKE_TERMS).isActivelySupported());
        // LIMITED не активен
        assertFalse(registry.getMetadata(TransitionRule.REDUCE_FRACTION).isActivelySupported());
        // RESERVED не активен
        assertFalse(registry.getMetadata(TransitionRule.OTHER).isActivelySupported());
    }

    @Test
    void match_resultContainsMatchType() {
        // Проверяем, что MatchResult содержит информацию о типе совпадения
        TransitionMatcher.MatchResult activeResult = match("2*(3+4)", "2*3+2*4");
        assertTrue(activeResult.isActive());
        assertEquals(TransitionMatcher.MatchType.ACTIVE, activeResult.getType());

        TransitionMatcher.MatchResult noMatchResult = match("2+3", "2*2");
        assertTrue(noMatchResult.isNoMatch());
        assertEquals(TransitionMatcher.MatchType.NO_MATCH, noMatchResult.getType());
    }


    // ==================== REDUCE_FRACTION (LIMITED) ====================

    @ParameterizedTest
    @MethodSource("reduceFractionValidCases")
    void match_reduceFraction_valid(String from, String to) {
        TransitionMatcher.MatchResult result = match(from, to);
        assertTrue(result.isLimited(), "Expected LIMITED REDUCE_FRACTION for: " + from + " → " + to);
        assertTrue(result.getRule().isPresent());
        assertEquals(TransitionRule.REDUCE_FRACTION, result.getRule().get());
    }

    static Stream<Arguments> reduceFractionValidCases() {
        return Stream.of(
                // Структурные: (6*2)/2 → 6
                Arguments.of("(6*2)/2", "6"),
                // Числовые через НОД: 10/2 → 5
                Arguments.of("10/2", "5"),
                Arguments.of("15/3", "5"),
                // (12*3)/(4*3) → 3 (целевая дробь несократима)
                Arguments.of("(12*3)/(4*3)", "3"),
                // 6/4 → 3/2
                Arguments.of("6/4", "3/2"),
                // (6*10)/(4*5) → 3
                Arguments.of("(6*10)/(4*5)", "3"),
                // Вложенные: ((2*3)*4)/(2*4) → 3
                Arguments.of("((2*3)*4)/(2*4)", "3"),
                // Смешанные: (6*4)/(2*8) = 24/16 = 3/2
                Arguments.of("(6*4)/(2*8)", "3/2"),
                // 24/2/3 → 4 (левоассоциативность: (24/2)/3 = 12/3 = 4)
                Arguments.of("24/2/3", "4"),
                // Нулевой числитель: 0/2 → 0
                Arguments.of("0/2", "0"),
                // (0*5)/(2*3) → 0
                Arguments.of("(0*5)/(2*3)", "0"),
                // Унарные знаки: -2/4 → -1/2
                Arguments.of("-2/4", "-1/2"),
                // Унарный знак в знаменателе: 2/-4 → -1/2
                Arguments.of("2/-4", "-1/2"),
                // Унарные знаки в числителе и знаменателе: -2/-4 → 1/2
                Arguments.of("-2/-4", "1/2")
        );
    }

    @ParameterizedTest
    @MethodSource("reduceFractionInvalidCases")
    void match_reduceFraction_invalid(String from, String to) {
        TransitionMatcher.MatchResult result = match(from, to);
        assertFalse(result.isLimited(), "Should NOT match LIMITED REDUCE_FRACTION: " + from + " → " + to);
        // Может вернуть NO_MATCH или другое правило, но не LIMITED REDUCE_FRACTION
        if (result.isLimited()) {
            assertNotEquals(TransitionRule.REDUCE_FRACTION, result.getRule().get());
        }
    }

    static Stream<Arguments> reduceFractionInvalidCases() {
        return Stream.of(
                // Не сокращается: 10/3
                Arguments.of("10/3", "10/3"),
                // Деление на ноль
                Arguments.of("10/0", "10/0"),
                Arguments.of("0/0", "0/0"),
                // Сложение внутри дроби (не поддерживается)
                Arguments.of("(2+3)/5", "1"),
                // Не сокращается структурно
                Arguments.of("7/3", "7/3"),
                // Не дробь
                Arguments.of("2+3", "5"),
                // Разные выражения
                Arguments.of("10/2", "4"),
                // Нулевой числитель без сокращения: gcd(0,1)=1 — не считается REDUCE_FRACTION
                Arguments.of("0/1", "0"),
                Arguments.of("0*2/1", "0"),
                // Нулевой числитель, но значения не равны — не сокращение
                Arguments.of("0/2", "1"),
                // BLOCKER-3.9: целевая дробь сократима — это расширение, а не сокращение
                Arguments.of("2/4", "4/8"),
                Arguments.of("2/4", "6/12"),
                Arguments.of("2/4", "3/6"),
                // Идентичные дроби — не переход
                Arguments.of("2/4", "2/4"),
                // Целевая дробь 12/4 сократима, хотя значение совпадает — не результат сокращения
                Arguments.of("(12*3)/(4*3)", "12/4")
        );
    }



    @ParameterizedTest
    @MethodSource("reduceFractionNumericGcdCases")
    void match_reduceFraction_numericGcd_valid(String from, String to) {
        TransitionMatcher.MatchResult result = match(from, to);
        assertTrue(result.isLimited(), "Expected LIMITED REDUCE_FRACTION for: " + from + " → " + to);
        assertTrue(result.getRule().isPresent());
        assertEquals(TransitionRule.REDUCE_FRACTION, result.getRule().get());
    }

    static Stream<Arguments> reduceFractionNumericGcdCases() {
        return Stream.of(
                // Числовые через НОД: (6*10)/(4*5) -> 3
                Arguments.of("(6*10)/(4*5)", "3"),
                // 10/2 -> 5
                Arguments.of("10/2", "5"),
                // 15/3 -> 5
                Arguments.of("15/3", "5"),
                // 100/25 -> 4
                Arguments.of("100/25", "4"),
                // (2*3*5)/(3*5) -> 2
                Arguments.of("(2*3*5)/(3*5)", "2"),
                // 100/4 -> 25
                Arguments.of("100/4", "25"),
                // (12*15)/(6*10) -> 3
                Arguments.of("(12*15)/(6*10)", "3")
        );
    }



    @ParameterizedTest
    @MethodSource("reduceFractionMixedMulDivCases")
    void match_reduceFraction_mixedMulDiv_valid(String from, String to) {
        TransitionMatcher.MatchResult result = match(from, to);
        assertTrue(result.isLimited(), "Expected LIMITED REDUCE_FRACTION for: " + from + " → " + to);
        assertTrue(result.getRule().isPresent());
        assertEquals(TransitionRule.REDUCE_FRACTION, result.getRule().get());
    }

    static Stream<Arguments> reduceFractionMixedMulDivCases() {
        return Stream.of(
                // Смешанные цепочки умножения и деления
                // 24 / 2 * 3 = (24/2)*3 = 12*3 = 36
                Arguments.of("24/2*3", "36"),
                // 24 * 3 / 2 = (24*3)/2 = 72/2 = 36
                Arguments.of("24*3/2", "36"),
                // 2 * 3 / 4 * 5 = ((2*3)/4)*5 = (6/4)*5 = 30/4 = 15/2
                Arguments.of("2*3/4*5", "15/2"),
                // 100 / 5 * 2 = (100/5)*2 = 20*2 = 40
                Arguments.of("100/5*2", "40"),
                // (6*10) / (2*3) = 60/6 = 10
                Arguments.of("(6*10)/(2*3)", "10"),
                // 0 * 5 / 2 = 0
                Arguments.of("0*5/2", "0"),
                // 0 / 5 * 2 = 0
                Arguments.of("0/5*2", "0")
        );
    }


    // ==================== REDUCE_FRACTION — Matrix cases (Этап 7, task 7.1/7.4) ====================

    @ParameterizedTest
    @MethodSource("reduceFractionMatrixCases")
    void match_reduceFraction_matrix_valid(String from, String to) {
        TransitionMatcher.MatchResult result = match(from, to);
        assertTrue(result.isLimited(), "Expected LIMITED REDUCE_FRACTION for matrix: " + from + " → " + to);
        assertTrue(result.getRule().isPresent());
        assertEquals(TransitionRule.REDUCE_FRACTION, result.getRule().get());
    }

    static Stream<Arguments> reduceFractionMatrixCases() {
        return Stream.of(
                // Matrix 6/18 — корректное сокращение, gcd=6
                Arguments.of("6/18", "1/3"),
                // Matrix 0/n — нулевой числитель: matcher классифицирует как LIMITED REDUCE_FRACTION,
                // а UI/Step Engine отдельно различает нормализацию нуля.
                Arguments.of("0/5", "0"),
                Arguments.of("0/18", "0")
        );
    }

    @ParameterizedTest
    @MethodSource("reduceFractionMatrixInvalidCases")
    void match_reduceFraction_matrix_invalid(String from, String to) {
        TransitionMatcher.MatchResult result = match(from, to);
        assertFalse(result.isLimited(), "Should NOT match LIMITED REDUCE_FRACTION for matrix: " + from + " → " + to);
        if (result.isLimited()) {
            assertNotEquals(TransitionRule.REDUCE_FRACTION, result.getRule().get());
        }
    }

    static Stream<Arguments> reduceFractionMatrixInvalidCases() {
        return Stream.of(
                // Некорректное сокращение: 6/18 → 2/3 (gcd неверный, должен быть 6, а не 3)
                Arguments.of("6/18", "2/3"),
                // Некорректное сокращение: 6/18 → 1/2 (неверный делитель)
                Arguments.of("6/18", "1/2"),
                // Несократимая дробь 5/7 → 5/7 (negative contract)
                Arguments.of("5/7", "5/7"),
                // Потеря знака: −6/18 → 1/3 (знак должен сохраниться в числителе)
                Arguments.of("-6/18", "1/3"),
                // Несократимая: −2/5 → −2/5 (идентичное, не переход)
                Arguments.of("-2/5", "-2/5"),
                // 5/4 → 5/4 (идентичное, не переход)
                Arguments.of("5/4", "5/4")
        );
    }
}
