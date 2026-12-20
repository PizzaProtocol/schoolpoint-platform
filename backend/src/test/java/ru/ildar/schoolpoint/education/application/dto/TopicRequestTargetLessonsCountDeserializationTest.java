package ru.ildar.schoolpoint.education.application.dto;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.exc.MismatchedInputException;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;

import java.util.Set;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Юнит-тесты поля {@code targetLessonsCount} с явным разделением слоёв:
 * <ul>
 *     <li>{@link StrictIntegerDeserializer} — принимает только JSON-целые и {@code null},
 *     отклоняет строки, булевы, дробные (включая {@code 10.0}), массивы, объекты,
 *     {@code NaN}/{@code Infinity} (как строки) и переполнение {@code 1e400};</li>
 *     <li>Bean Validation ({@code @Min(1)}, {@code @Max(50)}) — отклоняет целые вне
 *     диапазона {@code 1..50} ({@code 0}, {@code -1}, {@code 51}, {@code 100});</li>
 *     <li>валидные значения — целые {@code 1..50}, {@code null} и отсутствие поля.</li>
 * </ul>
 */
@DisplayName("TopicCreateRequest/TopicUpdateRequest: targetLessonsCount layers")
class TopicRequestTargetLessonsCountDeserializationTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final ValidatorFactory VALIDATOR_FACTORY = Validation.buildDefaultValidatorFactory();
    private static final Validator VALIDATOR = VALIDATOR_FACTORY.getValidator();

    private static String bodyWithoutField() {
        return "{\"title\":\"Тема\",\"sortOrder\":1}";
    }

    private static String bodyWithValue(String rawJsonValue) {
        return "{\"title\":\"Тема\",\"sortOrder\":1,\"targetLessonsCount\":" + rawJsonValue + "}";
    }

    private static void assertDeserializationRejected(String rawJsonValue) {
        String body = bodyWithValue(rawJsonValue);

        assertThatThrownBy(() -> MAPPER.readValue(body, TopicCreateRequest.class))
                .as("TopicCreateRequest must reject targetLessonsCount=%s", rawJsonValue)
                .isInstanceOf(MismatchedInputException.class);
        assertThatThrownBy(() -> MAPPER.readValue(body, TopicUpdateRequest.class))
                .as("TopicUpdateRequest must reject targetLessonsCount=%s", rawJsonValue)
                .isInstanceOf(MismatchedInputException.class);
    }

    private static void assertBeanValidationRejected(int value) {
        TopicCreateRequest create = new TopicCreateRequest("Тема", "Описание", 1, 10, value);
        TopicUpdateRequest update = new TopicUpdateRequest("Тема", "Описание", 1, 10, value);

        Set<ConstraintViolation<TopicCreateRequest>> createViolations = VALIDATOR.validate(create);
        Set<ConstraintViolation<TopicUpdateRequest>> updateViolations = VALIDATOR.validate(update);

        assertThat(createViolations)
                .isNotEmpty()
                .anyMatch(v -> v.getPropertyPath().toString().equals("targetLessonsCount"));
        assertThat(updateViolations)
                .isNotEmpty()
                .anyMatch(v -> v.getPropertyPath().toString().equals("targetLessonsCount"));
    }

    @Nested
    @DisplayName("StrictIntegerDeserializer: отклонение типов без коэрции")
    class StrictIntegerDeserializerLayer {

        @ParameterizedTest
        @ValueSource(strings = {
                "\"10\"",
                "\"abc\"",
                "\"\"",
                "true",
                "false",
                "1.5",
                "3.14",
                "10.0",
                "[]",
                "{}",
                "\"NaN\"",
                "\"Infinity\"",
                "1e400"
        })
        @DisplayName("строки, булевы, дробные, массивы, объекты, NaN/Infinity и 1e400 отклоняются")
        void invalidTypesRejectedWithoutCoercion(String rawJsonValue) {
            assertDeserializationRejected(rawJsonValue);
        }

        @Test
        @DisplayName("10.0 отклоняется: строгий integer не выполняет коэрцию 10.0 -> 10")
        void decimalWithZeroScaleRejected() {
            // VALUE_NUMBER_FLOAT допустим только в сообщении исключения десериализатора;
            // в публичный errors[0].message он не попадает (проверяется в контроллерном тесте).
            assertThatThrownBy(() -> MAPPER.readValue(bodyWithValue("10.0"), TopicCreateRequest.class))
                    .isInstanceOf(MismatchedInputException.class)
                    .hasMessageContaining("VALUE_NUMBER_FLOAT");
            assertThatThrownBy(() -> MAPPER.readValue(bodyWithValue("10.0"), TopicUpdateRequest.class))
                    .isInstanceOf(MismatchedInputException.class)
                    .hasMessageContaining("VALUE_NUMBER_FLOAT");
        }

        @Test
        @DisplayName("1e400 отклоняется как VALUE_NUMBER_FLOAT без коэрции")
        void overflowNumberRejected() {
            // Внутренний код Jackson остаётся в исключении десериализатора и не входит в HTTP-ответ.
            assertThatThrownBy(() -> MAPPER.readValue(bodyWithValue("1e400"), TopicCreateRequest.class))
                    .isInstanceOf(MismatchedInputException.class)
                    .hasMessageContaining("VALUE_NUMBER_FLOAT");
            assertThatThrownBy(() -> MAPPER.readValue(bodyWithValue("1e400"), TopicUpdateRequest.class))
                    .isInstanceOf(MismatchedInputException.class)
                    .hasMessageContaining("VALUE_NUMBER_FLOAT");
        }
    }

    @Nested
    @DisplayName("Bean Validation: @Min(1)/@Max(50)")
    class BeanValidationLayer {

        @ParameterizedTest
        @ValueSource(ints = {0, -1, 51, 100})
        @DisplayName("целые вне диапазона 1..50 отклоняются Bean Validation")
        void outOfRangeRejectedByBeanValidation(int value) {
            assertBeanValidationRejected(value);
        }
    }

    @Nested
    @DisplayName("Валидные значения: 1..50, null и отсутствие поля")
    class ValidValuesLayer {

        static IntStream validRange() {
            return IntStream.rangeClosed(1, 50);
        }

        @ParameterizedTest
        @MethodSource("validRange")
        @DisplayName("все целые 1..50 проходят десериализацию и Bean Validation")
        void integersInRangePass(int value) throws Exception {
            String body = bodyWithValue(String.valueOf(value));

            TopicCreateRequest create = MAPPER.readValue(body, TopicCreateRequest.class);
            TopicUpdateRequest update = MAPPER.readValue(body, TopicUpdateRequest.class);

            assertThat(create.getTargetLessonsCount()).isEqualTo(value);
            assertThat(update.getTargetLessonsCount()).isEqualTo(value);
            assertThat(VALIDATOR.validate(create)).isEmpty();
            assertThat(VALIDATOR.validate(update)).isEmpty();
        }

        @Test
        @DisplayName("отсутствие поля парсится как null в оба DTO и проходит Bean Validation")
        void missingFieldParsedAsNull() throws Exception {
            TopicCreateRequest create = MAPPER.readValue(bodyWithoutField(), TopicCreateRequest.class);
            TopicUpdateRequest update = MAPPER.readValue(bodyWithoutField(), TopicUpdateRequest.class);

            assertThat(create.getTargetLessonsCount()).isNull();
            assertThat(update.getTargetLessonsCount()).isNull();
            assertThat(VALIDATOR.validate(create)).isEmpty();
            assertThat(VALIDATOR.validate(update)).isEmpty();
        }

        @Test
        @DisplayName("явный null парсится как null в оба DTO и проходит Bean Validation")
        void explicitNullParsedAsNull() throws Exception {
            String body = bodyWithValue("null");

            TopicCreateRequest create = MAPPER.readValue(body, TopicCreateRequest.class);
            TopicUpdateRequest update = MAPPER.readValue(body, TopicUpdateRequest.class);

            assertThat(create.getTargetLessonsCount()).isNull();
            assertThat(update.getTargetLessonsCount()).isNull();
            assertThat(VALIDATOR.validate(create)).isEmpty();
            assertThat(VALIDATOR.validate(update)).isEmpty();
        }
    }
}
