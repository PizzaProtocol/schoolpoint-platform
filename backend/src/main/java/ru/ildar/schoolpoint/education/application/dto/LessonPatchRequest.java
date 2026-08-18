package ru.ildar.schoolpoint.education.application.dto;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.databind.JsonNode;

/**
 * Частичное обновление metadata Draft (PATCH).
 * <p>
 * Presence-семантика:
 * <ul>
 *   <li>поле отсутствует → {@code present=false} (не трогаем);</li>
 *   <li>поле присутствует → {@code present=true}: установить ровно значение,
 *       {@code null} = очистить;</li>
 *   <li>неизвестное поле → {@code IllegalArgumentException} (маппится в 400),
 *       тихая деградация контракта исключена.</li>
 * </ul>
 * <p>
 * Валидация blank-title выполняется на уровне сервиса
 * ({@link ru.ildar.schoolpoint.education.application.service.LessonValidationService}):
 * {@code null} = очистить, {@code ""}/{@code " "} → ошибка.
 */
public class LessonPatchRequest {

    private String title;
    private boolean titlePresent;

    private String description;
    private boolean descriptionPresent;

    private Integer estimatedMinutes;
    private boolean estimatedMinutesPresent;

    @JsonSetter("title")
    public void setTitle(String title) {
        this.title = title;
        this.titlePresent = true;
    }

    @JsonSetter("description")
    public void setDescription(String description) {
        this.description = description;
        this.descriptionPresent = true;
    }

    @JsonSetter("estimatedMinutes")
    public void setEstimatedMinutes(Integer estimatedMinutes) {
        this.estimatedMinutes = estimatedMinutes;
        this.estimatedMinutesPresent = true;
    }

    /**
     * Rejection trap: молча принимаем только известные поля.
     */
    @JsonAnySetter
    public void rejectUnknown(String key, JsonNode value) {
        throw new IllegalArgumentException("Unknown field in lesson patch request: " + key);
    }

    public boolean isTitlePresent() {
        return titlePresent;
    }

    public String getTitle() {
        return title;
    }

    public boolean isDescriptionPresent() {
        return descriptionPresent;
    }

    public String getDescription() {
        return description;
    }

    public boolean isEstimatedMinutesPresent() {
        return estimatedMinutesPresent;
    }

    public Integer getEstimatedMinutes() {
        return estimatedMinutes;
    }
}