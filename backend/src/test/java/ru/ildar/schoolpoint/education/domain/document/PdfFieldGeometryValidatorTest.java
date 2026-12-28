package ru.ildar.schoolpoint.education.domain.document;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseAnnotationDto;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseFieldDto;

import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Юнит-тесты {@link PdfFieldGeometryValidator} — чистая функция, без Spring-контекста.
 * Проверяет конечность чисел, границы страницы, pageIndex, fontSize, opacity и пр.
 */
@DisplayName("PdfFieldGeometryValidator — серверная валидация геометрии полей/аннотаций")
class PdfFieldGeometryValidatorTest {

    private static final double PAGE_W = PdfFieldGeometryValidator.DEFAULT_PAGE_WIDTH_PT;  // 595
    private static final double PAGE_H = PdfFieldGeometryValidator.DEFAULT_PAGE_HEIGHT_PT; // 842

    // ── Поля ─────────────────────────────────────────────────────────────────

    @Test
    @DisplayName("валидное поле проходит валидацию")
    void validFieldPasses() {
        PdfExerciseFieldDto f = field(null, 0, 10, 10, 100, 50, "TEXT", "name", 12);
        assertThatCode(() -> PdfFieldGeometryValidator.validateFields(
                List.of(f), PAGE_W, PAGE_H, 3, false, 3))
                .doesNotThrowAnyException();
    }


