package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.networknt.schema.JsonSchema;
import com.networknt.schema.JsonSchemaFactory;
import com.networknt.schema.SchemaLocation;
import com.networknt.schema.SpecVersion;
import com.networknt.schema.ValidationMessage;
import com.networknt.schema.resource.ClasspathSchemaLoader;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.EnumMap;
import java.util.Map;
import java.util.Set;

/**
 * Структурная валидация SchoolPoint Document AST по JSON Schema
 * (classpath {@code document-schema/*.json}, RFC раздел 5).
 * <p>
 * JSON Schema отвечает за structure/required/types/enum/length/unknown
 * properties; бизнес-проверки — в Java-валидаторах {@link BlockRegistry}.
 */
public final class DocumentSchemaValidator {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final JsonSchemaFactory FACTORY = JsonSchemaFactory.getInstance(
            SpecVersion.VersionFlag.V7,
            builder -> builder.schemaLoaders(loaders -> loaders.add(new ClasspathSchemaLoader())));

    private static final JsonSchema DOCUMENT_SCHEMA = load("lesson-document.json");
    private static final Map<BlockType, JsonSchema> BLOCK_SCHEMAS = loadBlockSchemas();

    private DocumentSchemaValidator() {
    }

    /**
     * Валидирует документ целиком: schemaVersion, blocks (count), структура блока.
     */
    public static void validateDocument(JsonNode document) {
        assertSchema(DOCUMENT_SCHEMA, document, "document");
        JsonNode blocks = document.get("blocks");
        if (blocks.size() > DocumentLimits.MAX_BLOCKS) {
            throw new BlockValidationException(
                    "Document exceeds max blocks: " + blocks.size() + " > " + DocumentLimits.MAX_BLOCKS);
        }
        int bytes = document.toString().getBytes(StandardCharsets.UTF_8).length;
        if (bytes > DocumentLimits.MAX_DOCUMENT_BYTES) {
            throw new BlockValidationException(
                    "Document exceeds max size: " + bytes + " > " + DocumentLimits.MAX_DOCUMENT_BYTES);
        }
    }

    /**
     * Валидирует data-содержимое конкретного блока по его схеме.
     */
    public static void validateBlockData(BlockType type, JsonNode data) {
        JsonSchema schema = BLOCK_SCHEMAS.get(type);
        if (schema == null) {
            throw new BlockValidationException("No schema registered for block type: " + type);
        }
        assertSchema(schema, data, "block " + type);
    }

    private static void assertSchema(JsonSchema schema, JsonNode instance, String subject) {
        Set<ValidationMessage> errors = schema.validate(instance);
        if (!errors.isEmpty()) {
            ValidationMessage first = errors.iterator().next();
            throw new BlockValidationException(
                    "Invalid " + subject + ": " + first.getMessage());
        }
    }

    private static Map<BlockType, JsonSchema> loadBlockSchemas() {
        Map<BlockType, JsonSchema> map = new EnumMap<>(BlockType.class);
        for (BlockType type : BlockType.values()) {
            String resource = "block-" + type.name().toLowerCase() + ".json";
            if (DocumentSchemaValidator.class.getResource("/document-schema/" + resource) != null) {
                map.put(type, load(resource));
            }
        }
        return map;
    }

    private static JsonSchema load(String resourceName) {
        try (InputStream in = DocumentSchemaValidator.class.getClassLoader()
                .getResourceAsStream("document-schema/" + resourceName)) {
            if (in == null) {
                throw new IllegalStateException("Missing document schema resource: " + resourceName);
            }
            // Keep the resource location as the schema base URI so relative
            // $refs (e.g. youtube-block-data.schema.json) resolve from the
            // same classpath folder.
            return FACTORY.getSchema(
                    SchemaLocation.of("classpath:/document-schema/" + resourceName),
                    MAPPER.readTree(in));
        } catch (IOException e) {
            throw new IllegalStateException("Cannot load document schema resource: " + resourceName, e);
        }
    }
}