package ru.ildar.schoolpoint.common.code;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CodeGeneratorTest {

    private CodeGenerator codeGenerator;

    @BeforeEach
    void setUp() {
        CodeNormalizer normalizer = new DefaultCodeNormalizer();
        UniqueCodePolicy policy = new DefaultUniqueCodePolicy();
        CodeResolver defaultResolver = new DefaultCodeResolver();
        codeGenerator = new CodeGenerator(normalizer, policy, defaultResolver);
    }

    @Test
    void generatesCodeFromName() {
        String result = codeGenerator.generate("Test", code -> false);
        assertThat(result).isEqualTo("TEST");
    }

    @Test
    void generatesUniqueCode() {
        String result = codeGenerator.generate("Test", code -> code.equals("TEST"));
        assertThat(result).isEqualTo("TEST_2");
    }

    @Test
    void generatesCodeWithCyrillicName() {
        String result = codeGenerator.generate("Привет", code -> false);
        assertThat(result).isEqualTo("PRIVET");
    }

    @Test
    void generatesCodeWithCustomResolver() {
        CodeResolver resolver = source -> "CUSTOM_" + source.toUpperCase();
        String result = codeGenerator.generate("hello", code -> false, resolver);
        assertThat(result).isEqualTo("CUSTOM_HELLO");
    }

    @Test
    void customResolverReturningNullFallsBackToNormalizer() {
        CodeResolver resolver = source -> null;
        String result = codeGenerator.generate("Hello World", code -> false, resolver);
        assertThat(result).isEqualTo("HELLO_WORLD");
    }

    @Test
    void generatesCodeFromPreResolvedBase() {
        String result = codeGenerator.generateFromBase("GRADE_5", code -> false);
        assertThat(result).isEqualTo("GRADE_5");
    }

    @Test
    void ensuresUniquenessWithPreResolvedBase() {
        String result = codeGenerator.generateFromBase("GRADE_5", code -> code.equals("GRADE_5"));
        assertThat(result).isEqualTo("GRADE_5_2");
    }

    @Test
    void throwsOnBlankBaseCode() {
        assertThatThrownBy(() -> codeGenerator.generateFromBase("  ", code -> false))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
