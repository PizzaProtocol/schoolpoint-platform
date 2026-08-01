package ru.ildar.schoolpoint.dictionary.gradelevel.convention;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class GradeLevelCodeConventionTest {

    private final GradeLevelCodeConvention convention = new GradeLevelCodeConvention();

    @Test
    void resolvesSingleDigitGrade() {
        assertThat(convention.resolve("1 класс")).isEqualTo("GRADE_1");
    }

    @Test
    void resolvesDoubleDigitGrade() {
        assertThat(convention.resolve("11 класс")).isEqualTo("GRADE_11");
    }

    @Test
    void resolvesWithExtraSpaces() {
        assertThat(convention.resolve("10   класс")).isEqualTo("GRADE_10");
    }

    @Test
    void resolvesUpperCase() {
        assertThat(convention.resolve("1 КЛАСС")).isEqualTo("GRADE_1");
    }

    @Test
    void resolvesMixedCase() {
        assertThat(convention.resolve("1 Класс")).isEqualTo("GRADE_1");
    }

    @Test
    void returnsNullForNonGradeName() {
        assertThat(convention.resolve("Начальная школа")).isNull();
    }

    @Test
    void returnsNullForNonMatchingPattern() {
        assertThat(convention.resolve("Preschool")).isNull();
    }

    @Test
    void returnsNullForNullInput() {
        assertThat(convention.resolve(null)).isNull();
    }

    @Test
    void returnsNullForEmptyInput() {
        assertThat(convention.resolve("")).isNull();
    }
}
