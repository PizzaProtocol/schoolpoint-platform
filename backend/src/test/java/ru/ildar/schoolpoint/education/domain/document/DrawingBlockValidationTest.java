package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.education.application.service.LessonDocumentValidationService;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("SchoolPoint Document AST: DRAWING-блок (реестр, JSON Schema, Java-валидатор)")
class DrawingBlockValidationTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final String BLOCK_ID = "a1b2c3d4-1111-2222-3333-444455556666";
    private static final String STROKE_ID = "b2c3d4e5-1111-2222-3333-444455556666";

    // ── VALID ─────────────────────────────────────────────────────────────

    @Test
    @DisplayName("Пустой документ + валидный DRAWING-блок проходит")
    void validDrawingInDocumentPasses() {
        JsonNode document = json("""
                {"schemaVersion": 1, "blocks": [{"id": "%s", "type": "DRAWING", "version": 1, "data": {
                  "strokes": [{"id": "%s", "color": "#5c6bc0", "width": 3,
                    "points": [{"x": 100.25, "y": 200.75}, {"x": 150.5, "y": 250.5}]}]}}]}
                """.formatted(BLOCK_ID, STROKE_ID));

        assertThatCode(() -> new LessonDocumentValidationService().validateContent(document))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Один штрих с двумя точками валиден")
    void singleStrokeTwoPointsValid() {
        assertThatCode(() -> validateBlock(data("""
                {"strokes": [{"id": "%s", "color": "#000000", "width": 3,
                  "points": [{"x": 1, "y": 2}, {"x": 3, "y": 4}]}]}
                """.formatted(STROKE_ID)))).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Несколько штрихов валидны")
    void multipleStrokesValid() {
        assertThatCode(() -> validateBlock(data("""
                {"strokes": [
                  {"id": "%s", "color": "#5c6bc0", "width": 3, "points": [{"x": 0, "y": 0}, {"x": 1, "y": 1}]},
                  {"id": "%s", "color": "#FF5733", "width": 5, "points": [{"x": 10, "y": 10}, {"x": 20, "y": 20}]}
                ]}
                """.formatted(STROKE_ID, STROKE_ID)))).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Много точек в штрихе валидны")
    void manyPointsValid() {
        assertThatCode(() -> validateBlock(drawingWithPoints(2_000)))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Десятичные координаты валидны")
    void decimalCoordinatesValid() {
        assertThatCode(() -> validateBlock(data("""
                {"strokes": [{"id": "%s", "color": "#123abc", "width": 1.5,
                  "points": [{"x": -12.25, "y": 45.75}, {"x": 0.001, "y": -0.002}]}]}
                """.formatted(STROKE_ID)))).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Валидный цвет (нижний регистр) и валидная ширина проходят")
    void validColorAndWidth() {
        assertThatCode(() -> validateBlock(data("""
                {"strokes": [{"id": "%s", "color": "#ffffff", "width": 100,
                  "points": [{"x": 0, "y": 0}, {"x": 1, "y": 1}]}]}
                """.formatted(STROKE_ID)))).doesNotThrowAnyException();
    }

    // ── INVALID ───────────────────────────────────────────────────────────

    @Test
    @DisplayName("Неизвестное поле в data DRAWING отклоняется")
    void unknownDrawingFieldRejected() {
        assertThatThrownBy(() -> validateBlock(data("""
                {"strokes": [{"id": "%s", "color": "#000000", "width": 3,
                  "points": [{"x": 1, "y": 2}, {"x": 3, "y": 4}]}], "foo": 1}
                """.formatted(STROKE_ID))))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("Invalid block DRAWING");
    }

    @Test
    @DisplayName("Отсутствие strokes отклоняется")
    void missingStrokesRejected() {
        assertThatThrownBy(() -> validateBlock(data("{}")))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("strokes");
    }

    @Test
    @DisplayName("strokes не массив отклоняется")
    void strokesNotArrayRejected() {
        assertThatThrownBy(() -> validateBlock(data("""
                {"strokes": {"id": "%s"}}
                """.formatted(STROKE_ID))))
                .isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("Слишком много штрихов (> 200) отклоняется")
    void tooManyStrokesRejected() {
        JsonNode data = drawingWithStrokes(DocumentLimits.MAX_STROKES_PER_DRAWING + 1, 2);

        assertThatThrownBy(() -> validateBlock(data))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("strokes exceed max count");
    }

    @Test
    @DisplayName("Штрих без id отклоняется")
    void missingStrokeIdRejected() {
        assertThatThrownBy(() -> validateBlock(data("""
                {"strokes": [{"color": "#000000", "width": 3,
                  "points": [{"x": 1, "y": 2}, {"x": 3, "y": 4}]}]}
                """)))
                .isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("Невалидный цвет отклоняется (named color)")
    void invalidColorRejected() {
        assertThatThrownBy(() -> validateBlock(data("""
                {"strokes": [{"id": "%s", "color": "red", "width": 3,
                  "points": [{"x": 1, "y": 2}, {"x": 3, "y": 4}]}]}
                """.formatted(STROKE_ID))))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("color");
    }

    @Test
    @DisplayName("Ширина 0 отклоняется")
    void zeroWidthRejected() {
        assertThatThrownBy(() -> validateBlock(data("""
                {"strokes": [{"id": "%s", "color": "#000000", "width": 0,
                  "points": [{"x": 1, "y": 2}, {"x": 3, "y": 4}]}]}
                """.formatted(STROKE_ID))))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("width");
    }

    @Test
    @DisplayName("Отрицательная ширина отклоняется")
    void negativeWidthRejected() {
        assertThatThrownBy(() -> validateBlock(data("""
                {"strokes": [{"id": "%s", "color": "#000000", "width": -3,
                  "points": [{"x": 1, "y": 2}, {"x": 3, "y": 4}]}]}
                """.formatted(STROKE_ID))))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("width");
    }

    @Test
    @DisplayName("Ширина больше максимума (100) отклоняется")
    void oversizedWidthRejected() {
        assertThatThrownBy(() -> validateBlock(data("""
                {"strokes": [{"id": "%s", "color": "#000000", "width": 101,
                  "points": [{"x": 1, "y": 2}, {"x": 3, "y": 4}]}]}
                """.formatted(STROKE_ID))))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("width exceeds max");
    }

    @Test
    @DisplayName("NaN в координате x отклоняется (Java-валидатор, не только JSON Schema)")
    void nanXRejected() {
        assertThatThrownBy(() -> validateBlockRegistryOnly(blockWithPoint(
                MAPPER.getNodeFactory().numberNode(Double.NaN), MAPPER.getNodeFactory().numberNode(5))))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("x must be finite");
    }

    @Test
    @DisplayName("Infinity в координате x отклоняется")
    void infinityXRejected() {
        assertThatThrownBy(() -> validateBlockRegistryOnly(blockWithPoint(
                MAPPER.getNodeFactory().numberNode(Double.POSITIVE_INFINITY), MAPPER.getNodeFactory().numberNode(5))))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("x must be finite");
    }

    @Test
    @DisplayName("NaN в координате y отклоняется")
    void nanYRejected() {
        assertThatThrownBy(() -> validateBlockRegistryOnly(blockWithPoint(
                MAPPER.getNodeFactory().numberNode(3), MAPPER.getNodeFactory().numberNode(Double.NaN))))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("y must be finite");
    }

    @Test
    @DisplayName("Infinity в координате y отклоняется")
    void infinityYRejected() {
        assertThatThrownBy(() -> validateBlockRegistryOnly(blockWithPoint(
                MAPPER.getNodeFactory().numberNode(3),
                MAPPER.getNodeFactory().numberNode(Double.NEGATIVE_INFINITY))))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("y must be finite");
    }

    @Test
    @DisplayName("NaN в ширине штриха отклоняется")
    void nanWidthRejected() {
        ObjectNode data = MAPPER.createObjectNode();
        ArrayNode strokes = data.putArray("strokes");
        ObjectNode stroke = strokes.addObject();
        stroke.put("id", STROKE_ID);
        stroke.put("color", "#5c6bc0");
        stroke.set("width", MAPPER.getNodeFactory().numberNode(Double.NaN));
        stroke.putArray("points").addObject().put("x", 1).put("y", 2);

        assertThatThrownBy(() -> validateBlockRegistryOnly(data))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("width must be finite");
    }

    @Test
    @DisplayName("Отсутствие points отклоняется")
    void missingPointsRejected() {
        assertThatThrownBy(() -> validateBlock(data("""
                {"strokes": [{"id": "%s", "color": "#000000", "width": 3}]}
                """.formatted(STROKE_ID))))
                .isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("Пустой массив points отклоняется")
    void emptyPointsRejected() {
        assertThatThrownBy(() -> validateBlock(data("""
                {"strokes": [{"id": "%s", "color": "#000000", "width": 3, "points": []}]}
                """.formatted(STROKE_ID))))
                .isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("Слишком много точек в штрихе (> 2000) отклоняется")
    void tooManyPointsRejected() {
        assertThatThrownBy(() -> validateBlock(drawingWithPoints(
                DocumentLimits.MAX_POINTS_PER_STROKE + 1)))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("points exceed max count");
    }

    @Test
    @DisplayName("Суммарный бюджет точек (10 000) на рисунок не превышается")
    void totalPointsBudgetRejected() {
        JsonNode data = drawingWithStrokes(6, 2_000);

        assertThatThrownBy(() -> validateBlock(data))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("total points exceed max count");
    }

    @Test
    @DisplayName("Координата вне допустимого диапазона (±100 000) отклоняется")
    void coordinateOutOfRangeRejected() {
        assertThatThrownBy(() -> validateBlock(data("""
                {"strokes": [{"id": "%s", "color": "#000000", "width": 3,
                  "points": [{"x": 100001, "y": 5}, {"x": 0, "y": 0}]}]}
                """.formatted(STROKE_ID))))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("x is outside allowed range");
    }

    // ── VALID: границы лимитов и numeric semantics ───────────────────────

    @Test
    @DisplayName("Пустые strokes структурно валидны (schema не требует minItems; meaningful решает отдельно)")
    void emptyStrokesStructurallyValid() {
        assertThatCode(() -> validateBlock(data("""
                {"strokes": []}
                """))).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Максимальное количество штрихов (200) валидно")
    void maximumStrokesValid() {
        assertThatCode(() -> validateBlock(drawingWithStrokes(
                DocumentLimits.MAX_STROKES_PER_DRAWING, 1))).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Максимальный суммарный бюджет точек (10 000) валиден")
    void maximumTotalPointsValid() {
        assertThatCode(() -> validateBlock(drawingWithStrokes(5, 2_000)))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Граничные значения координат (±100 000) и width (100) валидны")
    void boundaryValuesValid() {
        assertThatCode(() -> validateBlock(data("""
                {"strokes": [{"id": "%s", "color": "#000000", "width": 100,
                  "points": [{"x": 100000, "y": -100000}, {"x": -100000, "y": 100000}]}]}
                """.formatted(STROKE_ID)))).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Uppercase UUID штриха валиден (pattern допускает [0-9a-fA-F])")
    void uppercaseUuidAccepted() {
        assertThatCode(() -> validateBlock(data("""
                {"strokes": [{"id": "B2C3D4E5-1111-2222-3333-444455556666", "color": "#000000",
                  "width": 3, "points": [{"x": 1, "y": 2}, {"x": 3, "y": 4}]}]}
                """))).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Очень маленькие положительные координаты и ноль валидны")
    void tinyAndZeroNumbersValid() {
        assertThatCode(() -> validateBlockRegistryOnly(blockWithPoint(
                MAPPER.getNodeFactory().numberNode(1e-320), MAPPER.getNodeFactory().numberNode(0))))
                .doesNotThrowAnyException();
    }

    // ── INVALID: stroke id должен быть canonical UUID ─────────────────────

    @Test
    @DisplayName("Stroke id: null/number/boolean/blank/произвольная строка/malformed UUID отклоняются (Java-граница)")
    void strokeIdMustBeUuidRejected() {
        assertRegistryOnlyRejects(strokeWithFields(null, null, null), "requires an id");
        assertRegistryOnlyRejects(strokeWithFields(MAPPER.getNodeFactory().nullNode(), null, null),
                "requires an id");
        assertRegistryOnlyRejects(strokeWithFields(MAPPER.getNodeFactory().numberNode(123), null, null),
                "requires an id");
        assertRegistryOnlyRejects(strokeWithFields(MAPPER.getNodeFactory().booleanNode(true), null, null),
                "requires an id");
        assertRegistryOnlyRejects(strokeWithFields(MAPPER.getNodeFactory().textNode(""), null, null),
                "requires an id");
        assertRegistryOnlyRejects(strokeWithFields(MAPPER.getNodeFactory().textNode("   "), null, null),
                "requires an id");
        assertRegistryOnlyRejects(strokeWithFields(MAPPER.getNodeFactory().textNode("abc"), null, null),
                "must be a valid UUID");
        assertRegistryOnlyRejects(strokeWithFields(MAPPER.getNodeFactory().textNode("123"), null, null),
                "must be a valid UUID");
        assertRegistryOnlyRejects(
                strokeWithFields(MAPPER.getNodeFactory().textNode("b2c3d4e5-1111-2222-3333-44445555666"), null, null),
                "must be a valid UUID");
        assertRegistryOnlyRejects(
                strokeWithFields(MAPPER.getNodeFactory().textNode("b2c3d4e5-1111-2222-3333-44445555666g"), null, null),
                "must be a valid UUID");
        assertRegistryOnlyRejects(
                strokeWithFields(MAPPER.getNodeFactory().textNode("b2c3d4e5111122223333444455556666"), null, null),
                "must be a valid UUID");
        assertRegistryOnlyRejects(
                strokeWithFields(MAPPER.getNodeFactory().textNode("b2c3d4e5-1111-2222-3333-44445555-6666"), null, null),
                "must be a valid UUID");
        assertRegistryOnlyRejects(
                strokeWithFields(MAPPER.getNodeFactory().textNode("b2c3d4e5-1111-2222-3333-4444555566666"), null, null),
                "must be a valid UUID");
    }

    @Test
    @DisplayName("Mixed-case canonical UUID штриха валиден")
    void mixedCaseUuidAccepted() {
        assertThatCode(() -> validateBlock(data("""
                {"strokes": [{"id": "b2C3D4e5-1111-2222-3333-444455556666", "color": "#000000",
                  "width": 3, "points": [{"x": 1, "y": 2}, {"x": 3, "y": 4}]}]}
                """))).doesNotThrowAnyException();
    }

    // ── INVALID: width / points / point ───────────────────────────────────

    @Test
    @DisplayName("Width отсутствует или не число отклоняется")
    void widthMissingOrNonNumericRejected() {
        assertRegistryOnlyRejects(strokeWithFields(null, points(1)), "requires a numeric width");
        assertRegistryOnlyRejects(strokeWithFields(MAPPER.getNodeFactory().textNode("3"), points(1)),
                "requires a numeric width");
    }

    @Test
    @DisplayName("Infinity в ширине штриха отклоняется")
    void infinityWidthRejected() {
        assertRegistryOnlyRejects(strokeWithFields(
                MAPPER.getNodeFactory().numberNode(Double.POSITIVE_INFINITY), points(1)),
                "width must be finite");
    }

    @Test
    @DisplayName("Points не массив отклоняется")
    void pointsNotArrayRejected() {
        assertRegistryOnlyRejects(strokeWithFields(
                MAPPER.getNodeFactory().numberNode(3), MAPPER.getNodeFactory().textNode("x")),
                "requires a points array");
    }

    @Test
    @DisplayName("Point не object отклоняется")
    void pointNotObjectRejected() {
        ObjectNode data = MAPPER.createObjectNode();
        ArrayNode strokes = data.putArray("strokes");
        ObjectNode stroke = strokes.addObject();
        stroke.put("id", STROKE_ID);
        stroke.put("color", "#5c6bc0");
        stroke.put("width", 3);
        stroke.putArray("points").add(1).add(2);

        assertThatThrownBy(() -> validateBlockRegistryOnly(data))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("drawing point must be an object");
    }

    @Test
    @DisplayName("Отсутствие или нечисловой тип координаты отклоняется")
    void missingOrNonNumericCoordinateRejected() {
        assertRegistryOnlyRejects(blockWithPoint(null, MAPPER.getNodeFactory().numberNode(5)),
                "x must be a number");
        assertRegistryOnlyRejects(blockWithPoint(MAPPER.getNodeFactory().numberNode(5), null),
                "y must be a number");
        assertRegistryOnlyRejects(blockWithPoint(MAPPER.getNodeFactory().textNode("5"),
                MAPPER.getNodeFactory().numberNode(5)), "x must be a number");
        assertRegistryOnlyRejects(blockWithPoint(MAPPER.getNodeFactory().numberNode(5),
                MAPPER.getNodeFactory().booleanNode(true)), "y must be a number");
    }

    @Test
    @DisplayName("Координата ниже нижней границы (< -100 000) отклоняется")
    void coordinateBelowMinimumRejected() {
        assertRegistryOnlyRejects(blockWithPoint(
                MAPPER.getNodeFactory().numberNode(-100_001), MAPPER.getNodeFactory().numberNode(5)),
                "x is outside allowed range");
    }

    // ── INVALID: numeric semantics (без double-округления) ────────────────

    @Test
    @DisplayName("Очень большие числа отклоняются (1e300 — range, 1e400 — finite)")
    void hugeNumbersRejected() {
        assertRegistryOnlyRejects(blockWithPoint(
                MAPPER.getNodeFactory().numberNode(1e300), MAPPER.getNodeFactory().numberNode(5)),
                "x is outside allowed range");
        assertRegistryOnlyRejects(blockWithPoint(
                MAPPER.getNodeFactory().numberNode(new java.math.BigDecimal("1e400")),
                MAPPER.getNodeFactory().numberNode(5)), "x must be finite");
        assertRegistryOnlyRejects(strokeWithFields(
                MAPPER.getNodeFactory().numberNode(new java.math.BigDecimal("1e400")), points(1)),
                "width must be finite");
    }

    @Test
    @DisplayName("Значение чуть больше максимума с точной десятичной записью отклоняется (как JSON Schema)")
    void decimalBeyondBoundaryRejected() {
        assertRegistryOnlyRejects(blockWithPoint(
                MAPPER.getNodeFactory().numberNode(new java.math.BigDecimal("100000.00000000001")),
                MAPPER.getNodeFactory().numberNode(5)), "x is outside allowed range");
    }

    // ── NUMERIC: матрица node types (Int/Long/Double/Float/Decimal) ──────

    @Test
    @DisplayName("Width валиден для всех числовых node types и экстремально малых значений")
    void widthValidForAllNodeTypes() {
        assertThatCode(() -> validateBlockRegistryOnly(
                strokeWithFields(MAPPER.getNodeFactory().numberNode(1), points(1))))
                .doesNotThrowAnyException();
        assertThatCode(() -> validateBlockRegistryOnly(
                strokeWithFields(MAPPER.getNodeFactory().numberNode(1L), points(1))))
                .doesNotThrowAnyException();
        assertThatCode(() -> validateBlockRegistryOnly(
                strokeWithFields(MAPPER.getNodeFactory().numberNode(1.5), points(1))))
                .doesNotThrowAnyException();
        assertThatCode(() -> validateBlockRegistryOnly(
                strokeWithFields(MAPPER.getNodeFactory().numberNode(100), points(1))))
                .doesNotThrowAnyException();
        assertThatCode(() -> validateBlockRegistryOnly(
                strokeWithFields(MAPPER.getNodeFactory().numberNode(100.0), points(1))))
                .doesNotThrowAnyException();
        assertThatCode(() -> validateBlockRegistryOnly(
                strokeWithFields(MAPPER.getNodeFactory().numberNode(0.5f), points(1))))
                .doesNotThrowAnyException();
        assertThatCode(() -> validateBlockRegistryOnly(
                strokeWithFields(MAPPER.getNodeFactory().numberNode(1e-320), points(1))))
                .doesNotThrowAnyException();
        assertThatCode(() -> validateBlockRegistryOnly(strokeWithFields(
                MAPPER.getNodeFactory().numberNode(new java.math.BigDecimal("1e-400")), points(1))))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Width: 0, -0.0, отрицательные, NaN/±Infinity, за границей отклоняются")
    void widthInvalidValuesRejected() {
        assertRegistryOnlyRejects(strokeWithFields(MAPPER.getNodeFactory().numberNode(0), points(1)),
                "width must be positive");
        assertRegistryOnlyRejects(strokeWithFields(MAPPER.getNodeFactory().numberNode(-0.0), points(1)),
                "width must be positive");
        assertRegistryOnlyRejects(strokeWithFields(MAPPER.getNodeFactory().numberNode(-3), points(1)),
                "width must be positive");
        assertRegistryOnlyRejects(strokeWithFields(MAPPER.getNodeFactory().numberNode(Double.NaN), points(1)),
                "width must be finite");
        assertRegistryOnlyRejects(strokeWithFields(MAPPER.getNodeFactory().numberNode(Double.POSITIVE_INFINITY),
                points(1)), "width must be finite");
        assertRegistryOnlyRejects(strokeWithFields(MAPPER.getNodeFactory().numberNode(Double.NEGATIVE_INFINITY),
                points(1)), "width must be finite");
        assertRegistryOnlyRejects(strokeWithFields(MAPPER.getNodeFactory().numberNode(Float.NaN), points(1)),
                "width must be finite");
        assertRegistryOnlyRejects(strokeWithFields(MAPPER.getNodeFactory().numberNode(Float.POSITIVE_INFINITY),
                points(1)), "width must be finite");
        assertRegistryOnlyRejects(strokeWithFields(
                MAPPER.getNodeFactory().numberNode(new java.math.BigDecimal("100.0000000000001")), points(1)),
                "width exceeds max");
        assertRegistryOnlyRejects(strokeWithFields(MAPPER.getNodeFactory().numberNode(1e300), points(1)),
                "width exceeds max");
        assertRegistryOnlyRejects(strokeWithFields(
                MAPPER.getNodeFactory().numberNode(new java.math.BigDecimal("1e400")), points(1)),
                "width must be finite");
    }

    @Test
    @DisplayName("Координаты валидны для всех числовых node types, включая 0, -0.0, subnormal и 1e-400")
    void coordinatesValidForAllNodeTypes() {
        assertThatCode(() -> validateBlockRegistryOnly(blockWithPoint(
                MAPPER.getNodeFactory().numberNode(0), MAPPER.getNodeFactory().numberNode(0))))
                .doesNotThrowAnyException();
        assertThatCode(() -> validateBlockRegistryOnly(blockWithPoint(
                MAPPER.getNodeFactory().numberNode(-0.0), MAPPER.getNodeFactory().numberNode(5))))
                .doesNotThrowAnyException();
        assertThatCode(() -> validateBlockRegistryOnly(blockWithPoint(
                MAPPER.getNodeFactory().numberNode(100_000), MAPPER.getNodeFactory().numberNode(-100_000))))
                .doesNotThrowAnyException();
        assertThatCode(() -> validateBlockRegistryOnly(blockWithPoint(
                MAPPER.getNodeFactory().numberNode(123.456), MAPPER.getNodeFactory().numberNode(-0.001))))
                .doesNotThrowAnyException();
        assertThatCode(() -> validateBlockRegistryOnly(blockWithPoint(
                MAPPER.getNodeFactory().numberNode(1e-320), MAPPER.getNodeFactory().numberNode(-1e-320))))
                .doesNotThrowAnyException();
        assertThatCode(() -> validateBlockRegistryOnly(blockWithPoint(
                MAPPER.getNodeFactory().numberNode(1.5f), MAPPER.getNodeFactory().numberNode(-2.5f))))
                .doesNotThrowAnyException();
        assertThatCode(() -> validateBlockRegistryOnly(blockWithPoint(
                MAPPER.getNodeFactory().numberNode(new java.math.BigDecimal("1e-400")),
                MAPPER.getNodeFactory().numberNode(new java.math.BigDecimal("-1e-400")))))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Координаты: NaN/±Infinity, точные десятичные за границей, 1e300, 1e400 отклоняются")
    void coordinatesInvalidValuesRejected() {
        assertRegistryOnlyRejects(blockWithPoint(
                MAPPER.getNodeFactory().numberNode(Double.NaN), MAPPER.getNodeFactory().numberNode(5)),
                "x must be finite");
        assertRegistryOnlyRejects(blockWithPoint(
                MAPPER.getNodeFactory().numberNode(Double.POSITIVE_INFINITY), MAPPER.getNodeFactory().numberNode(5)),
                "x must be finite");
        assertRegistryOnlyRejects(blockWithPoint(
                MAPPER.getNodeFactory().numberNode(Double.NEGATIVE_INFINITY), MAPPER.getNodeFactory().numberNode(5)),
                "x must be finite");
        assertRegistryOnlyRejects(blockWithPoint(
                MAPPER.getNodeFactory().numberNode(Float.NaN), MAPPER.getNodeFactory().numberNode(5)),
                "x must be finite");
        assertRegistryOnlyRejects(blockWithPoint(
                MAPPER.getNodeFactory().numberNode(5), MAPPER.getNodeFactory().numberNode(Float.NEGATIVE_INFINITY)),
                "y must be finite");
        assertRegistryOnlyRejects(blockWithPoint(
                MAPPER.getNodeFactory().numberNode(new java.math.BigDecimal("100000.00000000001")),
                MAPPER.getNodeFactory().numberNode(5)), "x is outside allowed range");
        assertRegistryOnlyRejects(blockWithPoint(
                MAPPER.getNodeFactory().numberNode(5),
                MAPPER.getNodeFactory().numberNode(new java.math.BigDecimal("-100000.00000000001"))),
                "y is outside allowed range");
        assertRegistryOnlyRejects(blockWithPoint(
                MAPPER.getNodeFactory().numberNode(1e300), MAPPER.getNodeFactory().numberNode(5)),
                "x is outside allowed range");
        assertRegistryOnlyRejects(blockWithPoint(
                MAPPER.getNodeFactory().numberNode(-1e300), MAPPER.getNodeFactory().numberNode(5)),
                "x is outside allowed range");
        assertRegistryOnlyRejects(blockWithPoint(
                MAPPER.getNodeFactory().numberNode(new java.math.BigDecimal("1e400")),
                MAPPER.getNodeFactory().numberNode(5)), "x must be finite");
        assertRegistryOnlyRejects(blockWithPoint(
                MAPPER.getNodeFactory().numberNode(5),
                MAPPER.getNodeFactory().numberNode(new java.math.BigDecimal("-1e400"))),
                "y must be finite");
        assertRegistryOnlyRejects(blockWithPoint(
                MAPPER.getNodeFactory().numberNode(-100_001), MAPPER.getNodeFactory().numberNode(5)),
                "x is outside allowed range");
    }

    // ── CONTROLLED FAILURE: только BlockValidationException ──────────────

    @Test
    @DisplayName("Malformed numeric payload завершается именно BlockValidationException (не NFE/ArithmeticException)")
    void malformedNumericsProduceExactlyBlockValidationException() {
        JsonNode[] malformed = {
                strokeWithFields(MAPPER.getNodeFactory().numberNode(Double.NaN), points(1)),
                strokeWithFields(MAPPER.getNodeFactory().numberNode(Double.POSITIVE_INFINITY), points(1)),
                strokeWithFields(MAPPER.getNodeFactory().numberNode(Double.NEGATIVE_INFINITY), points(1)),
                strokeWithFields(MAPPER.getNodeFactory().numberNode(Float.NaN), points(1)),
                strokeWithFields(MAPPER.getNodeFactory().numberNode(new java.math.BigDecimal("1e400")), points(1)),
                strokeWithFields(MAPPER.getNodeFactory().numberNode(new java.math.BigDecimal("-1e400")), points(1)),
                blockWithPoint(MAPPER.getNodeFactory().numberNode(Double.NaN), MAPPER.getNodeFactory().numberNode(5)),
                blockWithPoint(MAPPER.getNodeFactory().numberNode(5),
                        MAPPER.getNodeFactory().numberNode(Double.POSITIVE_INFINITY)),
                blockWithPoint(MAPPER.getNodeFactory().numberNode(new java.math.BigDecimal("1e400")),
                        MAPPER.getNodeFactory().numberNode(5)),
        };
        for (JsonNode data : malformed) {
            assertThatThrownBy(() -> validateBlockRegistryOnly(data))
                    .isExactlyInstanceOf(BlockValidationException.class);
        }
    }

    // ── MEANINGFUL ────────────────────────────────────────────────────────

    @Test
    @DisplayName("Пустой DRAWING (strokes: []) не содержателен")
    void emptyDrawingNotMeaningful() {
        assertThat(MeaningfulContentPolicy.isMeaningful(block(data("""
                {"strokes": []}
                """)))).isFalse();
    }

    @Test
    @DisplayName("Штрих с одной точкой не содержателен")
    void onePointStrokeNotMeaningful() {
        assertThat(MeaningfulContentPolicy.isMeaningful(block(data("""
                {"strokes": [{"id": "%s", "color": "#000000", "width": 3,
                  "points": [{"x": 1, "y": 2}]}]}
                """.formatted(STROKE_ID))))).isFalse();
    }

    @Test
    @DisplayName("Штрих с двумя точками содержателен")
    void twoPointStrokeMeaningful() {
        assertThat(MeaningfulContentPolicy.isMeaningful(block(data("""
                {"strokes": [{"id": "%s", "color": "#000000", "width": 3,
                  "points": [{"x": 1, "y": 2}, {"x": 3, "y": 4}]}]}
                """.formatted(STROKE_ID))))).isTrue();
    }

    // ── REGRESSION ────────────────────────────────────────────────────────

    @Test
    @DisplayName("DRAWING вместе с существующими типами (TEXT, MATH) валиден")
    void drawingWithExistingTypesValid() {
        JsonNode document = json("""
                {"schemaVersion": 1, "blocks": [
                  {"id": "%s", "type": "TEXT", "version": 1, "data": {
                    "children": [{"type": "text", "text": "Привет"}]}},
                  {"id": "%s", "type": "MATH", "version": 1, "data": {"latex": "x^2"}},
                  {"id": "%s", "type": "DRAWING", "version": 1, "data": {
                    "strokes": [{"id": "%s", "color": "#5c6bc0", "width": 3,
                      "points": [{"x": 1, "y": 2}, {"x": 3, "y": 4}]}]}}
                ]}
                """.formatted(BLOCK_ID, BLOCK_ID, BLOCK_ID, STROKE_ID));

        assertThatCode(() -> new LessonDocumentValidationService().validateContent(document))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Неизвестный тип блока по-прежнему отклоняется")
    void unknownBlockTypeStillRejected() {
        JsonNode document = json("""
                {"schemaVersion": 1, "blocks": [{"id": "%s", "type": "WIZARD", "version": 1, "data": {}}]}
                """.formatted(BLOCK_ID));

        assertThatThrownBy(() -> new LessonDocumentValidationService().validateContent(document))
                .isInstanceOf(BlockValidationException.class);
    }

    // ── helpers ───────────────────────────────────────────────────────────

    /**
     * Полная цепочка валидации как в production
     * (LessonDocumentValidationService): реестр → Java-валидатор → JSON Schema.
     */
    private static void validateBlock(JsonNode data) {
        JsonNode block = blockNode(data);
        BlockRegistry.validateBlock(block);
        DocumentSchemaValidator.validateBlockData(BlockType.DRAWING, data);
    }

    /**
     * Только Java-валидатор (BlockRegistry): используется для NaN/Infinity,
     * где JSON Schema не является границей (зависит от парсера/версии схемы),
     * а гарантией конечности служит именно Java-валидатор.
     */
    private static void validateBlockRegistryOnly(JsonNode data) {
        BlockRegistry.validateBlock(blockNode(data));
    }

    private static JsonNode blockNode(JsonNode data) {
        ObjectNode block = MAPPER.createObjectNode();
        block.put("id", BLOCK_ID);
        block.put("type", "DRAWING");
        block.put("version", 1);
        block.set("data", data);
        return block;
    }

    private static JsonNode block(JsonNode data) {
        return blockNode(data);
    }

    private static JsonNode data(String rawData) {
        return json(rawData);
    }

    /** Рисунок с одним штрихом, содержащим заданное количество точек. */
    private static JsonNode drawingWithPoints(int pointCount) {
        ObjectNode data = MAPPER.createObjectNode();
        ArrayNode strokes = data.putArray("strokes");
        ObjectNode stroke = strokes.addObject();
        stroke.put("id", STROKE_ID);
        stroke.put("color", "#5c6bc0");
        stroke.put("width", 3);
        ArrayNode points = stroke.putArray("points");
        for (int i = 0; i < pointCount; i++) {
            points.addObject().put("x", i).put("y", i);
        }
        return data;
    }

    /** Рисунок с заданным количеством штрихов по {@code pointsPerStroke} точек. */
    private static JsonNode drawingWithStrokes(int strokeCount, int pointsPerStroke) {
        ObjectNode data = MAPPER.createObjectNode();
        ArrayNode strokes = data.putArray("strokes");
        for (int i = 0; i < strokeCount; i++) {
            ObjectNode stroke = strokes.addObject();
            stroke.put("id", STROKE_ID);
            stroke.put("color", "#5c6bc0");
            stroke.put("width", 3);
            ArrayNode points = stroke.putArray("points");
            for (int p = 0; p < pointsPerStroke; p++) {
                points.addObject().put("x", p).put("y", p);
            }
        }
        return data;
    }

    /** Рисунок с одной точкой (x, y заданы произвольными JsonNode, напр. NaN). */
    private static JsonNode blockWithPoint(JsonNode x, JsonNode y) {
        ObjectNode data = MAPPER.createObjectNode();
        ArrayNode strokes = data.putArray("strokes");
        ObjectNode stroke = strokes.addObject();
        stroke.put("id", STROKE_ID);
        stroke.put("color", "#5c6bc0");
        stroke.put("width", 3);
        ArrayNode points = stroke.putArray("points");
        ObjectNode point = points.addObject();
        point.set("x", x);
        point.set("y", y);
        return data;
    }

    /** Рисунок с одним штрихом (валидный id): width/points заданы произвольно (null = поле отсутствует). */
    private static JsonNode strokeWithFields(JsonNode width, JsonNode points) {
        return strokeWithFields(MAPPER.getNodeFactory().textNode(STROKE_ID), width, points);
    }

    /** Рисунок с одним штрихом: id/width/points заданы произвольно (null = поле отсутствует). */
    private static JsonNode strokeWithFields(JsonNode id, JsonNode width, JsonNode points) {
        ObjectNode data = MAPPER.createObjectNode();
        ArrayNode strokes = data.putArray("strokes");
        ObjectNode stroke = strokes.addObject();
        if (id != null) {
            stroke.set("id", id);
        }
        stroke.put("color", "#5c6bc0");
        if (width != null) {
            stroke.set("width", width);
        }
        if (points != null) {
            stroke.set("points", points);
        }
        return data;
    }

    private static ArrayNode points(int count) {
        ArrayNode points = MAPPER.createArrayNode();
        for (int i = 0; i < count; i++) {
            points.addObject().put("x", i).put("y", i);
        }
        return points;
    }

    private static void assertRegistryOnlyRejects(JsonNode data, String messagePart) {
        assertThatThrownBy(() -> validateBlockRegistryOnly(data))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining(messagePart);
    }

    private static JsonNode json(String raw) {
        try {
            return MAPPER.readTree(raw);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}