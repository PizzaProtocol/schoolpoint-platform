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
     * Книга EPUB урока: ссылка на EPUB-asset в media-модуле, assetId —
     * storage key FILE-asset, как у PDF, байты книги в документе не
     * хранятся, плюс необязательная авторская начальная позиция
     * initialEpubLocation. Персональный прогресс чтения (CFI/href) —
     * в lesson_editor_state, НЕ в документе (ADR-011). PDF-поля
     * fields/annotations/sourcePageIndices/pageCount к EPUB
     * неприменимы: у книги главы, а не фиксированные страницы.
     * NB: без фигурных скобок в комментарии — их не переживает
     * парсер backendParity.test.ts (останавливается на первом закрытии).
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
    QUESTION_REFERENCE,
    /** Стилизованная заметка на canvas: текст + цвет + геометрия (width/height). */
    STICKY_NOTE
}