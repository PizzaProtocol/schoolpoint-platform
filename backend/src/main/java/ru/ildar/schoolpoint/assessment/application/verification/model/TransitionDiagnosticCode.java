package ru.ildar.schoolpoint.assessment.application.verification.model;

import java.util.Set;

/**
 * Коды диагностики педагогических переходов.
 *
 * <p>Предоставляют программный доступ к причине классификации перехода
 * без необходимости парсить текстовые сообщения. Соответствуют приоритетам
 * {@link TransitionValidator} и метаданным {@link TransformationRuleRegistry}.
 *
 * <p>Структура кода: <b>PREFIХ_КАТЕГОРИЯ_ПРИЧИНА</b>, где префикс соответствует
 * {@link TransitionResult} (TF, NE, US, INV, VAL).
 */
public enum TransitionDiagnosticCode {

    // ==================== TECHNICAL_FAILURE (TF) ====================

    /**
     * Один из шагов находится в состоянии TECHNICAL_FAILURE с небюджетной причиной.
     * Для исчерпания бюджета/лимитов бит в шаге используется {@link #TF_BUDGET_EXHAUSTED}.
     * Источник: {@link ParsedStep.State#TECHNICAL_FAILURE} в fromStep или toStep.
     */
    TF_STEP_TECHNICAL_FAILURE("step_technical_failure", "Один из шагов имеет статус технического сбоя"),
/**
     * EquivalenceEngine вернул BUDGET_EXHAUSTED (исчерпан вычислительный бюджет/лимиты бит).
     * Источник: {@link EquivalenceEngine.EquivalenceResult#BUDGET_EXHAUSTED} или
     * {@link ParsedStep#getEvaluationErrorCode()} = BUDGET_EXHAUSTED/RESULT_BITS_EXCEEDED/TEMP_BITS_EXCEEDED.
     */

    /**
     * EquivalenceEngine вернул TECHNICAL_FAILURE (внутренний сбой движка эквивалентности).
     * Источник: {@link EquivalenceEngine.EquivalenceResult#TECHNICAL_FAILURE}.
     * Этот код используется, когда технический сбой произошел непосредственно в EquivalenceEngine,
     * а не в самих шагах (их состояние TECHNICAL_FAILURE обрабатывается через TF_STEP_TECHNICAL_FAILURE).
     * Различие важно для корректной диагностики: ошибка originates from the equivalence checking engine,
     * not from the student's step state.
     */
    TF_EQUIVALENCE_TECHNICAL_FAILURE("equivalence_technical_failure", "Внутренний технический сбой при проверке эквивалентности"),


    TF_BUDGET_EXHAUSTED("budget_exhausted", "Исчерпан вычислительный бюджет или превышены лимиты бит"),

    // ==================== NOT_EVALUABLE (NE) ====================

    /**
     * Один из шагов в состоянии PARSE_FAILED (ошибка разбора).
     * Источник: {@link ParsedStep.State#PARSE_FAILED} в fromStep или toStep.
     * Детали: {@link ParsedStep#getStudentErrorCode()} или {@link ParsedStep#getReferenceErrorCode()}.
     */
    NE_STEP_PARSE_FAILED("step_parse_failed", "Один из шагов не разобран (ошибка синтаксиса)"),

    /**
     * Один из шагов в состоянии PARSED_NOT_EVALUABLE (математическая ошибка при вычислении).
     * Источник: {@link ParsedStep.State#PARSED_NOT_EVALUABLE} в fromStep или toStep.
     * Детали: {@link ParsedStep#getEvaluationErrorCode()} (DIVISION_BY_ZERO, UNSUPPORTED_OPERATION, etc.).
     */
    NE_STEP_PARSED_NOT_EVALUABLE("step_parsed_not_evaluable", "Один из шагов разобран, но не вычислим (математическая ошибка)"),

    /**
     * EquivalenceEngine вернул NOT_EVALUABLE (хотя бы один шаг не имеет вычисленного значения).
     * Источник: {@link EquivalenceEngine.EquivalenceResult#NOT_EVALUABLE}.
     */
    NE_EQUIVALENCE_NOT_EVALUABLE("equivalence_not_evaluable", "Проверка эквивалентности невозможна: отсутствуют вычисленные значения"),

    // ==================== UNSUPPORTED (US) ====================

