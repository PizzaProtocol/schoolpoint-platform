package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.HashSet;
import java.util.Iterator;
import java.util.Set;

/**
 * Валидатор inline-AST текстовых блоков (TEXT/HEADING/QUOTE/CALLOUT).
 * <p>
 * Структурные ограничения (allowed nodes/marks, unknown properties, длины)
 * заданы JSON Schema; здесь — углублённые проверки, которые схема выразить
 * не может: глубина вложенности, URL policy для link-нод.
 * <p>
 * Правило R3: текстовые значения — plain text; наличие {@code <...>} в тексте
 * допустимо (escape на render-слое), HTML-полей в схеме нет.
 */
public final class TextAstValidator implements BlockValidator {

    /** Максимальное количество дочерних элементов на уровень. */
    private static final int MAX_SIBLINGS = 256;

    /** Legacy string-марки (без значения). */
    private static final Set<String> ALLOWED_MARKS =
            Set.of("bold", "italic", "underline", "strikethrough", "inlineCode");

    /** Допустимые типы ответа inline-answer (Cloze / INPUT). */
    private static final Set<String> ALLOWED_ANSWER_TYPES =
            Set.of("TEXT", "NUMBER", "DECIMAL");

    /** Максимальная длина id inline-answer (синхронно с block-*.json). */
    private static final int MAX_INLINE_ANSWER_ID_LENGTH = 64;

    private static final String MARK_TEXT_COLOR = "textColor";
    private static final String MARK_FONT_SIZE = "fontSize";

    private final boolean allowParagraphs;

    public TextAstValidator(boolean allowParagraphs) {
        this.allowParagraphs = allowParagraphs;
    }

    @Override
    public void validate(JsonNode data) {
        JsonNode children = data.get("children");
        if (children == null || !children.isArray()) {
            throw new BlockValidationException("Text block must have a children array");
        }
        validateChildren(children, 0);
    }

    private void validateChildren(JsonNode nodes, int depth) {
        if (depth > DocumentLimits.MAX_NESTING_DEPTH) {
            throw new BlockValidationException("Text AST nesting exceeds max depth: " + DocumentLimits.MAX_NESTING_DEPTH);
        }
        if (nodes.size() > MAX_SIBLINGS) {
            throw new BlockValidationException("Too many children nodes: " + nodes.size());
        }
        for (JsonNode node : nodes) {
            validateNode(node, depth);
        }
    }

    private void validateNode(JsonNode node, int depth) {
        if (node == null || !node.isObject()) {
            throw new BlockValidationException("Text AST node must be an object");
        }
        String type = textOrNull(node, "type");
        switch (type == null ? "" : type) {
            case "text" -> validateTextNode(node);
            case "link" -> validateLinkNode(node, depth);
            case "paragraph" -> validateParagraphNode(node, depth);
            case "inline-answer" -> validateInlineAnswerNode(node);
            case "list" -> validateListNode(node, depth);
            case "list-item" -> validateListItemNode(node, depth);
            default -> throw new BlockValidationException("Unknown text AST node type: " + type);
        }
    }

    private void validateTextNode(JsonNode node) {
        JsonNode text = node.get("text");
        if (text == null || !text.isTextual() || text.asText().isEmpty()) {
            throw new BlockValidationException("Text node must have non-empty text");
        }
        if (text.asText().length() > DocumentLimits.MAX_TEXT_NODE_LENGTH) {
            throw new BlockValidationException("Text node exceeds max length: " + DocumentLimits.MAX_TEXT_NODE_LENGTH);
        }
        JsonNode marks = node.get("marks");
        if (marks != null) {
            if (!marks.isArray()) {
                throw new BlockValidationException("marks must be an array");
            }
            if (marks.size() > DocumentLimits.MAX_VALUE_MARKS_PER_NODE) {
                throw new BlockValidationException("Too many marks: " + marks.size()
                        + " > " + DocumentLimits.MAX_VALUE_MARKS_PER_NODE);
            }
            Set<String> seenLegacyMarks = new HashSet<>();
            boolean hasTextColor = false;
            boolean hasFontSize = false;
            for (JsonNode mark : marks) {
                if (mark.isTextual()) {
                    if (!ALLOWED_MARKS.contains(mark.asText())) {
                        throw new BlockValidationException("Unknown or invalid mark: " + mark);
                    }
                    if (!seenLegacyMarks.add(mark.asText())) {
                        throw new BlockValidationException("Duplicate mark: " + mark);
                    }
                } else if (mark.isObject()) {
                    String markType = textOrNull(mark, "type");
                    switch (markType == null ? "" : markType) {
                        case MARK_TEXT_COLOR -> validateTextColorMark(mark, hasTextColor);
                        case MARK_FONT_SIZE -> validateFontSizeMark(mark, hasFontSize);
                        default -> throw new BlockValidationException("Unknown or invalid mark: " + mark);
                    }
                    if (MARK_TEXT_COLOR.equals(markType)) {
                        hasTextColor = true;
                    } else if (MARK_FONT_SIZE.equals(markType)) {
                        hasFontSize = true;
                    }
                } else {
                    throw new BlockValidationException("Unknown or invalid mark: " + mark);
                }
            }
        }
    }

    private void validateTextColorMark(JsonNode mark, boolean alreadyPresent) {
        if (alreadyPresent) {
            throw new BlockValidationException("Duplicate textColor mark on one text node");
        }
        JsonNode color = mark.get("color");
        if (color == null || !color.isTextual()
                || !DocumentLimits.TEXT_COLOR_PATTERN.matcher(color.asText()).matches()) {
            throw new BlockValidationException("Invalid textColor mark: " + mark);
        }
    }

