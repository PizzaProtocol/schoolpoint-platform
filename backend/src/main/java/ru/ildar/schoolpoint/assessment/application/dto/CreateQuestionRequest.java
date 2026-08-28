package ru.ildar.schoolpoint.assessment.application.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputQuestionContent;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;

import java.util.List;
import java.util.UUID;

/**
 * Request to create a new question.
 *
 * <p><b>Transitional mode (Stage 2):</b>
 * <ul>
 *   <li>{@code activityId} — новый способ привязки вопроса к Activity (рекомендуемый).</li>
 *   <li>{@code subjectId}, {@code topicId}, {@code chapterId} — старый способ, оставлен для
 *       обратной совместимости. Будет удалён на Этапе 3.</li>
 * </ul>
 *
 * <p><b>Контракт сервисного слоя:</b>
 * <ul>
 *   <li>Если {@code activityId != null} — сервис использует только его, остальные поля
 *       иерархии (subject/topic/chapter) игнорируются.</li>
 *   <li>Если {@code activityId == null} — используется старый путь через
 *       {@code subjectId}, {@code topicId}, {@code chapterId}.</li>
 * </ul>
 *
 * @param questionType  тип вопроса (SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE, SHORT_TEXT, NUMBER, INPUT)
 * @param correctAnswer правильный ответ для SHORT_TEXT и NUMBER; должен быть null для choice-типов и INPUT
 * @param options       варианты ответа для SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE; должен быть null/пуст для SHORT_TEXT, NUMBER и INPUT
 * @param content       структурированный контент (content + inputs) для INPUT; должен быть null для остальных типов
 * @param activityId    активность, к которой принадлежит вопрос (рекомендуемый способ, станет обязательным на Этапе 3)
 * @param subjectId     устаревший способ, используется только если activityId == null
 * @param topicId       устаревший способ, используется только если activityId == null
 * @param chapterId     устаревший способ, используется только если activityId == null
 */
public record CreateQuestionRequest(
        @NotBlank @Size(max = 255) String title,
        @NotBlank @Size(max = 5000) String questionText,
        @Size(max = 5000) String explanation,
        @NotNull QuestionType questionType,
        @Positive int difficultyLevel,
        @NotNull @Positive Integer points,
        Integer xpReward,
        @Positive Long activityId,
        @Positive Long subjectId,
        @Positive Long topicId,
        @Positive Long chapterId,
        @Size(max = 50) List<UUID> tagIds,
        @NotNull @Valid List<CreateOptionRequest> options,
        @Size(max = 500) String correctAnswer,
        @Valid InputQuestionContent content
) {
}
