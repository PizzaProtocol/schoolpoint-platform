package ru.ildar.schoolpoint.education.application.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import ru.ildar.schoolpoint.education.domain.model.LessonStatus;

import java.time.Instant;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class LessonDraftResponse {

    private Long id;
    private String code;
    private String title;
    private LessonStatus status;
    private Long topicId;
    private String topicTitle;
    /**
     * Компактная сводка готовности для списков (batch, без N+1).
     * Полная модель доступна через GET readiness одного урока.
     */
    private LessonReadinessSummaryResponse readinessSummary;
    private Instant updatedAt;
}
