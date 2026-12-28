package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import ru.ildar.schoolpoint.common.exception.BusinessException;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

/**
 * Серверный валидатор геометрии и типов полей/аннотаций упражнений (PDF-блоки упражнений,
 * {@link PdfFieldGeometry} / {@link PdfAnnotationGeometry}).
 * <p>
 * Чистая функция: нет зависимостей от БД/Spring, легко тестируется юнит-тестами.
 * Все проверки синхронизированы с frontend-валидатором
 * {@code frontend/src/features/pdf-form/model/annotationTypes.ts} ({@code isValidPdfAnnotation})
 * и {@code frontend/src/features/pdf-form/pdf/pdfCoordinates.ts} ({@code assertValidPdfField}).
 * <p>
 * Бросает {@link BusinessException} с кодом {@code BUSINESS_ERROR} (HTTP 400
 * через {@link ru.ildar.schoolpoint.common.exception.ErrorCodeHttpStatusResolver})
 * при первом же нарушении. Сообщения на английском с указанием поля и причины.
 * <p>
 * Страницы документа: для IMAGE-документов размеры берутся из
 * {@code imageWidth}/{@code imageHeight} сущности документа; для PDF-документов
 * реальные размеры страниц в сущности не хранятся, поэтому используется
 * константа по умолчанию A4 (595×842 pt) — см. {@link #DEFAULT_PAGE_WIDTH_PT} /
 * {@link #DEFAULT_PAGE_HEIGHT_PT}.
 * <p>
 * <b>Ограничение:</b> для PDF-документов не-A4 формата (Letter 612×792, A3 и др.)
 * валидация опирается на A4: поле, выходящее за A4, но валидное на реальной
 * большей странице, будет отклонено; поле, выходящее за реальную меньшую страницу,
 * но попадающее в A4, пройдёт проверку. Frontend использует фактические размеры
 * pdf.js viewport ({@code pdfPageDimensions}). Follow-up: сохранять реальные
 * размеры страниц PDF в {@code PdfExerciseDocumentEntity} (или per-page) и
 * использовать их здесь.
 * <p>
 * {@code pageIndex} — индекс в рабочем представлении документа
 * ({@code 0..effectivePageCount-1}, после deletePage / updateSourcePageIndices),
 * а не индекс исходной PDF-страницы; {@code pageCount} исходного PDF оставлен в
 * сигнатуре для совместимости и для проверки pageIndex не используется.
 *
 * @see ru.ildar.schoolpoint.education.application.service.PdfFieldService
 */
public final class PdfFieldGeometryValidator {

    private PdfFieldGeometryValidator() {
    }

    /**
     * Дефолтный размер страницы PDF (A4, 72 dpi): 595×842 pt.
     * <p>
     * <b>Ограничение:</b> используется для всех PDF-документов, так как реальные
     * размеры страниц PDF в сущности документа не сохраняются. Для не-A4 PDF это
     * даёт возможный рассинхрон с frontend (который проверяет геометрию по реальным
     * размерам pdf.js viewport): false positive 400 на больших страницах и
     * пропуск выхода за границы меньших страниц. Follow-up: хранить реальные
     * pageWidth/pageHeight (или per-page) и использовать их в валидаторе.
     */
    public static final double DEFAULT_PAGE_WIDTH_PT = 595.0;
    /** Высота A4 по умолчанию; см. ограничение в {@link #DEFAULT_PAGE_WIDTH_PT}. */
    public static final double DEFAULT_PAGE_HEIGHT_PT = 842.0;

    /** Минимальная граница fontSize для полей и аннотаций (pt), синхронизировано с frontend. */
    public static final double MIN_FONT_SIZE_PT = 6.0;

    /** Верхняя граница fontSize для полей и аннотаций (pt), синхронизировано с frontend. */
    public static final double MAX_FONT_SIZE_PT = 72.0;

    /** Верхняя граница абсолютной координаты (pt). */
    private static final double MAX_COORDINATE_ABS = 100_000.0;

