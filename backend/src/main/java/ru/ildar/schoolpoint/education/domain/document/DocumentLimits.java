package ru.ildar.schoolpoint.education.domain.document;

import java.math.BigDecimal;

/**
 * Канонические значения серверных лимитов для Java-валидации
 * SchoolPoint Document AST (v1, RFC раздел 4).
 * <p>
 * JSON Schema (classpath {@code document-schema/*.json}) содержит
 * соответствующие структурные ограничения (maxItems, minimum/maximum и т.д.)
 * и должна оставаться синхронизированной с этими значениями; Java constants
 * не являются автоматическим источником истины для JSON Schema.
 */
public final class DocumentLimits {

    private DocumentLimits() {
    }

    /** Максимальный размер сериализованного документа (JSONB), байт. */
    public static final int MAX_DOCUMENT_BYTES = 512 * 1024;

    /** Максимальное количество блоков в документе. */
    public static final int MAX_BLOCKS = 128;

    /** Максимальная длина текстовой ноды. */
    public static final int MAX_TEXT_NODE_LENGTH = 10_000;

    /** Максимальная глубина вложенности inline-AST. */
    public static final int MAX_NESTING_DEPTH = 10;

    /** Максимальная длина URL (link node). */
    public static final int MAX_URL_LENGTH = 2048;

    /** Максимальная длина LaTeX-выражения. */
    public static final int MAX_LATEX_LENGTH = 4_000;

    /** Максимальный startAt YouTube (сек). */
    public static final int MAX_YOUTUBE_START_AT = 86_400;

    /** Максимальная длина alt/caption у media-блоков. */
    public static final int MAX_ALT_LENGTH = 500;

    public static final int MAX_CAPTION_LENGTH = 1_000;

    public static final int MAX_TITLE_LENGTH = 255;

    /** Разрешённые URL-схемы (по RFC: http/https; javascript:/data:/vbscript: — reject). */
    public static final java.util.Set<String> ALLOWED_URL_SCHEMES = java.util.Set.of("http", "https");

    /** Канонический HEX-цвет textColor-mark (#RRGGBB, case-insensitive; #FFF/#RRGGBBAA и т.д. — reject). */
    public static final java.util.regex.Pattern TEXT_COLOR_PATTERN =
            java.util.regex.Pattern.compile("^#[0-9A-Fa-f]{6}$");

    /** Минимальный размер шрифта fontSize-mark (px). */
    public static final int FONT_SIZE_MIN = 8;

    /** Максимальный размер шрифта fontSize-mark (px). */
    public static final int FONT_SIZE_MAX = 96;

    /** Максимальное количество marks на inline text node. */
    public static final int MAX_VALUE_MARKS_PER_NODE = 8;

    /** Максимальное количество штрихов в DRAWING-блоке. */
    public static final int MAX_STROKES_PER_DRAWING = 200;

    /** Максимальное количество точек в одном штрихе. */
    public static final int MAX_POINTS_PER_STROKE = 2_000;

    /**
     * Максимальное суммарное количество точек во всех штрихах DRAWING-блока.
     * <p>
     * Уменьшено с 20 000 до 10 000: worst-case сериализация точки ≈ 24–30 байт,
     * 20 000 точек ≈ 480–600 KB JSON, что практически несовместимо с общим
     * бюджетом {@link #MAX_DOCUMENT_BYTES} (512 KB), разделяемым со всеми
     * остальными блоками документа. 10 000 точек ≈ 240–300 KB — оставляет
     * запас под другой контент. (Детальный анализ — в отчёте по DRAWING.)
     */
    public static final int MAX_TOTAL_DRAWING_POINTS = 10_000;

    /** Максимальная ширина штриха (условные единицы холста; frontend-дефолт — 3). */
    public static final int MAX_STROKE_WIDTH = 100;

    /**
     * Допустимый диапазон координат точек рисунка: |x|,|y| ≤ значения.
     * Координаты — CANVAS/FLOW (не screen); разумный предел для холста урока.
     * <p>
     * {@link BigDecimal} (а не double): DRAWING numeric validation точная
     * (без double-округления на границах), см. DrawingBlockValidator.
     */
    public static final BigDecimal MAX_COORDINATE_ABSOLUTE_VALUE = BigDecimal.valueOf(100_000);
}