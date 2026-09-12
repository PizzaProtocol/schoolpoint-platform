package ru.ildar.schoolpoint.education.application.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class ExerciseResponse {

    private Long id;
    private String code;
    private String title;
    private String description;
    private String exerciseType;
    private Integer basePoints;
    private Integer estimatedTimeMinutes;
    private String status;
    private Long topicId;
    private Long schoolId;
    private Long subjectId;
    private String purpose;
    private String language;
    private String visibilityScope;
    private Integer usageCount;
    private Integer questionsCount;
    private Integer totalPoints;
    private Double averageDifficultyLevel;
    private List<Long> gradeIds;
    private List<Long> topicIds;
    private List<UUID> tagIds;
    private Instant createdAt;
    private Instant updatedAt;
    private Long version;
}
