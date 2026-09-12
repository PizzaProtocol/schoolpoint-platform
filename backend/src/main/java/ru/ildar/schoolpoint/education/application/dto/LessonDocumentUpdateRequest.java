package ru.ildar.schoolpoint.education.application.dto;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Тело PUT /api/v1/topics/{topicId}/lessons/{lessonId}/document (RFC раздел 10).
 * <p>
 * {@code expectedDocumentVersion} — версия документа, на которую опирался
 * клиент: {@code null} = «черновика ещё нет», клиент создаёт v1;
 * числовое значение = ожидаемая версия существующего черновика.
 * Валидируется сервисом: расхождение → 409 CONFLICT.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class LessonDocumentUpdateRequest {

    private Integer expectedDocumentVersion;

    @NotNull
    private JsonNode content;
}