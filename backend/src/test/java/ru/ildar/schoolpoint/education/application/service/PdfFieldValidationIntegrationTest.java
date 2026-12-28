package ru.ildar.schoolpoint.education.application.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityManager;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseAnnotationDto;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseDocumentDto;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseFieldDto;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseType;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseAnnotationEntity;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseDocumentEntity;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseFieldEntity;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.support.AbstractPostgresIntegrationTest;
import ru.ildar.schoolpoint.user.entity.UserEntity;

/**
 * Интеграционные тесты серверной валидации геометрии/типов полей и аннотаций
 * (E1.2). Проверяет, что невалидные данные отклоняются с 400 (BusinessException)
 * и не сохраняются в БД, а валидные — сохраняются как раньше.
 */
@SpringBootTest
@DisplayName("E1.2: серверная валидация геометрии полей/аннотаций PDF-упражнения")
class PdfFieldValidationIntegrationTest extends AbstractPostgresIntegrationTest {

    @MockBean
    private SchoolContext schoolContext;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private PdfFieldService pdfFieldService;

    private static final Long SCHOOL_ID = 100L;
    private Long userId;
    private Long exerciseId;
    private UUID documentId;

    @BeforeEach
    void setUp() {
        SchoolContextData schoolData = mock(SchoolContextData.class);
        lenient().when(schoolData.id()).thenReturn(SCHOOL_ID);
        lenient().when(schoolContext.getCurrent()).thenReturn(Optional.of(schoolData));

        UserEntity user = testUserFactory.createUserWithEmailAndUsername(
                "validation-integration@test.com", "validationint", "password123",
                "Validation Integration Tester", RoleCode.CONTENT_MANAGER);
        userId = user.getId();

        Exercise exercise = new Exercise(
                "EX-VAL-1", "Validation Exercise", "desc",
                ExerciseType.QUIZ, 10, null,
                null, SCHOOL_ID, userId);
        entityManager.persist(exercise);
        entityManager.flush();
        exerciseId = exercise.getId();

        MediaAsset asset = new MediaAsset(
                null, AssetType.FILE, "test.pdf", UUID.randomUUID().toString(),
                "application/pdf", 1024L, "sha256dummy", userId);
        entityManager.persist(asset);
        entityManager.flush();

        // PDF-документ с 3 страницами; imageWidth/imageHeight == null → дефолт A4 595×842 pt
        PdfExerciseDocumentEntity document = new PdfExerciseDocumentEntity(
                exercise, asset, 3, userId);
        entityManager.persist(document);
        entityManager.flush();
        documentId = document.getId();
    }

    // ── helpers ──────────────────────────────────────────────────────────────

    private PdfExerciseFieldDto field(UUID id, int pageIndex, int sortOrder, double x, double y,
                                      double width, double height, String type, String name, Integer fontSize) {
        return new PdfExerciseFieldDto(
                id, pageIndex, sortOrder, x, y, width, height, type, name, false, false,
                null, fontSize, null, null, false, false);
    }

    private PdfExerciseAnnotationDto annotation(UUID id, int pageIndex, int sortOrder, String type,
                                                String color, Double opacity, Double width,
                                                String points, String rects, String textContent, Double fontSize) {
        return new PdfExerciseAnnotationDto(
                id, pageIndex, sortOrder, type, color, opacity, width, points, rects, textContent, fontSize);
    }

    private long persistedFieldCount() {
        return entityManager.createQuery(
                        "SELECT COUNT(f) FROM PdfExerciseFieldEntity f WHERE f.pdfDocument.id = :docId",
                        Long.class)
                .setParameter("docId", documentId)
                .getSingleResult();
    }

    private long persistedAnnotationCount() {
        return entityManager.createQuery(
                        "SELECT COUNT(a) FROM PdfExerciseAnnotationEntity a WHERE a.pdfDocument.id = :docId",
                        Long.class)
                .setParameter("docId", documentId)
                .getSingleResult();
    }

    // ── E1.2.2 — невалидная геометрия полей ──────────────────────────────────

    @Test
    @DisplayName("NaN в x поля → 400, поле не сохранено")
    void nanFieldXRejected() {
        assertThatThrownBy(() -> pdfFieldService.bulkReplaceFields(
                exerciseId, documentId,
                List.of(field(null, 0, 0, Double.NaN, 10, 100, 50, "TEXT", "name", 12)), userId, null))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("x");
        assertThat(persistedFieldCount()).isZero();
    }

