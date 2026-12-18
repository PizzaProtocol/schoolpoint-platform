package ru.ildar.schoolpoint.education.application.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.PositiveOrZero;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * Запрос на полное обновление темы (PUT, full replacement, не partial update).
 * <p>
 * Все обязательные поля ({@code title}, {@code sortOrder}) должны присутствовать
 * в теле запроса. Отсутствие любого опционального поля трактуется как {@code null}
 * (сброс значения). PATCH-эндпоинта для частичного обновления нет, поэтому
 * отдельная обёртка «поле не передано» для {@code Integer} не используется:
 * отсутствие поля и явный {@code null} намеренно неразличимы.
 * <p>
 * Поле {@code targetLessonsCount} — целевое количество уроков в теме (override):
 * <ul>
 *   <li>целое число 1..50 — сохраняется в {@code topic.target_lessons_count};</li>
 *   <li>явный {@code null} — сбрасывает override (в БД записывается {@code NULL});</li>
 *   <li>поле отсутствует в теле — эквивалентно {@code null}, сбрасывает override
 *       (в БД записывается {@code NULL}).</li>
 * </ul>
 */
@Getter
@NoArgsConstructor
@AllArgsConstructor
public class TopicUpdateRequest {

    @NotBlank(message = "Title must not be blank")
    @Size(max = 255, message = "Title must not exceed 255 characters")
    @Schema(description = "Title of the topic", example = "Математика: натуральные числа", maxLength = 255)
    private String title;

    private String description;

    @NotNull(message = "Sort order must not be null")
    @PositiveOrZero(message = "Sort order must be zero or positive")
    @Schema(description = "Sort order within the subject", example = "1")
    private Integer sortOrder;

    @PositiveOrZero(message = "Estimated hours must be zero or positive")
    @Schema(description = "Estimated hours", example = "10")
    private Integer estimatedHours;

    @JsonDeserialize(using = StrictIntegerDeserializer.class)
    @Min(value = 1, message = "Target lessons count must be at least 1")
    @Max(value = 50, message = "Target lessons count must be at most 50")
    @Schema(description = "Target number of lessons in the topic (1..50). "
            + "An integer sets the override; an omitted field is treated as null (omitted ≡ null, full replacement PUT) "
            + "and resets it to NULL, just like an explicit null.",
            example = "10", minimum = "1", maximum = "50", nullable = true)
    private Integer targetLessonsCount;
}
