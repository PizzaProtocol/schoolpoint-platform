package ru.ildar.schoolpoint.education.application.dto;

import com.fasterxml.jackson.databind.JsonNode;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Ответ GET /api/v1/topics/{topicId}/lessons/{lessonId}/document.
 * <p>
 * {@code draft} — nullable: активный черновик (отсутствует, если документ
 * ещё не сохранялся); {@code publishedVersion} — версия опубликованного
 * снапшота (nullable, см. archive invariant: сохраняется при архивации).
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class LessonDocumentResponse {

    private Long lessonId;
    private Integer publishedVersion;
    private DraftDocument draft;

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class DraftDocument {
        private Integer documentVersion;
        private Long lockVersion;
        private Integer schemaVersion;
        private JsonNode content;
    }
}