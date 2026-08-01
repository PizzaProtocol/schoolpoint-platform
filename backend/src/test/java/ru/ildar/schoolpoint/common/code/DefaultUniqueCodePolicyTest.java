package ru.ildar.schoolpoint.common.code;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class DefaultUniqueCodePolicyTest {

    private final DefaultUniqueCodePolicy policy = new DefaultUniqueCodePolicy();

    @Test
    void returnsBaseCodeWhenUnique() {
        String result = policy.ensureUnique("TEST", code -> false);
        assertThat(result).isEqualTo("TEST");
    }

    @Test
    void appendsSuffixWhenExists() {
        String result = policy.ensureUnique("TEST", code -> code.equals("TEST"));
        assertThat(result).isEqualTo("TEST_2");
    }

    @Test
    void incrementsSuffixUntilUnique() {
        String result = policy.ensureUnique("TEST",
                code -> code.equals("TEST") || code.equals("TEST_2") || code.equals("TEST_3"));
        assertThat(result).isEqualTo("TEST_4");
    }

    @Test
    void handlesMultipleCallsSequentially() {
        String first = policy.ensureUnique("GRADE_1", code -> false);
        assertThat(first).isEqualTo("GRADE_1");

        String second = policy.ensureUnique("GRADE_1", code -> code.equals("GRADE_1"));
        assertThat(second).isEqualTo("GRADE_1_2");

        String third = policy.ensureUnique("GRADE_1",
                code -> code.equals("GRADE_1") || code.equals("GRADE_1_2"));
        assertThat(third).isEqualTo("GRADE_1_3");
    }
}
