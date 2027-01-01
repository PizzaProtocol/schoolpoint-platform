package ru.ildar.schoolpoint.assessment.application.validation;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputContentElement;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputDefinition;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputQuestionContent;
import ru.ildar.schoolpoint.assessment.domain.InputType;
import ru.ildar.schoolpoint.common.exception.BusinessException;

@DisplayName("Question content schema contract: YOUTUBE data, title, isPlaying, no position")
class QuestionSchemaContractTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private InputContentValidator validator;

    @BeforeEach
    void setUp() {
        validator = new InputContentValidator();
    }

    private static InputDefinition inputDef(String id) {
        return new InputDefinition(id, InputType.TEXT, List.of("42"), false, null, null, null, null);
    }

    private static InputContentElement text(String value) {
        return new InputContentElement("TEXT", value, null, null);
    }

    private static InputContentElement input(String id) {
        return new InputContentElement("INPUT", null, id, null);
    }

    private static JsonNode youtubeData(String json) {
        try {
            return MAPPER.readTree(json);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static InputContentElement youtube(String dataJson) {
        return new InputContentElement("YOUTUBE", null, null, null, youtubeData(dataJson));
    }

    private static InputQuestionContent content(List<InputContentElement> elements) {
        return new InputQuestionContent(elements, List.of(inputDef("input_1")));
    }

    private static final String VALID_YOUTUBE_DATA = """
            {
              "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
              "videoId": "dQw4w9WgXcQ",
              "title": "Учебное видео",
              "startTime": 42,
              "aspectRatio": "16:9",
              "controls": true,
              "allowFullscreen": true
            }
            """;

    @Test
    @DisplayName("VALID: YOUTUBE с title в линейном content вопроса проходит schema + validator")
    void validYoutubeQuestionContentPasses() {
        InputQuestionContent content = content(List.of(
                text("Посмотрите видео: "),
                youtube(VALID_YOUTUBE_DATA),
                text(" и введите ответ: "),
                input("input_1")
        ));

        assertDoesNotThrow(() -> QuestionContentSchemaValidator.validate(content));
        assertDoesNotThrow(() -> validator.validate(content, false));
    }

    @Test
    @DisplayName("VALID: title опционален для вопроса — fallback на videoId допускается")
    void youtubeWithoutTitleIsAcceptedForQuestion() {
        InputQuestionContent content = content(List.of(
                youtube("""
                        {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                         "videoId": "dQw4w9WgXcQ", "aspectRatio": "16:9"}
                        """),
                input("input_1")
        ));

        assertDoesNotThrow(() -> QuestionContentSchemaValidator.validate(content));
        assertDoesNotThrow(() -> validator.validate(content, false));
    }

    @Test
    @DisplayName("INVALID: isPlaying запрещён и схемой, и валидатором")
    void isPlayingIsForbidden() {
        String withIsPlaying = """
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                 "videoId": "dQw4w9WgXcQ", "title": "Видео",
                 "aspectRatio": "16:9", "isPlaying": true}
                """;
        InputQuestionContent content = content(List.of(youtube(withIsPlaying), input("input_1")));

        BusinessException schemaError = assertThrows(BusinessException.class,
                () -> QuestionContentSchemaValidator.validate(content));
        assertTrue(schemaError.getMessage().contains("question content"));
        assertThrows(BusinessException.class, () -> validator.validate(content, false));
    }

    @Test
    @DisplayName("INVALID: position/x/y запрещены в YOUTUBE-блоке вопроса")
    void positionIsForbiddenOnYoutubeQuestionElement() {
        InputContentElement positioned = new InputContentElement(
                "YOUTUBE", null, null,
                new InputContentElement.Position(10, 20),
                youtubeData(VALID_YOUTUBE_DATA));
        InputQuestionContent content = content(List.of(positioned, input("input_1")));

        assertThrows(BusinessException.class, () -> QuestionContentSchemaValidator.validate(content));
        assertThrows(BusinessException.class, () -> validator.validate(content, false));
    }

    @Test
    @DisplayName("INVALID: пустой/null title, неверный aspectRatio и неизвестные поля отклоняются")
    void malformedYoutubeDataRejected() {
        List<InputQuestionContent> malformed = List.of(
                content(List.of(
                        youtube("""
                                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                                 "videoId": "dQw4w9WgXcQ", "title": "",
                                 "aspectRatio": "16:9"}
                                """),
                        input("input_1"))),
                content(List.of(
                        youtube("""
                                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                                 "videoId": "dQw4w9WgXcQ", "title": null,
                                 "aspectRatio": "16:9"}
                                """),
                        input("input_1"))),
                content(List.of(
                        youtube("""
                                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                                 "videoId": "dQw4w9WgXcQ", "title": "Видео",
                                 "aspectRatio": "4:3"}
                                """),
                        input("input_1"))),
                content(List.of(
                        youtube("""
                                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                                 "videoId": "dQw4w9WgXcQ", "title": "Видео",
                                 "aspectRatio": "16:9", "x": 1}
                                """),
                        input("input_1")))
        );

        for (InputQuestionContent content : malformed) {
            assertThrows(BusinessException.class, () -> QuestionContentSchemaValidator.validate(content));
            assertThrows(BusinessException.class, () -> validator.validate(content, false));
        }
    }

    @Test
    @DisplayName("INVALID: YOUTUBE без обязательных url/videoId/aspectRatio отклоняется")
    void youtubeMissingRequiredFieldsRejected() {
        List<InputQuestionContent> malformed = List.of(
                content(List.of(
                        youtube("{\"videoId\":\"dQw4w9WgXcQ\",\"aspectRatio\":\"16:9\"}"),
                        input("input_1"))),
                content(List.of(
                        youtube("{\"url\":\"https://www.youtube.com/watch?v=dQw4w9WgXcQ\",\"aspectRatio\":\"16:9\"}"),
                        input("input_1"))),
                content(List.of(
                        youtube("{\"url\":\"https://www.youtube.com/watch?v=dQw4w9WgXcQ\",\"videoId\":\"dQw4w9WgXcQ\"}"),
                        input("input_1")))
        );

        for (InputQuestionContent content : malformed) {
            assertThrows(BusinessException.class, () -> QuestionContentSchemaValidator.validate(content));
            assertThrows(BusinessException.class, () -> validator.validate(content, false));
        }
    }

    @Test
    @DisplayName("VALID: FILL_GAPS документ с TEXT+INPUT+YOUTUBE проходит оба валидатора")
    void fillGapsWithYoutubeIsValid() {
        InputQuestionContent content = content(List.of(
                text("Посмотрите видео и заполните пропуск: "),
                youtube(VALID_YOUTUBE_DATA),
                input("input_1"),
                text(".")
        ));

        assertDoesNotThrow(() -> QuestionContentSchemaValidator.validate(content));
        assertDoesNotThrow(() -> validator.validate(content, false));
    }

    @Test
    @DisplayName("INVALID: videoId должен совпадать с URL youtube-видео")
    void videoIdMustMatchUrl() {
        InputQuestionContent content = content(List.of(
                youtube("""
                        {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                         "videoId": "aaaaaaaaaaa", "title": "Видео",
                         "aspectRatio": "16:9"}
                        """),
                input("input_1")
        ));

        assertDoesNotThrow(() -> QuestionContentSchemaValidator.validate(content));
        assertThrows(BusinessException.class, () -> validator.validate(content, false));
    }

    @Test
    @DisplayName("Регресс: существующий TEXT/MATH/INPUT content остаётся валидным")
    void existingQuestionContentStillValid() {
        InputQuestionContent content = content(List.of(
                text("2 + 2 = "),
                new InputContentElement("MATH", "x^2", null, null),
                input("input_1")
        ));

        assertDoesNotThrow(() -> QuestionContentSchemaValidator.validate(content));
        assertDoesNotThrow(() -> validator.validate(content, false));
    }
}
