package ru.ildar.schoolpoint.i18n.service;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;

class ReadableLabelGeneratorTest {

    private final ReadableLabelGenerator generator = new ReadableLabelGenerator();

    @Test
    void roleTeacherName() {
        assertThat(generator.toReadableLabel("role.teacher.name")).isEqualTo("Teacher");
    }

    @Test
    void permissionUserCreateDescription() {
        assertThat(generator.toReadableLabel("permission.user_create.description"))
                .isEqualTo("User Create");
    }

    @Test
    void userStatusPendingEmailVerification() {
        assertThat(generator.toReadableLabel("user.status.pending_email_verification"))
                .isEqualTo("Pending Email Verification");
    }

    @Test
    void apiKey() {
        assertThat(generator.toReadableLabel("api.key")).isEqualTo("Key");
    }

    @Test
    void nullInput() {
        assertThat(generator.toReadableLabel(null)).isNull();
    }

    @Test
    void emptyInput() {
        assertThat(generator.toReadableLabel("")).isEqualTo("");
    }

    @Test
    void blankInput() {
        assertThat(generator.toReadableLabel("   ")).isEqualTo("   ");
    }

    @Test
    void onlySuffix() {
        assertThat(generator.toReadableLabel(".name")).isEqualTo("");
    }

    @Test
    void keyWithoutSuffix() {
        assertThat(generator.toReadableLabel("dashboard")).isEqualTo("Dashboard");
    }

    @Test
    void keyWithUnknownSuffix() {
        assertThat(generator.toReadableLabel("common.some_key.meta")).isEqualTo("Meta");
    }

    @Test
    void underscoresOnly() {
        assertThat(generator.toReadableLabel("_")).isEqualTo("");
    }

    @ParameterizedTest
    @MethodSource("knownSuffixes")
    void stripFirstMatchingSuffix(String key, String expected) {
        assertThat(generator.toReadableLabel(key)).isEqualTo(expected);
    }

    static Stream<Arguments> knownSuffixes() {
        return Stream.of(
                Arguments.of("entity.name", "Entity"),
                Arguments.of("entity.description", "Entity"),
                Arguments.of("entity.title", "Entity"),
                Arguments.of("entity.label", "Entity"),
                Arguments.of("entity.short_label", "Entity")
        );
    }

    @Test
    void nestedKeyWithMultipleDots() {
        assertThat(generator.toReadableLabel("a.b.c.d.name")).isEqualTo("D");
    }

    @Test
    void singleWordKey() {
        assertThat(generator.toReadableLabel("home")).isEqualTo("Home");
    }

    @Test
    void singleLetterSegments() {
        assertThat(generator.toReadableLabel("permission.x.y.name")).isEqualTo("Y");
    }

    @Test
    void shortLabelSuffix() {
        assertThat(generator.toReadableLabel("grade_value.short_label"))
                .isEqualTo("Grade Value");
    }
}