    @Test
    @DisplayName("поле вне границ страницы (x + width > pageWidth) → 400, не сохранено")
    void fieldOutsidePageRejected() {
        // pageWidth = 595 (A4 по умолчанию для PDF). x=550, width=100 → 650 > 595.
        assertThatThrownBy(() -> pdfFieldService.bulkReplaceFields(
                exerciseId, documentId,
                List.of(field(null, 0, 0, 550, 100, 100, 50, "TEXT", "name", 12)), userId, null))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("outside page");
        assertThat(persistedFieldCount()).isZero();
    }

    @Test
    @DisplayName("отрицательный width поля → 400, не сохранено")
    void fieldNegativeWidthRejected() {
        assertThatThrownBy(() -> pdfFieldService.bulkReplaceFields(
                exerciseId, documentId,
                List.of(field(null, 0, 0, 10, 10, -10, 50, "TEXT", "name", 12)), userId, null))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("width");
        assertThat(persistedFieldCount()).isZero();
    }

    // ── E1.7 — минимальные размеры поля ──────────────────────────────────

    @Test
    @DisplayName("ширина 10 pt (< 20) у поля → 400, не сохранено")
    void fieldWidthBelowMinRejected() {
        assertThatThrownBy(() -> pdfFieldService.bulkReplaceFields(
                exerciseId, documentId,
                List.of(field(null, 0, 0, 10, 10, 10, 50, "TEXT", "name", 12)), userId, null))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("width");
        assertThat(persistedFieldCount()).isZero();
    }

    @Test
    @DisplayName("высота 5 pt (< 8) у поля → 400, не сохранено")
    void fieldHeightBelowMinRejected() {
        assertThatThrownBy(() -> pdfFieldService.bulkReplaceFields(
                exerciseId, documentId,
                List.of(field(null, 0, 0, 10, 10, 100, 5, "TEXT", "name", 12)), userId, null))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("height");
        assertThat(persistedFieldCount()).isZero();
    }

    @Test
    @DisplayName("высота 8 pt (ровно минимум) у поля → 200, сохранено")
    void fieldHeightExactlyMinValid() {
        List<PdfExerciseFieldDto> result = pdfFieldService.bulkReplaceFields(
                exerciseId, documentId,
                List.of(field(null, 0, 0, 10, 10, 100, 8, "TEXT", "name", 12)), userId, null);
        assertThat(result).hasSize(1);
        assertThat(persistedFieldCount()).isEqualTo(1);
    }

    @Test
    @DisplayName("width = -10 у поля → 400, не сохранено")
    void fieldPageIndexNegativeRejected() {
        assertThatThrownBy(() -> pdfFieldService.bulkReplaceFields(
                exerciseId, documentId,
                List.of(field(null, -1, 0, 10, 10, 100, 50, "TEXT", "name", 12)), userId, null))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("pageIndex");
        assertThat(persistedFieldCount()).isZero();
    }

    @Test
    @DisplayName("pageIndex = 999 у поля (вне диапазона) → 400, не сохранено")
    void fieldPageIndexBeyondRangeRejected() {
        assertThatThrownBy(() -> pdfFieldService.bulkReplaceFields(
                exerciseId, documentId,
                List.of(field(null, 999, 0, 10, 10, 100, 50, "TEXT", "name", 12)), userId, null))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("pageIndex");
        assertThat(persistedFieldCount()).isZero();
    }

    @Test
    @DisplayName("fontSize = 0 у поля → 400, не сохранено")
    void fieldFontSizeZeroRejected() {
        assertThatThrownBy(() -> pdfFieldService.bulkReplaceFields(
                exerciseId, documentId,
                List.of(field(null, 0, 0, 10, 10, 100, 50, "TEXT", "name", 0)), userId, null))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("fontSize");
        assertThat(persistedFieldCount()).isZero();
    }

    @Test
    @DisplayName("fontSize = 1000 (> 200) у поля → 400, не сохранено")
    void fieldFontSizeTooLargeRejected() {
        assertThatThrownBy(() -> pdfFieldService.bulkReplaceFields(
                exerciseId, documentId,
                List.of(field(null, 0, 0, 10, 10, 100, 50, "TEXT", "name", 1000)), userId, null))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("fontSize");
        assertThat(persistedFieldCount()).isZero();
    }

