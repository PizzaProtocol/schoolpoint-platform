package ru.ildar.schoolpoint.education.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Getter
@NoArgsConstructor
@AllArgsConstructor
public class ExerciseCreateRequest {

    @NotBlank(message = "Title must not be blank")
    @Size(max = 255, message = "Title must not exceed 255 characters")
    private String title;

    private String description;

    @NotBlank(message = "Exercise type must not be blank")
    @Size(max = 30, message = "Exercise type must not exceed 30 characters")
    private String exerciseType;

    @Size(max = 20, message = "Difficulty must not exceed 20 characters")
    private String difficulty;

    @Positive(message = "Base points must be positive")
    private Integer basePoints;

    private Long topicId;

    private String content;
}
