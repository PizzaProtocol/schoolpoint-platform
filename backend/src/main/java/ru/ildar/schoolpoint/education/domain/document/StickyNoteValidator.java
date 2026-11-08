package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;

public final class StickyNoteValidator implements BlockValidator {

    @Override
    public void validate(JsonNode data) {
        if (data == null || !data.isObject()) {
            throw new BlockValidationException("Sticky note data must be a JSON object");
        }

        if (!data.has("text") || data.get("text") == null || !data.get("text").isTextual()) {
            throw new BlockValidationException("Sticky note requires 'text' field");
        }
        String text = data.get("text").asText();
        if (text.length() > DocumentLimits.MAX_STICKY_NOTE_TEXT_LENGTH) {
            throw new BlockValidationException("Sticky note text exceeds max length: " + DocumentLimits.MAX_STICKY_NOTE_TEXT_LENGTH);
        }

        if (data.has("color")) {
            JsonNode colorNode = data.get("color");
            if (!isValidColor(colorNode)) {
                throw new BlockValidationException("Invalid color: " + (colorNode == null ? "null" : colorNode.asText()));
            }
        }

        if (data.has("fontSize")) {
            JsonNode fontSizeNode = data.get("fontSize");
            if (fontSizeNode == null || !fontSizeNode.isIntegralNumber()
                    || fontSizeNode.asInt() < DocumentLimits.MIN_STICKY_NOTE_FONT_SIZE
                    || fontSizeNode.asInt() > DocumentLimits.MAX_STICKY_NOTE_FONT_SIZE) {
                throw new BlockValidationException(
                        "fontSize must be between " + DocumentLimits.MIN_STICKY_NOTE_FONT_SIZE
                                + " and " + DocumentLimits.MAX_STICKY_NOTE_FONT_SIZE);
            }
        }

        if (data.has("fontWeight")) {
            JsonNode weightNode = data.get("fontWeight");
            if (weightNode == null || !weightNode.isTextual()
                    || !DocumentLimits.VALID_STICKY_NOTE_WEIGHTS.contains(weightNode.asText())) {
                throw new BlockValidationException("fontWeight must be NORMAL or BOLD");
            }
        }

        if (data.has("textAlign")) {
            JsonNode alignNode = data.get("textAlign");
            if (alignNode == null || !alignNode.isTextual()
                    || !DocumentLimits.VALID_STICKY_NOTE_ALIGNS.contains(alignNode.asText())) {
                throw new BlockValidationException("textAlign must be LEFT, CENTER, or RIGHT");
            }
        }

        if (data.has("width")) {
            JsonNode widthNode = data.get("width");
            if (widthNode == null || !widthNode.isIntegralNumber()
                    || widthNode.asInt() < DocumentLimits.MIN_STICKY_NOTE_SIZE
                    || widthNode.asInt() > DocumentLimits.MAX_STICKY_NOTE_SIZE) {
                throw new BlockValidationException("width must be between 100 and 1000");
            }
        }

        if (data.has("height")) {
            JsonNode heightNode = data.get("height");
            if (heightNode == null || !heightNode.isIntegralNumber()
                    || heightNode.asInt() < DocumentLimits.MIN_STICKY_NOTE_SIZE
                    || heightNode.asInt() > DocumentLimits.MAX_STICKY_NOTE_SIZE) {
                throw new BlockValidationException("height must be between 100 and 1000");
            }
        }
    }

    private static boolean isValidColor(JsonNode colorNode) {
        if (colorNode == null || !colorNode.isTextual()) {
            return false;
        }
        try {
            StickyNoteColor.valueOf(colorNode.asText());
            return true;
        } catch (IllegalArgumentException e) {
            return false;
        }
    }
}