    @Test
    @DisplayName("fontSize = 6 и 72 у поля валидны (границы E1.5)")
    void fieldFontSizeBoundariesValid() {
        for (int size : new int[]{6, 72}) {
            List<PdfExerciseFieldDto> result = pdfFieldService.bulkReplaceFields(
                    exerciseId, documentId,
                    List.of(field(null, 0, 0, 10, 10, 100, 50, "TEXT", "name", size)), userId, null);
            assertThat(result).hasSize(1);
            assertThat(result.get(0).fontSize()).isEqualTo(size);
            flushAndClear();
        }
        assertThat(persistedFieldCount()).isEqualTo(1);
    }

    @Test
    @DisplayName("fontSize = 5 и 73 у поля → 400, не сохранено")
    void fieldFontSizeOutsideRangeRejected() {
        for (int size : new int[]{5, 73}) {
            assertThatThrownBy(() -> pdfFieldService.bulkReplaceFields(
                    exerciseId, documentId,
                    List.of(field(null, 0, 0, 10, 10, 100, 50, "TEXT", "name", size)), userId, null))
                    .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                    .hasMessageContaining("fontSize");
            flushAndClear();
        }
        assertThat(persistedFieldCount()).isZero();
    }

    @Test
    @DisplayName("TEXT_BOX fontSize = 6 и 72 валидны; 5 и 73 → 400")
    void annotationFontSizeBoundaries() {
        for (double size : new double[]{6.0, 72.0}) {
            List<PdfExerciseAnnotationDto> result = pdfFieldService.bulkReplaceAnnotations(
                    exerciseId, documentId,
                    List.of(annotation(null, 0, 0, "TEXT_BOX", "#000000", 1.0, null,
                            "[{\"x\":1,\"y\":2}]", null, "text", size)), userId, null);
            assertThat(result).hasSize(1);
            flushAndClear();
        }
        for (double size : new double[]{5.0, 73.0}) {
            assertThatThrownBy(() -> pdfFieldService.bulkReplaceAnnotations(
                    exerciseId, documentId,
                    List.of(annotation(null, 0, 0, "TEXT_BOX", "#000000", 1.0, null,
                            "[{\"x\":1,\"y\":2}]", null, "text", size)), userId, null))
                    .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                    .hasMessageContaining("fontSize");
            flushAndClear();
        }
    }

    // ── E1.2.2 — невалидная геометрия аннотаций ──────────────────────────────

    @Test
    @DisplayName("Infinity в координате точки аннотации → 400, не сохранено")
    void annotationPointInfinityRejected() {
        assertThatThrownBy(() -> pdfFieldService.bulkReplaceAnnotations(
                exerciseId, documentId,
                List.of(annotation(null, 0, 0, "PENCIL", "#000000", 1.0, 1.5,
                        "[{\"x\":1,\"y\":2},{\"x\":1e309,\"y\":0}]", null, null, null)), userId, null))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("finite");
        assertThat(persistedAnnotationCount()).isZero();
    }

    @Test
    @DisplayName("opacity = 1.5 у аннотации → 400, не сохранено")
    void annotationOpacityTooLargeRejected() {
        assertThatThrownBy(() -> pdfFieldService.bulkReplaceAnnotations(
                exerciseId, documentId,
                List.of(annotation(null, 0, 0, "PENCIL", "#000000", 1.5, 1.5,
                        "[{\"x\":1,\"y\":2},{\"x\":3,\"y\":4}]", null, null, null)), userId, null))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("opacity");
        assertThat(persistedAnnotationCount()).isZero();
    }

    @Test
    @DisplayName("points = невалидный JSON у аннотации → 400, не сохранено")
    void annotationPointsNotJsonRejected() {
        assertThatThrownBy(() -> pdfFieldService.bulkReplaceAnnotations(
                exerciseId, documentId,
                List.of(annotation(null, 0, 0, "PENCIL", "#000000", 1.0, null,
                        "not a json", null, null, null)), userId, null))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("JSON");
        assertThat(persistedAnnotationCount()).isZero();
    }

    @Test
    @DisplayName("TEXT_BOX без fontSize → 400, не сохранено")
    void textBoxMissingFontSizeRejected() {
        assertThatThrownBy(() -> pdfFieldService.bulkReplaceAnnotations(
                exerciseId, documentId,
                List.of(annotation(null, 0, 0, "TEXT_BOX", "#000000", 1.0, null,
                        "[{\"x\":1,\"y\":2}]", null, "text", null)), userId, null))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("fontSize");
        assertThat(persistedAnnotationCount()).isZero();
    }

