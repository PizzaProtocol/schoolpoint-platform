package ru.ildar.schoolpoint.common.code;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class DefaultCodeNormalizerTest {

    private final DefaultCodeNormalizer normalizer = new DefaultCodeNormalizer();

    @Test
    void transliteratesCyrillic() {
        assertThat(normalizer.normalize("Привет")).isEqualTo("PRIVET");
    }

    @Test
    void preservesLatin() {
        assertThat(normalizer.normalize("Hello")).isEqualTo("HELLO");
    }

    @Test
    void replacesSpacesWithUnderscore() {
        assertThat(normalizer.normalize("hello world")).isEqualTo("HELLO_WORLD");
    }

    @Test
    void removesSpecialCharacters() {
        assertThat(normalizer.normalize("hello!@#world")).isEqualTo("HELLO_WORLD");
    }

    @Test
    void convertsToUpperCase() {
        assertThat(normalizer.normalize("Test")).isEqualTo("TEST");
    }

    @Test
    void handlesMixedContent() {
        assertThat(normalizer.normalize("1 класс")).isEqualTo("1_KLASS");
    }

    @Test
    void collapsesMultipleUnderscores() {
        assertThat(normalizer.normalize("hello   world")).isEqualTo("HELLO_WORLD");
    }

    @Test
    void trimsLeadingAndTrailingUnderscores() {
        assertThat(normalizer.normalize("  hello  ")).isEqualTo("HELLO");
    }

    @Test
    void throwsOnBlankInput() {
        assertThatThrownBy(() -> normalizer.normalize("  "))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void throwsOnNullInput() {
        assertThatThrownBy(() -> normalizer.normalize(null))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
