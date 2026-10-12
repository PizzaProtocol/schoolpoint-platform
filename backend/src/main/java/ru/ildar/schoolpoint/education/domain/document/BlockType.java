package ru.ildar.schoolpoint.education.domain.document;

/**
 * Типы блоков SchoolPoint Document AST (RFC: LESSON_DOCUMENT_RFC).
 * <p>
 * Блоки являются частью контракта документа и не зависят от конкретного
 * редактора (Tiptap/Excalidraw/MathLive).
 */
public enum BlockType {
    TEXT,
    HEADING,
    QUOTE,
    CALLOUT,
    DIVIDER,
    MATH,
    YOUTUBE,
    IMAGE,
    FILE,
    /**
     * Аудио-блок: ссылка на AUDIO-asset в media-модуле.
     * Воспроизведение — приватный stream по storage key, байты и waveform
     * в документе не хранятся.
     */
    AUDIO,
    /**
     * Интерактивный PDF-документ урока: ссылка на PDF-asset в media-модуле
     * (assetId — storage key, как у IMAGE/FILE/AUDIO) + постраничное
     * авторское состояние (fields/annotations с pageIndex). Байты PDF,
     * runtime PDF.js-объекты и editor-состояние в документе не хранятся.
     */
    PDF,
    /**
     * EPUB-книга урока (зарезервировано, disabled): символ существует
     * только как prerequisite канонического маппинга asset-типов
     * (BlockAssetTypes: EPUB maps to FILE). Реестровая запись disabled
     * (без валидатора и схемы): EPUB-блоки отвергаются, как и раньше.
     * Полная реализация - отдельная задача.
     */
    EPUB,
    /** Векторный рисунок (Pencil tool): штрихи из точек в CANVAS/FLOW-координатах. */
    DRAWING,
    /** Зарегистрирован, но disabled в V1 (валидатор появится позже). */
    EXCALIDRAW,
    /** Зарегистрирован, но disabled в V1 (валидатор появится позже). */
    CALCULATOR,
    /** Ссылка на активность урока (CAR-3):非редактируемая карточка на canvas. */
    ACTIVITY_REFERENCE,
    /** Ссылка на вопрос из упражнения: карточка вопроса на canvas. */
    QUESTION_REFERENCE
}