package ru.ildar.schoolpoint.education.application.service.snapshot;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Контрактные тесты входного контракта {@link SnapshotAttemptRequest}.
 *
 * <p>Проверяют:
 * <ul>
 *   <li>поле {@code steps} сериализуется и десериализуется как упорядоченный список с сохранением порядка;</li>
 *   <li>одношаговая форма ({@code answers}) остаётся совместимой: {@code steps} отсутствует, поведение не меняется;</li>
 *   <li>запрос с любым непустым или пустым {@code steps} отклоняется защитной валидацией;</li>
 *   <li>{@code answers} и {@code steps} не могут передаваться одновременно.</li>
 * </ul>
 *
 * <p>Сериализация {@code steps} проверяется только как контракт формы запроса. Текущая
 * защитная валидация намеренно не пропускает пошаговую форму в обработку до отдельного
 * решения о поддержке пошаговых попыток.
 */
class SnapshotAttemptRequestContractTest {

    private static ValidatorFactory validatorFactory;
    private static Validator validator;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeAll
    static void setUpValidator() {
        validatorFactory = Validation.buildDefaultValidatorFactory();
        validator = validatorFactory.getValidator();
    }

    @AfterAll
    static void closeValidatorFactory() {
        validatorFactory.close();
    }

    @Test
    @DisplayName("Пошаговая форма: порядок шагов сохраняется при десериализации")
    void keepsSubmittedStepOrderOnDeserialization() throws Exception {
        UUID questionSnapshotId = UUID.randomUUID();
        UUID idempotencyKey = UUID.randomUUID();
        String json = """
                {
                  "exerciseReferenceId": 42,
                  "questionSnapshotId": "%s",
                  "steps": ["1/2 + 1/3", "3/6 + 2/6", "5/6"],
                  "idempotencyKey": "%s"
                }
                """.formatted(questionSnapshotId, idempotencyKey);

        SnapshotAttemptRequest request = objectMapper.readValue(json, SnapshotAttemptRequest.class);

        assertThat(request.exerciseReferenceId()).isEqualTo(42L);
        assertThat(request.questionSnapshotId()).isEqualTo(questionSnapshotId);
        assertThat(request.idempotencyKey()).isEqualTo(idempotencyKey);
        assertThat(request.steps()).containsExactly("1/2 + 1/3", "3/6 + 2/6", "5/6");
        assertThat(request.answers()).isNull();
    }

    @Test
    @DisplayName("Пошаговая форма: шаги сериализуются как JSON-массив строк в исходном порядке")
    void serializesStepsAsOrderedJsonArray() throws Exception {
        UUID questionSnapshotId = UUID.randomUUID();
        UUID idempotencyKey = UUID.randomUUID();
        SnapshotAttemptRequest request = new SnapshotAttemptRequest(
                7L,
                questionSnapshotId,
                null,
                List.of("2/4", "1/2"),
                idempotencyKey);

        JsonNode node = objectMapper.readTree(objectMapper.writeValueAsString(request));

        assertThat(node.get("steps").isArray()).isTrue();
        assertThat(node.get("steps")).hasSize(2);
        assertThat(node.get("steps").get(0).asText()).isEqualTo("2/4");
        assertThat(node.get("steps").get(1).asText()).isEqualTo("1/2");
    }

    @Test
    @DisplayName("Одношаговая форма без steps остаётся совместимой")
    void keepsSingleAnswerFormCompatible() throws Exception {
        UUID questionSnapshotId = UUID.randomUUID();
        UUID idempotencyKey = UUID.randomUUID();
        String json = """
                {
                  "exerciseReferenceId": 11,
                  "questionSnapshotId": "%s",
                  "answers": {"answer": "5/6"},
                  "idempotencyKey": "%s"
                }
                """.formatted(questionSnapshotId, idempotencyKey);

        SnapshotAttemptRequest request = objectMapper.readValue(json, SnapshotAttemptRequest.class);

        assertThat(request.answers()).containsExactly(Map.entry("answer", "5/6"));
        assertThat(request.steps()).isNull();
    }

    @Test
    @DisplayName("Одношаговая форма без steps проходит валидацию")
    void singleAnswerFormPassesValidation() {
        SnapshotAttemptRequest request = new SnapshotAttemptRequest(
                11L, UUID.randomUUID(), Map.of("answer", "5/6"), null, UUID.randomUUID());

        assertThat(validator.validate(request)).isEmpty();
    }

    @Test
    @DisplayName("Запрос только со steps отклоняется валидацией и не доходит до обработки answers")
    void stepSequenceOnlyIsRejectedByValidation() {
        SnapshotAttemptRequest request = new SnapshotAttemptRequest(
                11L, UUID.randomUUID(), null, List.of("1/2 + 1/3", "5/6"), UUID.randomUUID());

        Set<ConstraintViolation<SnapshotAttemptRequest>> violations = validator.validate(request);

        assertThat(violations)
                .isNotEmpty()
                .anyMatch(v -> v.getPropertyPath().toString().equals("stepSequenceAbsent"));
    }

    @Test
    @DisplayName("Одновременная передача answers и steps отклоняется валидацией")
    void answersAndStepsTogetherAreRejectedByValidation() {
        SnapshotAttemptRequest request = new SnapshotAttemptRequest(
                11L, UUID.randomUUID(), Map.of("answer", "5/6"), List.of("5/6"), UUID.randomUUID());

        Set<ConstraintViolation<SnapshotAttemptRequest>> violations = validator.validate(request);

        assertThat(violations)
                .isNotEmpty()
                .anyMatch(v -> v.getPropertyPath().toString().equals("stepSequenceAbsent"));
    }

    @Test
    @DisplayName("Пустой список steps отклоняется валидацией")
    void emptyStepSequenceIsRejectedByValidation() {
        SnapshotAttemptRequest request = new SnapshotAttemptRequest(
                11L, UUID.randomUUID(), null, List.of(), UUID.randomUUID());

        Set<ConstraintViolation<SnapshotAttemptRequest>> violations = validator.validate(request);

        assertThat(violations)
                .isNotEmpty()
                .anyMatch(v -> v.getPropertyPath().toString().equals("stepSequenceAbsent"));
    }

    @Test
    @DisplayName("Отсутствие steps не добавляет нарушений к legacy-форме без answers")
    void missingAnswersWithoutStepsKeepsLegacyValidationResult() {
        SnapshotAttemptRequest request = new SnapshotAttemptRequest(
                11L, UUID.randomUUID(), null, null, UUID.randomUUID());

        assertThat(validator.validate(request)).isEmpty();
    }
}
