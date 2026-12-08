package ru.ildar.schoolpoint.assessment.application.verification.rule;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.assessment.application.verification.model.TransitionRule;

import java.util.Collections;
import java.util.EnumMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;

/**
 * Централизованный реестр правил преобразований (Transformation Rule Registry).
 *
 * <p>Единый источник сведений о метаданных правил, построенный поверх {@link TransitionRule}.
 * Не создаёт второй дублирующий каталог — использует существующий enum как идентификаторы.
 *
 * <p>Обеспечивает:
 * <ul>
 *   <li>Получение метаданных по {@link TransitionRule} или строковому коду.</li>
 *   <li>Фильтрацию правил, математически допустимых для педагогического применения
 *       ({@link RuleSupportStatus#MATHEMATICALLY_VALID}).</li>
 *   <li>Явное разделение: {@link RuleSupportStatus#MATHEMATICALLY_VALID}
 *       (математически корректно, готовы к реализации матчера в Task 3/4),
 *       {@link RuleSupportStatus#IMPLEMENTED} (реализовано и проверено на уровне компонентов
 *       после Task 4; содержит DISTRIBUTIVE_EXPAND, DISTRIBUTIVE_FACTOR, REORDER_TERMS),
 *       {@link RuleSupportStatus#LIMITED}
 *       (требуют уточнения AST/ОДЗ/ненулевости/уравнений),
 *       {@link RuleSupportStatus#RESERVED} (OTHER — не педагогическое правило).</li>
 *   <li>Диагностические описания для отказов/логирования.</li>
 * </ul>
 *
 * <p>Потокобезопасен для чтения после инициализации (immutable map).
 */
@Component
public final class TransformationRuleRegistry {

    private final Map<TransitionRule, RuleMetadata> metadataByRule;
    private final Map<String, RuleMetadata> metadataByCode;