    // ── Граничные случаи ─────────────────────────────────────────────────────

    @Test
    @DisplayName("валидный rect ровно на границе страницы (x + width == pageWidth) → 200, сохранено")
    void fieldExactlyOnPageBoundaryIsValid() {
        // pageWidth = 595. x=495, width=100 → 595 == pageWidth → валидно.
        List<PdfExerciseFieldDto> result = pdfFieldService.bulkReplaceFields(
                exerciseId, documentId,
                List.of(field(null, 0, 0, 495, 100, 100, 50, "TEXT", "name", 12)), userId, null);
        assertThat(result).hasSize(1);
        assertThat(result.get(0).x()).isEqualTo(495.0);
        assertThat(result.get(0).width()).isEqualTo(100.0);
        assertThat(persistedFieldCount()).isEqualTo(1);
        entityManager.flush();
        PdfExerciseFieldEntity saved = entityManager.find(PdfExerciseFieldEntity.class, result.get(0).id());
        assertThat(saved).isNotNull();
        assertThat(saved.getX() + saved.getWidth()).isEqualTo(595.0);
    }

    @Test
    @DisplayName("валидные поля сохраняются (регрессия E1.1)")
    void validFieldsSaved() {
        List<PdfExerciseFieldDto> result = pdfFieldService.bulkReplaceFields(
                exerciseId, documentId,
                List.of(field(null, 0, 0, 10, 10, 100, 50, "TEXT", "name", 12)), userId, null);
        assertThat(result).hasSize(1);
        assertThat(persistedFieldCount()).isEqualTo(1);
    }

    @Test
    @DisplayName("валидные аннотации сохраняются (регрессия E1.1)")
    void validAnnotationsSaved() {
        List<PdfExerciseAnnotationDto> result = pdfFieldService.bulkReplaceAnnotations(
                exerciseId, documentId,
                List.of(annotation(null, 0, 0, "PENCIL", "#000000", 1.0, 1.5,
                        "[{\"x\":1,\"y\":2},{\"x\":3,\"y\":4}]", null, null, null)), userId, null);
        assertThat(result).hasSize(1);
        assertThat(persistedAnnotationCount()).isEqualTo(1);
    }

    // ── R4/F4 — correctAnswers, sortOrder, name ──────────────────────────────

    @Test
    @DisplayName("correctAnswers не JSON-массив у поля → 400, не сохранено")
    void fieldCorrectAnswersNotArrayRejected() {
        assertThatThrownBy(() -> pdfFieldService.bulkReplaceFields(
                exerciseId, documentId,
                List.of(new PdfExerciseFieldDto(
                        null, 0, 0, 10, 10, 100, 50, "TEXT", "name", false, false,
                        null, 12, null, "{\"a\": 1}", false, false)), userId, null))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("correctAnswers");
        assertThat(persistedFieldCount()).isZero();
    }

    @Test
    @DisplayName("sortOrder < 0 у поля → 400, не сохранено")
    void fieldSortOrderNegativeRejected() {
        assertThatThrownBy(() -> pdfFieldService.bulkReplaceFields(
                exerciseId, documentId,
                List.of(new PdfExerciseFieldDto(
                        null, 0, -1, 10, 10, 100, 50, "TEXT", "name", false, false,
                        null, 12, null, null, false, false)), userId, null))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("sortOrder");
        assertThat(persistedFieldCount()).isZero();
    }

    @Test
    @DisplayName("name > 255 у поля → 400, не сохранено")
    void fieldNameTooLongRejected() {
        assertThatThrownBy(() -> pdfFieldService.bulkReplaceFields(
                exerciseId, documentId,
                List.of(new PdfExerciseFieldDto(
                        null, 0, 0, 10, 10, 100, 50, "TEXT", "a".repeat(256), false, false,
                        null, 12, null, null, false, false)), userId, null))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("name");
        assertThat(persistedFieldCount()).isZero();
    }

    // ── E1.2 — canonical source page index ───────────────────────────────────

