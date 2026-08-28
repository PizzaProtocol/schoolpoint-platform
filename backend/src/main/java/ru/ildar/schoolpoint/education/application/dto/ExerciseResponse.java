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
    private String difficulty;
    private Integer basePoints;
    private String status;
    private Long topicId;
    private Integer usageCount;
    private String content;
    private Instant createdAt;
    private Instant updatedAt;
    private Long version;
}