    public TransformationRuleRegistry() {
        EnumMap<TransitionRule, RuleMetadata> byRule = new EnumMap<>(TransitionRule.class);

        // === IMPLEMENTED правила (матчер распознаёт их, компонентные тесты есть) ===
        // Фактическая интеграция в основной процесс проверки — Task 6.
        // COMBINE_LIKE_TERMS остаётся MATHEMATICALLY_VALID: матчер его не распознаёт.

        register(byRule, RuleMetadata.builder(TransitionRule.DISTRIBUTIVE_EXPAND)
                .mathematicalDescription("Раскрытие скобок по дистрибутивному закону: a(b + c) = ab + ac.")
                .applicabilityConditions("Левая сторона содержит умножение выражения на сумму/разность в скобках (ChainNode с FRACTION/PARENTHESES внутри).")
                .domainConstraints("Идентичность верна для всех вещественных/комплексных чисел. Без ограничений ОДЗ.")
                .supportStatus(RuleSupportStatus.IMPLEMENTED)
                .diagnosticDescription("Проверяется: внешнее умножение распределяется на каждый слагаемое внутри скобок; структура остальных частей не меняется.")
                .exampleTransformations(List.of("2(x + 3) → 2x + 6", "(a - b)c → ac - bc"))
                .build());

        register(byRule, RuleMetadata.builder(TransitionRule.DISTRIBUTIVE_FACTOR)
                .mathematicalDescription("Вынесение общего множителя (сборка слагаемых): ab + ac = a(b + c). Обратное к раскрытию скобок.")
                .applicabilityConditions("Сумма/разность содержит слагаемые с общим множителем, который можно вынести за скобку.")
                .domainConstraints("Идентичность верна для всех значений. Без ограничений ОДЗ.")
                .supportStatus(RuleSupportStatus.IMPLEMENTED)
                .diagnosticDescription("Проверяется: выносится общий множитель; оставшиеся в скобках слагаемые соответствуют исходным после деления.")
                .exampleTransformations(List.of("2x + 6 → 2(x + 3)", "ax - ay → a(x - y)"))
                .build());

        register(byRule, RuleMetadata.builder(TransitionRule.COMBINE_LIKE_TERMS)
                .mathematicalDescription("Объединение подобных слагаемых (сложение коэффициентов при одинаковых базисах).")
                .applicabilityConditions("Выражение содержит слагаемые с идентичной переменной частью (одной степени/базы).")
                .domainConstraints("Арифметика коэффициентов точна (рациональные числа). Без ограничений ОДЗ.")
                .supportStatus(RuleSupportStatus.MATHEMATICALLY_VALID)
                .diagnosticDescription("Проверяются: коэффициенты при одинаковых базисах складываются/вычитаются; остальные слагаемые не меняются.")
                .exampleTransformations(List.of("2x + 3x → 5x", "4y - 2y + 3 → 2y + 3"))
                .build());

        register(byRule, RuleMetadata.builder(TransitionRule.REORDER_TERMS)
                .mathematicalDescription("Упорядочивание слагаемых/множителей по коммутативности/ассоциативности сложения и умножения.")
                .applicabilityConditions("Выражение представляет сумму (ChainNode с +) или произведение (ChainNode с *), порядок слагаемых/множителей меняется.")
                .domainConstraints("Только перестановка, без изменения знаков или структуры. Без ограничений ОДЗ.")
                .supportStatus(RuleSupportStatus.IMPLEMENTED)
                .diagnosticDescription("Проверяется: мультимножество слагаемых/множителей не меняется; меняется только порядок.")
                .exampleTransformations(List.of("x + 3 + 2x → 2x + x + 3", "a·b·c → c·b·a"))
                .build());

        // === LIMITED правила (требуют уравнений/неравенств в AST, доказательства ненулевости, ОДЗ, знакового анализа) ===

        register(byRule, RuleMetadata.builder(TransitionRule.ADD_SUBTRACT_SAME_EXPRESSION)
                .mathematicalDescription("Сложение или вычитание одного и того же выражения в обе части уравнения/неравенства. Сохраняет эквивалентность.")
                .applicabilityConditions("Обе стороны имеют структуру уравнения/неравенства (отношение с =, ≠, <, >, ≤, ≥). Вычитаемое/прибавляемое выражение идентично структурно.")
                .domainConstraints("Без ограничений ОДЗ. Операция обратима: x + a = b ⇔ x = b - a.")
                .supportStatus(RuleSupportStatus.LIMITED)
                .diagnosticDescription("Правило ограничено: требует поддержки уравнений/неравенств в AST (структура отношения). Текущий AST не представляет отношения — правило не активно.")
                .exampleTransformations(List.of("x + 3 = 7 → x = 4 (вычитание 3)", "2x - 5 = 9 → 2x = 14 (сложение 5)"))
                .build());

        register(byRule, RuleMetadata.builder(TransitionRule.MULTIPLY_DIVIDE_SAME_EXPRESSION)
                .mathematicalDescription("Умножение или деление обеих частей уравнения/неравенства на одно и то же ненулевое выражение.")
                .applicabilityConditions("Обе стороны — уравнение/неравенство. Множитель/делитель идентичен структурно и ненулевой.")
                .domainConstraints("Деление требует доказательства ненулевости делителя. При неравенствах: при делении/умножении на отрицательное выражение знак неравенства меняется.")
                .supportStatus(RuleSupportStatus.LIMITED)
                .diagnosticDescription("Правило ограничено: требует поддержки уравнений/неравенств в AST и доказательства ненулевости делителя (знаковой анализ). Текущий AST не обеспечивает этого — правило не активно.")
                .exampleTransformations(List.of("2x = 10 → x = 5 (деление на 2)", "x/3 = 4 → x = 12 (умножение на 3)"))
                .build());

        register(byRule, RuleMetadata.builder(TransitionRule.REDUCE_FRACTION)
                .mathematicalDescription("Сокращение дроби: деление числителя и знаменателя на их общий делитель.")
                .applicabilityConditions("Выражение содержит числовую дробь: ChainNode с делением/умножением, BinaryNode MULTIPLY/DIVIDE или LaTeX-дробь FracNode. Числитель и знаменатель имеют общий множитель; унарные знаки сохраняются.")
                .domainConstraints("Делитель должен быть ненулевым. Сокращение не меняет значение дроби.")
                .supportStatus(RuleSupportStatus.LIMITED)
                .diagnosticDescription("Матчер распознаёт числовые сокращения (включая отрицательные числа и FracNode) и классифицирует их как LIMITED. Правило не активно, так как для символьных дробей требуется доказательство ненулевости общего делителя (знаковой анализ/ОДЗ).")
                .exampleTransformations(List.of("4x/2 → 2x", "(x^2 - 1)/(x - 1) → x + 1 (при x ≠ 1)", "-2/4 → -1/2"))
                .build());

        register(byRule, RuleMetadata.builder(TransitionRule.MULTIPLY_DIVIDE_FRACTION)
                .mathematicalDescription("Умножение/деление числителя и знаменателя дроби на одно выражение (приведение к новому знаменателю).")
                .applicabilityConditions("Наличие дроби. Множитель/делитель ненулевой.")
                .domainConstraints("Множитель ненулевой. Знаменатель после преобразования ненулевой.")
                .supportStatus(RuleSupportStatus.LIMITED)
                .diagnosticDescription("Правило ограничено: требует доказательства ненулевости множителя/делителя (знаковой анализ/ОДЗ). Текущий AST не обеспечивает автоматического доказательства — правило не активно.")
                .exampleTransformations(List.of("x/2 → 2x/4", "a/b → (a·d)/(b·d)"))
                .build());

        register(byRule, RuleMetadata.builder(TransitionRule.TRANSPOSE_TERM)
                .mathematicalDescription("Перемещение слагаемого через знак равенства/неравенства с изменением знака: a + b = c ⇔ a = c - b.")
                .applicabilityConditions("Уравнение/неравенство. Слагаемое переносится из одной части в другую с обратным знаком.")
                .domainConstraints("Требует поддержки уравнений/неравенств в AST (структура отношения). При неравенствах знак не меняется (в отличие от умножения на отрицательное).")
                .supportStatus(RuleSupportStatus.LIMITED)
                .diagnosticDescription("Правило зарегистрировано, но не активно: требует уточнения AST-представления уравнений/неравенств и проверки структуры отношения.")
                .exampleTransformations(List.of("x + 3 = 7 → x = 7 - 3", "2x - 5 = 9 → 2x = 9 + 5"))
                .build());

        register(byRule, RuleMetadata.builder(TransitionRule.POWER_ROOT)
                .mathematicalDescription("Возведение в степень / извлечение корня с сохранением эквивалентности (учёт знака, парности степени, ОДЗ).")
                .applicabilityConditions("Уравнение вида x = a → x^n = a^n или √(x) = a → x = a^2. Основание и степень должны позволять обратимое преобразование.")
                .domainConstraints("Критично: при чётных степенях теряется знак (x^2 = 4 ⇒ x = ±2, не x = 2). Извлечение корня требует неотрицательного радиканда. ОДЗ обязательно.")
                .supportStatus(RuleSupportStatus.LIMITED)
                .diagnosticDescription("Правило зарегистрировано, но не активно: требует реализации проверки ОДЗ, чётности степени, знаковых условий. Без этого — риск потери эквивалентности.")
                .exampleTransformations(List.of("x = 4 → x² = 16 (с оговоркой о потере эквивалентности)", "√x = 3 → x = 9 (при x ≥ 0)"))
                .build());

        register(byRule, RuleMetadata.builder(TransitionRule.LOG_EXP)
                .mathematicalDescription("Логарифмирование / экспоненцирование: a = b ⇔ log(a) = log(b) (при a, b > 0) или e^x = y ⇔ x = ln(y).")
                .applicabilityConditions("Аргументы логарифма строго положительны. Основание логарифма > 0 и ≠ 1.")
                .domainConstraints("ОДЗ: аргументы > 0. Эквивалентность сохраняется только на области определения логарифма.")
                .supportStatus(RuleSupportStatus.LIMITED)
                .diagnosticDescription("Правило зарегистрировано, но не активно: требует поддержки логарифмов/экспонент в AST и проверки ОДЗ (положительность аргументов).")
                .exampleTransformations(List.of("e^x = 5 → x = ln(5)", "log(x) = 2 → x = 100 (при x > 0)"))
                .build());

        register(byRule, RuleMetadata.builder(TransitionRule.TRIG_IDENTITY)
                .mathematicalDescription("Применение тригонометрических тождеств: sin²x + cos²x = 1, tg(x) = sin(x)/cos(x), arcsin(sin(x)) = x (на главной ветви) и др.")
                .applicabilityConditions("Выражение содержит тригонометрические функции, поддающиеся известным тождествам.")
                .domainConstraints("Области определения тригонометрических функций и их обратных. Периодичность и ветви обратных функций.")
                .supportStatus(RuleSupportStatus.LIMITED)
                .diagnosticDescription("Правило зарегистрировано, но не активно: требует поддержки тригонометрии в AST и каталога тождеств с ОДЗ.")
                .exampleTransformations(List.of("sin²x + cos²x → 1", "tg(x) → sin(x)/cos(x)"))
                .build());

        register(byRule, RuleMetadata.builder(TransitionRule.SUBSTITUTION)
                .mathematicalDescription("Подстановка эквивалентного выражения: замена подвыражения на равное ему по данному уравнению/системе.")
                .applicabilityConditions("Наличие уравнения/системы, задающей эквивалентность подвыражения (y = 2x). Подвыражение встречается в другом уравнении.")
                .domainConstraints("Требует отслеживания системы уравнений/подстановок. Эквивалентность подстановки должна быть доказана.")
                .supportStatus(RuleSupportStatus.LIMITED)
                .diagnosticDescription("Правило зарегистрировано, но не активно: требует поддержки систем уравнений в AST и механизма отслеживания подстановок.")
                .exampleTransformations(List.of("y = 2x, x + y = 10 → x + 2x = 10"))
                .build());

        // === RESERVED ===

        register(byRule, RuleMetadata.builder(TransitionRule.OTHER)
                .mathematicalDescription("Резервное значение для неизвестных/пользовательских преобразований, не входящих в стандартный каталог.")
                .applicabilityConditions("Не применимо — не является педагогическим правилом.")
                .domainConstraints("Не применимо.")
                .supportStatus(RuleSupportStatus.RESERVED)
                .diagnosticDescription("Классифицируется как UNSUPPORTED. Используется когда преобразование не идентифицировано ни одним правилом каталога.")
                .exampleTransformations(List.of())
                .build());

        // --- Валидация полноты и согласованности ---
        validateRegistryCompleteness(byRule);

        this.metadataByRule = Collections.unmodifiableMap(byRule);

        // Построение metadataByCode с нормализацией в Locale.ROOT и проверкой дублей
        Map<String, RuleMetadata> byCode = new java.util.HashMap<>();
        for (RuleMetadata meta : byRule.values()) {
            String normalizedCode = meta.getCode().toLowerCase(Locale.ROOT);
            RuleMetadata existing = byCode.put(normalizedCode, meta);
            if (existing != null) {
                throw new IllegalStateException("Duplicate rule code: " + normalizedCode +
                        " (rules: " + existing.getRule() + " vs " + meta.getRule() + ")");
            }
        }
        this.metadataByCode = Collections.unmodifiableMap(byCode);
    }