    @Test
    @DisplayName("sourcePageIndices=[1,2]: pageIndex 1 и 2 валидны, pageIndex 0 → 400")
    void sourcePageIndexesAfterPageDeletion() {
        PdfExerciseDocumentEntity document = entityManager.find(PdfExerciseDocumentEntity.class, documentId);
        document.setSourcePageIndices(List.of(1, 2));
        entityManager.flush();

        List<PdfExerciseFieldDto> valid = pdfFieldService.bulkReplaceFields(
                exerciseId, documentId,
                List.of(
                        field(null, 1, 0, 10, 10, 100, 50, "TEXT", "p1", 12),
                        field(null, 2, 1, 10, 10, 100, 50, "TEXT", "p2", 12)), userId, null);
        assertThat(valid).hasSize(2);
        flushAndClear();

        assertThatThrownBy(() -> pdfFieldService.bulkReplaceFields(
                exerciseId, documentId,
                List.of(field(null, 0, 0, 10, 10, 100, 50, "TEXT", "p0", 12)), userId, null))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("pageIndex");
        assertThat(persistedFieldCount()).isEqualTo(2);
    }

    @Test
    @DisplayName("sourcePageIndices validation: duplicates and out-of-range rejected")
    void sourcePageIndicesValidation() {
        assertThatThrownBy(() -> pdfFieldService.updateSourcePageIndices(
                exerciseId, documentId, List.of(0, 0), userId))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("duplicate");
        assertThatThrownBy(() -> pdfFieldService.updateSourcePageIndices(
                exerciseId, documentId, List.of(0, 3), userId))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("must be in");
    }

    // ── E1.2 — page geometry (CropBox/Letter/rotation/eps) ───────────────────

    private void flushAndClear() {
        entityManager.flush();
        entityManager.clear();
    }

    private void setPageGeometryJson(String json) {
        PdfExerciseDocumentEntity document = entityManager.find(PdfExerciseDocumentEntity.class, documentId);
        document.updatePageGeometry(json);
        flushAndClear();
    }

    private String geometryJson(double width, double height, int rotation,
                                double cropX, double cropY, double cropW, double cropH) {
        return "[{\"pageIndex\":0,\"widthPt\":" + width + ",\"heightPt\":" + height
                + ",\"rotation\":" + rotation + ",\"cropBoxX\":" + cropX
                + ",\"cropBoxY\":" + cropY + ",\"cropBoxWidth\":" + cropW
                + ",\"cropBoxHeight\":" + cropH + "}]";
    }

    @Test
    @DisplayName("Letter 612x792: поле у правого края (x+width=600) валидно с pageGeometry")
    void letterPageGeometryAccepted() {
        setPageGeometryJson(geometryJson(612, 792, 0, 0, 0, 612, 792));
        List<PdfExerciseFieldDto> result = pdfFieldService.bulkReplaceFields(
                exerciseId, documentId,
                List.of(field(null, 0, 0, 560, 100, 40, 50, "TEXT", "letter", 12)), userId, null);
        assertThat(result).hasSize(1);
        assertThat(persistedFieldCount()).isEqualTo(1);
    }

    @Test
    @DisplayName("CropBox [50,50,500,700]: поле внутри валидно, вне CropBox (но в A4) → 400")
    void cropBoxBoundsEnforced() {
        setPageGeometryJson(geometryJson(500, 700, 0, 50, 50, 500, 700));
        List<PdfExerciseFieldDto> valid = pdfFieldService.bulkReplaceFields(
                exerciseId, documentId,
                List.of(field(null, 0, 0, 460, 100, 40, 50, "TEXT", "inside", 12)), userId, null);
        assertThat(valid).hasSize(1);
        flushAndClear();

        assertThatThrownBy(() -> pdfFieldService.bulkReplaceFields(
                exerciseId, documentId,
                List.of(field(null, 0, 0, 560, 100, 20, 50, "TEXT", "outside-right", 12)), userId, null))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("outside page");
        flushAndClear();
        assertThatThrownBy(() -> pdfFieldService.bulkReplaceFields(
                exerciseId, documentId,
                List.of(field(null, 0, 0, 10, 100, 40, 50, "TEXT", "outside-left", 12)), userId, null))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("outside page");
    }