    /** Симметричный допуск для границ страницы/CropBox (pt). */
    public static final double BOUNDARY_EPSILON_PT = 1.0e-6;

    /**
     * Минимальная ширина поля (pt). Синхронизировано с frontend
     * {@code frontend/src/features/pdf-form/model/fieldConstraints.ts#MIN_FIELD_WIDTH}.
     * Значение 20 pt — разумный минимум для удобного попадания мышью.
     */
    public static final double MIN_FIELD_WIDTH_PT = 20.0;

    /**
     * Минимальная высота поля (pt). Синхронизировано с frontend
     * {@code frontend/src/features/pdf-form/model/fieldConstraints.ts#MIN_FIELD_HEIGHT}.
     * Значение 8 pt — сохраняет совместимость с автодетектором
     * (pdf-detector-service возвращает inline-бланки высотой 8 pt) и
     * со старыми полями в БД (высотой 8–19 pt).
     */
    public static final double MIN_FIELD_HEIGHT_PT = 8.0;

    /** Допустимые типы полей упражнения (синхронизировано с frontend PdfExerciseFieldType). */
    private static final Set<String> FIELD_TYPES = Set.of("TEXT", "CHECKBOX", "TRUE_FALSE");

    /** Допустимые типы аннотаций (синхронизировано с frontend PdfAnnotationType). */
    private static final Set<String> ANNOTATION_TYPES = Set.of("PENCIL", "BRUSH", "HIGHLIGHT", "TEXT_BOX");

    /** Максимальная длина имени поля (совпадает с длиной колонки name в БД, 255). */
    private static final int MAX_FIELD_NAME_LENGTH = 255;

    /** Максимальная длина правильных ответов (json). */
    private static final int MAX_CORRECT_ANSWERS_LENGTH = 4000;

    private static final ObjectMapper MAPPER = new ObjectMapper();

    /** Допустимый прямоугольник страницы в невращённых PDF user-space координатах. */
    public record PageBounds(double minX, double minY, double maxX, double maxY) {
        public PageBounds {
            if (!Double.isFinite(minX) || !Double.isFinite(minY) || !Double.isFinite(maxX) || !Double.isFinite(maxY)) {
                throw new IllegalArgumentException("PageBounds must be finite");
            }
            if (maxX < minX || maxY < minY) {
                throw new IllegalArgumentException("PageBounds max must be >= min");
            }
        }
    }

    @FunctionalInterface
    public interface PageBoundsResolver {
        PageBounds resolve(int pageIndex);
    }

    // ── Поля ─────────────────────────────────────────────────────────────────

    /**
     * Валидирует список полей.
     *
     * @param fields        список DTO полей (null/пусто — ок)
     * @param pageWidth     ширина страницы в pt (для IMAGE — imageWidth; для PDF — дефолт A4 595 pt)
     * @param pageHeight    высота страницы в pt (для IMAGE — imageHeight; для PDF — дефолт A4 842 pt)
     * @param pageCount     количество страниц исходного PDF (хранится, но для pageIndex-проверки
     *                      не используется — см. effectivePageCount; оставлен для совместимости API)
     * @param isImage       true для IMAGE-документов (тогда pageIndex должен быть 0)
     * @param effectivePageCount эффективное количество страниц (working representation после
     *                      deletePage / updateSourcePageIndices); pageIndex проверяется именно
     *                      против этого значения
     */
    public static void validateFields(List<? extends PdfFieldGeometry> fields,
                                      double pageWidth, double pageHeight,
                                      int pageCount, boolean isImage, int effectivePageCount) {
        Set<Integer> allowed = isImage
                ? Set.of(0)
                : IntStream.range(0, Math.max(0, effectivePageCount)).boxed().collect(Collectors.toSet());
        validateFields(fields, allowed, isImage,
                pageIndex -> new PageBounds(0, 0, pageWidth, pageHeight));
    }

