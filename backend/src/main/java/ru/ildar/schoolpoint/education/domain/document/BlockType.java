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
    /** Зарегистрирован, но disabled в V1 (валидатор появится позже). */
    EXCALIDRAW,
    /** Зарегистрирован, но disabled в V1 (валидатор появится позже). */
    CALCULATOR
}