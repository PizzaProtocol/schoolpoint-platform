package ru.ildar.schoolpoint.education.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.util.UUID;

@Getter
@NoArgsConstructor
@AllArgsConstructor
public class ActivityCreateRequest {

    @NotNull(message = "Lesson ID must not be null")
    private Long lessonId;

    @NotBlank(message = "Code must not be blank")
    @Size(max = 50, message = "Code must not exceed 50 characters")
    private String code;

    @NotBlank(message = "Title must not be blank")
    @Size(max = 255, message = "Title must not exceed 255 characters")
    private String title;

    private String description;

    @NotBlank(message = "Activity type must not be blank")
    @Size(max = 30, message = "Activity type must not exceed 30 characters")
    private String activityType;

    private UUID quizId;

    private Long mediaId;

    @NotNull(message = "Sort order must not be null")
    @Positive(message = "Sort order must be positive")
    private Integer sortOrder;
}
