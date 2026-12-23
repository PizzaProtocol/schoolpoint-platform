package ru.ildar.schoolpoint.education.application.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import io.swagger.v3.oas.annotations.media.Schema;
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
    @Schema(description = "Deprecated: curriculum ID", example = "1")
    private Long curriculumId;

    @JsonInclude(JsonInclude.Include.NON_NULL)
    @Deprecated
    @Schema(description = "Deprecated: curriculum title", example = "5 класс")
    private String curriculumTitle;

    private Long programGradeSubjectId;

    @Schema(description = "Subject name", example = "Математика")
    private String subjectName;

    @Schema(description = "Topic code", example = "TOP-0001")
    private String code;

    @Schema(description = "Topic title", example = "Натуральные числа")
    private String title;

    private String description;

    @Schema(description = "Sort order", example = "1")
    private Integer sortOrder;

    @Schema(description = "Estimated hours", example = "10")
    private Integer estimatedHours;

    private TopicStatus status;

    private VisibilityScope visibilityScope;

    @Schema(description = "Current version", example = "1")
    private Integer currentVersion;

    @Schema(description = "Published version", example = "1")
    private Integer publishedVersion;

    @Schema(description = "Snapshot ID")
    private UUID snapshotId;

    @Schema(description = "Created at")
    private Instant createdAt;

    @Schema(description = "Updated at")
    private Instant updatedAt;

    @Schema(description = "Lesson count inside the topic for aggregates: only non-deleted "
            + "(isDeleted = false) lessons with status DRAFT or PUBLISHED are counted; "
            + "archived lessons (ARCHIVED) and deleted lessons are not included",
            example = "5")
    private Integer lessonCount;

    @Schema(description = "Activity count", example = "10")
    private Integer activityCount;

    @Schema(description = "Target number of lessons (1..50) or null if not set",
            example = "10", minimum = "1", maximum = "50", nullable = true)
    private Integer targetLessonsCount;
}