    @Test
    @DisplayName("CropBox bounds accept symmetric epsilon on all edges")
    void cropBoxSymmetricEpsilon() {
        setPageGeometryJson(geometryJson(500, 700, 0, 50, 50, 500, 700));
        // Slightly outside on lower/upper edges within epsilon 1e-6 must pass.
        List<PdfExerciseFieldDto> result = pdfFieldService.bulkReplaceFields(
                exerciseId, documentId,
                List.of(field(null, 0, 0, 50 - 5e-7, 50 - 5e-7, 100, 50, "TEXT", "eps", 12)), userId, null);
        assertThat(result).hasSize(1);
        flushAndClear();

        assertThatThrownBy(() -> pdfFieldService.bulkReplaceFields(
                exerciseId, documentId,
                List.of(field(null, 0, 0, 50 - 2e-6, 100, 100, 50, "TEXT", "too-left", 12)), userId, null))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class);
    }

    @Test
    @DisplayName("rotation 90/270 uses unrotated user-space CropBox bounds without swapping axes")
    void rotationKeepsUnrotatedBounds() {
        for (int rotation : List.of(90, 270)) {
            setPageGeometryJson(geometryJson(500, 700, rotation, 50, 50, 500, 700));
            List<PdfExerciseFieldDto> result = pdfFieldService.bulkReplaceFields(
                    exerciseId, documentId,
                    List.of(field(null, 0, 0, 500, 100, 40, 50, "TEXT", "rot-" + rotation, 12)), userId, null);
            assertThat(result).hasSize(1);
            flushAndClear();
        }
    }

    @Test
    @DisplayName("annotations validated against CropBox bounds")
    void annotationsCropBoxBounds() {
        setPageGeometryJson(geometryJson(500, 700, 0, 50, 50, 500, 700));
        List<PdfExerciseAnnotationDto> valid = pdfFieldService.bulkReplaceAnnotations(
                exerciseId, documentId,
                List.of(annotation(null, 0, 0, "TEXT_BOX", "#000000", 1.0, null,
                        "[{\"x\":460,\"y\":100}]", null, "inside", 16.0)), userId, null);
        assertThat(valid).hasSize(1);
        assertThat(persistedAnnotationCount()).isEqualTo(1);
        flushAndClear();

        assertThatThrownBy(() -> pdfFieldService.bulkReplaceAnnotations(
                exerciseId, documentId,
                List.of(annotation(null, 0, 0, "TEXT_BOX", "#000000", 1.0, null,
                        "[{\"x\":10,\"y\":100}]", null, "outside", 16.0)), userId, null))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class);
    }

    @Test
    @DisplayName("invalid pageGeometry rejected by updatePageGeometry (400, no mutation)")
    void invalidPageGeometryRejected() {
        assertThatThrownBy(() -> pdfFieldService.updatePageGeometry(
                exerciseId, documentId,
                List.of(new ru.ildar.schoolpoint.education.application.dto.pdf.PdfPageGeometryDto(
                        0, 0, 792, 0, 0, 0, 612, 792)), userId))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("widthPt");
        assertThatThrownBy(() -> pdfFieldService.updatePageGeometry(
                exerciseId, documentId,
                List.of(new ru.ildar.schoolpoint.education.application.dto.pdf.PdfPageGeometryDto(
                        0, 612, 792, 45, 0, 0, 612, 792)), userId))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("rotation");
        assertThatThrownBy(() -> pdfFieldService.updatePageGeometry(
                exerciseId, documentId,
                List.of(
                        new ru.ildar.schoolpoint.education.application.dto.pdf.PdfPageGeometryDto(
                                0, 612, 792, 0, 0, 0, 612, 792),
                        new ru.ildar.schoolpoint.education.application.dto.pdf.PdfPageGeometryDto(
                                0, 612, 792, 0, 0, 0, 612, 792)), userId))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("duplicate");
        assertThatThrownBy(() -> pdfFieldService.updatePageGeometry(
                exerciseId, documentId,
                List.of(new ru.ildar.schoolpoint.education.application.dto.pdf.PdfPageGeometryDto(
                        3, 612, 792, 0, 0, 0, 612, 792)), userId))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("pageIndex");
        assertThatThrownBy(() -> pdfFieldService.updatePageGeometry(
                exerciseId, documentId,
                List.of(new ru.ildar.schoolpoint.education.application.dto.pdf.PdfPageGeometryDto(
                        0, 612, 792, 0, 100_001, 0, 612, 792)), userId))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("cropBoxX");
    }

    @Test
    @DisplayName("updatePageGeometry on IMAGE document → 400")
    void updatePageGeometryRejectsImageDocument() {
        MediaAsset imageAsset = new MediaAsset(
                null, AssetType.IMAGE, "image.png", UUID.randomUUID().toString(),
                "image/png", 2048L, "sha256img-geom", userId);
        entityManager.persist(imageAsset);
        entityManager.flush();
        Exercise imageExercise = new Exercise(
                "EX-VAL-IMG-GEOM", "Image Geometry Exercise", "desc",
                ExerciseType.QUIZ, 10, null, null, SCHOOL_ID, userId);
        entityManager.persist(imageExercise);
        entityManager.flush();
        PdfExerciseDocumentEntity imageDoc = new PdfExerciseDocumentEntity(
                imageExercise, imageAsset, 1, userId, "image");
        imageDoc.configureImageSource(800, 600);
        entityManager.persist(imageDoc);
        entityManager.flush();

        assertThatThrownBy(() -> pdfFieldService.updatePageGeometry(
                imageExercise.getId(), imageDoc.getId(),
                List.of(new ru.ildar.schoolpoint.education.application.dto.pdf.PdfPageGeometryDto(
                        0, 800, 600, 0, 0, 0, 800, 600)), userId))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("IMAGE");
    }

    @Test
    @DisplayName("updatePageGeometry persists geometry and returns it in DTO")
    void updatePageGeometryPersistsAndReturnsGeometry() {
        PdfExerciseDocumentDto result = pdfFieldService.updatePageGeometry(
                exerciseId, documentId,
                List.of(new ru.ildar.schoolpoint.education.application.dto.pdf.PdfPageGeometryDto(
                        0, 500, 700, 180, 50, 50, 500, 700)), userId);
        assertThat(result.pageGeometry()).hasSize(1);
        assertThat(result.pageGeometry().get(0).rotation()).isEqualTo(180);
        assertThat(result.pageGeometry().get(0).cropBoxX()).isEqualTo(50.0);
        flushAndClear();
        PdfExerciseDocumentEntity reloaded = entityManager.find(PdfExerciseDocumentEntity.class, documentId);
        assertThat(reloaded.getPageGeometry()).contains("rotation").contains("500");
    }

    @Test
    @DisplayName("updateDocumentFile pageCount reduction deletes fields/annotations on removed pages and resets geometry")
    void updateDocumentFileCleanupAndGeometryReset() {
        setPageGeometryJson(geometryJson(612, 792, 0, 0, 0, 612, 792));
        pdfFieldService.bulkReplaceFields(
                exerciseId, documentId,
                List.of(
                        field(null, 0, 0, 10, 10, 100, 50, "TEXT", "keep", 12),
                        field(null, 2, 1, 10, 10, 100, 50, "TEXT", "drop", 12)), userId, null);
        flushAndClear();
        pdfFieldService.bulkReplaceAnnotations(
                exerciseId, documentId,
                List.of(
                        annotation(null, 0, 0, "PENCIL", "#000000", 1.0, 1.5,
                                "[{\"x\":1,\"y\":2},{\"x\":3,\"y\":4}]", null, null, null),
                        annotation(null, 2, 1, "PENCIL", "#000000", 1.0, 1.5,
                                "[{\"x\":1,\"y\":2},{\"x\":3,\"y\":4}]", null, null, null)),
                userId, null);
        flushAndClear();

        MediaAsset newAsset = new MediaAsset(
                null, AssetType.FILE, "reduced.pdf", UUID.randomUUID().toString(),
                "application/pdf", 1024L, "sha256reduced", userId);
        entityManager.persist(newAsset);
        entityManager.flush();

        PdfExerciseDocumentDto result = pdfFieldService.updateDocumentFile(
                exerciseId, documentId, newAsset.getId(), 2, List.of(0, 1), userId);

        assertThat(result.pageCount()).isEqualTo(2);
        assertThat(result.pageGeometry()).isNull();
        assertThat(persistedFieldCount()).isEqualTo(1);
        assertThat(persistedAnnotationCount()).isEqualTo(1);
        assertThat(entityManager.createQuery(
                        "SELECT COUNT(f) FROM PdfExerciseFieldEntity f WHERE f.pdfDocument.id = :docId AND f.pageIndex = 2",
                        Long.class)
                .setParameter("docId", documentId)
                .getSingleResult()).isZero();
    }

    // ── R6 — транзакционная целостность ──────────────────────────────────────

    @Test
    @DisplayName("невалидное поле после валидного: 400, исходное состояние в БД сохранено")
    void invalidFieldAfterValidPreservesDbState() {
        // 1. Сохраняем валидное поле
        List<PdfExerciseFieldDto> validResult = pdfFieldService.bulkReplaceFields(
                exerciseId, documentId,
                List.of(field(null, 0, 0, 10, 10, 100, 50, "TEXT", "valid-field", 12)), userId, null);
        UUID validId = validResult.get(0).id();
        assertThat(persistedFieldCount()).isEqualTo(1);

        // 2. Пытаемся сохранить невалидное (NaN в x)
        assertThatThrownBy(() -> pdfFieldService.bulkReplaceFields(
                exerciseId, documentId,
                List.of(field(null, 0, 0, Double.NaN, 10, 100, 50, "TEXT", "invalid-field", 12)), userId, null))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class);

        // 3. Проверяем: в БД осталось только исходное валидное поле (тот же id/имя),
        // невалидное не сохранено и deleteByIds не выполнился
        entityManager.flush();
        assertThat(persistedFieldCount()).isEqualTo(1);
        PdfExerciseFieldEntity survivor = entityManager.find(PdfExerciseFieldEntity.class, validId);
        assertThat(survivor).isNotNull();
        assertThat(survivor.getName()).isEqualTo("valid-field");
        assertThat(entityManager.createQuery(
                        "SELECT COUNT(f) FROM PdfExerciseFieldEntity f WHERE f.pdfDocument.id = :docId "
                                + "AND f.name = 'invalid-field'", Long.class)
                .setParameter("docId", documentId)
                .getSingleResult()).isZero();
    }

    @Test
    @DisplayName("невалидная аннотация после валидной: 400, исходное состояние в БД сохранено")
    void invalidAnnotationAfterValidPreservesDbState() {
        // 1. Сохраняем валидную аннотацию
        List<PdfExerciseAnnotationDto> validResult = pdfFieldService.bulkReplaceAnnotations(
                exerciseId, documentId,
                List.of(annotation(null, 0, 0, "PENCIL", "#000000", 1.0, 1.5,
                        "[{\"x\":1,\"y\":2},{\"x\":3,\"y\":4}]", null, null, null)), userId, null);
        UUID validId = validResult.get(0).id();
        assertThat(persistedAnnotationCount()).isEqualTo(1);

        // 2. Пытаемся сохранить невалидную (Infinity в координате)
        assertThatThrownBy(() -> pdfFieldService.bulkReplaceAnnotations(
                exerciseId, documentId,
                List.of(annotation(null, 0, 0, "PENCIL", "#000000", 1.0, 1.5,
                        "[{\"x\":1,\"y\":2},{\"x\":1e309,\"y\":0}]", null, null, null)), userId, null))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class);

        // 3. Проверяем: в БД осталась только исходная валидная аннотация (тот же id/points)
        entityManager.flush();
        assertThat(persistedAnnotationCount()).isEqualTo(1);
        PdfExerciseAnnotationEntity survivor = entityManager.find(PdfExerciseAnnotationEntity.class, validId);
        assertThat(survivor).isNotNull();
        assertThat(survivor.getPoints()).contains("1").contains("2").doesNotContain("Infinity");
    }

    @Test
    @DisplayName("IMAGE-документ с pageIndex = 1 у поля → 400, не сохранено")
    void imageDocumentFieldPageIndexNotZeroRejected() {
        // Создаём IMAGE-документ с imageWidth=800, imageHeight=600, pageCount=1
        MediaAsset imageAsset = new MediaAsset(
                null, AssetType.IMAGE, "image.png", UUID.randomUUID().toString(),
                "image/png", 2048L, "sha256img", userId);
        entityManager.persist(imageAsset);
        entityManager.flush();

        Exercise imageExercise = new Exercise(
                "EX-VAL-IMG", "Image Validation Exercise", "desc",
                ExerciseType.QUIZ, 10, null, null, SCHOOL_ID, userId);
        entityManager.persist(imageExercise);
        entityManager.flush();

        PdfExerciseDocumentEntity imageDoc = new PdfExerciseDocumentEntity(
                imageExercise, imageAsset, 1, userId, null);
        imageDoc.configureImageSource(800, 600);
        entityManager.persist(imageDoc);
        entityManager.flush();
        UUID imageDocId = imageDoc.getId();

        assertThatThrownBy(() -> pdfFieldService.bulkReplaceFields(
                imageExercise.getId(), imageDocId,
                List.of(field(null, 1, 0, 10, 10, 100, 50, "TEXT", "name", 12)), userId, null))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("pageIndex 0");

        // Поле не сохранено в IMAGE-документе
        long count = entityManager.createQuery(
                        "SELECT COUNT(f) FROM PdfExerciseFieldEntity f WHERE f.pdfDocument.id = :docId",
                        Long.class)
                .setParameter("docId", imageDocId)
                .getSingleResult();
        assertThat(count).isZero();
    }
}