    /**
     * Регистрирует правило в реестре с проверкой на дублирование enum-ключа.
     * Использует putIfAbsent: если правило уже зарегистрировано — выбрасывает исключение.
     */
    private void register(EnumMap<TransitionRule, RuleMetadata> byRule, RuleMetadata meta) {
        Objects.requireNonNull(meta, "RuleMetadata must not be null");
        TransitionRule rule = meta.getRule();
        RuleMetadata existing = byRule.putIfAbsent(rule, meta);
        if (existing != null) {
            throw new IllegalStateException("Duplicate TransitionRule registration: " + rule +
                    " (existing: " + existing.getRule() + ")");
        }
    }

    /**
     * Валидация полноты и согласованности реестра:
     * - все TransitionRule.values() зарегистрированы ровно один раз (проверка через register уже исключила дубли)
     * - нет null ключей/значений
     * - meta.getRule() == key для каждой записи
     * - размер карты совпадает с TransitionRule.values().length
     */
    private void validateRegistryCompleteness(EnumMap<TransitionRule, RuleMetadata> byRule) {
        // Проверка: все enum значения присутствуют
        for (TransitionRule rule : TransitionRule.values()) {
            RuleMetadata meta = byRule.get(rule);
            if (meta == null) {
                throw new IllegalStateException("Missing registry entry for TransitionRule: " + rule);
            }
            if (meta.getRule() != rule) {
                throw new IllegalStateException("Registry key/value mismatch for " + rule +
                        ": meta.getRule() = " + meta.getRule());
            }
        }
        // Проверка: нет лишних ключей (размер совпадает с enum)
        if (byRule.size() != TransitionRule.values().length) {
            throw new IllegalStateException("Registry size mismatch: expected " +
                    TransitionRule.values().length + " entries, got " + byRule.size());
        }
    }

