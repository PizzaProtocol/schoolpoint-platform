package ru.ildar.schoolpoint.education.application.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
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
    private Integer sortOrder;
    private Instant createdAt;
    private Instant updatedAt;
    private Long version;
}
