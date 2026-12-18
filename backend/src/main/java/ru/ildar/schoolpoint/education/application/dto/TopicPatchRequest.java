package ru.ildar.schoolpoint.education.application.dto;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;

/**
 * Частичное обновление темы (PATCH, ADR-002).
 * <p>
 * Presence-семантика (аналогично {@link LessonPatchRequest} и
 * {@link ActivityPatchRequest}):
 * <ul>
 *   <li>поле отсутствует → {@code present=false} (не трогаем);</li>
 *   <li>поле присутствует → {@code present=true}: установить ровно значение,
 *       {@code null} = очистить (для nullable-полей);</li>
 *   <li>неизвестное поле → {@code IllegalArgumentException} (маппится в 400),
 *       тихая деградация контракта исключена.</li>
 * </ul>
 * <p>
 * Bean Validation здесь намеренно не применяется: проверка тела выполняется
 * в {@link ru.ildar.schoolpoint.education.application.service.TopicValidationService}
 * после проверки прав (403) и существования темы (404), чтобы гарантировать
 * порядок проверок 403 → 404 → 400. Все целочисленные поля ({@code sortOrder},
 * {@code estimatedHours}, {@code targetLessonsCount}) десериализуются строго
 * через {@link StrictIntegerDeserializer} без коэрции строк/дробных/булевых.
 */
public class TopicPatchRequest {

    private String title;
    private boolean titlePresent;

    private String description;
    private boolean descriptionPresent;

    private Integer sortOrder;
    private boolean sortOrderPresent;

    private Integer estimatedHours;
    private boolean estimatedHoursPresent;

    private Integer targetLessonsCount;
    private boolean targetLessonsCountPresent;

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

    @JsonSetter("sortOrder")
    @JsonDeserialize(using = StrictIntegerDeserializer.class)
    public void setSortOrder(Integer sortOrder) {
        this.sortOrder = sortOrder;
        this.sortOrderPresent = true;
    }

    @JsonSetter("estimatedHours")
    @JsonDeserialize(using = StrictIntegerDeserializer.class)
    public void setEstimatedHours(Integer estimatedHours) {
        this.estimatedHours = estimatedHours;
        this.estimatedHoursPresent = true;
    }

    @JsonSetter("targetLessonsCount")
    @JsonDeserialize(using = StrictIntegerDeserializer.class)
    public void setTargetLessonsCount(Integer targetLessonsCount) {
        this.targetLessonsCount = targetLessonsCount;
        this.targetLessonsCountPresent = true;
    }

    /**
     * Rejection trap: молча принимаем только известные поля.
     */
    @JsonAnySetter
    public void rejectUnknown(String key, JsonNode value) {
        throw new IllegalArgumentException("Unknown field in topic patch request: " + key);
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

    public boolean isSortOrderPresent() {
        return sortOrderPresent;
    }

    public Integer getSortOrder() {
        return sortOrder;
    }

    public boolean isEstimatedHoursPresent() {
        return estimatedHoursPresent;
    }

    public Integer getEstimatedHours() {
        return estimatedHours;
    }

    public boolean isTargetLessonsCountPresent() {
        return targetLessonsCountPresent;
    }

    public Integer getTargetLessonsCount() {
        return targetLessonsCount;
    }
}
