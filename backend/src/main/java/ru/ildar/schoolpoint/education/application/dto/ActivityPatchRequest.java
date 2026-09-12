package ru.ildar.schoolpoint.education.application.dto;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.databind.JsonNode;

/**
 * Частичное обновление {@code difficulty}/{@code basePoints}/{@code exerciseId} Activity (PATCH).
 * <p>
 * Presence-семантика (аналогична {@link LessonPatchRequest}):
 * <ul>
 *   <li>поле отсутствует → {@code present=false} (не трогаем);</li>
 *   <li>поле присутствует → {@code present=true}: установить ровно значение,
 *       {@code null} = очистить;</li>
 *   <li>неизвестное поле → {@code IllegalArgumentException} (маппится в 400),
 *       тихая деградация контракта исключена.</li>
 * </ul>
 * <p>
 * Валидация выполняется на уровне сервиса
 * ({@link ru.ildar.schoolpoint.education.application.service.ActivityValidationService}):
 * {@code null} = очистить (без валидации), непустое значение → проверка enum/positive.
 */
public class ActivityPatchRequest {

    private String difficulty;
    private boolean difficultyPresent;

    private Integer basePoints;
    private boolean basePointsPresent;

    private Long exerciseId;
    private boolean exerciseIdPresent;

    @JsonSetter("difficulty")
    public void setDifficulty(String difficulty) {
        this.difficulty = difficulty;
        this.difficultyPresent = true;
    }

    @JsonSetter("basePoints")
    public void setBasePoints(Integer basePoints) {
        this.basePoints = basePoints;
        this.basePointsPresent = true;
    }

    @JsonSetter("exerciseId")
    public void setExerciseId(Long exerciseId) {
        this.exerciseId = exerciseId;
        this.exerciseIdPresent = true;
    }

    /**
     * Rejection trap: молча принимаем только известные поля.
     */
    @JsonAnySetter
    public void rejectUnknown(String key, JsonNode value) {
        throw new IllegalArgumentException("Unknown field in activity patch request: " + key);
    }

    public boolean isDifficultyPresent() {
        return difficultyPresent;
    }

    public String getDifficulty() {
        return difficulty;
    }

    public boolean isBasePointsPresent() {
        return basePointsPresent;
    }

    public Integer getBasePoints() {
        return basePoints;
    }

    public boolean isExerciseIdPresent() {
        return exerciseIdPresent;
    }

    public Long getExerciseId() {
        return exerciseId;
    }
}
