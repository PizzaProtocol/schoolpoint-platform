package ru.ildar.schoolpoint.education.domain.document;

/**
 * Серверные лимиты SchoolPoint Document AST (v1, RFC раздел 4).
 * <p>
 * Единая точка конфигурации лимитов: JSON Schema содержит структурные
 * ограничения, здесь — значения, общие для schema-файлов и Java-валидаторов.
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
}