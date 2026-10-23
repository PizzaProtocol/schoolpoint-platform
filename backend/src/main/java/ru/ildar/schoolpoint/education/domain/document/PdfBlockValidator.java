package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.util.HashSet;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Валидатор PDF-блока урока (generic lesson PDF, не exercise-bound).
 * <p>
 * Проверяет только canonical persisted состояние: assetId (UUID storage key
 * media-asset, как у IMAGE/FILE/AUDIO), опциональные title/pageCount/
 * sourcePageIndices/initialPageIndex и постраничное авторское состояние
 * (fields/annotations с pageIndex). Байты PDF, runtime PDF.js-объекты и
 * editor-состояние (current page, zoom, selection, undo/redo) в документе
 * не хранятся и здесь не проверяются.
 * <p>
 * Как и {@link DrawingBlockValidator}, является дополнительным server-side
 * security boundary поверх JSON Schema: конечность чисел (NaN/Infinity),
 * точные границы через {@code decimalValue()} и кросс-проверки
 * (pageIndex &lt; pageCount, initialPageIndex &lt; pageCount), которые
 * JSON Schema выразить не может.
 */
public final class PdfBlockValidator implements BlockValidator {

    /**
     * Тот же контракт, что JSON Schema {@code block-pdf.json} assetId/id pattern.
     * Явный pattern, а не {@code UUID.fromString} (см. DrawingBlockValidator:
     * JDK принимает укороченные/бездефисные формы).
     */
    private static final Pattern UUID_PATTERN =
            Pattern.compile("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$");

    private static final BigDecimal MAX_COORDINATE =
            DocumentLimits.MAX_PDF_COORDINATE_ABSOLUTE_VALUE;

    private static final Set<String> FIELD_TYPES = Set.of("TEXT", "CHECKBOX");

    private static final Set<String> ANNOTATION_TYPES =
            Set.of("PENCIL", "BRUSH", "HIGHLIGHT", "TEXT_BOX");

    private static final BigDecimal MAX_FIELD_FONT_SIZE_PT = BigDecimal.valueOf(200);

    @Override
    public void validate(JsonNode data) {
        if (data == null || !data.isObject()) {
            throw new BlockValidationException("pdf block requires an object data payload");
        }
        JsonNode assetId = data.get("assetId");
        if (assetId == null || !assetId.isTextual() || assetId.asText().isBlank()) {
            throw new BlockValidationException("pdf block requires an assetId");
        }
        if (!UUID_PATTERN.matcher(assetId.asText()).matches()) {
            throw new BlockValidationException("pdf block assetId must be a valid UUID");
        }
        validateTitle(data.get("title"));

        Integer pageCount = validatePageCount(data.get("pageCount"));
        validateSourcePageIndices(data.get("sourcePageIndices"), pageCount);
        validateInitialPageIndex(data.get("initialPageIndex"), pageCount);

        validateFields(data.get("fields"), pageCount);
        validateAnnotations(data.get("annotations"), pageCount);
    }

    private static Integer validatePageCount(JsonNode value) {
        if (value == null || value.isNull()) {
            return null;
        }
        if (!value.isIntegralNumber()) {
            throw new BlockValidationException("pdf pageCount must be an integer");
        }
        // Точное сравнение до сужающего преобразования: asLong() теряет точность
        // за пределами long (BigIntegerNode.longValue() усекает), что позволяло
        // обойти диапазон. Сначала проверяем BigInteger, затем безопасно сужаем.
        BigInteger count = value.bigIntegerValue();
        if (count.compareTo(BigInteger.ONE) < 0
                || count.compareTo(BigInteger.valueOf(DocumentLimits.MAX_PDF_PAGES)) > 0) {
            throw new BlockValidationException(
                    "pdf pageCount out of range: 1.." + DocumentLimits.MAX_PDF_PAGES);
        }
        return count.intValue();
    }

