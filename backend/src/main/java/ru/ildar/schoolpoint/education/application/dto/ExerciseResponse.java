package ru.ildar.schoolpoint.education.application.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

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
    private Integer usageCount;
    private Integer questionsCount;
    private Integer totalPoints;
    private Double averageDifficultyLevel;
    private Instant createdAt;
    private Instant updatedAt;
    private Long version;
}
