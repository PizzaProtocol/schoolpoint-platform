package ru.ildar.schoolpoint.education.application.dto.pdf;

import jakarta.persistence.Version;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Field;
import java.util.Arrays;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Тест подтверждения предположения E0.8: {@code @Version} не передаётся в DTO
 * для операций bulk-replace (§6.14 спецификации).
 *
 * <p>Проверяется, что DTO-классы, участвующие в bulk-replace
 * ({@link PdfExerciseFieldDto}, {@link PdfExerciseDocumentDto}),
 * не содержат поля с аннотацией {@link Version} и не содержат поля с именем
 * "version" (никакой механизм передачи версии от клиента).
 */
@DisplayName("E0.8 — @Version не передаётся в DTO bulk-replace")
class DtoVersionAbsenceTest {

    @Test
    @DisplayName("PdfExerciseFieldDto не содержит поля версии (@Version или поля с именем version)")
    void pdfExerciseFieldDtoHasNoVersionField() {
        Class<PdfExerciseFieldDto> clazz = PdfExerciseFieldDto.class;
        Field[] fields = clazz.getDeclaredFields();

        // Нет полей с аннотацией @Version
        boolean hasVersionAnnotation = Arrays.stream(fields)
                .anyMatch(f -> f.isAnnotationPresent(Version.class));
        assertThat(hasVersionAnnotation).isFalse();

        // Нет поля с именем "version" (в любом регистре)
        boolean hasVersionNamedField = Arrays.stream(fields)
                .anyMatch(f -> f.getName().equalsIgnoreCase("version"));
        assertThat(hasVersionNamedField).isFalse();

        // Дополнительно: в record нет геттера getVersion()
        boolean hasVersionGetter = Arrays.stream(clazz.getMethods())
                .anyMatch(m -> m.getName().equalsIgnoreCase("getVersion"));
        assertThat(hasVersionGetter).isFalse();
    }

    @Test
    @DisplayName("PdfExerciseDocumentDto не содержит поля версии (@Version или поля с именем version)")
    void pdfExerciseDocumentDtoHasNoVersionField() {
        Class<PdfExerciseDocumentDto> clazz = PdfExerciseDocumentDto.class;
        Field[] fields = clazz.getDeclaredFields();

        boolean hasVersionAnnotation = Arrays.stream(fields)
                .anyMatch(f -> f.isAnnotationPresent(Version.class));
        assertThat(hasVersionAnnotation).isFalse();

        boolean hasVersionNamedField = Arrays.stream(fields)
                .anyMatch(f -> f.getName().equalsIgnoreCase("version"));
        assertThat(hasVersionNamedField).isFalse();

        boolean hasVersionGetter = Arrays.stream(clazz.getMethods())
                .anyMatch(m -> m.getName().equalsIgnoreCase("getVersion"));
        assertThat(hasVersionGetter).isFalse();
    }
}