    private static void validateSourcePageIndices(JsonNode value, Integer pageCount) {
        if (value == null || value.isNull()) {
            return;
        }
        if (!value.isArray()) {
            throw new BlockValidationException("pdf sourcePageIndices must be an array");
        }
        if (value.size() > DocumentLimits.MAX_PDF_SOURCE_PAGES) {
            throw new BlockValidationException(
                    "pdf sourcePageIndices exceed max count: " + DocumentLimits.MAX_PDF_SOURCE_PAGES);
        }
        Set<Integer> seen = new HashSet<>();
        for (JsonNode entry : value) {
            if (entry == null || !entry.isIntegralNumber()) {
                throw new BlockValidationException("pdf sourcePageIndices entries must be integers");
            }
            // См. validatePageCount: точное сравнение BigInteger до сужения.
            BigInteger bigIndex = entry.bigIntegerValue();
            if (bigIndex.compareTo(BigInteger.ZERO) < 0
                    || bigIndex.compareTo(BigInteger.valueOf(DocumentLimits.MAX_PDF_PAGES)) >= 0) {
                throw new BlockValidationException(
                        "pdf sourcePageIndices entry out of range: " + bigIndex);
            }
            int index = bigIndex.intValue();
            if (pageCount != null && index >= pageCount) {
                throw new BlockValidationException(
                        "pdf sourcePageIndices entry " + index + " exceeds pageCount " + pageCount);
            }
            if (!seen.add(index)) {
                throw new BlockValidationException("pdf sourcePageIndices contains duplicate: " + index);
            }
        }
    }

    private static void validateInitialPageIndex(JsonNode value, Integer pageCount) {
        if (value == null || value.isNull()) {
            return;
        }
        if (!value.isIntegralNumber()) {
            throw new BlockValidationException("pdf initialPageIndex must be an integer");
        }
        // См. validatePageCount: точное сравнение BigInteger до сужения.
        BigInteger bigIndex = value.bigIntegerValue();
        if (bigIndex.compareTo(BigInteger.ZERO) < 0
                || bigIndex.compareTo(BigInteger.valueOf(DocumentLimits.MAX_PDF_PAGES)) >= 0) {
            throw new BlockValidationException("pdf initialPageIndex out of range: " + bigIndex);
        }
        int index = bigIndex.intValue();
        if (pageCount != null && index >= pageCount) {
            throw new BlockValidationException(
                    "pdf initialPageIndex " + index + " exceeds pageCount " + pageCount);
        }
    }

    private static void validateFields(JsonNode fields, Integer pageCount) {
        if (fields == null || fields.isNull()) {
            return;
        }
        if (!fields.isArray()) {
            throw new BlockValidationException("pdf fields must be an array");
        }
        if (fields.size() > DocumentLimits.MAX_PDF_FIELDS_PER_BLOCK) {
            throw new BlockValidationException(
                    "pdf fields exceed max count: " + DocumentLimits.MAX_PDF_FIELDS_PER_BLOCK);
        }
        Set<String> ids = new HashSet<>();
        for (JsonNode field : fields) {
            validateField(field, pageCount, ids);
        }
    }

