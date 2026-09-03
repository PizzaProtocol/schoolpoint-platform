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