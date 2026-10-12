package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.Locale;
import java.util.Map;
import java.util.Optional;

/**
 * Реестр блоков SchoolPoint Document AST (RFC раздел 6).
 * <p>
 * Не switch(type) по всему приложению: каждый блок имеет
 * {@link BlockDefinition} — schemaVersion, enabled/publishable/meaningful
 * и Java-валидатор. Неизвестный тип или версия отклоняется;
 * disabled-блоки (EXCALIDRAW, CALCULATOR) зарегистрированы, но не разрешены
 * к сохранению.
 */
public final class BlockRegistry {

    private static final Map<BlockType, BlockDefinition> DEFINITIONS = Map.ofEntries(
            Map.entry(BlockType.TEXT, new BlockDefinition(BlockType.TEXT, 1, true, true, true,
                    new TextAstValidator(true))),
            Map.entry(BlockType.HEADING, new BlockDefinition(BlockType.HEADING, 1, true, true, true,
                    new TextAstValidator(false))),
            Map.entry(BlockType.QUOTE, new BlockDefinition(BlockType.QUOTE, 1, true, true, true,
                    new TextAstValidator(true))),
            Map.entry(BlockType.CALLOUT, new BlockDefinition(BlockType.CALLOUT, 1, true, true, true,
                    new TextAstValidator(true))),
            Map.entry(BlockType.DIVIDER, new BlockDefinition(BlockType.DIVIDER, 1, true, true, false,
                    SimpleBlockValidators.DIVIDER)),
            Map.entry(BlockType.MATH, new BlockDefinition(BlockType.MATH, 1, true, true, true,
                    SimpleBlockValidators.MATH)),
            Map.entry(BlockType.YOUTUBE, new BlockDefinition(BlockType.YOUTUBE, 1, true, true, true,
                    new YoutubeBlockValidator())),
            Map.entry(BlockType.IMAGE, new BlockDefinition(BlockType.IMAGE, 1, true, true, true,
                    SimpleBlockValidators.IMAGE)),
            Map.entry(BlockType.FILE, new BlockDefinition(BlockType.FILE, 1, true, true, true,
                    SimpleBlockValidators.FILE)),
            Map.entry(BlockType.AUDIO, new BlockDefinition(BlockType.AUDIO, 1, true, true, true,
                    SimpleBlockValidators.AUDIO)),
            Map.entry(BlockType.PDF, new BlockDefinition(BlockType.PDF, 1, true, true, true,
                    new PdfBlockValidator())),
            // EPUB зарезервирован как prerequisite (disabled, прецедент
            // EXCALIDRAW): символ нужен BlockAssetTypes, поведение
            // EPUB-блоков - отдельная задача.
            Map.entry(BlockType.EPUB, new BlockDefinition(BlockType.EPUB, 1, false, false, true, null)),
            Map.entry(BlockType.DRAWING, new BlockDefinition(BlockType.DRAWING, 1, true, true, true,
                    new DrawingBlockValidator())),
            Map.entry(BlockType.EXCALIDRAW, new BlockDefinition(BlockType.EXCALIDRAW, 1, false, false, true, null)),
            Map.entry(BlockType.CALCULATOR, new BlockDefinition(BlockType.CALCULATOR, 1, false, false, true, null)),
            Map.entry(BlockType.ACTIVITY_REFERENCE, new BlockDefinition(BlockType.ACTIVITY_REFERENCE, 1, true, true, true,
                    new ActivityReferenceBlockValidator())),
            Map.entry(BlockType.QUESTION_REFERENCE, new BlockDefinition(BlockType.QUESTION_REFERENCE, 1, true, true, true,
                    new QuestionReferenceBlockValidator())));

    private BlockRegistry() {
    }

    public static BlockType lookupType(String typeName) {
        if (typeName == null || typeName.isBlank()) {
            return null;
        }
        try {
            return BlockType.valueOf(typeName.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    public static Optional<BlockType> tryLookupType(String typeName) {
        return Optional.ofNullable(lookupType(typeName));
    }

    public static BlockDefinition definition(BlockType type) {
        BlockDefinition definition = DEFINITIONS.get(type);
        if (definition == null) {
            throw new BlockValidationException("Block type is not registered: " + type);
        }
        return definition;
    }

    /**
     * Полная структурная валидация одного блока (безопасность: неизвестный
     * тип/версия/отключённый блок → reject).
     * <p>
     * Строгая validation boundary: block обязан быть JSON object, id — строкой
     * (не приводится из других JSON-типов), version — integral JSON number
     * (floating-point значения, даже равные целому, отклоняются).
     */
    public static void validateBlock(JsonNode block) {
        if (block == null || !block.isObject()) {
            throw new BlockValidationException("Block must be a JSON object");
        }
        JsonNode idNode = block.get("id");
        if (idNode == null || !idNode.isTextual() || idNode.asText().isBlank()) {
            throw new BlockValidationException("Block must have a non-blank string id");
        }
        String typeName = block.path("type").asText();
        BlockType type = lookupType(typeName);
        if (type == null) {
            throw new BlockValidationException("Unknown block type: '" + typeName + "'");
        }
        BlockDefinition definition = definition(type);
        JsonNode versionNode = block.get("version");
        if (versionNode == null || !versionNode.isIntegralNumber()) {
            throw new BlockValidationException("Block must have an integer version");
        }
        if (!versionNode.canConvertToInt()) {
            throw new BlockValidationException(
                    "Block version is out of int range: " + versionNode.asText());
        }
        int version = versionNode.asInt();
        if (version != definition.schemaVersion()) {
            throw new BlockValidationException(
                    "Unsupported schema version for block " + type + ": " + version
                            + " (expected " + definition.schemaVersion() + ")");
        }
        if (!definition.isSupported()) {
            throw new BlockValidationException("Block type is not supported yet: " + type);
        }
        JsonNode data = block.get("data");
        if (data == null || !data.isObject()) {
            throw new BlockValidationException("Block must have an object data payload");
        }
        if (definition.validator() != null) {
            definition.validator().validate(data);
        }
    }

    /** Публичный доступ к определениям (для meaningful-проверок). */
    public static Map<BlockType, BlockDefinition> definitions() {
        return DEFINITIONS;
    }
}