    /**
     * Возвращает метаданные правила по enum-идентификатору.
     */
    public RuleMetadata getMetadata(TransitionRule rule) {
        Objects.requireNonNull(rule, "rule");
        return metadataByRule.get(rule);
    }

    /**
     * Возвращает метаданные правила по строковому коду (case-insensitive, Locale.ROOT).
     *
     * <p>Возвращает {@code null}, если код равен {@code null} или не найден.
     * Неизвестный код не должен получать резервное правило {@link TransitionRule#OTHER}.
     */
    public RuleMetadata getMetadataByCode(String code) {
        if (code == null) {
            return null;
        }
        return metadataByCode.get(code.toLowerCase(Locale.ROOT));
    }

    /**
     * Возвращает список метаданных правил, математически допустимых для педагогического применения
     * ({@link RuleSupportStatus#MATHEMATICALLY_VALID}).
     * Эти правила математически корректны и готовы к реализации AST-матчера в Task 3/4.
     * Совместимость с конкретной структурой AST устанавливается при реализации матчера.
     */
    public List<RuleMetadata> getMathematicallyValidRules() {
        return metadataByRule.values().stream()
                .filter(m -> m.getSupportStatus() == RuleSupportStatus.MATHEMATICALLY_VALID)
                .collect(Collectors.toList());
    }

