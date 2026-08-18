package ru.ildar.schoolpoint.education.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * Полная замена editable metadata урока (PUT).
 * <p>
 * Содержит строго {@code title / description / estimatedMinutes} —
 * {@code code}, {@code sortOrder}, {@code status}, {@code topicId}
 * клиентом не управляются и этим DTO не принимаются.
 * <p>
 * Семантика: отсутствующее поле = {@code null} (полная замена);
 * {@code title} обязателен. Черновик (Draft) сохраняется частично через
 * {@link LessonPatchRequest}.
 */
@Getter
@NoArgsConstructor
@AllArgsConstructor
public class LessonUpdateRequest {

    @NotBlank(message = "Title must not be blank")
    @Size(max = 255, message = "Title must not exceed 255 characters")
    private String title;

    private String description;

    @Positive(message = "Estimated minutes must be positive")
    private Integer estimatedMinutes;
}