    private void validateFontSizeMark(JsonNode mark, boolean alreadyPresent) {
        if (alreadyPresent) {
            throw new BlockValidationException("Duplicate fontSize mark on one text node");
        }
        JsonNode value = mark.get("value");
        if (value == null || !value.isIntegralNumber() || !value.canConvertToInt()
                || value.asInt() < DocumentLimits.FONT_SIZE_MIN
                || value.asInt() > DocumentLimits.FONT_SIZE_MAX) {
            throw new BlockValidationException("Invalid fontSize mark: " + mark);
        }
    }

    private void validateInlineAnswerNode(JsonNode node) {
        JsonNode id = node.get("id");
        if (id == null || !id.isTextual() || id.asText().isBlank()
                || id.asText().length() > MAX_INLINE_ANSWER_ID_LENGTH) {
            throw new BlockValidationException("inline-answer node must have a non-blank id up to "
                    + MAX_INLINE_ANSWER_ID_LENGTH + " chars");
        }
        JsonNode answerType = node.get("answerType");
        if (answerType == null || !answerType.isTextual()
                || !ALLOWED_ANSWER_TYPES.contains(answerType.asText())) {
            throw new BlockValidationException("inline-answer node has unknown answerType: " + answerType);
        }
    }

    private void validateLinkNode(JsonNode node, int depth) {
        if (depth >= DocumentLimits.MAX_NESTING_DEPTH) {
            throw new BlockValidationException("link node nesting exceeds max depth");
        }
        JsonNode url = node.get("url");
        if (url == null || !url.isTextual()) {
            throw new BlockValidationException("link node must have a url");
        }
        UrlPolicy.assertSafeUrl(url.asText());
        JsonNode children = node.get("children");
        if (children == null || !children.isArray() || children.isEmpty()) {
            throw new BlockValidationException("link node must have children");
        }
        for (JsonNode child : children) {
            String childType = textOrNull(child, "type");
            if (!"text".equals(childType)) {
                throw new BlockValidationException("link children must be text nodes only");
            }
            validateTextNode(child);
        }
    }

    private void validateParagraphNode(JsonNode node, int depth) {
        if (!allowParagraphs) {
            throw new BlockValidationException("paragraph nodes are not allowed in this block type");
        }
        if (depth >= DocumentLimits.MAX_NESTING_DEPTH) {
            throw new BlockValidationException("paragraph nesting exceeds max depth");
        }
        JsonNode children = node.get("children");
        if (children == null || !children.isArray()) {
            throw new BlockValidationException("paragraph node must have children array");
        }
        if (children.size() > MAX_SIBLINGS) {
            throw new BlockValidationException("Too many children nodes: " + children.size());
        }
        for (JsonNode child : children) {
            String childType = textOrNull(child, "type");
            if ("paragraph".equals(childType)) {
                throw new BlockValidationException("nested paragraph nodes are not allowed");
            }
            validateNode(child, depth + 1);
        }
    }

    /**
     * Собирает весь видимый текст AST (для meaningful-content проверки, R4).
     */
    public static boolean containsNonBlankText(JsonNode data) {
        JsonNode children = data.get("children");
        if (children == null || !children.isArray()) {
            return false;
        }
        return nodesContainText(children);
    }

    private static boolean nodesContainText(JsonNode nodes) {
        Iterator<JsonNode> it = nodes.elements();
        while (it.hasNext()) {
            JsonNode node = it.next();
            // Inline answer is a meaningful interactive blank even without text.
            if ("inline-answer".equals(textOrNull(node, "type"))) {
                return true;
            }
            JsonNode text = node.get("text");
            if (text != null && text.isTextual() && !text.asText().isBlank()) {
                return true;
            }
            JsonNode nested = node.get("children");
            if (nested != null && nested.isArray() && nodesContainText(nested)) {
                return true;
            }
        }
        return false;
    }

    private void validateListNode(JsonNode node, int depth) {
        if (depth >= DocumentLimits.MAX_NESTING_DEPTH) {
            throw new BlockValidationException("list node nesting exceeds max depth");
        }
        JsonNode ordered = node.get("ordered");
        if (ordered == null || !ordered.isBoolean()) {
            throw new BlockValidationException("list node must have ordered boolean");
        }
        JsonNode items = node.get("items");
        if (items == null || !items.isArray()) {
            throw new BlockValidationException("list node must have items array");
        }
        if (items.size() > 64) {
            throw new BlockValidationException("Too many list items: " + items.size() + " > 64");
        }
        for (JsonNode item : items) {
            validateNode(item, depth + 1);
        }
    }

    private void validateListItemNode(JsonNode node, int depth) {
        if (depth >= DocumentLimits.MAX_NESTING_DEPTH) {
            throw new BlockValidationException("list-item node nesting exceeds max depth");
        }
        JsonNode children = node.get("children");
        if (children == null || !children.isArray()) {
            throw new BlockValidationException("list-item node must have children array");
        }
        if (children.size() > MAX_SIBLINGS) {
            throw new BlockValidationException("Too many children nodes: " + children.size());
        }
        for (JsonNode child : children) {
            validateNode(child, depth + 1);
        }
    }

    private static String textOrNull(JsonNode node, String field) {
        JsonNode value = node.get(field);
        return value != null && value.isTextual() ? value.asText() : null;
    }
}