    /**
     * TransitionMatcher не нашёл структурное соответствие ни одному поддерживаемому правилу.
     * Источник: {@link TransitionMatcher#match(ParsedStep, ParsedStep)} вернул
     * {@link TransitionMatcher.MatchResult#noMatch()}.
     */
    US_NO_MATCHING_RULE("no_matching_rule", "Преобразование не соответствует ни одному поддерживаемому педагогическому правилу"),

    /**
     * Правило найдено структурно, но имеет статус LIMITED (требует уточнения AST/ОДЗ/уравнений).
     * Источник: {@link RuleSupportStatus#LIMITED} через {@link TransformationRuleRegistry}.
     * Не является ошибкой ученика — правило зарегистрировано, но не активно.
     */
    US_RULE_LIMITED("rule_limited", "Идентифицированное правило имеет ограниченную поддержку (требует уточнения AST/ОДЗ/уравнений)"),

    /**
     * Правило классифицировано как RESERVED (OTHER — неизвестное/пользовательское)
     * через {@link TransformationRuleRegistry}. Матчер не порождает этот код автоматически:
     * OTHER не имеет структурного шаблона и не назначается нераспознанным переходам.
     */
    US_RULE_RESERVED("rule_reserved", "Идентифицированное правило зарезервировано (не является педагогическим правилом)"),

    /**
     * Выражения идентичны (нет перехода).
     * Источник: {@link TransitionMatcher} определил структурную идентичность AST.
     */
    US_IDENTICAL_EXPRESSIONS("identical_expressions", "Выражения идентичны — это не переход"),

    // ==================== INVALID (INV) ====================

    /**
     * Правило идентифицировано и активно поддерживается, но значения выражений не эквивалентны.
     * Источник: {@link EquivalenceEngine.EquivalenceResult#NOT_EQUAL} при активно поддерживаемом правиле.
     * Это ошибка ученика: преобразование нарушает эквивалентность.
     */
    INV_EQUIVALENCE_NOT_EQUAL("equivalence_not_equal", "Математическая эквивалентность нарушена: значения выражений не равны"),

    // ==================== VALID (VAL) ====================

    /**
     * Переход допустим: правило идентифицировано, активно поддерживается, значения эквивалентны.
     * Источник: {@link TransitionMatcher} + {@link TransformationRuleRegistry} + {@link EquivalenceEngine}.
     */
    VAL_RULE_MATCHED_EQUIVALENT("rule_matched_equivalent", "Переход допустим: правило применено корректно, значения эквивалентны");

    private final String code;
    private final String defaultMessage;

    TransitionDiagnosticCode(String code, String defaultMessage) {
        this.code = code;
        this.defaultMessage = defaultMessage;
    }

    public String getCode() {
        return code;
    }

    public String getDefaultMessage() {
        return defaultMessage;
    }

    /**
     * Возвращает категорию результата, к которой относится код.
     */
    public TransitionResult getTransitionResult() {
        return switch (this) {
            case TF_STEP_TECHNICAL_FAILURE, TF_EQUIVALENCE_TECHNICAL_FAILURE, TF_BUDGET_EXHAUSTED ->
                    TransitionResult.TECHNICAL_FAILURE;
            case NE_STEP_PARSE_FAILED, NE_STEP_PARSED_NOT_EVALUABLE, NE_EQUIVALENCE_NOT_EVALUABLE ->
                    TransitionResult.NOT_EVALUABLE;
            case US_NO_MATCHING_RULE, US_RULE_LIMITED, US_RULE_RESERVED, US_IDENTICAL_EXPRESSIONS ->
                    TransitionResult.UNSUPPORTED;
            case INV_EQUIVALENCE_NOT_EQUAL -> TransitionResult.INVALID;
            case VAL_RULE_MATCHED_EQUIVALENT -> TransitionResult.VALID;
        };
    }

    /**
     * Находит код по строковому идентификатору (case-insensitive).
     */
    public static TransitionDiagnosticCode fromCode(String code) {
        if (code == null) return null;
        for (TransitionDiagnosticCode c : values()) {
            if (c.name().equalsIgnoreCase(code) || c.code.equalsIgnoreCase(code)) {
                return c;
            }
        }
        return null;
    }

    /**
     * Набор всех кодов категории UNSUPPORTED для удобства проверок в тестах.
     */
    public static final Set<TransitionDiagnosticCode> UNSUPPORTED_CODES = Set.of(
            US_NO_MATCHING_RULE,
            US_RULE_LIMITED,
            US_RULE_RESERVED,
            US_IDENTICAL_EXPRESSIONS
    );
}
