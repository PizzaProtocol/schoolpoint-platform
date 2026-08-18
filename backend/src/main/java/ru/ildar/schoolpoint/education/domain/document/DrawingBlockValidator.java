package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;

import java.math.BigDecimal;
import java.util.regex.Pattern;

/**
 * Валидатор DRAWING-блока (Pencil tool): штрихи из точек в
 * CANVAS/FLOW-координатах (RFC LESSON_DOCUMENT_RFC, структура — JSON Schema).
 * <p>
 * Java-валидатор является дополнительным server-side security boundary:
 * JSON Schema не может выразить проверки конечности чисел (NaN/Infinity
 * проходят {@code isNumber()} и границы {@code minimum}/{@code maximum}),
 * поэтому все числовые поля перепроверяются на конечность, а диапазон —
 * через {@code decimalValue()} без double-округления, чтобы решения
 * совпадали с JSON Schema и на границах.
 * <p>
 * stroke.id должен быть canonical UUID (тот же контракт, что JSON Schema
 * pattern); произвольные строки не принимаются.
 * <p>
 * Spatial layout (x/y/width/height позиции блока) в backend не хранится —
 * это зона ответственности frontend/localStorage; здесь x/y — координаты
 * точек штриха.
 */
public final class DrawingBlockValidator implements BlockValidator {

    private static final BigDecimal MAX_COORDINATE =
            DocumentLimits.MAX_COORDINATE_ABSOLUTE_VALUE;

    /**
     * Тот же контракт, что JSON Schema {@code block-drawing.json} stroke.id pattern.
     * <p>
     * Требуется явный pattern, а не {@code UUID.fromString}: JDK парсит наивно
     * по позициям и принимает строки короче 36 символов (например 35-символьную
     * группу) и 32-символьный hex без дефисов, что расходится с schema contract.
     */
    private static final Pattern STROKE_ID_PATTERN =
            Pattern.compile("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$");

    @Override
    public void validate(JsonNode data) {
        if (data == null || !data.isObject()) {
            throw new BlockValidationException("drawing block requires an object data payload");
        }
        JsonNode strokes = data.get("strokes");
        if (strokes == null || !strokes.isArray()) {
            throw new BlockValidationException("drawing block requires a strokes array");
        }
        if (strokes.size() > DocumentLimits.MAX_STROKES_PER_DRAWING) {
            throw new BlockValidationException(
                    "drawing strokes exceed max count: " + DocumentLimits.MAX_STROKES_PER_DRAWING);
        }
        long totalPoints = 0;
        for (JsonNode stroke : strokes) {
            totalPoints += validateStroke(stroke);
        }
        if (totalPoints > DocumentLimits.MAX_TOTAL_DRAWING_POINTS) {
            throw new BlockValidationException(
                    "drawing total points exceed max count: " + DocumentLimits.MAX_TOTAL_DRAWING_POINTS);
        }
    }

    /**
     * Валидирует один штрих, возвращает количество точек (для total-бюджета).
     */
    private static long validateStroke(JsonNode stroke) {
        if (stroke == null || !stroke.isObject()) {
            throw new BlockValidationException("drawing stroke must be an object");
        }
        JsonNode id = stroke.get("id");
        if (id == null || !id.isTextual() || id.asText().isBlank()) {
            throw new BlockValidationException("drawing stroke requires an id");
        }
        if (!STROKE_ID_PATTERN.matcher(id.asText()).matches()) {
            throw new BlockValidationException("drawing stroke id must be a valid UUID");
        }
        JsonNode color = stroke.get("color");
        if (color == null || !color.isTextual()
                || !DocumentLimits.TEXT_COLOR_PATTERN.matcher(color.asText()).matches()) {
            throw new BlockValidationException("drawing stroke color must match #RRGGBB");
        }
        validateWidth(stroke.get("width"));
        JsonNode points = stroke.get("points");
        if (points == null || !points.isArray()) {
            throw new BlockValidationException("drawing stroke requires a points array");
        }
        if (points.isEmpty()) {
            throw new BlockValidationException("drawing stroke points must not be empty");
        }
        if (points.size() > DocumentLimits.MAX_POINTS_PER_STROKE) {
            throw new BlockValidationException(
                    "drawing stroke points exceed max count: " + DocumentLimits.MAX_POINTS_PER_STROKE);
        }
        for (JsonNode point : points) {
            validatePoint(point);
        }
        return points.size();
    }

    private static void validateWidth(JsonNode width) {
        if (width == null || !width.isNumber()) {
            throw new BlockValidationException("drawing stroke requires a numeric width");
        }
        if (width.isFloatingPointNumber() && !Double.isFinite(width.asDouble())) {
            throw new BlockValidationException("drawing stroke width must be finite");
        }
        BigDecimal value = width.decimalValue();
        if (value.compareTo(BigDecimal.ZERO) <= 0) {
            throw new BlockValidationException("drawing stroke width must be positive");
        }
        if (value.compareTo(BigDecimal.valueOf(DocumentLimits.MAX_STROKE_WIDTH)) > 0) {
            throw new BlockValidationException(
                    "drawing stroke width exceeds max: " + DocumentLimits.MAX_STROKE_WIDTH);
        }
    }

    private static void validatePoint(JsonNode point) {
        if (point == null || !point.isObject()) {
            throw new BlockValidationException("drawing point must be an object");
        }
        validateCoordinate(point.get("x"), "x");
        validateCoordinate(point.get("y"), "y");
    }

    private static void validateCoordinate(JsonNode value, String name) {
        if (value == null || !value.isNumber()) {
            throw new BlockValidationException("drawing point " + name + " must be a number");
        }
        if (value.isFloatingPointNumber() && !Double.isFinite(value.asDouble())) {
            throw new BlockValidationException("drawing point " + name + " must be finite");
        }
        if (value.decimalValue().abs().compareTo(MAX_COORDINATE) > 0) {
            throw new BlockValidationException("drawing point " + name
                    + " is outside allowed range ±" + DocumentLimits.MAX_COORDINATE_ABSOLUTE_VALUE);
        }
    }
}