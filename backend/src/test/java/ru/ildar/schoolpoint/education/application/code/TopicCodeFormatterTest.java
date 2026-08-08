package ru.ildar.schoolpoint.education.application.code;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class TopicCodeFormatterTest {

    private final TopicCodeFormatter formatter = new TopicCodeFormatter();

    @Test
    void format_padsNumberToWidth() {
        assertThat(formatter.format(1)).isEqualTo("TOP-000001");
        assertThat(formatter.format(42)).isEqualTo("TOP-000042");
        assertThat(formatter.format(999999)).isEqualTo("TOP-999999");
    }

    @Test
    void format_growsBeyondWidthWhenNumberTooLarge() {
        assertThat(formatter.format(1000000)).isEqualTo("TOP-1000000");
    }
}
