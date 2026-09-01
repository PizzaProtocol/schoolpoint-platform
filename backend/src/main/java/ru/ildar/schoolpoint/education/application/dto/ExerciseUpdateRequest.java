package ru.ildar.schoolpoint.education.application.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Getter
@NoArgsConstructor
@AllArgsConstructor
public class ExerciseUpdateRequest {

    @NotNull(message = "Title must not be blank")
    @Size(max = 255, message = "Title must not exceed 255 characters")
    private String title;

    private String description;

    @NotNull(message = "Exercise type must not be blank")
    @Size(max = 30, message = "Exercise type must not exceed 30 characters")
    private String exerciseType;

    @Positive(message = "Base points must be positive")
    private Integer basePoints;

    @Positive(message = "Estimated time must be positive")
    private Integer estimatedTimeMinutes;

    private Long topicId;

    @NotNull(message = "Expected version must not be null")
    private Long expectedVersion;
}