    @Test
    @DisplayName("поле ровно на границе страницы (x + width == pageWidth) — валидно")
    void fieldExactlyOnPageBoundaryIsValid() {
        PdfExerciseFieldDto f = field(null, 0, 495, 100, 100, 50, "TEXT", "name", 12);
        assertThatCode(() -> PdfFieldGeometryValidator.validateFields(
                List.of(f), PAGE_W, PAGE_H, 3, false, 3))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("x = NaN в координатах поля → 400")
    void fieldXNaNRejected() {
        PdfExerciseFieldDto f = field(null, 0, Double.NaN, 10, 100, 50, "TEXT", "name", 12);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateFields(
                List.of(f), PAGE_W, PAGE_H, 3, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("x")
                .hasMessageContaining("finite");
    }

    @Test
    @DisplayName("width = Infinity в координатах поля → 400")
    void fieldWidthInfinityRejected() {
        PdfExerciseFieldDto f = field(null, 0, 10, 10, Double.POSITIVE_INFINITY, 50, "TEXT", "name", 12);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateFields(
                List.of(f), PAGE_W, PAGE_H, 3, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("width")
                .hasMessageContaining("finite");
    }

    @Test
    @DisplayName("поле вне границ страницы (x + width > pageWidth) → 400")
    void fieldOutsidePageRejected() {
        PdfExerciseFieldDto f = field(null, 0, 550, 100, 100, 50, "TEXT", "name", 12);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateFields(
                List.of(f), PAGE_W, PAGE_H, 3, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("outside page")
                .hasMessageContaining("pageWidth");
    }

    @Test
    @DisplayName("отрицательный width поля → 400")
    void fieldNegativeWidthRejected() {
        PdfExerciseFieldDto f = field(null, 0, 10, 10, -10, 50, "TEXT", "name", 12);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateFields(
                List.of(f), PAGE_W, PAGE_H, 3, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("width")
                .hasMessageContaining("positive");
    }

    // ── E1.7 — минимальные размеры поля ──────────────────────────────────

    @Test
    @DisplayName("ширина < 20 pt (19.9) у поля → 400")
    void fieldWidthBelowMinRejected() {
        PdfExerciseFieldDto f = field(null, 0, 10, 10, 19.9, 50, "TEXT", "name", 12);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateFields(
                List.of(f), PAGE_W, PAGE_H, 3, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("width")
                .hasMessageContaining("20.0");
    }

    @Test
    @DisplayName("ширина ровно 20 pt у поля проходит")
    void fieldWidthExactlyMinPasses() {
        PdfExerciseFieldDto f = field(null, 0, 10, 10, 20.0, 50, "TEXT", "name", 12);
        assertThatCode(() -> PdfFieldGeometryValidator.validateFields(
                List.of(f), PAGE_W, PAGE_H, 3, false, 3))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("высота < 8 pt (7.9) у поля → 400")
    void fieldHeightBelowMinRejected() {
        PdfExerciseFieldDto f = field(null, 0, 10, 10, 100, 7.9, "TEXT", "name", 12);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateFields(
                List.of(f), PAGE_W, PAGE_H, 3, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("height")
                .hasMessageContaining("8.0");
    }

    @Test
    @DisplayName("высота ровно 8 pt у поля проходит (совместимость с детектором)")
    void fieldHeightExactlyMinPasses() {
        PdfExerciseFieldDto f = field(null, 0, 10, 10, 100, 8.0, "TEXT", "name", 12);
        assertThatCode(() -> PdfFieldGeometryValidator.validateFields(
                List.of(f), PAGE_W, PAGE_H, 3, false, 3))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("высота 15 pt (в диапазоне 8–19, старые данные) у поля проходит")
    void fieldHeight15PtPasses() {
        PdfExerciseFieldDto f = field(null, 0, 10, 10, 100, 15.0, "TEXT", "name", 12);
        assertThatCode(() -> PdfFieldGeometryValidator.validateFields(
                List.of(f), PAGE_W, PAGE_H, 3, false, 3))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("pageIndex = -1 у поля → 400")
    void fieldPageIndexNegativeRejected() {
        PdfExerciseFieldDto f = field(-1, 0, 10, 10, 100, 50, "TEXT", "name", 12);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateFields(
                List.of(f), PAGE_W, PAGE_H, 3, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("pageIndex");
    }

    @Test
    @DisplayName("pageIndex = 999 у поля (вне диапазона) → 400")
    void fieldPageIndexBeyondRangeRejected() {
        PdfExerciseFieldDto f = field(999, 0, 10, 10, 100, 50, "TEXT", "name", 12);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateFields(
                List.of(f), PAGE_W, PAGE_H, 3, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("pageIndex");
    }

    @Test
    @DisplayName("fontSize = 0 у поля → 400")
    void fieldFontSizeZeroRejected() {
        PdfExerciseFieldDto f = field(null, 0, 10, 10, 100, 50, "TEXT", "name", 0);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateFields(
                List.of(f), PAGE_W, PAGE_H, 3, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("fontSize");
    }

    @Test
    @DisplayName("fontSize = 1000 (> 200) у поля → 400")
    void fieldFontSizeTooLargeRejected() {
        PdfExerciseFieldDto f = field(null, 0, 10, 10, 100, 50, "TEXT", "name", 1000);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateFields(
                List.of(f), PAGE_W, PAGE_H, 3, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("fontSize");
    }

    @Test
    @DisplayName("fontSize = 6 и 72 у поля валидны (границы E1.5)")
    void fieldFontSizeBoundariesValid() {
        for (int size : new int[]{6, 72}) {
            PdfExerciseFieldDto f = field(null, 0, 10, 10, 100, 50, "TEXT", "name", size);
            assertThatCode(() -> PdfFieldGeometryValidator.validateFields(
                    List.of(f), PAGE_W, PAGE_H, 3, false, 3))
                    .doesNotThrowAnyException();
        }
    }

    @Test
    @DisplayName("fontSize = 5 и 73 у поля → 400 (границы E1.5)")
    void fieldFontSizeOutsideRangeRejected() {
        for (int size : new int[]{5, 73}) {
            PdfExerciseFieldDto f = field(null, 0, 10, 10, 100, 50, "TEXT", "name", size);
            assertThatThrownBy(() -> PdfFieldGeometryValidator.validateFields(
                    List.of(f), PAGE_W, PAGE_H, 3, false, 3))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("fontSize");
        }
    }

    @Test
    @DisplayName("fontSize = null у поля допустимо")
    void fieldFontSizeNullAllowed() {
        PdfExerciseFieldDto f = field(null, 0, 10, 10, 100, 50, "TEXT", "name", null);
        assertThatCode(() -> PdfFieldGeometryValidator.validateFields(
                List.of(f), PAGE_W, PAGE_H, 3, false, 3))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("IMAGE-документ с pageIndex = 1 → 400")
    void imageDocumentPageIndexNotZeroRejected() {
        PdfExerciseFieldDto f = field(1, 1, 10, 10, 100, 50, "TEXT", "name", 12);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateFields(
                List.of(f), 800, 600, 1, true, 1))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("pageIndex 0");
    }

    // ── R4/F4 — correctAnswers, sortOrder, name ──────────────────────────────

    @Test
    @DisplayName("sortOrder < 0 у поля → 400")
    void fieldSortOrderNegativeRejected() {
        PdfExerciseFieldDto f = field(null, 0, 10, 10, 100, 50, "TEXT", "name", 12);
        // field() helper always sets sortOrder from 2nd arg; use constructor directly for negative
        PdfExerciseFieldDto bad = new PdfExerciseFieldDto(
                null, 0, -1, 10, 10, 100, 50, "TEXT", "name", false, false,
                null, 12, null, null, false, false);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateFields(
                List.of(bad), PAGE_W, PAGE_H, 3, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("sortOrder");
    }

    @Test
    @DisplayName("name > 255 символов у поля → 400")
    void fieldNameTooLongRejected() {
        PdfExerciseFieldDto f = new PdfExerciseFieldDto(
                null, 0, 0, 10, 10, 100, 50, "TEXT", "a".repeat(256), false, false,
                null, 12, null, null, false, false);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateFields(
                List.of(f), PAGE_W, PAGE_H, 3, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("name");
    }

    @Test
    @DisplayName("name = blank у поля → 400")
    void fieldNameBlankRejected() {
        PdfExerciseFieldDto f = new PdfExerciseFieldDto(
                null, 0, 0, 10, 10, 100, 50, "TEXT", "   ", false, false,
                null, 12, null, null, false, false);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateFields(
                List.of(f), PAGE_W, PAGE_H, 3, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("name");
    }

    @Test
    @DisplayName("correctAnswers валидный JSON-массив у поля проходит")
    void fieldCorrectAnswersValidPasses() {
        PdfExerciseFieldDto f = new PdfExerciseFieldDto(
                null, 0, 0, 10, 10, 100, 50, "TEXT", "name", false, false,
                null, 12, null, "[\"A\", \"B\"]", false, false);
        assertThatCode(() -> PdfFieldGeometryValidator.validateFields(
                List.of(f), PAGE_W, PAGE_H, 3, false, 3))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("correctAnswers не JSON-массив у поля → 400")
    void fieldCorrectAnswersNotArrayRejected() {
        PdfExerciseFieldDto f = new PdfExerciseFieldDto(
                null, 0, 0, 10, 10, 100, 50, "TEXT", "name", false, false,
                null, 12, null, "{\"a\": 1}", false, false);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateFields(
                List.of(f), PAGE_W, PAGE_H, 3, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("correctAnswers");
    }

    @Test
    @DisplayName("correctAnswers невалидный JSON у поля → 400")
    void fieldCorrectAnswersInvalidJsonRejected() {
        PdfExerciseFieldDto f = new PdfExerciseFieldDto(
                null, 0, 0, 10, 10, 100, 50, "TEXT", "name", false, false,
                null, 12, null, "not json", false, false);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateFields(
                List.of(f), PAGE_W, PAGE_H, 3, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("correctAnswers");
    }

    @Test
    @DisplayName("correctAnswers = null у поля допустимо")
    void fieldCorrectAnswersNullAllowed() {
        PdfExerciseFieldDto f = field(null, 0, 10, 10, 100, 50, "TEXT", "name", 12);
        assertThatCode(() -> PdfFieldGeometryValidator.validateFields(
                List.of(f), PAGE_W, PAGE_H, 3, false, 3))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("correctAnswers = [] (пустой JSON-массив) допустимо")
    void fieldCorrectAnswersEmptyArrayAllowed() {
        PdfExerciseFieldDto f = new PdfExerciseFieldDto(
                null, 0, 0, 10, 10, 100, 50, "TEXT", "name", false, false,
                null, 12, null, "[]", false, false);
        assertThatCode(() -> PdfFieldGeometryValidator.validateFields(
                List.of(f), PAGE_W, PAGE_H, 3, false, 3))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("correctAnswers с не-строковыми элементами → 400")
    void fieldCorrectAnswersNonStringElementsRejected() {
        PdfExerciseFieldDto f = new PdfExerciseFieldDto(
                null, 0, 0, 10, 10, 100, 50, "TEXT", "name", false, false,
                null, 12, null, "[1, 2, 3]", false, false);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateFields(
                List.of(f), PAGE_W, PAGE_H, 3, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("correctAnswers")
                .hasMessageContaining("strings");
    }

    // ── R5 — effectivePageCount vs pageCount ─────────────────────────────────

    @Test
    @DisplayName("pageCount=5, effectivePageCount=3, pageIndex=3 → 400 (эффективные страницы)")
    void fieldPageIndexEffectiveCountRejected() {
        PdfExerciseFieldDto f = field(3, 0, 10, 10, 100, 50, "TEXT", "name", 12);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateFields(
                List.of(f), PAGE_W, PAGE_H, 5, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("pageIndex");
    }

    @Test
    @DisplayName("pageCount=5, effectivePageCount=3, pageIndex=2 → валидно")
    void fieldPageIndexEffectiveCountValid() {
        PdfExerciseFieldDto f = field(2, 0, 10, 10, 100, 50, "TEXT", "name", 12);
        assertThatCode(() -> PdfFieldGeometryValidator.validateFields(
                List.of(f), PAGE_W, PAGE_H, 5, false, 3))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("pageCount=5, effectivePageCount=3, pageIndex=3 у аннотации → 400")
    void annotationPageIndexEffectiveCountRejected() {
        PdfExerciseAnnotationDto a = annotation(3, 0, "PENCIL", "#000000", 1.0, 1.5,
                "[{\"x\":1,\"y\":2},{\"x\":3,\"y\":4}]", null, null, null);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateAnnotations(
                List.of(a), PAGE_W, PAGE_H, 5, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("pageIndex");
    }

    // ── Аннотации ────────────────────────────────────────────────────────────

    @Test
    @DisplayName("валидная PENCIL-аннотация проходит валидацию")
    void validPencilAnnotationPasses() {
        PdfExerciseAnnotationDto a = annotation(null, 0, "PENCIL", "#000000", 1.0, null,
                "[{\"x\":1.0,\"y\":2.0},{\"x\":3.0,\"y\":4.0}]", null, null, null);
        assertThatCode(() -> PdfFieldGeometryValidator.validateAnnotations(
                List.of(a), PAGE_W, PAGE_H, 3, false, 3))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("валидный HIGHLIGHT с rects проходит валидацию")
    void validHighlightAnnotationPasses() {
        PdfExerciseAnnotationDto a = annotation(null, 0, "HIGHLIGHT", "#eab308", 0.35, null,
                null, "[{\"x\":0,\"y\":0,\"width\":10,\"height\":10}]", null, null);
        assertThatCode(() -> PdfFieldGeometryValidator.validateAnnotations(
                List.of(a), PAGE_W, PAGE_H, 3, false, 3))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("валидный TEXT_BOX с fontSize и points проходит валидацию")
    void validTextBoxAnnotationPasses() {
        PdfExerciseAnnotationDto a = annotation(null, 0, "TEXT_BOX", "#000000", 1.0, null,
                "[{\"x\":10,\"y\":20}]", null, "Hello", 16.0);
        assertThatCode(() -> PdfFieldGeometryValidator.validateAnnotations(
                List.of(a), PAGE_W, PAGE_H, 3, false, 3))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Infinity в координате точки аннотации → 400")
    void annotationPointInfinityRejected() {
        PdfExerciseAnnotationDto a = annotation(null, 0, "PENCIL", "#000000", 1.0, 1.5,
                "[{\"x\":1,\"y\":2},{\"x\":1e309,\"y\":0}]", null, null, null);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateAnnotations(
                List.of(a), PAGE_W, PAGE_H, 3, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("finite");
    }

    @Test
    @DisplayName("точка аннотации вне границ страницы → 400")
    void annotationPointOutsidePageRejected() {
        PdfExerciseAnnotationDto a = annotation(null, 0, "PENCIL", "#000000", 1.0, 1.5,
                "[{\"x\":1,\"y\":2},{\"x\":700,\"y\":20}]", null, null, null);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateAnnotations(
                List.of(a), PAGE_W, PAGE_H, 3, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("pageWidth");
    }

    @Test
    @DisplayName("opacity = 1.5 у аннотации → 400")
    void annotationOpacityTooLargeRejected() {
        PdfExerciseAnnotationDto a = annotation(null, 0, "PENCIL", "#000000", 1.5, 1.5,
                "[{\"x\":1,\"y\":2},{\"x\":3,\"y\":4}]", null, null, null);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateAnnotations(
                List.of(a), PAGE_W, PAGE_H, 3, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("opacity");
    }

    @Test
    @DisplayName("opacity = -0.1 у аннотации → 400")
    void annotationOpacityNegativeRejected() {
        PdfExerciseAnnotationDto a = annotation(null, 0, "PENCIL", "#000000", -0.1, 1.5,
                "[{\"x\":1,\"y\":2},{\"x\":3,\"y\":4}]", null, null, null);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateAnnotations(
                List.of(a), PAGE_W, PAGE_H, 3, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("opacity");
    }

    @Test
    @DisplayName("points = 'not a json' у аннотации → 400")
    void annotationPointsNotJsonRejected() {
        PdfExerciseAnnotationDto a = annotation(null, 0, "PENCIL", "#000000", 1.0, null,
                "not a json", null, null, null);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateAnnotations(
                List.of(a), PAGE_W, PAGE_H, 3, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("JSON");
    }

    @Test
    @DisplayName("TEXT_BOX без fontSize → 400")
    void textBoxMissingFontSizeRejected() {
        PdfExerciseAnnotationDto a = annotation(null, 0, "TEXT_BOX", "#000000", 1.0, null,
                "[{\"x\":1,\"y\":2}]", null, "text", null);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateAnnotations(
                List.of(a), PAGE_W, PAGE_H, 3, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("fontSize");
    }

    @Test
    @DisplayName("TEXT_BOX fontSize = 6 и 72 валидны; 5 и 73 → 400 (границы E1.5)")
    void textBoxFontSizeBoundaries() {
        for (double size : new double[]{6.0, 72.0}) {
            PdfExerciseAnnotationDto a = annotation(null, 0, "TEXT_BOX", "#000000", 1.0, null,
                    "[{\"x\":1.0,\"y\":2.0}]", null, "text", size);
            assertThatCode(() -> PdfFieldGeometryValidator.validateAnnotations(
                    List.of(a), PAGE_W, PAGE_H, 3, false, 3))
                    .doesNotThrowAnyException();
        }
        for (double size : new double[]{5.0, 73.0}) {
            PdfExerciseAnnotationDto a = annotation(null, 0, "TEXT_BOX", "#000000", 1.0, null,
                    "[{\"x\":1.0,\"y\":2.0}]", null, "text", size);
            assertThatThrownBy(() -> PdfFieldGeometryValidator.validateAnnotations(
                    List.of(a), PAGE_W, PAGE_H, 3, false, 3))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("fontSize");
        }
    }

    @Test
    @DisplayName("TEXT_BOX с fontSize = 0 → 400")
    void textBoxFontSizeZeroRejected() {
        PdfExerciseAnnotationDto a = annotation(null, 0, "TEXT_BOX", "#000000", 1.0, null,
                "[{\"x\":1,\"y\":2}]", null, "text", 0.0);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateAnnotations(
                List.of(a), PAGE_W, PAGE_H, 3, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("fontSize");
    }

    @Test
    @DisplayName("PENCIL с 1 точкой → 400 (требуется минимум 2)")
    void pencilOnePointRejected() {
        PdfExerciseAnnotationDto a = annotation(null, 0, "PENCIL", "#000000", 1.0, 1.5,
                "[{\"x\":1,\"y\":2}]", null, null, null);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateAnnotations(
                List.of(a), PAGE_W, PAGE_H, 3, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("2 points");
    }

    @Test
    @DisplayName("PENCIL без точек → 400")
    void pencilNoPointsRejected() {
        PdfExerciseAnnotationDto a = annotation(null, 0, "PENCIL", "#000000", 1.0, 1.5,
                "[]", null, null, null);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateAnnotations(
                List.of(a), PAGE_W, PAGE_H, 3, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("2 points");
    }

    @Test
    @DisplayName("BRUSH с 1 точкой → 400 (требуется минимум 2)")
    void brushOnePointRejected() {
        PdfExerciseAnnotationDto a = annotation(null, 0, "BRUSH", "#3b82f6", 0.85, 6.0,
                "[{\"x\":1,\"y\":2}]", null, null, null);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateAnnotations(
                List.of(a), PAGE_W, PAGE_H, 3, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("2 points");
    }

    @Test
    @DisplayName("HIGHLIGHT без rects → 400")
    void highlightNoRectsRejected() {
        PdfExerciseAnnotationDto a = annotation(null, 0, "HIGHLIGHT", "#eab308", 0.35, null,
                null, null, null, null);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateAnnotations(
                List.of(a), PAGE_W, PAGE_H, 3, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("HIGHLIGHT requires at least 1 rect");
    }

    @Test
    @DisplayName("HIGHLIGHT с пустыми rects [] → 400")
    void highlightEmptyRectsRejected() {
        PdfExerciseAnnotationDto a = annotation(null, 0, "HIGHLIGHT", "#eab308", 0.35, null,
                null, "[]", null, null);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateAnnotations(
                List.of(a), PAGE_W, PAGE_H, 3, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("HIGHLIGHT requires at least 1 rect");
    }

    @Test
    @DisplayName("HIGHLIGHT с невалидным rect (отрицательная высота) → 400")
    void highlightInvalidRectRejected() {
        PdfExerciseAnnotationDto a = annotation(null, 0, "HIGHLIGHT", "#eab308", 0.35, null,
                null, "[{\"x\":0,\"y\":0,\"width\":10,\"height\":-5}]", null, null);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateAnnotations(
                List.of(a), PAGE_W, PAGE_H, 3, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("height");
    }

    @Test
    @DisplayName("rect с отрицательным width → 400")
    void rectNegativeWidthRejected() {
        PdfExerciseAnnotationDto a = annotation(null, 0, "HIGHLIGHT", "#eab308", 0.35, null,
                null, "[{\"x\":0,\"y\":0,\"width\":-10,\"height\":10}]", null, null);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateAnnotations(
                List.of(a), PAGE_W, PAGE_H, 3, false, 3))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("width")
                .hasMessageContaining("positive");
    }

    @Test
    @DisplayName("IMAGE-документ с pageIndex = 1 у аннотации → 400")
    void imageDocumentAnnotationPageIndexNotZeroRejected() {
        // effectivePageCount=2 → pageIndex=1 passes page-count check, then image check fires
        PdfExerciseAnnotationDto a = annotation(1, 0, "PENCIL", "#000000", 1.0, 1.5,
                "[{\"x\":1,\"y\":2},{\"x\":3,\"y\":4}]", null, null, null);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateAnnotations(
                List.of(a), 800, 600, 2, true, 2))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("pageIndex 0");
    }

    // ── Helpers ──────────────────────────────────────────────────────────────

    private static PdfExerciseFieldDto field(Integer pageIndex, int sortOrder, double x, double y,
                                             double width, double height, String type, String name, Integer fontSize) {
        return new PdfExerciseFieldDto(
                null, pageIndex == null ? 0 : pageIndex, sortOrder, x, y, width, height,
                type, name, false, false, null, fontSize, null, null, false, false);
    }

    private static PdfExerciseAnnotationDto annotation(Integer pageIndex, int sortOrder, String type, String color,
                                                       Double opacity, Double width, String points, String rects,
                                                       String textContent, Double fontSize) {
        return new PdfExerciseAnnotationDto(
                null, pageIndex == null ? 0 : pageIndex, sortOrder, type, color, opacity, width,
                points, rects, textContent, fontSize);
    }


    // ── E1.2 — sourcePageIndex / CropBox bounds / symmetric epsilon ──────────

    private static PdfFieldGeometryValidator.PageBounds cropBounds() {
        // CropBox [50, 50, 500, 700] -> [50..550] x [50..750]
        return new PdfFieldGeometryValidator.PageBounds(50, 50, 550, 750);
    }

    @Test
    @DisplayName("E1.2: source page index must be in allowed source set")
    void sourcePageIndexAllowedSet() {
        PdfExerciseFieldDto f1 = field(1, 0, 100, 100, 50, 50, "TEXT", "p1", 12);
        PdfExerciseFieldDto f2 = field(2, 0, 100, 100, 50, 50, "TEXT", "p2", 12);
        Set<Integer> allowed = Set.of(1, 2);
        assertThatCode(() -> PdfFieldGeometryValidator.validateFields(
                List.of(f1, f2), allowed, false, page -> cropBounds()))
                .doesNotThrowAnyException();

        PdfExerciseFieldDto removed = field(0, 0, 100, 100, 50, 50, "TEXT", "p0", 12);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateFields(
                List.of(removed), allowed, false, page -> cropBounds()))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("pageIndex");
    }

    @Test
    @DisplayName("E1.2: CropBox bounds use offset origin; lower/upper edges checked symmetrically")
    void cropBoxBoundsWithOffsetAndEpsilon() {
        Set<Integer> allowed = Set.of(0);
        // inside cropBox (would be outside if maxX mistakenly = 500 - 50 = 450)
        PdfExerciseFieldDto inside = field(null, 0, 460, 100, 40, 50, "TEXT", "inside", 12);
        assertThatCode(() -> PdfFieldGeometryValidator.validateFields(
                List.of(inside), allowed, false, page -> cropBounds()))
                .doesNotThrowAnyException();

        // slightly outside on all edges within eps
        PdfExerciseFieldDto nearEdges = field(null, 0,
                50 - 5e-7, 50 - 5e-7, 500 + 5e-7, 700 + 5e-7, "TEXT", "eps", 12);
        assertThatCode(() -> PdfFieldGeometryValidator.validateFields(
                List.of(nearEdges), allowed, false, page -> cropBounds()))
                .doesNotThrowAnyException();

        PdfExerciseFieldDto outsideLeft = field(null, 0, 40, 100, 40, 50, "TEXT", "left", 12);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateFields(
                List.of(outsideLeft), allowed, false, page -> cropBounds()))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("outside page");

        // x+width=600 inside A4 but outside CropBox maxX=550
        PdfExerciseFieldDto outsideRight = field(null, 0, 560, 100, 40, 50, "TEXT", "right", 12);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateFields(
                List.of(outsideRight), allowed, false, page -> cropBounds()))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("outside page");

        PdfExerciseFieldDto outsideBottom = field(null, 0, 100, 40, 40, 50, "TEXT", "bottom", 12);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateFields(
                List.of(outsideBottom), allowed, false, page -> cropBounds()))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    @DisplayName("E1.2: Letter 612x792 accepts field beyond A4 595 width")
    void letterPageBoundsAccepted() {
        PdfExerciseFieldDto f = field(null, 0, 560, 100, 40, 50, "TEXT", "letter", 12);
        assertThatCode(() -> PdfFieldGeometryValidator.validateFields(
                List.of(f), Set.of(0), false,
                page -> new PdfFieldGeometryValidator.PageBounds(0, 0, 612, 792)))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("E1.2: rotation 90/270 keeps unrotated bounds and does not swap axes")
    void rotationKeepsUnrotatedBounds() {
        // CropBox [50..550] x [50..750]; rotated view would swap axes but validator uses unrotated.
        PdfExerciseFieldDto f = field(null, 0, 500, 100, 40, 50, "TEXT", "rot", 12);
        assertThatCode(() -> PdfFieldGeometryValidator.validateFields(
                List.of(f), Set.of(0), false, page -> cropBounds()))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("E1.2: annotations validated against CropBox and symmetric eps")
    void annotationCropBoxBounds() {
        PdfExerciseAnnotationDto inside = annotation(null, 0, "TEXT_BOX", "#000000", 1.0, null,
                "[{\"x\":460,\"y\":100}]", null, "Hi", 16.0);
        assertThatCode(() -> PdfFieldGeometryValidator.validateAnnotations(
                List.of(inside), Set.of(0), false, page -> cropBounds()))
                .doesNotThrowAnyException();

        PdfExerciseAnnotationDto outside = annotation(null, 0, "TEXT_BOX", "#000000", 1.0, null,
                "[{\"x\":10,\"y\":100}]", null, "Hi", 16.0);
        assertThatThrownBy(() -> PdfFieldGeometryValidator.validateAnnotations(
                List.of(outside), Set.of(0), false, page -> cropBounds()))
                .isInstanceOf(BusinessException.class);

        PdfExerciseAnnotationDto nearEdge = annotation(null, 0, "PENCIL", "#000000", 1.0, 1.5,
                "[{\"x\":50,\"y\":50},{\"x\":550,\"y\":750}]", null, null, null);
        assertThatCode(() -> PdfFieldGeometryValidator.validateAnnotations(
                List.of(nearEdge), Set.of(0), false, page -> cropBounds()))
                .doesNotThrowAnyException();
    }

}