    public static void validateFields(List<? extends PdfFieldGeometry> fields,
                                      Set<Integer> allowedSourcePageIndices,
                                      boolean isImage,
                                      PageBoundsResolver boundsResolver) {
        if (fields == null) {
            return;
        }
        Set<Integer> allowed = allowedSourcePageIndices == null ? Set.of() : allowedSourcePageIndices;
        for (int i = 0; i < fields.size(); i++) {
            validateField(fields.get(i), allowed, isImage, boundsResolver, i);
        }
    }

    private static void validateField(PdfFieldGeometry f,
                                      Set<Integer> allowedSourcePageIndices,
                                      boolean isImage,
                                      PageBoundsResolver boundsResolver,
                                      int index) {
        String subject = "field[" + index + "]";

        // pageIndex (canonical source PDF page index; E1.2)
        if (f.pageIndex() < 0) {
            throw new BusinessException(subject + " pageIndex must be >= 0, got " + f.pageIndex());
        }
        if (isImage && f.pageIndex() != 0) {
            throw new BusinessException(subject + " IMAGE documents support only pageIndex 0, got " + f.pageIndex());
        }
        if (!allowedSourcePageIndices.contains(f.pageIndex())) {
            throw new BusinessException(subject + " pageIndex " + f.pageIndex()
                    + " is not included in sourcePageIndices " + allowedSourcePageIndices);
        }
        PageBounds bounds = boundsResolver.resolve(f.pageIndex());

        // Геометрия rect
        validateFinite(subject + " x", f.x());
        validateFinite(subject + " y", f.y());
        validateFinite(subject + " width", f.width());
        validateFinite(subject + " height", f.height());

        if (f.width() <= 0) {
            throw new BusinessException(subject + " width must be a positive finite number, got " + f.width());
        }
        if (f.height() <= 0) {
            throw new BusinessException(subject + " height must be a positive finite number, got " + f.height());
        }
        // E1.7: минимальные размеры поля, синхронизировано с frontend (kanon = 8 pt высота / 20 pt ширина)
        if (f.width() < MIN_FIELD_WIDTH_PT) {
            throw new BusinessException(
                    subject + " width must be >= " + MIN_FIELD_WIDTH_PT + " pt, got " + f.width());
        }
        if (f.height() < MIN_FIELD_HEIGHT_PT) {
            throw new BusinessException(
                    subject + " height must be >= " + MIN_FIELD_HEIGHT_PT + " pt, got " + f.height());
        }

        if (Math.abs(f.x()) > MAX_COORDINATE_ABS) {
            throw new BusinessException(subject + " x is outside allowed range ±" + MAX_COORDINATE_ABS);
        }
        if (Math.abs(f.y()) > MAX_COORDINATE_ABS) {
            throw new BusinessException(subject + " y is outside allowed range ±" + MAX_COORDINATE_ABS);
        }

        // Границы страницы/CropBox (симметричный eps на всех сторонах; E1.2)
        if (f.x() < bounds.minX() - BOUNDARY_EPSILON_PT) {
            throw new BusinessException(
                    subject + " rect outside page: x (" + f.x() + ") < minX (" + bounds.minX() + ")");
        }
        if (f.y() < bounds.minY() - BOUNDARY_EPSILON_PT) {
            throw new BusinessException(
                    subject + " rect outside page: y (" + f.y() + ") < minY (" + bounds.minY() + ")");
        }
        if (f.x() + f.width() > bounds.maxX() + BOUNDARY_EPSILON_PT) {
            throw new BusinessException(
                    subject + " rect outside page: x + width (" + (f.x() + f.width())
                            + ") > pageWidth (" + bounds.maxX() + ")");
        }
        if (f.y() + f.height() > bounds.maxY() + BOUNDARY_EPSILON_PT) {
            throw new BusinessException(
                    subject + " rect outside page: y + height (" + (f.y() + f.height())
                            + ") > pageHeight (" + bounds.maxY() + ")");
        }

        // fieldType
        if (f.fieldType() == null || f.fieldType().isBlank()) {
            throw new BusinessException(subject + " fieldType must not be blank");
        }
        if (!FIELD_TYPES.contains(f.fieldType())) {
            throw new BusinessException(subject + " fieldType must be one of " + FIELD_TYPES + ", got '" + f.fieldType() + "'");
        }

        // name
        if (f.name() != null && !f.name().isBlank()) {
            if (f.name().length() > MAX_FIELD_NAME_LENGTH) {
                throw new BusinessException(subject + " name exceeds max length " + MAX_FIELD_NAME_LENGTH);
            }
        } else if (f.name() != null && f.name().isBlank()) {
            throw new BusinessException(subject + " name must not be blank if provided");
        }

        // sortOrder (поле приходит как int, но валидируем >= 0 на случай экстремальных значений)
        if (f.sortOrder() < 0) {
            throw new BusinessException(subject + " sortOrder must be >= 0, got " + f.sortOrder());
        }

        // fontSize (Integer): null допустим, если задан — [MIN_FONT_SIZE_PT, MAX_FONT_SIZE_PT]
        if (f.fontSize() != null) {
            if (f.fontSize() < MIN_FONT_SIZE_PT) {
                throw new BusinessException(subject + " fontSize must be a positive finite number >= "
                        + MIN_FONT_SIZE_PT + " pt, got " + f.fontSize());
            }
            if (f.fontSize() > MAX_FONT_SIZE_PT) {
                throw new BusinessException(subject + " fontSize must be <= "
                        + MAX_FONT_SIZE_PT + " pt, got " + f.fontSize());
            }
        }

        // correctAnswers (строка JSON): если задана — JSON-массив строк
        // (формат frontend/БД: ["a", "b"], пустой массив допустим — NOT_EVALUATED).
        if (f.correctAnswers() != null && !f.correctAnswers().isBlank()) {
            try {
                JsonNode parsed = MAPPER.readTree(f.correctAnswers());
                if (!parsed.isArray()) {
                    throw new BusinessException(subject + " correctAnswers must be a JSON array");
                }
                for (JsonNode entry : parsed) {
                    if (!entry.isTextual()) {
                        throw new BusinessException(subject + " correctAnswers must be a JSON array of strings");
                    }
                }
            } catch (BusinessException e) {
                throw e;
            } catch (Exception e) {
                throw new BusinessException(subject + " correctAnswers is not valid JSON: " + e.getMessage());
            }
            if (f.correctAnswers().length() > MAX_CORRECT_ANSWERS_LENGTH) {
                throw new BusinessException(subject + " correctAnswers exceeds max length " + MAX_CORRECT_ANSWERS_LENGTH);
            }
        }
    }