    /**
     * Возвращает список метаданных правил, реализованных и проверенных на уровне компонентов
     * ({@link RuleSupportStatus#IMPLEMENTED}).
     * Перевод в этот статус возможен после Task 4 (TransitionValidator).
     * <p>
     * <b>Важно:</b> наличие правила в этом списке не означает его автоматического включения
     * в основной процесс педагогической проверки ученических решений.
     * Фактическая интеграция в пайплайн проверки выполняется в Task 6 (Integration).
     */
    public List<RuleMetadata> getImplementedRules() {
        return metadataByRule.values().stream()
                .filter(m -> m.getSupportStatus() == RuleSupportStatus.IMPLEMENTED)
                .collect(Collectors.toList());
    }

    /**
     * Возвращает список метаданных правил с ограниченной поддержкой ({@link RuleSupportStatus#LIMITED}).
     */
    public List<RuleMetadata> getLimitedRules() {
        return metadataByRule.values().stream()
                .filter(RuleMetadata::isLimited)
                .collect(Collectors.toList());
    }

    /**
     * Возвращает метаданные резервного правила {@link TransitionRule#OTHER}.
     */
    public RuleMetadata getReservedMetadata() {
        return metadataByRule.get(TransitionRule.OTHER);
    }

    /**
     * Проверяет, является ли правило математически допустимым
     * ({@link RuleSupportStatus#MATHEMATICALLY_VALID}).
     */
    public boolean isMathematicallyValid(TransitionRule rule) {
        RuleMetadata meta = metadataByRule.get(rule);
        return meta != null && meta.getSupportStatus() == RuleSupportStatus.MATHEMATICALLY_VALID;
    }

    /**
     * Проверяет, является ли правило реализованным и проверенным на уровне компонентов
     * ({@link RuleSupportStatus#IMPLEMENTED}).
     * Не означает автоматической интеграции в основной процесс проверки (Task 6).
     */
    public boolean isImplemented(TransitionRule rule) {
        RuleMetadata meta = metadataByRule.get(rule);
        return meta != null && meta.getSupportStatus() == RuleSupportStatus.IMPLEMENTED;
    }

    /**
     * Проверяет, является ли правило резервным (OTHER).
     */
    public boolean isReserved(TransitionRule rule) {
        RuleMetadata meta = metadataByRule.get(rule);
        return meta != null && meta.isReserved();
    }

    /**
     * Возвращает все зарегистрированные метаданные (immutable view).
     */
    public Map<TransitionRule, RuleMetadata> getAllMetadata() {
        return metadataByRule;
    }
}
