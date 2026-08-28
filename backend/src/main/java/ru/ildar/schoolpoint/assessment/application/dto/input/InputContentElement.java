package ru.ildar.schoolpoint.assessment.application.dto.input;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Элемент отображения INPUT-вопроса.
 *
 * <ul>
 *   <li>{@code TEXT} — статический текст ({@code value} обязателен).</li>
 *   <li>{@code INPUT} — интерактивное поле ({@code id} обязателен, ссылается на {@link InputDefinition}).</li>
 * </ul>
 *
 * @param type     тип элемента: "TEXT", "INPUT" или "MATH"
 * @param value    текст для TEXT-элемента, LaTeX для MATH-элемента
 * @param id       идентификатор поля для INPUT-элемента
 * @param position позиция элемента на canvas (опционально, для persistent позиционирования)
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record InputContentElement(
        String type,
        String value,
        String id,
        Position position
) {
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Position(int x, int y) {}
}