    // ── Аннотации ────────────────────────────────────────────────────────────

    /**
     * Валидирует список аннотаций.
     *
     * @param annotations   список DTO аннотаций (null/пусто — ок)
     * @param pageWidth     ширина страницы в pt (для IMAGE — imageWidth; для PDF — дефолт A4 595 pt)
     * @param pageHeight    высота страницы в pt (для IMAGE — imageHeight; для PDF — дефолт A4 842 pt)
     * @param pageCount     количество страниц исходного PDF (хранится, но для pageIndex-проверки
     *                      не используется — см. effectivePageCount; оставлен для совместимости API)
     * @param isImage       true для IMAGE-документов (pageIndex должен быть 0)
     * @param effectivePageCount эффективное количество страниц (working representation после
     *                      deletePage / updateSourcePageIndices); pageIndex проверяется именно
     *                      против этого значения
     */
    public static void validateAnnotations(List<? extends PdfAnnotationGeometry> annotations,
                                           double pageWidth, double pageHeight,
                                           int pageCount, boolean isImage, int effectivePageCount) {
        Set<Integer> allowed = isImage
                ? Set.of(0)
                : IntStream.range(0, Math.max(0, effectivePageCount)).boxed().collect(Collectors.toSet());
        validateAnnotations(annotations, allowed, isImage,
                pageIndex -> new PageBounds(0, 0, pageWidth, pageHeight));
    }

