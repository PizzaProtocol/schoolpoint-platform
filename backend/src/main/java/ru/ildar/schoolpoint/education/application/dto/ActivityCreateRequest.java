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

    @NotBlank(message = "Title must not be blank")
    @Size(max = 255, message = "Title must not exceed 255 characters")
    private String title;

    private String description;

    @NotBlank(message = "Activity type must not be blank")
    @Size(max = 30, message = "Activity type must not exceed 30 characters")
    private String activityType;

    private UUID quizId;

    private Long mediaId;

    private Long exerciseId;

    @NotBlank(message = "Difficulty must not be blank")
    @Size(max = 20, message = "Difficulty must not exceed 20 characters")
    private String difficulty;

    @NotNull(message = "Base points must not be null")
    @Positive(message = "Base points must be positive")
    private Integer basePoints;

    @Positive(message = "Sort order must be positive")
    private Integer sortOrder;

    public ActivityCreateRequest withSortOrder(Integer sortOrder) {
        return new ActivityCreateRequest(
                this.lessonId, this.title, this.description, this.activityType,
                this.quizId, this.mediaId, this.exerciseId, this.difficulty, this.basePoints, sortOrder
        );
    }
}