    private static void validateField(JsonNode field, Integer pageCount, Set<String> ids) {
        if (field == null || !field.isObject()) {
            throw new BlockValidationException("pdf field must be an object");
        }
        JsonNode id = field.get("id");
        if (id == null || !id.isTextual() || !UUID_PATTERN.matcher(id.asText()).matches()) {
            throw new BlockValidationException("pdf field id must be a valid UUID");
        }
        if (!ids.add(id.asText())) {
            throw new BlockValidationException("pdf field id is duplicated: " + id.asText());
        }
        validatePageIndex(field.get("pageIndex"), pageCount, "pdf field");
        validateRect(field.get("rect"), "pdf field");
        JsonNode fieldType = field.get("fieldType");
        if (fieldType == null || !fieldType.isTextual() || !FIELD_TYPES.contains(fieldType.asText())) {
            throw new BlockValidationException("pdf field fieldType must be one of " + FIELD_TYPES);
        }
        JsonNode name = field.get("name");
        if (name == null || !name.isTextual() || name.asText().isBlank()) {
            throw new BlockValidationException("pdf field requires a non-blank name");
        }
        if (name.asText().length() > DocumentLimits.MAX_PDF_FIELD_NAME_LENGTH) {
            throw new BlockValidationException(
                    "pdf field name exceeds max length: " + DocumentLimits.MAX_PDF_FIELD_NAME_LENGTH);
        }
        assertBoolean(field.get("required"), "pdf field required");
        assertBoolean(field.get("readOnly"), "pdf field readOnly");
        JsonNode value = field.get("value");
        if (value != null && !value.isNull()) {
            if (value.isTextual()) {
                if (value.asText().length() > DocumentLimits.MAX_PDF_FIELD_VALUE_LENGTH) {
                    throw new BlockValidationException("pdf field value exceeds max length: "
                            + DocumentLimits.MAX_PDF_FIELD_VALUE_LENGTH);
                }
            } else if (!value.isBoolean()) {
                throw new BlockValidationException("pdf field value must be a string or a boolean");
            }
        }
        validateFieldTypography(field);
    }

    private static void validateFieldTypography(JsonNode field) {
        JsonNode fontSize = field.get("fontSize");
        if (fontSize != null && !fontSize.isNull()) {
            if (!fontSize.isNumber() || !isFinite(fontSize)
                    || fontSize.decimalValue().compareTo(BigDecimal.ZERO) <= 0
                    || fontSize.decimalValue().compareTo(MAX_FIELD_FONT_SIZE_PT) > 0) {
                throw new BlockValidationException(
                        "pdf field fontSize must be a positive finite number <= " + MAX_FIELD_FONT_SIZE_PT);
            }
        }
        JsonNode textColor = field.get("textColor");
        if (textColor != null && !textColor.isNull()) {
            if (!textColor.isTextual() || textColor.asText().isBlank() || textColor.asText().length() > 64) {
                throw new BlockValidationException("pdf field textColor must be a string (1..64)");
            }
        }
    }

    private static void validateAnnotations(JsonNode annotations, Integer pageCount) {
        if (annotations == null || annotations.isNull()) {
            return;
        }
        if (!annotations.isArray()) {
            throw new BlockValidationException("pdf annotations must be an array");
        }
        if (annotations.size() > DocumentLimits.MAX_PDF_ANNOTATIONS_PER_BLOCK) {
            throw new BlockValidationException(
                    "pdf annotations exceed max count: " + DocumentLimits.MAX_PDF_ANNOTATIONS_PER_BLOCK);
        }
        Set<String> ids = new HashSet<>();
        long totalPoints = 0;
        for (JsonNode annotation : annotations) {
            totalPoints += validateAnnotation(annotation, pageCount, ids);
        }
        if (totalPoints > DocumentLimits.MAX_PDF_TOTAL_ANNOTATION_POINTS) {
            throw new BlockValidationException("pdf annotations total points exceed max count: "
                    + DocumentLimits.MAX_PDF_TOTAL_ANNOTATION_POINTS);
        }
    }