    public static void validateAnnotations(List<? extends PdfAnnotationGeometry> annotations,
                                           Set<Integer> allowedSourcePageIndices,
                                           boolean isImage,
                                           PageBoundsResolver boundsResolver) {
        if (annotations == null) {
            return;
        }
        Set<Integer> allowed = allowedSourcePageIndices == null ? Set.of() : allowedSourcePageIndices;
        for (int i = 0; i < annotations.size(); i++) {
            validateAnnotation(annotations.get(i), allowed, isImage, boundsResolver, i);
        }
    }

    private static void validateAnnotation(PdfAnnotationGeometry a,
                                           Set<Integer> allowedSourcePageIndices,
                                           boolean isImage,
                                           PageBoundsResolver boundsResolver,
                                           int index) {
        String subject = "annotation[" + index + "]";

        // pageIndex (canonical source PDF page index; E1.2)
        if (a.pageIndex() < 0) {
            throw new BusinessException(subject + " pageIndex must be >= 0, got " + a.pageIndex());
        }
        if (isImage && a.pageIndex() != 0) {
            throw new BusinessException(subject + " IMAGE documents support only pageIndex 0, got " + a.pageIndex());
        }
        if (!allowedSourcePageIndices.contains(a.pageIndex())) {
            throw new BusinessException(subject + " pageIndex " + a.pageIndex()
                    + " is not included in sourcePageIndices " + allowedSourcePageIndices);
        }
        PageBounds bounds = boundsResolver.resolve(a.pageIndex());

        // type
        if (a.type() == null || a.type().isBlank()) {
            throw new BusinessException(subject + " type must not be blank");
        }
        if (!ANNOTATION_TYPES.contains(a.type())) {
            throw new BusinessException(subject + " type must be one of " + ANNOTATION_TYPES + ", got '" + a.type() + "'");
        }

        // color
        if (a.color() == null || a.color().isBlank()) {
            throw new BusinessException(subject + " color must not be blank");
        }

        // opacity: [0, 1] (примитив double, null невозможен)
        if (Double.isNaN(a.opacity()) || Double.isInfinite(a.opacity())) {
            throw new BusinessException(subject + " opacity must be a finite number");
        }
        if (a.opacity() < 0.0 || a.opacity() > 1.0) {
            throw new BusinessException(subject + " opacity must be in [0, 1], got " + a.opacity());
        }

        // sortOrder (int >= 0)
        if (a.sortOrder() < 0) {
            throw new BusinessException(subject + " sortOrder must be >= 0, got " + a.sortOrder());
        }

        // width (Double, опционален): если задан — > 0
        if (a.width() != null) {
            if (Double.isNaN(a.width()) || Double.isInfinite(a.width())) {
                throw new BusinessException(subject + " width must be a finite number");
            }
            if (a.width() <= 0) {
                throw new BusinessException(subject + " width must be a positive finite number, got " + a.width());
            }
        }

        // fontSize (Double, опционален): если задан — [MIN_FONT_SIZE_PT, MAX_FONT_SIZE_PT]; для TEXT_BOX обязателен
        if (a.fontSize() != null) {
            if (Double.isNaN(a.fontSize()) || Double.isInfinite(a.fontSize())) {
                throw new BusinessException(subject + " fontSize must be a finite number");
            }
            if (a.fontSize() < MIN_FONT_SIZE_PT) {
                throw new BusinessException(subject + " fontSize must be a positive finite number >= "
                        + MIN_FONT_SIZE_PT + " pt, got " + a.fontSize());
            }
            if (a.fontSize() > MAX_FONT_SIZE_PT) {
                throw new BusinessException(subject + " fontSize must be <= "
                        + MAX_FONT_SIZE_PT + " pt, got " + a.fontSize());
            }
        }
        if ("TEXT_BOX".equals(a.type())) {
            if (a.fontSize() == null || Double.isNaN(a.fontSize()) || Double.isInfinite(a.fontSize())
                    || a.fontSize() < MIN_FONT_SIZE_PT) {
                throw new BusinessException(subject + " TEXT_BOX requires a positive finite fontSize >= "
                        + MIN_FONT_SIZE_PT + " pt");
            }
            if (a.fontSize() > MAX_FONT_SIZE_PT) {
                throw new BusinessException(subject + " TEXT_BOX fontSize must be <= " + MAX_FONT_SIZE_PT + " pt");
            }
            // textContent
            if (a.textContent() == null || a.textContent().isBlank()) {
                throw new BusinessException(subject + " TEXT_BOX textContent must not be blank");
            }
            if (a.textContent().length() > MAX_CORRECT_ANSWERS_LENGTH) {
                throw new BusinessException(subject + " TEXT_BOX textContent exceeds max length "
                        + MAX_CORRECT_ANSWERS_LENGTH);
            }
            // points — не пустой, каждая точка конечна и в пределах страницы
            if (a.points() == null || a.points().isBlank()) {
                throw new BusinessException(subject + " TEXT_BOX points must not be blank");
            }
            List<Point2D> points = parsePoints(a.points(), subject + " points");
            if (points.isEmpty()) {
                throw new BusinessException(subject + " TEXT_BOX points must contain at least one point");
            }
            for (Point2D p : points) {
                validatePointInPage(p, subject + " point", bounds);
            }
        }

        // points / rects — общая валидация
        if (a.points() != null && !a.points().isBlank()) {
            List<Point2D> points = parsePoints(a.points(), subject + " points");
            if ("PENCIL".equals(a.type()) || "BRUSH".equals(a.type())) {
                if (points.size() < 2) {
                    throw new BusinessException(subject + " " + a.type() + " requires at least 2 points, got " + points.size());
                }
            }
            for (Point2D p : points) {
                validatePointInPage(p, subject + " point", bounds);
            }
        } else if ("PENCIL".equals(a.type()) || "BRUSH".equals(a.type())) {
            throw new BusinessException(subject + " " + a.type() + " requires at least 2 points");
        }

        if ("HIGHLIGHT".equals(a.type())) {
            if (a.rects() == null || a.rects().isBlank()) {
                throw new BusinessException(subject + " HIGHLIGHT requires at least 1 rect");
            }
            List<Rect2D> rects = parseRects(a.rects(), subject + " rects");
            if (rects.isEmpty()) {
                throw new BusinessException(subject + " HIGHLIGHT requires at least 1 rect");
            }
            for (Rect2D r : rects) {
                validateRectInPage(r, subject + " rect", bounds);
            }
        } else if (a.rects() != null && !a.rects().isBlank()) {
            List<Rect2D> rects = parseRects(a.rects(), subject + " rects");
            for (Rect2D r : rects) {
                validateRectInPage(r, subject + " rect", bounds);
            }
        }
    }

