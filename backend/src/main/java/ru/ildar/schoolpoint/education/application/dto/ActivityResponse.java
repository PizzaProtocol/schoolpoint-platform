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
public class ActivityResponse {

    private Long id;
    private Long lessonId;
    private String lessonTitle;
    private String code;
    private String title;
    private String description;
    private String activityType;
    private UUID quizId;
    private Long mediaId;
    private Long exerciseId;
    private Long exerciseReferenceId;
    private String exerciseTitle;
    private String exerciseCode;
    private Integer sortOrder;
    private String difficulty;
    private Integer basePoints;
    private int questionCount;
    private List<String> questionTypes;
    private Instant createdAt;
    private Instant updatedAt;
    private Long version;
}
