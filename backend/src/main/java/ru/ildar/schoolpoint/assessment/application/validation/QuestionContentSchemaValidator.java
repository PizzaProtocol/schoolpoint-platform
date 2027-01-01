package ru.ildar.schoolpoint.assessment.application.validation;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.networknt.schema.JsonSchema;
import com.networknt.schema.JsonSchemaFactory;
import com.networknt.schema.SchemaLocation;
import com.networknt.schema.SpecVersion;
import com.networknt.schema.ValidationMessage;
import com.networknt.schema.resource.ClasspathSchemaLoader;
import java.util.Set;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputQuestionContent;
import ru.ildar.schoolpoint.common.exception.BusinessException;

/**
 * JSON Schema validation for the linear question content document.
 *
 * <p>Reuses the shared {@code youtube-block-data.schema.json} so lesson and
 * question YouTube data cannot drift. YOUTUBE elements have no {@code position}
 * (question flow is linear, array order is the layout) and forbid
 * {@code isPlaying} via {@code additionalProperties: false}.
 */
public final class QuestionContentSchemaValidator {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final JsonSchemaFactory FACTORY = JsonSchemaFactory.getInstance(
            SpecVersion.VersionFlag.V7,
            builder -> builder.schemaLoaders(loaders -> loaders.add(new ClasspathSchemaLoader())));

    private static final JsonSchema QUESTION_CONTENT_SCHEMA = load("question-content.schema.json");
    private static final JsonSchema YOUTUBE_DATA_SCHEMA = load("youtube-block-data.schema.json");

    private QuestionContentSchemaValidator() {
    }

    public static void validate(InputQuestionContent content) {
        if (content == null) {
            throw new BusinessException("Question content must not be null");
        }
        try {
            validateJson(MAPPER.valueToTree(content));
        } catch (IllegalArgumentException e) {
            throw new BusinessException("Invalid question content", e);
        }
    }

    public static void validateJson(JsonNode content) {
        assertSchema(QUESTION_CONTENT_SCHEMA, content, "question content");
    }

    public static void validateYoutubeData(JsonNode data) {
        assertSchema(YOUTUBE_DATA_SCHEMA, data, "youtube block data");
    }

    private static void assertSchema(JsonSchema schema, JsonNode instance, String subject) {
        Set<ValidationMessage> errors = schema.validate(instance);
        if (!errors.isEmpty()) {
            ValidationMessage first = errors.iterator().next();
            throw new BusinessException("Invalid " + subject + ": " + first.getMessage());
        }
    }

    private static JsonSchema load(String resourceName) {
        try {
            return FACTORY.getSchema(
                    SchemaLocation.of("classpath:/document-schema/" + resourceName));
        } catch (RuntimeException e) {
            throw new IllegalStateException("Cannot load question schema resource: " + resourceName, e);
        }
    }
}