    // ── Вспомогательное ─────────────────────────────────────────────────────

    private static void validateFinite(String name, double value) {
        if (Double.isNaN(value) || Double.isInfinite(value)) {
            throw new BusinessException(name + " must be a finite number, got " + value);
        }
    }

    private static void validatePointInPage(Point2D p, String subject, PageBounds bounds) {
        if (p.x() < bounds.minX() - BOUNDARY_EPSILON_PT) {
            throw new BusinessException(subject + " x (" + p.x() + ") < minX (" + bounds.minX() + ")");
        }
        if (p.y() < bounds.minY() - BOUNDARY_EPSILON_PT) {
            throw new BusinessException(subject + " y (" + p.y() + ") < minY (" + bounds.minY() + ")");
        }
        if (p.x() > bounds.maxX() + BOUNDARY_EPSILON_PT) {
            throw new BusinessException(subject + " x (" + p.x() + ") > pageWidth (" + bounds.maxX() + ")");
        }
        if (p.y() > bounds.maxY() + BOUNDARY_EPSILON_PT) {
            throw new BusinessException(subject + " y (" + p.y() + ") > pageHeight (" + bounds.maxY() + ")");
        }
    }

    private static void validateRectInPage(Rect2D r, String subject, PageBounds bounds) {
        if (r.width() <= 0 || r.height() <= 0) {
            throw new BusinessException(subject + " width/height must be positive, got w=" + r.width() + " h=" + r.height());
        }
        if (r.x() < bounds.minX() - BOUNDARY_EPSILON_PT) {
            throw new BusinessException(subject + " x (" + r.x() + ") < minX (" + bounds.minX() + ")");
        }
        if (r.y() < bounds.minY() - BOUNDARY_EPSILON_PT) {
            throw new BusinessException(subject + " y (" + r.y() + ") < minY (" + bounds.minY() + ")");
        }
        if (r.x() + r.width() > bounds.maxX() + BOUNDARY_EPSILON_PT) {
            throw new BusinessException(subject + " x + width (" + (r.x() + r.width()) + ") > pageWidth (" + bounds.maxX() + ")");
        }
        if (r.y() + r.height() > bounds.maxY() + BOUNDARY_EPSILON_PT) {
            throw new BusinessException(subject + " y + height (" + (r.y() + r.height()) + ") > pageHeight (" + bounds.maxY() + ")");
        }
    }