    /**
     * Валидирует одну аннотацию, возвращает количество точек (для total-бюджета).
     */
    private static long validateAnnotation(JsonNode annotation, Integer pageCount, Set<String> ids) {
        if (annotation == null || !annotation.isObject()) {
            throw new BlockValidationException("pdf annotation must be an object");
        }
        JsonNode id = annotation.get("id");
        if (id == null || !id.isTextual() || !UUID_PATTERN.matcher(id.asText()).matches()) {
            throw new BlockValidationException("pdf annotation id must be a valid UUID");
        }
        if (!ids.add(id.asText())) {
            throw new BlockValidationException("pdf annotation id is duplicated: " + id.asText());
        }
        validatePageIndex(annotation.get("pageIndex"), pageCount, "pdf annotation");
        JsonNode type = annotation.get("type");
        if (type == null || !type.isTextual() || !ANNOTATION_TYPES.contains(type.asText())) {
            throw new BlockValidationException("pdf annotation type must be one of " + ANNOTATION_TYPES);
        }
        JsonNode color = annotation.get("color");
        if (color == null || !color.isTextual() || color.asText().isBlank() || color.asText().length() > 64) {
            throw new BlockValidationException("pdf annotation requires a color string (1..64)");
        }
        JsonNode opacity = annotation.get("opacity");
        if (opacity == null || !opacity.isNumber() || !isFinite(opacity)
                || opacity.decimalValue().compareTo(BigDecimal.ZERO) < 0
                || opacity.decimalValue().compareTo(BigDecimal.ONE) > 0) {
            throw new BlockValidationException("pdf annotation opacity must be a number in [0, 1]");
        }
        JsonNode width = annotation.get("width");
        if (width != null && !width.isNull()) {
            if (!width.isNumber() || !isFinite(width)
                    || width.decimalValue().compareTo(BigDecimal.ZERO) <= 0) {
                throw new BlockValidationException("pdf annotation width must be a positive finite number");
            }
        }
        long points = validatePoints(annotation.get("points"));
        validateRects(annotation.get("rects"));
        validateTextContent(annotation, type.asText());
        validateFontSize(annotation.get("fontSize"));
        JsonNode sortOrder = annotation.get("sortOrder");
        // Верхней границы у sortOrder контракт не задаёт (схема: minimum 0 без
        // maximum; фронтенд: целое >= 0 без максимума), поэтому допускаем любое
        // неотрицательное целое, включая значения за пределами long.
        if (sortOrder == null || !sortOrder.isIntegralNumber()
                || sortOrder.bigIntegerValue().compareTo(BigInteger.ZERO) < 0) {
            throw new BlockValidationException("pdf annotation requires a non-negative integer sortOrder");
        }
        return points;
    }

    private static long validatePoints(JsonNode points) {
        if (points == null || points.isNull()) {
            return 0;
        }
        if (!points.isArray()) {
            throw new BlockValidationException("pdf annotation points must be an array");
        }
        if (points.size() > DocumentLimits.MAX_PDF_ANNOTATION_POINTS) {
            throw new BlockValidationException(
                    "pdf annotation points exceed max count: " + DocumentLimits.MAX_PDF_ANNOTATION_POINTS);
        }
        for (JsonNode point : points) {
            if (point == null || !point.isObject()) {
                throw new BlockValidationException("pdf annotation point must be an object");
            }
            validateCoordinate(point.get("x"), "pdf annotation point x");
            validateCoordinate(point.get("y"), "pdf annotation point y");
        }
        return points.size();
    }

    private static void validateRects(JsonNode rects) {
        if (rects == null || rects.isNull()) {
            return;
        }
        if (!rects.isArray()) {
            throw new BlockValidationException("pdf annotation rects must be an array");
        }
        if (rects.size() > DocumentLimits.MAX_PDF_ANNOTATION_RECTS) {
            throw new BlockValidationException(
                    "pdf annotation rects exceed max count: " + DocumentLimits.MAX_PDF_ANNOTATION_RECTS);
        }
        for (JsonNode rect : rects) {
            validateRect(rect, "pdf annotation rect");
        }
    }

    private static void validateTextContent(JsonNode annotation, String type) {
        JsonNode text = annotation.get("text");
        if ("TEXT_BOX".equals(type)) {
            if (text == null || !text.isTextual() || text.asText().isBlank()) {
                throw new BlockValidationException("pdf TEXT_BOX annotation requires non-blank text");
            }
            if (text.asText().length() > DocumentLimits.MAX_PDF_TEXT_BOX_LENGTH) {
                throw new BlockValidationException("pdf TEXT_BOX text exceeds max length: "
                        + DocumentLimits.MAX_PDF_TEXT_BOX_LENGTH);
            }
            return;
        }
        if (text != null && !text.isNull()
                && (!text.isTextual() || text.asText().length() > DocumentLimits.MAX_PDF_TEXT_BOX_LENGTH)) {
            throw new BlockValidationException("pdf annotation text exceeds max length: "
                    + DocumentLimits.MAX_PDF_TEXT_BOX_LENGTH);
        }
    }

