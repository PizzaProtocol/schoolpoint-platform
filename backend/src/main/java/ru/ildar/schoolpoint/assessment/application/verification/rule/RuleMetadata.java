package ru.ildar.schoolpoint.assessment.application.verification.rule;

import ru.ildar.schoolpoint.assessment.application.verification.model.TransitionRule;

import java.util.Collections;
import java.util.List;
import java.util.Objects;

/**
 * Неизменяемые метаданные правила преобразования.
 *
 * <p>Централизованное представление сведений о правиле: семантика, предусловия,
 * ограничения, статус поддержки и диагностические описания.
 * Используется {@link TransformationRuleRegistry} для предоставления
 * единого источника правды о правилах.
 */
public final class RuleMetadata {

    private final TransitionRule rule;
    private final String mathematicalDescription;
    private final String applicabilityConditions;
    private final String domainConstraints;
    private final RuleSupportStatus supportStatus;
    private final String diagnosticDescription;
    private final List<String> exampleTransformations;

    private RuleMetadata(
            TransitionRule rule,
            String mathematicalDescription,
            String applicabilityConditions,
            String domainConstraints,
            RuleSupportStatus supportStatus,
            String diagnosticDescription,
            List<String> exampleTransformations) {
        this.rule = Objects.requireNonNull(rule, "rule");
        this.mathematicalDescription = Objects.requireNonNull(mathematicalDescription, "mathematicalDescription");
        this.applicabilityConditions = Objects.requireNonNull(applicabilityConditions, "applicabilityConditions");
        this.domainConstraints = Objects.requireNonNull(domainConstraints, "domainConstraints");
        this.supportStatus = Objects.requireNonNull(supportStatus, "supportStatus");
        this.diagnosticDescription = Objects.requireNonNull(diagnosticDescription, "diagnosticDescription");
        this.exampleTransformations = List.copyOf(Objects.requireNonNull(exampleTransformations, "exampleTransformations"));
    }

    public TransitionRule getRule() {
        return rule;
    }

    public String getCode() {
        return rule.getCode();
    }

    /**
     * Математическое описание преобразования (что делает правило).
     */
    public String getMathematicalDescription() {
        return mathematicalDescription;
    }

    /**
     * Предусловия применимости правила (структурные условия на AST).
     */
    public String getApplicabilityConditions() {
        return applicabilityConditions;
    }

    /**
     * Ограничения области определения (ОДЗ), сохранение эквивалентности, знаковые условия.
     */
    public String getDomainConstraints() {
        return domainConstraints;
    }

    /**
     * Статус готовности/поддержки правила.
     */
    public RuleSupportStatus getSupportStatus() {
        return supportStatus;
    }

    /**
     * Диагностическое описание для пользователя/лога: что проверяется, почему может быть отказ.
     */
    public String getDiagnosticDescription() {
        return diagnosticDescription;
    }

    /**
     * Примеры преобразований (человекочитаемые).
     */
    public List<String> getExampleTransformations() {
        return exampleTransformations;
    }

    /**
     * Является ли правило активно поддерживаемым (можно использовать в валидации).
     * Возвращает true только для IMPLEMENTED.
     * MATHEMATICALLY_VALID означает лишь математическую допустимость и не даёт
     * права использовать правило в активной педагогической проверке.
     */
    public boolean isActivelySupported() {
        return supportStatus == RuleSupportStatus.IMPLEMENTED;
    }

    /**
     * Является ли правило резервным (OTHER).
     */
    public boolean isReserved() {
        return supportStatus == RuleSupportStatus.RESERVED;
    }

    /**
     * Имеет ли правило ограниченную поддержку (требует уточнения AST/ОДЗ).
     */
    public boolean isLimited() {
        return supportStatus == RuleSupportStatus.LIMITED;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof RuleMetadata that)) return false;
        return rule == that.rule;
    }

    @Override
    public int hashCode() {
        return Objects.hash(rule);
    }

    @Override
    public String toString() {
        return "RuleMetadata{" +
                "rule=" + rule +
                ", supportStatus=" + supportStatus +
                '}';
    }

    /**
     * Строитель для создания RuleMetadata.
     */
    public static Builder builder(TransitionRule rule) {
        return new Builder(rule);
    }

    public static final class Builder {
        private final TransitionRule rule;
        private String mathematicalDescription;
        private String applicabilityConditions;
        private String domainConstraints;
        private RuleSupportStatus supportStatus;
        private String diagnosticDescription;
        private List<String> exampleTransformations;

        private Builder(TransitionRule rule) {
            this.rule = rule;
        }

        public Builder mathematicalDescription(String mathematicalDescription) {
            this.mathematicalDescription = mathematicalDescription;
            return this;
        }

        public Builder applicabilityConditions(String applicabilityConditions) {
            this.applicabilityConditions = applicabilityConditions;
            return this;
        }

        public Builder domainConstraints(String domainConstraints) {
            this.domainConstraints = domainConstraints;
            return this;
        }

        public Builder supportStatus(RuleSupportStatus supportStatus) {
            this.supportStatus = supportStatus;
            return this;
        }

        public Builder diagnosticDescription(String diagnosticDescription) {
            this.diagnosticDescription = diagnosticDescription;
            return this;
        }

        public Builder exampleTransformations(List<String> exampleTransformations) {
            this.exampleTransformations = exampleTransformations;
            return this;
        }

        public RuleMetadata build() {
            Objects.requireNonNull(mathematicalDescription, "mathematicalDescription");
            Objects.requireNonNull(applicabilityConditions, "applicabilityConditions");
            Objects.requireNonNull(domainConstraints, "domainConstraints");
            Objects.requireNonNull(supportStatus, "supportStatus");
            Objects.requireNonNull(diagnosticDescription, "diagnosticDescription");
            Objects.requireNonNull(exampleTransformations, "exampleTransformations");
            return new RuleMetadata(rule, mathematicalDescription, applicabilityConditions, domainConstraints, supportStatus, diagnosticDescription, exampleTransformations);
        }
    }
}
