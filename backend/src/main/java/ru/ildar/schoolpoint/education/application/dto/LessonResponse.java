package ru.ildar.schoolpoint.education.application.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import ru.ildar.schoolpoint.education.domain.model.LessonStatus;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class LessonResponse {

    private Long id;
    private Long topicId;
    private String topicTitle;
    private String code;
    private String title;
    private String description;
    private Integer estimatedMinutes;
    private Integer sortOrder;
    private LessonStatus status;
    private Integer currentVersion;
    private Integer publishedVersion;
    private UUID snapshotId;
    private List<ActivityResponse> activities;
    /**
     * Компактная сводка готовности для списков (batch, без N+1).
     * Полная модель доступна через GET readiness одного урока.
     */
    private LessonReadinessSummaryResponse readinessSummary;
    /**
     * Non-blocking publish diagnostics (currently: YouTube embeddability).
     * Empty for non-publish responses.
     */
    private List<LessonPublishWarning> warnings = new ArrayList<>();
    private Instant createdAt;
    private Instant updatedAt;
    private Long version;

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ActivityResponse {
        private Long id;
        private String code;
        private String title;
        private String description;
        private String activityType;
        private UUID quizId;
        private Long mediaId;
        private Integer sortOrder;
    }
}
