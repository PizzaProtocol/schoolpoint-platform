package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.UUID;

/**
 * Валидаторы простых блоков (MATH, IMAGE, FILE, AUDIO, DIVIDER).
 * <p>
 * Блоки хранят ссылки на asset (не файлы): IMAGE/FILE — {@code assetId},
 * физическое хранение — в media-модуле (V141).
 */
public final class SimpleBlockValidators {

    private SimpleBlockValidators() {
    }

    /** MATH: LaTeX-выражение в лимитах (данные, не готовый HTML). */
    public static final BlockValidator MATH = new MathValidator();

    /** IMAGE: обязательный assetId (UUID) + опциональные alt/caption. */
    public static final BlockValidator IMAGE = new AssetRefValidator("IMAGE", true);

    /** FILE: обязательный assetId (UUID) + опциональный title. */
    public static final BlockValidator FILE = new AssetRefValidator("FILE", false);

    /** AUDIO: обязательный assetId (UUID) + опциональный title. Байты не хранятся в документе. */
    public static final BlockValidator AUDIO = new AssetRefValidator("AUDIO", false);

    /** DIVIDER: data-объект без содержимого (поля проверяет JSON Schema). */
    public static final BlockValidator DIVIDER = new DividerValidator();

    private static final class MathValidator implements BlockValidator {
        @Override
        public void validate(JsonNode data) {
            JsonNode latex = data.get("latex");
            if (latex == null || !latex.isTextual()) {
                throw new BlockValidationException("math block requires a latex string");
            }
            if (latex.asText().length() > DocumentLimits.MAX_LATEX_LENGTH) {
                throw new BlockValidationException("latex exceeds max length: " + DocumentLimits.MAX_LATEX_LENGTH);
            }
        }
    }

    private static final class AssetRefValidator implements BlockValidator {
        private final String blockName;
        private final boolean image;

        private AssetRefValidator(String blockName, boolean image) {
            this.blockName = blockName;
            this.image = image;
        }

        @Override
        public void validate(JsonNode data) {
            JsonNode assetId = data.get("assetId");
            if (assetId == null || !assetId.isTextual() || assetId.asText().isBlank()) {
                throw new BlockValidationException(blockName + " block requires an assetId");
            }
            if (!isUuid(assetId.asText())) {
                throw new BlockValidationException(blockName + " block assetId must be a UUID");
            }
            if (image) {
                assertMaxLength(data, "alt", DocumentLimits.MAX_ALT_LENGTH);
                assertMaxLength(data, "caption", DocumentLimits.MAX_CAPTION_LENGTH);
                assertImageWidth(data);
            } else {
                assertMaxLength(data, "title", DocumentLimits.MAX_TITLE_LENGTH);
            }
        }

        private static boolean isUuid(String value) {
            try {
                UUID.fromString(value);
                return true;
            } catch (IllegalArgumentException e) {
                return false;
            }
        }

        private static void assertImageWidth(JsonNode data) {
            JsonNode value = data.get("width");
            if (value == null || value.isNull()) {
                return;
            }
            if (!value.isIntegralNumber()) {
                throw new BlockValidationException("width must be an integer");
            }
            long width = value.asLong();
            if (width < DocumentLimits.MIN_IMAGE_WIDTH || width > DocumentLimits.MAX_IMAGE_WIDTH) {
                throw new BlockValidationException("width out of range: "
                        + DocumentLimits.MIN_IMAGE_WIDTH + ".." + DocumentLimits.MAX_IMAGE_WIDTH);
            }
        }

        private static void assertMaxLength(JsonNode data, String field, int limit) {
            JsonNode value = data.get(field);
            if (value != null && value.isTextual() && value.asText().length() > limit) {
                throw new BlockValidationException(field + " exceeds max length: " + limit);
            }
        }
    }

    private static final class DividerValidator implements BlockValidator {
        @Override
        public void validate(JsonNode data) {
            if (data == null) {
                throw new BlockValidationException("divider block requires an empty data object");
            }
        }
    }
}