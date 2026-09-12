package ru.ildar.schoolpoint.education.application.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.List;
import java.util.UUID;

@Getter
@Setter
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

    private Long subjectId;

    @Size(max = 50, message = "Purpose must not exceed 50 characters")
    private String purpose;

    @Size(max = 20, message = "Language must not exceed 20 characters")
    private String language;

    @Size(max = 30, message = "Visibility scope must not exceed 30 characters")
    private String visibilityScope;

    @NotNull(message = "Expected version must not be null")
    private Long expectedVersion;

    private List<Long> gradeIds;

    private List<Long> programGradeIds;

    private List<Long> topicIds;

    private List<UUID> tagIds;
}
