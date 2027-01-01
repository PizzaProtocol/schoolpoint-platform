package ru.ildar.schoolpoint.assessment.application.dto.input;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.JsonNode;

/**
 * Элемент линейного контента вопроса.
 *
 * <ul>
 *   <li>{@code TEXT} — статический текст ({@code value} обязателен).</li>
 *   <li>{@code MATH} — LaTeX ({@code value} обязателен).</li>
 *   <li>{@code INPUT} — интерактивное поле ({@code id} обязателен, ссылается на {@link InputDefinition}).</li>
 *   <li>{@code YOUTUBE} — видео-блок ({@code data} — общая схема youtube-block-data.schema.json,
 *       без position/x/y и без runtime isPlaying).</li>
 * </ul>
 *
 * @param type     тип элемента: "TEXT", "MATH", "INPUT" или "YOUTUBE"
 * @param value    текст для TEXT-элемента, LaTeX для MATH-элемента
 * @param id       идентификатор поля для INPUT-элемента
 * @param position позиция элемента на canvas (опционально, legacy task-editor; для YOUTUBE запрещена)
 * @param data     данные YOUTUBE-блока (url/videoId/title/startTime/aspectRatio/controls/allowFullscreen/…)
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record InputContentElement(
        String type,
        String value,
        String id,
        Position position,
        JsonNode data
) {
    /** Backward-compatible constructor for legacy elements (TEXT/MATH/INPUT). */
    public InputContentElement(String type, String value, String id, Position position) {
        this(type, value, id, position, null);
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Position(int x, int y) {}
}
