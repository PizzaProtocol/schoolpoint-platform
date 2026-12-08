package ru.ildar.schoolpoint.assessment.application.verification.rule;

import ru.ildar.schoolpoint.assessment.application.verification.model.TransitionResult;
import ru.ildar.schoolpoint.assessment.application.verification.model.TransitionRule;

/**
 * Статус готовности и поддержки правила преобразования.
 *
 * <p>Отражает текущую стадию правила в рамках Stage 6.5.2.
 * Не меняется без явного архитектурного решения.
 */
public enum RuleSupportStatus {
    /**
     * Правило математически корректно и допустимо для педагогического применения:
     * преобразование не требует уравнений/неравенств, проверки ОДЗ, доказательства ненулевости,
     * тригонометрии или систем подстановок.
     * <p>
     * Это означает: правило <b>математически готово</b> к реализации AST-матчера и валидатора
     * в Task 3/4. Совместимость с конкретной структурой AST и алгоритмами сопоставления
     * устанавливается при реализации матчера (Task 3) и не гарантируется данным статусом.
     */
    MATHEMATICALLY_VALID,

    /**
     * Правило полностью реализовано на уровне компонентов: AST-матчер и валидатор предусловий
     * написаны, протестированы (unit/integration тесты компонентов) и работают корректно.
     * <p>
     * Переход в этот статус возможен после завершения Task 4 (TransitionValidator).
     * <p>
     * <b>Важно:</b> этот статус <b>не означает</b> автоматического включения правила
     * в основной процесс педагогической проверки ученических решений.
     * Фактическая интеграция в пайплайн проверки выполняется в Task 6 (Integration)
     * и подтверждается отдельно.
     */
    IMPLEMENTED,

    /**
     * Правило зарегистрировано в каталоге, но имеет ограниченную/частичную поддержку:
     * - требует уточнения семантики при поддержке уравнений/неравенств в AST
     *   ({@link TransitionRule#TRANSPOSE_TERM});
     * - требует проверки области определения (ОДЗ) и уточнения семантики
     *   при реализации ({@link TransitionRule#POWER_ROOT}, {@link TransitionRule#LOG_EXP});
     * - требует уточнения семантики при реализации
     *   ({@link TransitionRule#TRIG_IDENTITY}, {@link TransitionRule#SUBSTITUTION});
     * - требует поддержки уравнений/неравенств в AST или доказательства ненулевости/ОДЗ,
     *   чего текущий AST не обеспечивает ({@link TransitionRule#ADD_SUBTRACT_SAME_EXPRESSION},
     *   {@link TransitionRule#MULTIPLY_DIVIDE_SAME_EXPRESSION},
     *   {@link TransitionRule#REDUCE_FRACTION}, {@link TransitionRule#MULTIPLY_DIVIDE_FRACTION}).
     * <p>
     * Такие правила НЕ используются в активной педагогической проверке до уточнения AST
     * и явного перевода в статус {@code MATHEMATICALLY_VALID} (математическая допустимость)
     * и затем {@code IMPLEMENTED} (фактическая готовность компонентов).
     */
    LIMITED,

    /**
     * Резервное значение для неизвестных/пользовательских преобразований
     * ({@link TransitionRule#OTHER}). Не является педагогическим правилом.
     * Классифицируется как {@link TransitionResult#UNSUPPORTED}.
     *
     * <p>Матчер не присваивает этот статус автоматически: {@code OTHER} не имеет
     * структурного шаблона. Статус используется реестром и защитной проверкой
     * {@code TransitionValidator}.
     */
    RESERVED
}