    private static List<Point2D> parsePoints(String json, String subject) {
        try {
            JsonNode node = MAPPER.readTree(json);
            if (!node.isArray()) {
                throw new BusinessException(subject + " must be a JSON array");
            }
            List<Point2D> result = new ArrayList<>();
            for (JsonNode entry : node) {
                if (!entry.has("x") || !entry.has("y")) {
                    throw new BusinessException(subject + " entry must have x and y");
                }
                double x = entry.get("x").asDouble();
                double y = entry.get("y").asDouble();
                if (Double.isNaN(x) || Double.isInfinite(x)) {
                    throw new BusinessException(subject + " x must be a finite number, got " + x);
                }
                if (Double.isNaN(y) || Double.isInfinite(y)) {
                    throw new BusinessException(subject + " y must be a finite number, got " + y);
                }
                result.add(new Point2D(x, y));
            }
            return result;
        } catch (BusinessException e) {
            throw e;
        } catch (Exception e) {
            throw new BusinessException(subject + " is not valid JSON: " + e.getMessage());
        }
    }

    private static List<Rect2D> parseRects(String json, String subject) {
        try {
            JsonNode node = MAPPER.readTree(json);
            if (!node.isArray()) {
                throw new BusinessException(subject + " must be a JSON array");
            }
            List<Rect2D> result = new ArrayList<>();
            for (JsonNode entry : node) {
                if (!entry.has("x") || !entry.has("y") || !entry.has("width") || !entry.has("height")) {
                    throw new BusinessException(subject + " entry must have x, y, width, height");
                }
                double x = entry.get("x").asDouble();
                double y = entry.get("y").asDouble();
                double w = entry.get("width").asDouble();
                double h = entry.get("height").asDouble();
                if (Double.isNaN(x) || Double.isInfinite(x)
                        || Double.isNaN(y) || Double.isInfinite(y)
                        || Double.isNaN(w) || Double.isInfinite(w)
                        || Double.isNaN(h) || Double.isInfinite(h)) {
                    throw new BusinessException(subject + " coordinates must be finite numbers");
                }
                result.add(new Rect2D(x, y, w, h));
            }
            return result;
        } catch (BusinessException e) {
            throw e;
        } catch (Exception e) {
            throw new BusinessException(subject + " is not valid JSON: " + e.getMessage());
        }
    }

    /** Точка (x, y) в координатах страницы. */
    private record Point2D(double x, double y) {
    }

    /** Прямоугольник (x, y, width, height) в координатах страницы. */
    private record Rect2D(double x, double y, double width, double height) {
    }
}
