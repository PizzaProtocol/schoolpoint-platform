package ru.ildar.schoolpoint.education.application.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import ru.ildar.schoolpoint.cmf.domain.enums.VisibilityScope;
import ru.ildar.schoolpoint.education.domain.model.TopicStatus;

import java.time.Instant;
import java.util.UUID;

/**
 * Тема предмета класса с агрегированными счётчиками уроков и активностей.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class TopicResponse {

    private Long id;

    @JsonInclude(JsonInclude.Include.NON_NULL)
    @Deprecated
    private Long curriculumId;

    @JsonInclude(JsonInclude.Include.NON_NULL)
    @Deprecated
    private String curriculumTitle;

    private Long programGradeSubjectId;
    private String subjectName;
    private String code;
    private String title;
    private String description;
    private Integer sortOrder;
    private Integer estimatedHours;
    private TopicStatus status;
    private VisibilityScope visibilityScope;
    private Integer currentVersion;
    private Integer publishedVersion;
    private UUID snapshotId;
    private Instant createdAt;
    private Instant updatedAt;

    private Integer lessonCount;
    private Integer activityCount;

    private Integer targetLessonsCount;
}