    private static void validateFontSize(JsonNode fontSize) {
        if (fontSize == null || fontSize.isNull()) {
            return;
        }
        if (!fontSize.isNumber() || !isFinite(fontSize)
                || fontSize.decimalValue().compareTo(BigDecimal.ZERO) <= 0) {
            throw new BlockValidationException("pdf annotation fontSize must be a positive finite number");
        }
    }

    private static void validatePageIndex(JsonNode value, Integer pageCount, String subject) {
        if (value == null || !value.isIntegralNumber()) {
            throw new BlockValidationException(subject + " pageIndex must be an integer in 0.."
                    + (DocumentLimits.MAX_PDF_PAGES - 1));
        }
        // См. validatePageCount: точное сравнение BigInteger до сужения.
        BigInteger bigIndex = value.bigIntegerValue();
        if (bigIndex.compareTo(BigInteger.ZERO) < 0
                || bigIndex.compareTo(BigInteger.valueOf(DocumentLimits.MAX_PDF_PAGES)) >= 0) {
            throw new BlockValidationException(subject + " pageIndex must be an integer in 0.."
                    + (DocumentLimits.MAX_PDF_PAGES - 1));
        }
        int index = bigIndex.intValue();
        if (pageCount != null && index >= pageCount) {
            throw new BlockValidationException(
                    subject + " pageIndex " + index + " exceeds pageCount " + pageCount);
        }
    }

    private static void validateRect(JsonNode rect, String subject) {
        if (rect == null || !rect.isObject()) {
            throw new BlockValidationException(subject + " rect must be an object");
        }
        validateCoordinate(rect.get("x"), subject + " rect x");
        validateCoordinate(rect.get("y"), subject + " rect y");
        validatePositiveSize(rect.get("width"), subject + " rect width");
        validatePositiveSize(rect.get("height"), subject + " rect height");
    }

    private static void validateCoordinate(JsonNode value, String name) {
        if (value == null || !value.isNumber() || !isFinite(value)) {
            throw new BlockValidationException(name + " must be a finite number");
        }
        if (value.decimalValue().abs().compareTo(MAX_COORDINATE) > 0) {
            throw new BlockValidationException(name + " is outside allowed range ±" + MAX_COORDINATE);
        }
    }

    private static void validatePositiveSize(JsonNode value, String name) {
        if (value == null || !value.isNumber() || !isFinite(value)
                || value.decimalValue().compareTo(BigDecimal.ZERO) <= 0) {
            throw new BlockValidationException(name + " must be a positive finite number");
        }
        if (value.decimalValue().compareTo(MAX_COORDINATE) > 0) {
            throw new BlockValidationException(name + " is outside allowed range");
        }
    }

    private static boolean isFinite(JsonNode value) {
        return !value.isFloatingPointNumber() || Double.isFinite(value.asDouble());
    }

    private static void assertBoolean(JsonNode value, String name) {
        if (value != null && !value.isNull() && !value.isBoolean()) {
            throw new BlockValidationException(name + " must be a boolean");
        }
    }

    /**
     * Строгая проверка опционального {@code title} по контракту
     * {@code block-pdf.json} ({@code type: string, maxLength: 255}, без
     * {@code minLength}): отсутствие и {@code null} — допустимое отсутствие
     * значения (как раньше); пустая строка разрешена схемой; число, boolean,
     * массив и объект отклоняются через {@code BlockValidationException}
     * (раньше {@code assertMaxLength} молча их пропускал).
     */
    private static void validateTitle(JsonNode value) {
        if (value == null || value.isNull()) {
            return;
        }
        if (!value.isTextual()) {
            throw new BlockValidationException("pdf title must be a string");
        }
        if (value.asText().length() > DocumentLimits.MAX_PDF_TITLE_LENGTH) {
            throw new BlockValidationException(
                    "title exceeds max length: " + DocumentLimits.MAX_PDF_TITLE_LENGTH);
        }
    }
}
